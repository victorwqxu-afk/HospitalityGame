import { MAX_DAYS } from '../engine/constants';
import { getTotalRooms } from '../engine/expansions';
import type { GameState } from '../engine/types';

interface MastheadProps {
  state: GameState;
  muted: boolean;
  onToggleMute: () => void;
  onOpenTrend: () => void;
  onOpenGuide: () => void;
}

export function Masthead({
  state,
  muted,
  onToggleMute,
  onOpenTrend,
  onOpenGuide,
}: MastheadProps) {
  const schedule = state.schedule[state.day - 1];
  const cashClass = state.cash < 5000 ? 'coral' : state.cash >= 35000 ? 'lime' : '';
  const totalRooms = getTotalRooms(state);

  return (
    <header className="hud-masthead">
      <div className="hud-top-row">
        <div className="hud-day-group">
          <span className="hud-day-badge">
            D{String(state.day).padStart(2, '0')}/{MAX_DAYS}
          </span>
          <span className="hud-weekday">{schedule.weekdayLabel}</span>
          {state.bridgeLoan && (
            <span
              className="pill amber"
              title={`第 ${state.bridgeLoan.dueDay} 天夜审自动扣回`}
            >
              借¥{state.bridgeLoan.repayAmount}·D{state.bridgeLoan.dueDay}还
            </span>
          )}
        </div>

        <div className="hud-right-tools">
          <span
            className="pill cyan"
            title={`总客房 ${totalRooms} 间${state.branchCount > 0 ? `，已开 ${state.branchCount} 家分店` : ''}`}
          >
            {totalRooms}间{state.branchCount > 0 ? `·${state.branchCount}分店` : ''}
          </span>
          <button
            id="open-trend-btn"
            type="button"
            className="icon-btn"
            aria-label="经营战报与里程碑"
            title="经营战报与里程碑"
            onClick={onOpenTrend}
          >
            📊
          </button>
          <button
            id="open-guide-btn"
            type="button"
            className="icon-btn"
            aria-label="玩法速览指南"
            title="玩法速览指南"
            onClick={onOpenGuide}
          >
            ?
          </button>
          <button
            id="toggle-sfx-btn"
            type="button"
            className="icon-btn"
            aria-label={muted ? '开启音效' : '静音'}
            title={muted ? '开启音效' : '静音'}
            onClick={onToggleMute}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </div>

      <div className="hud-metrics">
        <div className="hud-metric">
          <span className="hud-label">账面现金</span>
          <span className={`hud-val tabular ${cashClass}`}>
            ¥{state.cash.toLocaleString()}
          </span>
        </div>
        <div className="hud-metric">
          <span className="hud-label">门店口碑</span>
          <span className="hud-val tabular">{state.rating.toFixed(2)}★</span>
        </div>
        <div className="hud-metric">
          <span className="hud-label">回头客</span>
          <span className="hud-val tabular lime">{state.memberPool.toFixed(1)}人</span>
        </div>
      </div>

      <div className="ribbon-wrap" aria-label="30天进度条">
        <div className="ribbon-track">
          {Array.from({ length: MAX_DAYS }, (_, idx) => {
            const d = idx + 1;
            const isMs = d === 10 || d === 15 || d === 25;
            const cls = d < state.day ? 'past' : d === state.day ? 'current' : '';
            return (
              <div
                key={d}
                className={`ribbon-node ${cls} ${isMs ? 'milestone' : ''}`}
                title={`第 ${d} 天`}
              />
            );
          })}
        </div>
        <div className="ribbon-milestones">
          <span
            className={`ribbon-ms ${
              state.day === 10 ? 'active' : state.day > 10 ? 'done' : ''
            }`}
          >
            D10 质检
          </span>
          <span
            className={`ribbon-ms ${
              state.day === 15 ? 'active' : state.day > 15 ? 'done' : ''
            }`}
          >
            D15 房租-¥8k
          </span>
          <span
            className={`ribbon-ms ${
              state.day >= 25 && state.day <= 28
                ? 'active'
                : state.day > 28
                  ? 'done'
                  : ''
            }`}
          >
            D25~28 音乐节
          </span>
        </div>
      </div>
    </header>
  );
}
