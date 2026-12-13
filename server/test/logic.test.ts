import { describe, expect, it } from 'vitest';
import { analyzeProgress, linearTrend } from '../src/logic/progress.js';
import { suggestGroups } from '../src/logic/grouping.js';
import { scoreScreener, scoreItem } from '../src/logic/mathScoring.js';
import { MATH_ITEMS, MATH_SKILLS, itemsForBand } from '../src/data/mathItems.js';
import { readerProfile } from '../src/logic/readingProfile.js';
import { mathRisk, readingRisk } from '../src/logic/scoring.js';
import { analyzeText, countSyllables, wordParts } from '../src/logic/textSupport.js';
import { scoreReadingAttempt } from '../src/logic/readingScoring.js';
import { PASSAGES } from '../src/data/passages.js';

describe('progress monitoring decision rule', () => {
  const pts = (scores: number[]) => scores.map((score, week) => ({ week, date: '', score }));

  it('fits a straight line', () => {
    const t = linearTrend(pts([10, 12, 14, 16]))!;
    expect(t.slope).toBeCloseTo(2);
    expect(t.intercept).toBeCloseTo(10);
  });

  it('waits for six data points before deciding', () => {
    const a = analyzeProgress({ measure: '', baseline: 10, goal: 28, goalWeeks: 18, points: pts([10, 10, 10, 10, 10]) });
    expect(a.status).toBe('not_enough_data');
  });

  it('flags a flat trend below the goal line', () => {
    const a = analyzeProgress({ measure: '', baseline: 10, goal: 28, goalWeeks: 18, points: pts([10, 10, 11, 10, 11, 11, 11, 12]) });
    expect(a.status).toBe('not_responding');
    expect(a.goalSlope).toBeCloseTo(1);
  });

  it('does not flag a student growing faster than the goal', () => {
    const a = analyzeProgress({ measure: '', baseline: 10, goal: 28, goalWeeks: 18, points: pts([10, 11, 13, 14, 15, 17, 18, 19]) });
    expect(a.status).toBe('on_track');
  });
});

describe('suggested groups', () => {
  const names = { a: 'A', b: 'B', c: 'C' };
  it('groups students by their biggest need and respects max size', () => {
    const cands = Array.from({ length: 7 }, (_, i) => ({ id: `s${i}`, scores: { a: 10 + i, b: 80, c: 90 } }));
    const groups = suggestGroups(cands, names, 5);
    expect(groups).toHaveLength(2);
    expect(groups.every((g) => g.studentIds.length <= 5)).toBe(true);
    expect(groups.flatMap((g) => g.studentIds).sort()).toEqual(cands.map((c) => c.id).sort());
  });

  it('folds a one-student group into a larger group for the next need', () => {
    const cands = [
      { id: 's1', scores: { a: 10, b: 50 } },
      { id: 's2', scores: { a: 12, b: 50 } },
      { id: 's3', scores: { a: 15, b: 50 } },
      { id: 's4', scores: { b: 10, a: 20 } },
    ];
    const groups = suggestGroups(cands, names, 5);
    expect(groups).toHaveLength(1);
    expect(groups[0].focusId).toBe('a');
    expect(groups[0].studentIds).toHaveLength(4);
  });
});

