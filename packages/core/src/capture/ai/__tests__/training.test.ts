import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { pageKey } from '../page-key';
import {
  type AiCorrection,
  type AiNote,
  buildGuidance,
  CORRECTIONS_PER_PROMPT,
  forgetCorrections,
  loadCorrections,
  MAX_CORRECTIONS,
  rememberCorrection,
} from '../training';

const PAGE = 'school.test/decisions';

const note = (match: string, text: string): AiNote => ({ id: match + text, match, text });
const correction = (stepId: string, page: string, userText: string): AiCorrection => ({
  stepId,
  page,
  aiText: 'Draft',
  userText,
});
const edit = (stepId: string, userText: string) => ({
  stepId,
  url: 'https://school.test/decisions?id=7',
  aiText: 'Click "Save".',
  userText,
});

beforeEach(() => fakeBrowser.storage.local.clear());

describe('pageKey', () => {
  it('drops the query and in-page anchors but keeps hash routes', () => {
    expect(pageKey('https://school.test/a?x=1#top')).toBe('school.test/a');
    expect(pageKey('https://school.test/#/decisions?x=1')).toBe('school.test/#/decisions');
  });
});

describe('buildGuidance', () => {
  it('adds nothing when there is nothing to teach', () => {
    expect(buildGuidance(PAGE, [], [])).toBe('');
  });

  it('includes only the notes written for this page, plus the ones for every page', () => {
    const guidance = buildGuidance(
      PAGE,
      [note('Decisions', 'for decisions'), note('rewards', 'for rewards'), note('', 'for all')],
      [],
    );

    expect(guidance).toContain('for decisions');
    expect(guidance).toContain('for all');
    expect(guidance).not.toContain('for rewards');
  });

  it('accepts a full address pasted as the match', () => {
    expect(buildGuidance(PAGE, [note('https://school.test/decisions?tab=1', 'pasted')], [])).toContain('pasted');
  });

  it('prefers corrections from this page, newest first, and ignores other sites', () => {
    const others = Array.from({ length: CORRECTIONS_PER_PROMPT }, (_, i) =>
      correction(`o${i}`, 'school.test/rewards', `elsewhere ${i}`),
    );
    const guidance = buildGuidance(
      PAGE,
      [],
      [
        correction('a', PAGE, 'older here'),
        correction('b', PAGE, 'newer here'),
        ...others,
        correction('x', 'other.test/', 'foreign'),
      ],
    );

    expect(guidance.indexOf('newer here')).toBeLessThan(guidance.indexOf('older here'));
    expect(guidance).toContain(`elsewhere ${CORRECTIONS_PER_PROMPT - 1}`);
    expect(guidance).not.toContain('elsewhere 0');
    expect(guidance).not.toContain('foreign');
  });
});

describe('rememberCorrection', () => {
  it('keeps only the latest correction of a step', async () => {
    await rememberCorrection(edit('s1', 'first try'));
    await rememberCorrection(edit('s1', 'second try'));

    expect(await loadCorrections()).toEqual([
      { stepId: 's1', page: PAGE, aiText: 'Click "Save".', userText: 'second try' },
    ]);
  });

  it('forgets a step whose text was put back or emptied', async () => {
    await rememberCorrection(edit('s1', 'changed'));
    await rememberCorrection(edit('s1', 'Click "Save".'));
    await rememberCorrection(edit('s2', '   '));

    expect(await loadCorrections()).toEqual([]);
  });

  it('drops the oldest once full, and can be cleared', async () => {
    for (let i = 0; i <= MAX_CORRECTIONS; i++) await rememberCorrection(edit(`s${i}`, `text ${i}`));
    const stored = await loadCorrections();
    expect(stored).toHaveLength(MAX_CORRECTIONS);
    expect(stored[0]!.stepId).toBe('s1');

    await forgetCorrections();
    expect(await loadCorrections()).toEqual([]);
  });
});
