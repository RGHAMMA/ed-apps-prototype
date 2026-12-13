import type { MathResponse, MathScreeningResult, ScreeningWindow, SkillDef } from '../../../shared/types.js';
import type { MathItem } from '../data/mathItems.js';
import { mathRisk } from './scoring.js';

export interface ScoredItem {
  itemId: string;
  skillId: string;
  correct: boolean;
  misconception: string | null;
}

export function scoreItem(item: MathItem, r: MathResponse | undefined): ScoredItem {
  let correct = false;
  let misconception: string | null = null;
  if (item.type === 'choice') {
    correct = r?.choice !== undefined && r.choice === item.answer;
    if (!correct && r?.choice !== undefined) misconception = item.misconceptions?.[r.choice] ?? null;
  } else if (item.type === 'numberline' && item.numberline && item.target !== undefined) {
    if (r?.value !== undefined && Number.isFinite(r.value)) {
      const span = item.numberline.max - item.numberline.min;
      const err = Math.abs(r.value - item.target) / span;
      correct = err <= (item.tolerance ?? 0.1);
      if (!correct) misconception = item.numberlineMisconception ?? null;
    }
  }
  return { itemId: item.id, skillId: item.skillId, correct, misconception };
}

export function scoreScreener(
  items: MathItem[],
  responses: MathResponse[],
  skills: SkillDef[],
  window: ScreeningWindow,
  date: string,
): MathScreeningResult & { scored: ScoredItem[] } {
  const byId = new Map(responses.map((r) => [r.itemId, r]));
  const scored = items.map((item) => scoreItem(item, byId.get(item.id)));
  const correct = scored.filter((s) => s.correct).length;
  const percentCorrect = items.length ? Math.round((100 * correct) / items.length) : 0;
  const skillScores: Record<string, number> = {};
  for (const sk of skills) {
    const mine = scored.filter((s) => s.skillId === sk.id);
    if (mine.length) skillScores[sk.id] = Math.round((100 * mine.filter((s) => s.correct).length) / mine.length);
  }
  const misconceptions = [...new Set(scored.map((s) => s.misconception).filter((m): m is string => !!m))];
  return { window, date, percentCorrect, risk: mathRisk(percentCorrect), skills: skillScores, misconceptions, source: 'live', scored };
}
