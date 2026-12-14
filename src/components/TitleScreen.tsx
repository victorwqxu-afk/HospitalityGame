import {
  INITIAL_CASH,
  INITIAL_RATING,
  MAX_DAYS,
  TOTAL_ROOMS,
} from '../engine/constants';
import type { HallOfFameRecord } from '../engine/types';

interface TitleScreenProps {
  hasSavedRun: boolean;
  savedDay?: number;
  savedCash?: number;
  records: HallOfFameRecord[];
  isTapTap: boolean;
  onStartNew: () => void;
  onContinueRun: () => void;
  onOpenLeaderboard: () => void;
}

const PREVIEW_LIT = [1, 2, 4, 6, 7, 10, 12, 13, 16, 18, 21, 23, 27];

export function TitleScreen({
  hasSavedRun,
  savedDay,
  savedCash,
  records,
  isTapTap,
  onStartNew,
  onContinueRun,
  onOpenLeaderboard,
}: TitleScreenProps) {
  return (
    <main className="title-screen phase-enter">
      {/* Blue-and-White Hero Monogram + Live Mini Facade */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', textAlign: 'center' }}>
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '14px',
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            boxShadow: '0 8px 24px rgba(37, 99, 235, 0.12), inset 0 1px 0 #ffffff',
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, 16px)',
              gap: '4px',
            }}
            aria-hidden="true"
          >
            {Array.from({ length: 15 }, (_, idx) => {
              const isLit = PREVIEW_LIT.includes(idx);
              const isBlue = idx % 3 === 0;
              return (
                <div
                  key={idx}
                  style={{
                    height: '10px',
                    borderRadius: '2px',
                    background: isLit
                      ? isBlue
                        ? '#2563eb'
                        : '#f59e0b'
                      : '#dbe7f6',
                    boxShadow: isLit
                      ? isBlue
                        ? '0 2px 6px rgba(37, 99, 235, 0.45)'
                        : '0 2px 6px rgba(217, 119, 6, 0.4)'
                      : 'none',
                  }}
                />
              );
            })}
          </div>
        </div>

        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 900, margin: 0, letterSpacing: '-0.02em', color: '#0f2442' }}>
            栖梧公馆：30天求生
          </h1>
          <p
            style={{
              margin: '3px 0 0',
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: '#2563eb',
            }}
          >
            30天精品酒店经营模拟
          </p>
          <p style={{ margin: '8px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
            定房价 · 选渠道 · 开西餐厅 · 扩房开分店，30天把小酒店做成连锁品牌
          </p>
        </div>
      </div>

      {/* 4 Compact Metric Tiles */}
      <div className="title-kpis">
        <div className="title-kpi-box">
          <div className="hud-label">房量</div>
          <div className="hud-val tabular">{TOTAL_ROOMS}间</div>
        </div>
        <div className="title-kpi-box">
          <div className="hud-label">初始现金</div>
          <div className="hud-val tabular lime">¥{INITIAL_CASH / 1000}k</div>
        </div>
        <div className="title-kpi-box">
          <div className="hud-label">初始口碑</div>
          <div className="hud-val tabular amber">{INITIAL_RATING.toFixed(1)}★</div>
        </div>
        <div className="title-kpi-box">
          <div className="hud-label">周期</div>
          <div className="hud-val tabular">{MAX_DAYS}天</div>
        </div>
      </div>

      {/* Color Legend Pill Strip */}
      <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-around', padding: '8px 10px', fontSize: '11px', color: 'var(--text-secondary)' }}>
        <span><span style={{ color: '#d97706' }}>●</span> 平台渠道 18%抽成</span>
        <span><span style={{ color: '#2563eb' }}>●</span> 回头客 免抽成</span>
        <span><span style={{ color: '#0284c7' }}>●</span> 团单 7折包房</span>
      </div>

      {/* Primary Action Stack */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {hasSavedRun && (
          <button
            id="continue-run-btn"
            type="button"
            className="btn-amber"
            onClick={onContinueRun}
          >
            继续营业（D{savedDay} · ¥{savedCash?.toLocaleString()}）
          </button>
        )}

        <button
          id="start-new-game-btn"
          type="button"
          className="btn-lime"
          onClick={onStartNew}
        >
          {hasSavedRun ? '重开新档 · 接管栖梧公馆 →' : '接管公馆 · 开始营业 →'}
        </button>

        {isTapTap && (
          <button
            id="title-leaderboard-btn"
            type="button"
            className="btn-ghost"
            onClick={onOpenLeaderboard}
          >
            查看 TapTap 排行榜
          </button>
        )}
      </div>

      {/* Compact Hall of Fame */}
      {records.length > 0 && (
        <section className="glass-card">
          <div className="card-row-between" style={{ marginBottom: '6px' }}>
            <span className="kicker">历史战绩</span>
            <span className="pill lime">最佳战绩</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {records.slice(0, 3).map((rec, idx) => (
              <div key={rec.id} className="forecast-row">
                <span style={{ color: 'var(--text-primary)' }}>
                  <strong className="tabular" style={{ color: 'var(--lime-bright)' }}>#{idx + 1}</strong> [{rec.grade}] {rec.title}
                  {rec.totalRooms ? ` · ${rec.totalRooms}间` : ''}
                  {rec.branchCount ? `·${rec.branchCount}分店` : ''}
                </span>
                <span className="tabular" style={{ fontWeight: 700, color: 'var(--lime-bright)' }}>
                  {rec.totalWealth != null ? '总资产 ' : ''}
                  ¥{(rec.totalWealth ?? rec.endingCash).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
