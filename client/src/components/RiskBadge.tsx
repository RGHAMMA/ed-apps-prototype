import type { Risk } from '../../../shared/types';

export const RISK_LABEL: Record<Risk, string> = { on_track: 'On track', some_risk: 'Some risk', high_risk: 'High risk' };
const ICON: Record<Risk, string> = { on_track: '✓', some_risk: '!', high_risk: '▲' };

// Status color always ships with an icon and a label, never color alone.
export function RiskBadge({ risk, compact = false }: { risk: Risk | null | undefined; compact?: boolean }) {
  if (!risk) return <span className="badge badge-none">Not screened</span>;
  return (
    <span className={`badge badge-${risk}`} title={RISK_LABEL[risk]}>
      <span className="badge-icon" aria-hidden>{ICON[risk]}</span>
      {compact ? <span className="sr-only">{RISK_LABEL[risk]}</span> : RISK_LABEL[risk]}
    </span>
  );
}

export function RiskChange({ from, to }: { from: Risk | null; to: Risk | null }) {
  if (!from && !to) return <RiskBadge risk={null} />;
  if (!to || from === to) return <RiskBadge risk={to ?? from} />;
  return (
    <span className="risk-change">
      <RiskBadge risk={from} compact />
      <span aria-hidden className="arrow">→</span>
      <RiskBadge risk={to} />
    </span>
  );
}