describe('math screener scoring', () => {
  it('names the misconception behind a wrong answer', () => {
    const item = MATH_ITEMS.find((i) => i.id === 'g56-ops-1')!;
    const s = scoreItem(item, { itemId: item.id, choice: 0 });
    expect(s.correct).toBe(false);
    expect(s.misconception).toMatch(/straight across/);
  });

  it('scores number line taps within tolerance', () => {
    const item = MATH_ITEMS.find((i) => i.id === 'g56-nl-1')!;
    expect(scoreItem(item, { itemId: item.id, value: 0.72 }).correct).toBe(true);
    expect(scoreItem(item, { itemId: item.id, value: 0.4 }).correct).toBe(false);
  });

  it('reports risk, skill scores and misconceptions for a full form', () => {
    const items = itemsForBand('g34');
    const responses = items.map((i) => ({ itemId: i.id, choice: i.skillId === 'fractions' ? (i.answer! + 1) % i.options!.length : i.answer }));
    const r = scoreScreener(items, responses, MATH_SKILLS.g34, 'winter', '2026-12-12');
    expect(r.skills.fractions).toBe(0);
    expect(r.skills.facts).toBe(100);
    expect(r.percentCorrect).toBe(80);
    expect(r.risk).toBe('on_track');
    expect(r.misconceptions.length).toBeGreaterThan(0);
  });

  it('uses prototype cut scores', () => {
    expect(mathRisk(90)).toBe('on_track');
    expect(mathRisk(60)).toBe('some_risk');
    expect(mathRisk(30)).toBe('high_risk');
  });
});

describe('reading', () => {
  it('sorts readers into profiles in instructional order', () => {
    expect(readerProfile({ decoding: 60, fluencyWcpm: 80, vocabulary: 40, comprehension: 30 })).toBe('decoding');
    expect(readerProfile({ decoding: 90, fluencyWcpm: 90, vocabulary: 40, comprehension: 30 })).toBe('fluency');
    expect(readerProfile({ decoding: 90, fluencyWcpm: 140, vocabulary: 40, comprehension: 30 })).toBe('vocabulary');
    expect(readerProfile({ decoding: 90, fluencyWcpm: 140, vocabulary: 80, comprehension: 30 })).toBe('comprehension');
    expect(readerProfile({ decoding: 90, fluencyWcpm: 140, vocabulary: 80, comprehension: 80 })).toBe('on_track');
  });

  it('ignores reading speed when read-aloud was used', () => {
    expect(readingRisk(80, 60)).toBe('some_risk');
    expect(readingRisk(80, null)).toBe('on_track');
  });

  it('scores a passage attempt and reports growth to the student', () => {
    const p = PASSAGES[0];
    const answers = p.questions.map((q) => ({ questionId: q.id, choice: q.type === 'inference' ? (q.answer + 1) % 4 : q.answer }));
    const prev = scoreReadingAttempt(p, { studentId: 's', passageId: p.id, readingSeconds: 180, readAloudUsed: false, wordsLookedUp: [], answers }, 'd');
    const r = scoreReadingAttempt(p, { studentId: 's', passageId: p.id, readingSeconds: 120, readAloudUsed: false, wordsLookedUp: ['arc'], answers }, 'd', [prev]);
    expect(r.byType.inference.correct).toBe(0);
    expect(r.byType.literal.correct).toBe(r.byType.literal.total);
    expect(r.teacherNote).toMatch(/comprehension strategy/);
    expect(r.studentMessage).toMatch(/more words per minute than last time/);
    const aloud = scoreReadingAttempt(p, { studentId: 's', passageId: p.id, readingSeconds: 120, readAloudUsed: true, wordsLookedUp: [], answers }, 'd');
    expect(aloud.wpm).toBeNull();
  });
});

describe('text support tool', () => {
  it('counts syllables and splits word parts', () => {
    expect(countSyllables('photosynthesis')).toBeGreaterThanOrEqual(4);
    expect(countSyllables('cat')).toBe(1);
    expect(wordParts('transportation')).toMatch(/trans-/);
  });

  it('builds vocabulary, a summary and cloze questions', () => {
    const text = PASSAGES[1].paragraphs.join(' ');
    const r = analyzeText(text, () => 0.3);
    expect(r.wordCount).toBeGreaterThan(200);
    expect(r.gradeLevel).toBeGreaterThan(4);
    expect(r.vocabulary.length).toBeGreaterThan(3);
    expect(r.shortSummary.length).toBeGreaterThan(20);
    for (const q of r.questions) {
      expect(q.prompt).toContain('_____');
      expect(q.options).toContain(q.answer);
    }
  });
});
