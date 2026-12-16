import type { LevelCounts } from '../../../shared/connect';
import type { Risk } from '../../../shared/types';
import { RISK_LABEL } from '../components/RiskBadge';

const ORDER: Risk[] = ['high_risk', 'some_risk', 'on_track'];

export function LevelBar({ counts }: { counts: LevelCounts }) {
  const total = counts.high_risk + counts.some_risk + counts.on_track || 1;
  const label = ORDER.map((r) => `${counts[r]} ${RISK_LABEL[r].toLowerCase()}`).join(', ');
  return (
    <div className="riskbar level-bar" role="img" aria-label={label} title={label}>
      {ORDER.filter((r) => counts[r] > 0).map((r) => (
        <div key={r} className={`riskbar-seg seg-${r}`} style={{ flexGrow: counts[r] / total }}>
          {counts[r] / total > 0.12 && <span>{Math.round((100 * counts[r]) / total)}%</span>}
        </div>
      ))}
    </div>
  );
}

export function LevelLegend() {
  return (
    <div className="legend">
      {ORDER.map((r) => (
        <span key={r} className="legend-item">
          <span className={`legend-swatch seg-${r}`} aria-hidden /> {RISK_LABEL[r]}
        </span>
      ))}
    </div>
  );
}
