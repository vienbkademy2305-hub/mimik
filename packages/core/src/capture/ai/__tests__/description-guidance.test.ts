import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { getAIDescription } from '../description';

const generateText = vi.hoisted(() => vi.fn());
vi.mock('ai', () => ({ generateText }));
vi.mock('../provider', () => ({ createModel: () => ({}) }));

const PAGE = 'school.test/decisions';

const sentPrompt = (): string => generateText.mock.calls[0]![0].prompt;
const describeStep = (page?: string) =>
  getAIDescription('Target: button "Lưu"', 'openai', 'model', 'key', undefined, undefined, page);

beforeEach(async () => {
  generateText.mockReset();
  generateText.mockResolvedValue({ text: 'ok' });
  await fakeBrowser.storage.local.clear();
  await fakeBrowser.storage.local.set({
    aiNotes: [{ id: 'n', match: '/decisions', text: 'Gọi người dùng là chuyên viên' }],
    aiCorrections: [{ stepId: 's', page: PAGE, aiText: 'Draft', userText: 'Bấm "Ghi"' }],
  });
});

describe('getAIDescription with teaching', () => {
  it('asks in Vietnamese when no language was chosen', async () => {
    await describeStep();

    expect(sentPrompt()).toContain('viết kết quả bằng tiếng Việt');
  });

  it('sends the notes and corrections taught for this page, before the language instruction', async () => {
    await describeStep(PAGE);

    const prompt = sentPrompt();
    expect(prompt).toContain('Gọi người dùng là chuyên viên');
    expect(prompt).toContain('Bấm \\"Ghi\\"');
    expect(prompt.indexOf('chuyên viên')).toBeLessThan(prompt.indexOf('viết kết quả bằng tiếng Việt'));
  });

  it('sends nothing taught when the page is unknown', async () => {
    await describeStep();

    expect(sentPrompt()).not.toContain('chuyên viên');
  });
});
