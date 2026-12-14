import type { DailyAuditResult } from '../engine/types';

interface SparklineChartProps {
  history: DailyAuditResult[];
}

export function SparklineChart({ history }: SparklineChartProps) {
  if (history.length === 0) return null;

  const width = 380;
  const height = 114;
  const padX = 14;
  const padY = 16;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const cashValues = history.map((d) => d.endingCash);
  const minCash = Math.min(0, ...cashValues);
  const maxCash = Math.max(25000, ...cashValues);
  const span = Math.max(1, maxCash - minCash);

  const maxRevpar = Math.max(350, ...history.map((d) => d.revPAR));

  const points = history.map((d, idx) => {
    const x =
      history.length === 1
        ? padX + innerW / 2
        : padX + (idx / (history.length - 1)) * innerW;
    const y = padY + innerH - ((d.endingCash - minCash) / span) * innerH;
    return { x, y, d };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const zeroY = padY + innerH - ((0 - minCash) / span) * innerH;
  const barWidth = Math.max(4, innerW / Math.max(30, history.length) - 2);

  return (
    <div style={{ width: '100%' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '10px',
          color: 'var(--text-muted)',
          marginBottom: '4px',
        }}
      >
        <span>
          <span style={{ color: '#2563eb' }}>━</span> 现金走势（峰值 ¥{maxCash.toLocaleString()}）
        </span>
        <span>
          <span style={{ color: '#d97706' }}>▊</span> 每日房均收益
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{
          width: '100%',
          height: 'auto',
          background: '#f4f8fe',
          border: '1px solid #dbe7f6',
          borderRadius: '8px',
          display: 'block',
        }}
        role="img"
        aria-label="30天现金流与单房平均收益趋势图"
      >
        {/* Zero cash reference line */}
        <line
          x1={padX}
          y1={zeroY}
          x2={width - padX}
          y2={zeroY}
          stroke="#dc2626"
          strokeOpacity="0.4"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        {/* Milestone vertical markers at Day 10, 15, 25 */}
        {[10, 15, 25].map((mDay) => {
          if (mDay > history.length && history.length < 15) return null;
          const x = padX + ((mDay - 1) / 29) * innerW;
          return (
            <line
              key={mDay}
              x1={x}
              y1={padY - 4}
              x2={x}
              y2={height - padY + 4}
              stroke="#2563eb"
              strokeOpacity="0.18"
              strokeDasharray="2 2"
              strokeWidth="1"
            />
          );
        })}
        {/* RevPAR amber bars */}
        {points.map(({ x, d }) => {
          const barH = (d.revPAR / maxRevpar) * (innerH * 0.65);
          return (
            <rect
              key={d.day}
              x={x - barWidth / 2}
              y={height - padY - barH}
              width={barWidth}
              height={barH}
              fill="#f59e0b"
              fillOpacity="0.32"
              rx="1"
            />
          );
        })}
        {/* Royal Cobalt Cash Line */}
        <path
          d={linePath}
          fill="none"
          stroke="#2563eb"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {points.length > 0 && (
          <circle
            cx={points[points.length - 1].x}
            cy={points[points.length - 1].y}
            r="3.8"
            fill={points[points.length - 1].d.endingCash >= 0 ? '#1d4ed8' : '#dc2626'}
            stroke="#ffffff"
            strokeWidth="1.6"
          />
        )}
      </svg>
    </div>
  );
}
