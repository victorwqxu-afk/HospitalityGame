import { DAY15_RENT_AMOUNT } from '../engine/constants';
import { evaluateAchievements } from '../engine/achievements';
import { getHotelAssetValuation, getTotalRooms } from '../engine/expansions';
import type { GameState } from '../engine/types';
import { SparklineChart } from './SparklineChart';

interface TrendModalProps {
  state: GameState;
  onClose: () => void;
}

export function TrendModal({ state, onClose }: TrendModalProps) {
  const recentHistory = state.history.slice(-5).reverse();
  const assetVal = getHotelAssetValuation(state);
  const totalRooms = getTotalRooms(state);
  const achievements = evaluateAchievements(state);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  const hasComplianceUpgrade =
    state.ownedUpgrades.length >= 1 ||
    (state.renovationLevel ?? 0) >= 1 ||
    (state.restaurantLevel ?? 0) >= 1;
  const d10PassedNow = hasComplianceUpgrade && state.rating >= 3.2;

  const d15CashReady = state.cash >= DAY15_RENT_AMOUNT;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="经营战报与里程碑"
    >
      <div className="modal-card" style={{ maxHeight: '88vh', overflowY: 'auto' }}>
        <div className="laser-line-top" />
        <div className="card-row-between">
          <span className="pill lime">第 {state.day} 天经营战报</span>
          <span className="tabular" style={{ fontSize: '11.5px', fontWeight: 700, color: '#1d4ed8' }}>
            总规模 {totalRooms}间 · 资产估值 ¥{assetVal.toLocaleString()}
          </span>
        </div>

        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: 'var(--text-primary)' }}>
          营收趋势与关键里程碑
        </h3>

        {state.history.length > 0 ? (
          <SparklineChart history={state.history} />
        ) : (
          <div
            className="glass-card"
            style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)', padding: '14px 10px' }}
          >
            完成第 1 天夜审后将展示每日现金流与房均收益曲线
          </div>
        )}

        {/* 3 Milestones Tracker */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
          <div className="kicker">三大生死考核节点</div>
          <div className="forecast-row">
            <span>D10 消防质检（需1项改造+3.2★）</span>
            <span className={`pill ${state.day > 10 ? '' : d10PassedNow ? 'lime' : 'amber'}`}>
              {state.day > 10 ? '已考察' : d10PassedNow ? '已达标 ✓' : '待达标'}
            </span>
          </div>
          <div className="forecast-row">
            <span>D15 房租大限（需备 ¥{DAY15_RENT_AMOUNT.toLocaleString()}）</span>
            <span className={`pill ${state.day > 15 ? '' : d15CashReady ? 'lime' : 'amber'}`}>
              {state.day > 15
                ? '已结算'
                : d15CashReady
                  ? '现金充足 ✓'
                  : `差 ¥${Math.max(0, DAY15_RENT_AMOUNT - state.cash).toLocaleString()}`}
            </span>
          </div>
          <div className="forecast-row">
            <span>D25~28 城市音乐节黄金周</span>
            <span className="pill cyan">
              {state.day > 28
                ? '已结束'
                : state.day >= 25
                  ? '热卖进行中 🔥'
                  : `倒计时 ${25 - state.day} 天`}
            </span>
          </div>
        </div>

        {/* Recent 5 Days Table */}
        {recentHistory.length > 0 && (
          <div>
            <div className="kicker" style={{ marginBottom: '4px' }}>近 {recentHistory.length} 日战绩速览</div>
            <table className="ledger-table" aria-label="近期每日战绩">
              <tbody>
                {recentHistory.map((item) => (
                  <tr key={item.day}>
                    <td>第 {item.day} 天</td>
                    <td>入住 {Math.round(item.occ * 100)}%</td>
                    <td>{item.ratingAfter.toFixed(2)}★</td>
                    <td
                      style={{
                        color: item.operatingProfit >= 0 ? 'var(--lime-bright)' : 'var(--coral)',
                      }}
                    >
                      {item.operatingProfit >= 0 ? '+' : ''}¥{item.operatingProfit.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 8 Achievements Wall */}
        <div>
          <div className="card-row-between" style={{ marginBottom: '5px' }}>
            <span className="kicker">🏆 经营成就墙</span>
            <span className="pill lime tabular">
              {unlockedCount}/{achievements.length}
            </span>
          </div>
          <div className="ach-grid">
            {achievements.map((ach) => (
              <div key={ach.id} className={`ach-badge ${ach.unlocked ? 'unlocked' : ''}`}>
                <span style={{ fontSize: '15px', lineHeight: 1.1 }}>{ach.icon}</span>
                <div>
                  <div className="ach-title">
                    {ach.title} {ach.unlocked ? '✓' : ''}
                  </div>
                  <div className="ach-cond">{ach.conditionText}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <button
          id="close-trend-btn"
          type="button"
          className="btn-ghost"
          onClick={onClose}
        >
          返回经营
        </button>
      </div>
    </div>
  );
}
