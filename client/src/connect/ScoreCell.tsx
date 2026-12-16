import type { Score } from '../../../shared/connect';
import { RiskBadge } from '../components/RiskBadge';
import { fmtDate, ordinal } from './api';

/** One test result: level badge (icon + label, never color alone), percentile, scale score. */
export function ScoreCell({ score, wide = false }: { score: Score | undefined; wide?: boolean }) {
  if (!score) return <span className="muted small">No result</span>;
  const title = [score.vendorLevel, score.scaleScore !== null ? `Scale score ${score.scaleScore}` : null, `Tested ${fmtDate(score.testDate)}`].filter(Boolean).join(' · ');
  return (
    <span className="score-cell" title={title}>
      {score.level ? <RiskBadge risk={score.level} compact={!wide} /> : <span className="badge badge-none">No level</span>}
      <span className="score-main">{score.percentile !== null ? ordinal(score.percentile) : score.scaleScore ?? '-'}</span>
      {score.percentile !== null && score.scaleScore !== null && <span className="score-sub">{score.scaleScore}</span>}
    </span>
  );
}
