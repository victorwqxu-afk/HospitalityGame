import type { DailyAuditResult } from '../engine/types';
import { useMetaStore } from '../store/useMetaStore';

interface SparklineChartProps {
  history: DailyAuditResult[];
}

export function SparklineChart({ history }: SparklineChartProps) {
  const lang = useMetaStore((s) => s.language);
  const recent = history.slice(-14);
  if (recent.length < 2) {
    return null;
  }

  const width = 320;
  const height = 74;
  const padX = 8;
  const padY = 10;

  const cashValues = recent.map((h) => h.endingCash);
  const minCash = Math.min(...cashValues, 0);
  const maxCash = Math.max(...cashValues, 25000);
  const cashRange = Math.max(1, maxCash - minCash);

  const revValues = recent.map((h) => h.revPAR);
  const minRev = 0;
  const maxRev = Math.max(...revValues, 350);
  const revRange = Math.max(1, maxRev - minRev);

  const toPoints = (vals: number[], minV: number, range: number) =>
    vals
      .map((val, idx) => {
        const x = padX + (idx / Math.max(1, vals.length - 1)) * (width - padX * 2);
        const y = height - padY - ((val - minV) / range) * (height - padY * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const cashPoints = toPoints(cashValues, minCash, cashRange);
  const revPoints = toPoints(revValues, minRev, revRange);
  const zeroY = height - padY - ((0 - minCash) / cashRange) * (height - padY * 2);

  return (
    <div className="glass-card" style={{ padding: '8px 10px' }}>
      <div className="card-row-between" style={{ marginBottom: '4px' }}>
        <span className="kicker">
          {lang === 'en' ? `Recent ${recent.length}d Trend` : `近 ${recent.length} 日趋势`}
        </span>
        <div style={{ display: 'flex', gap: '8px', fontSize: '10px' }}>
          <span style={{ color: 'var(--lime-bright)' }}>
            ● {lang === 'en' ? 'Cash' : '现金流'}
          </span>
          <span style={{ color: '#0284c7' }}>● RevPAR</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: '64px', display: 'block', overflow: 'visible' }}
        role="img"
        aria-label="Cash and RevPAR chart"
      >
        <line
          x1={padX}
          y1={zeroY}
          x2={width - padX}
          y2={zeroY}
          stroke="#cbd5e1"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <polyline
          fill="none"
          stroke="#0284c7"
          strokeWidth="1.6"
          strokeOpacity="0.72"
          points={revPoints}
        />
        <polyline
          fill="none"
          stroke="#2563eb"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={cashPoints}
        />
      </svg>
    </div>
  );
}
