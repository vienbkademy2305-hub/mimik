import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DOMContext } from '@/core/capture/dom/context';
import { CaptureState } from '@/core/capture/machine';
import type { ElementMeta } from '@/core/guides/types';
import { handleCaptureStep, handleFinalizeInputStep, handleUpdateInputStep } from '../step-pipeline';

let state: string = CaptureState.RECORDING;

const send = vi.fn();
const updateStepDescription = vi.fn();
const stepsUpdate = vi.fn();
const updateStepCapture = vi.fn();
const captureVisibleTab = vi.fn();
const getStep = vi.fn();
let hasAiKey = false;

vi.mock('@/core/capture/ai/read-ai-credentials', () => ({
  readAiCredentials: async () => (hasAiKey ? { apiKey: 'test-key' } : null),
}));
vi.mock('@/core/capture/ai/read-ai-use', () => ({ readAiUse: async () => ({ steps: true, guide: true }) }));
vi.mock('../describe-dom-step', () => ({ describeDomStep: vi.fn() }));

vi.mock('../actor', () => ({
  getActor: () => ({
    getSnapshot: () => ({ value: state, context: { stepCount: 0, currentGuideId: 'guide-1', currentUrl: '/' } }),
    send,
  }),
}));

vi.mock('@/core/guides/service', () => ({
  addStepToGuide: vi.fn(),
  clearStepAiPending: vi.fn(),
  createStep: vi.fn(),
  getStep: (...args: unknown[]) => getStep(...args),
  saveScreenshot: vi.fn(),
  updateStepCapture: (...args: unknown[]) => updateStepCapture(...args),
  updateStepDescription: (...args: unknown[]) => updateStepDescription(...args),
}));

vi.mock('@/core/guides/db', () => ({
  db: { steps: { update: (...args: unknown[]) => stepsUpdate(...args), get: vi.fn() } },
}));

vi.mock('@/lib/browser-api/capture-visible-tab', () => ({
  captureVisibleTab: (...args: unknown[]) => captureVisibleTab(...args),
}));
vi.mock('@/lib/browser-api/local-storage', () => ({ localStorage: { get: vi.fn().mockResolvedValue({}) } }));

vi.mock('@mimik/core/logger', () => ({ logger: { info: vi.fn(), debug: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('../voice', () => ({ getVoiceUpdate: () => ({ phase: 'idle' }), flushNarrationForStep: vi.fn() }));
vi.mock('../ai-description', () => ({ generateAiDescription: vi.fn() }));
vi.mock('@/core/capture/ai/description-queue', () => ({ queueDescription: vi.fn() }));
vi.mock('@/core/capture/voice/deferred-descriptions', () => ({
  deferDescription: vi.fn(),
  shouldQueueAiDescription: () => false,
}));
vi.mock('@/core/capture/ai/keys', () => ({ AI_KEY_SETTINGS: [], resolveAiKey: () => ({ apiKey: undefined }) }));

const meta = { rect: { x: 0, y: 0, width: 10, height: 10 }, devicePixelRatio: 1 } as ElementMeta;

beforeEach(() => {
  vi.clearAllMocks();
  state = CaptureState.RECORDING;
  hasAiKey = false;
});

describe('AI captions for input steps', () => {
  const domContext = { page: { title: 't', path: '/' } } as DOMContext;

  it('marks the finalized step as pending, otherwise the AI text is thrown away', async () => {
    hasAiKey = true;
    getStep.mockResolvedValue({ guideId: 'guide-1' });
    captureVisibleTab.mockRejectedValue(new Error('no tab in this harness'));

    await handleFinalizeInputStep('step-1', meta, domContext, true);

    expect(updateStepCapture).toHaveBeenCalledWith('step-1', meta, undefined, undefined, true);
  });

  it('leaves the step alone when no AI key is set', async () => {
    getStep.mockResolvedValue({ guideId: 'guide-1' });
    captureVisibleTab.mockRejectedValue(new Error('no tab in this harness'));

    await handleFinalizeInputStep('step-1', meta, domContext, true);

    expect(updateStepCapture).toHaveBeenCalledWith('step-1', meta, undefined, undefined);
  });
});

describe('step writes while PAUSED', () => {
  it('ignores a captureStep', async () => {
    state = CaptureState.PAUSED;

    const res = await handleCaptureStep({ guideId: 'guide-1', action: 'click', elementMeta: meta });

    expect(res).toEqual({ ignored: true });
    expect(send).not.toHaveBeenCalled();
    expect(captureVisibleTab).not.toHaveBeenCalled();
  });

  it('ignores an input step update', async () => {
    state = CaptureState.PAUSED;

    await handleUpdateInputStep('step-1', 'Type secret');

    expect(updateStepDescription).not.toHaveBeenCalled();
  });

  it('still finalizes an input step, so the typed text is not lost', async () => {
    captureVisibleTab.mockRejectedValue(new Error('no tab in this harness'));
    state = CaptureState.PAUSED;

    await handleFinalizeInputStep('step-1', meta, undefined, true);

    expect(captureVisibleTab).toHaveBeenCalled();
    expect(updateStepCapture).toHaveBeenCalledWith('step-1', meta, undefined, undefined);
  });

  it('turns a field that was clicked but never typed into a click step', async () => {
    captureVisibleTab.mockRejectedValue(new Error('no tab in this harness'));
    state = CaptureState.RECORDING;

    await handleFinalizeInputStep('step-1', meta, undefined, false);

    expect(updateStepCapture).toHaveBeenCalledWith('step-1', meta, undefined, 'click');
  });

  it('refuses a finalize once the recording has ended', async () => {
    state = CaptureState.IDLE;

    await handleFinalizeInputStep('step-1', meta, undefined, true);

    expect(captureVisibleTab).not.toHaveBeenCalled();
    expect(updateStepCapture).not.toHaveBeenCalled();
  });

  it('still writes an input step update while RECORDING', async () => {
    await handleUpdateInputStep('step-1', 'Type hello');

    expect(updateStepDescription).toHaveBeenCalledWith('step-1', 'Type hello');
  });
});
