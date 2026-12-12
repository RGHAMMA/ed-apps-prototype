import { useState } from 'react';
import type { Risk } from '../../../shared/types';
import { RISK_LABEL } from './RiskBadge';

const ORDER: Risk[] = ['high_risk', 'some_risk', 'on_track'];

function Bar({ label, counts }: { label: string; counts: Record<Risk, number> }) {
  const total = ORDER.reduce((t, r) => t + counts[r], 0) || 1;
  const [hover, setHover] = useState<Risk | null>(null);
  return (
    <div className="riskbar-row">
      <div className="riskbar-label">{label}</div>
      <div className="riskbar" role="img" aria-label={`${label}: ${ORDER.map((r) => `${counts[r]} ${RISK_LABEL[r].toLowerCase()}`).join(', ')}`}>
        {ORDER.filter((r) => counts[r] > 0).map((r) => (
          <div
            key={r}
            className={`riskbar-seg seg-${r}`}
            style={{ flexGrow: counts[r] / total }}
            onMouseEnter={() => setHover(r)}
            onMouseLeave={() => setHover(null)}
          >
            {counts[r] / total > 0.08 && <span>{counts[r]}</span>}
            {hover === r && (
              <div className="tooltip">
                {RISK_LABEL[r]}: {counts[r]} students ({Math.round((100 * counts[r]) / total)}%)
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function RiskBars({ fall, current, currentLabel }: { fall: Record<Risk, number>; current: Record<Risk, number>; currentLabel: string }) {
  return (
    <div className="riskbars">
      <Bar label="Fall" counts={fall} />
      <Bar label={currentLabel} counts={current} />
      <div className="legend">
        {ORDER.map((r) => (
          <span key={r} className="legend-item">
            <span className={`legend-swatch seg-${r}`} aria-hidden /> {RISK_LABEL[r]}
          </span>
        ))}
      </div>
    </div>
  );
}
