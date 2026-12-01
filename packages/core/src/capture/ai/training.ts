/**
 * "Teaching" the AI: nothing is trained. Notes the author writes and captions they correct are kept in
 * this browser and sent along with the prompt that writes a step description.
 */
import { localStorage } from '@/core/env';
import { pageKey } from './page-key';

export const MAX_CORRECTIONS = 200;
export const CORRECTIONS_PER_PROMPT = 5;
const MAX_NOTE_LENGTH = 1000;
const MAX_CORRECTION_LENGTH = 300;

export interface AiNote {
  id: string;
  /** Part of a page address. Empty means every page. */
  match: string;
  text: string;
}

export interface AiCorrection {
  stepId: string;
  page: string;
  aiText: string;
  userText: string;
}

function hasStrings(value: unknown, keys: readonly string[]): boolean {
  if (typeof value !== 'object' || value === null) return false;
  return keys.every((key) => typeof (value as Record<string, unknown>)[key] === 'string');
}

export function parseNotes(value: unknown): AiNote[] {
  return Array.isArray(value) ? value.filter((v): v is AiNote => hasStrings(v, ['id', 'match', 'text'])) : [];
}

export function parseCorrections(value: unknown): AiCorrection[] {
  return Array.isArray(value)
    ? value.filter((v): v is AiCorrection => hasStrings(v, ['stepId', 'page', 'aiText', 'userText']))
    : [];
}

export async function loadCorrections(): Promise<AiCorrection[]> {
  return parseCorrections((await localStorage.get(['aiCorrections'])).aiCorrections);
}

export async function forgetCorrections(): Promise<void> {
  await localStorage.set({ aiCorrections: [] });
}

/** Keeps one correction per step, so later edits replace earlier ones and undoing an edit removes it. */
export async function rememberCorrection(edit: {
  stepId: string;
  url: string;
  aiText: string;
  userText: string;
}): Promise<void> {
  const kept = (await loadCorrections()).filter((c) => c.stepId !== edit.stepId);
  const aiText = edit.aiText.trim();
  const userText = edit.userText.trim();
  if (userText && userText !== aiText) {
    kept.push({
      stepId: edit.stepId,
      page: pageKey(edit.url),
      aiText: aiText.slice(0, MAX_CORRECTION_LENGTH),
      userText: userText.slice(0, MAX_CORRECTION_LENGTH),
    });
  }
  await localStorage.set({ aiCorrections: kept.slice(-MAX_CORRECTIONS) });
}

function noteApplies(note: AiNote, page: string): boolean {
  const match = note.match
    .trim()
    .replace(/^[a-z]+:\/\//i, '')
    .split('?')[0]!
    .toLowerCase();
  return page.toLowerCase().includes(match);
}

/** Newest first: corrections from this screen, then from elsewhere on the same site. */
function pickCorrections(all: readonly AiCorrection[], page: string): AiCorrection[] {
  const host = page.split('/')[0];
  const newest = [...all].reverse();
  const samePage = newest.filter((c) => c.page === page);
  const sameSite = newest.filter((c) => c.page !== page && c.page.split('/')[0] === host);
  return [...samePage, ...sameSite].slice(0, CORRECTIONS_PER_PROMPT);
}

export function buildGuidance(page: string, notes: readonly AiNote[], corrections: readonly AiCorrection[]): string {
  const applying = notes.filter((note) => note.text.trim() && noteApplies(note, page));
  const examples = pickCorrections(corrections, page);
  if (applying.length === 0 && examples.length === 0) return '';

  const parts: string[] = [];
  if (applying.length > 0) {
    const lines = applying.map((note) => `- ${note.text.trim().slice(0, MAX_NOTE_LENGTH)}`);
    parts.push(`Notes from the guide author about this page (terminology, roles, style):\n${lines.join('\n')}`);
  }
  if (examples.length > 0) {
    const lines = examples.map(
      (e) => `- Draft: ${JSON.stringify(e.aiText)}\n  Rewritten: ${JSON.stringify(e.userText)}`,
    );
    parts.push(
      `The author rewrote these earlier captions. Write in the style of the rewritten versions, but do not copy their labels or values:\n${lines.join('\n')}`,
    );
  }
  parts.push(
    'Follow the author for wording, but still mention only controls and values that appear in the details. Write only the description.',
  );
  return `\n\n${parts.join('\n\n')}`;
}

export async function loadGuidance(page: string): Promise<string> {
  const stored = await localStorage.get(['aiNotes', 'aiCorrections']);
  return buildGuidance(page, parseNotes(stored.aiNotes), parseCorrections(stored.aiCorrections));
}
