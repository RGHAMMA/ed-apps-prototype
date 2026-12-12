import type { Risk } from '../../../shared/types.js';

// Prototype cut scores. A real screener sets these from national norms and
// classification-accuracy studies; these numbers only drive the demo.
export const MATH_CUTS = { onTrack: 75, someRisk: 50 };

export function mathRisk(percentCorrect: number): Risk {
  if (percentCorrect >= MATH_CUTS.onTrack) return 'on_track';
  if (percentCorrect >= MATH_CUTS.someRisk) return 'some_risk';
  return 'high_risk';
}

// Reading screener: comprehension and silent reading efficiency together.
export const READING_CUTS = { comprehensionOnTrack: 70, comprehensionHigh: 50, efficiencyLow: 120 };

// When read-aloud was used, efficiency is not a valid measure, so only comprehension counts.
export function readingRisk(comprehension: number, efficiencyWpm: number | null): Risk {
  if (comprehension < READING_CUTS.comprehensionHigh) return 'high_risk';
  if (comprehension < READING_CUTS.comprehensionOnTrack) return 'some_risk';
  if (efficiencyWpm !== null && efficiencyWpm < READING_CUTS.efficiencyLow) return 'some_risk';
  return 'on_track';
}

export const RISK_LABEL: Record<Risk, string> = { on_track: 'On track', some_risk: 'Some risk', high_risk: 'High risk' };
