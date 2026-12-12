import { useState } from 'react';
import type { ProgressAnalysis, ProgressSeries } from '../../../shared/types';
import { fmtDate } from '../api';

// Weekly progress monitoring graph: scores, trend line and goal line on one axis.
export function ProgressChart({ series, analysis }: { series: ProgressSeries; analysis: ProgressAnalysis | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560;
  const H = 240;
  const m = { l: 40, r: 70, t: 16, b: 32 };
  const pts = series.points;
  const maxWeek = Math.max(series.goalWeeks, pts[pts.length - 1]?.week ?? 0);
  const ys = [...pts.map((p) => p.score), series.goal, series.baseline];
  const yMin = Math.max(0, Math.floor((Math.min(...ys) - 3) / 5) * 5);
  const yMax = Math.ceil((Math.max(...ys) + 3) / 5) * 5;
  const x = (w: number) => m.l + (w / maxWeek) * (W - m.l - m.r);
  const y = (v: number) => H - m.b - ((v - yMin) / (yMax - yMin)) * (H - m.t - m.b);
  const ticks = Array.from({ length: 5 }, (_, i) => Math.round(yMin + ((yMax - yMin) * i) / 4));
  const firstWeek = pts[0]?.week ?? 0;
  const lastWeek = pts[pts.length - 1]?.week ?? 0;
  const hasTrend = analysis?.trendSlope != null && analysis?.trendIntercept != null && pts.length >= 2;
  const trendY = (w: number) => analysis!.trendIntercept! + analysis!.trendSlope! * w;
  const hp = hover !== null ? pts[hover] : null;

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${series.measure}. Baseline ${series.baseline}, goal ${series.goal} by week ${series.goalWeeks}. ${pts.length} weekly scores, latest ${pts[pts.length - 1]?.score}.`}
        onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className="grid" />
            <text x={m.l - 8} y={y(t) + 4} className="axis" textAnchor="end">{t}</text>
          </g>
        ))}
        {[0, 6, 12, 18].filter((w) => w <= maxWeek).map((w) => (
          <text key={w} x={x(w)} y={H - 10} className="axis" textAnchor="middle">Wk {w}</text>
        ))}
        {/* Goal line */}
        <line x1={x(0)} y1={y(series.baseline)} x2={x(series.goalWeeks)} y2={y(series.goal)} className="goal-line" />
        <text x={x(series.goalWeeks) + 6} y={y(series.goal) + 4} className="direct-label">Goal {series.goal}</text>
        {/* Trend line */}
        {hasTrend && (
          <>
            <line x1={x(firstWeek)} y1={y(trendY(firstWeek))} x2={x(lastWeek)} y2={y(trendY(lastWeek))} className="trend-line" />
            <text x={x(lastWeek) + 6} y={y(trendY(lastWeek)) + 4} className="direct-label">Trend</text>
          </>
        )}
        {/* Scores */}
        <polyline points={pts.map((p) => `${x(p.week)},${y(p.score)}`).join(' ')} className="score-line" />
        {pts.map((p, i) => (
          <circle key={p.week} cx={x(p.week)} cy={y(p.score)} r={hover === i ? 6 : 4} className="score-dot" />
        ))}
        {hp && <line x1={x(hp.week)} x2={x(hp.week)} y1={m.t} y2={H - m.b} className="crosshair" />}
        {/* Hit targets wider than the marks */}
        {pts.map((p, i) => (
          <rect key={`hit-${p.week}`} x={x(p.week) - 12} y={m.t} width={24} height={H - m.t - m.b} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {hp && (
        <div className="chart-tooltip" style={{ left: `${(x(hp.week) / W) * 100}%` }}>
          <strong>Week {hp.week}</strong> · {fmtDate(hp.date)}
          <br />Score {hp.score} · Goal line {Math.round(series.baseline + (analysis?.goalSlope ?? 0) * hp.week)}
        </div>
      )}
      <figcaption className="legend">
        <span className="legend-item"><span className="legend-line score" aria-hidden /> Weekly score</span>
        <span className="legend-item"><span className="legend-line trend" aria-hidden /> Trend</span>
        <span className="legend-item"><span className="legend-line goal" aria-hidden /> Goal line</span>
        <span className="muted small">{series.measure}</span>
      </figcaption>
    </figure>
  );
}

export function Sparkline({ points, goalSlope, width = 120, height = 32 }: { points: number[]; goalSlope: number; width?: number; height?: number }) {
  if (points.length < 2) return null;
  const goal = points.map((_, i) => points[0] + goalSlope * i);
  const all = [...points, ...goal];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const x = (i: number) => 2 + (i / (points.length - 1)) * (width - 4);
  const y = (v: number) => height - 3 - ((v - min) / (max - min || 1)) * (height - 6);
  return (
    <svg width={width} height={height} className="sparkline" role="img" aria-label={`Scores from ${points[0]} to ${points[points.length - 1]}; goal line rises to ${Math.round(goal[goal.length - 1])}`}>
      <line x1={x(0)} y1={y(goal[0])} x2={x(points.length - 1)} y2={y(goal[goal.length - 1])} className="goal-line" />
      <polyline points={points.map((v, i) => `${x(i)},${y(v)}`).join(' ')} className="score-line" />
      <circle cx={x(points.length - 1)} cy={y(points[points.length - 1])} r={3} className="score-dot" />
    </svg>
  );
}
