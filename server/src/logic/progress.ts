import type { ProgressAnalysis, ProgressSeries } from '../../../shared/types.js';

export const MIN_POINTS_FOR_DECISION = 6;

// Ordinary least squares fit of score against week.
export function linearTrend(points: { week: number; score: number }[]): { slope: number; intercept: number } | null {
  if (points.length < 2) return null;
  const n = points.length;
  const mx = points.reduce((s, p) => s + p.week, 0) / n;
  const my = points.reduce((s, p) => s + p.score, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.week - mx) * (p.score - my);
    den += (p.week - mx) ** 2;
  }
  if (den === 0) return null;
  const slope = num / den;
  return { slope, intercept: my - slope * mx };
}

// Default decision rule from the design doc: after at least six weekly data points,
// if the trend line is below the goal line, flag the student for the next data meeting.
export function analyzeProgress(series: ProgressSeries, minPoints = MIN_POINTS_FOR_DECISION): ProgressAnalysis {
  const goalSlope = (series.goal - series.baseline) / series.goalWeeks;
  const trend = linearTrend(series.points);
  const dataPoints = series.points.length;
  if (!trend || dataPoints < minPoints) {
    return { goalSlope, trendSlope: trend?.slope ?? null, trendIntercept: trend?.intercept ?? null, dataPoints, status: 'not_enough_data' };
  }
  const lastWeek = series.points[series.points.length - 1].week;
  const trendAtLast = trend.intercept + trend.slope * lastWeek;
  const goalAtLast = series.baseline + goalSlope * lastWeek;
  const below = trend.slope < goalSlope && trendAtLast < goalAtLast;
  return { goalSlope, trendSlope: trend.slope, trendIntercept: trend.intercept, dataPoints, status: below ? 'not_responding' : 'on_track' };
}
