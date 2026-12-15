import { evaluateAchievements } from '../engine/achievements';
import { getHotelAssetValuation, getTotalRooms } from '../engine/expansions';
import type { GameState } from '../engine/types';
import { pickText } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';
import { SparklineChart } from './SparklineChart';

interface TrendModalProps {
  state: GameState;
  onClose: () => void;
}

export function TrendModal({ state, onClose }: TrendModalProps) {
  const lang = useMetaStore((s) => s.language);
  const recentHistory = state.history.slice(-5).reverse();
  const assetVal = getHotelAssetValuation(state);
  const totalRooms = getTotalRooms(state);
  const achievements = evaluateAchievements(state);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const cycleDay = ((state.day - 1) % 30) + 1;
  const currentBill = Math.round(
    (state.baseBillDayAmount ?? 6000) * (state.billInflationMultiplier ?? 1),
  );
  const billReady = state.cash >= currentBill;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Reports & Milestones">
      <div className="modal-card" style={{ maxHeight: '88vh', overflowY: 'auto' }}>
        <div className="laser-line-top" />
        <div className="card-row-between">
          <span className="pill lime">
            Day {state.day} (Q{state.quarter})
          </span>
          <span className="tabular" style={{ fontSize: '11.5px', fontWeight: 700, color: '#1d4ed8' }}>
            {totalRooms}R · ¥{assetVal.toLocaleString()}
          </span>
        </div>

        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: 'var(--text-primary)' }}>
          {lang === 'en' ? 'Financial Trend & Cycle Milestones' : '营收趋势与周期考核'}
        </h3>

        {state.history.length > 0 ? (
          <SparklineChart history={state.history} />
        ) : (
          <div
            className="glass-card"
            style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)', padding: '14px 10px' }}
          >
            {lang === 'en'
              ? 'Charts appear after Day 1 Night Audit.'
              : '完成第 1 天夜审后展示每日现金与 RevPAR 走势'}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
          <div className="kicker">
            {lang === 'en' ? `Quarter ${state.quarter} Key Dates` : `第 ${state.quarter} 季度关键节点`}
          </div>
          {state.isEndless ? (
            <>
              <div className="forecast-row">
                <span>{lang === 'en' ? 'Cycle D10 Quarterly Exam' : '周期 D10 季度大考节点'}</span>
                <span className={`pill ${cycleDay > 10 ? 'lime' : cycleDay === 10 ? 'amber' : 'cyan'}`}>
                  {cycleDay > 10
                    ? lang === 'en'
                      ? 'Cleared ✓'
                      : '已考核 ✓'
                    : cycleDay === 10
                      ? lang === 'en'
                        ? 'Today 🔥'
                        : '今日大考 🔥'
                      : `D-${10 - cycleDay}`}
                </span>
              </div>
              <div className="forecast-row">
                <span>{lang === 'en' ? 'Cycle D20 Quarterly Exam' : '周期 D20 季度大考节点'}</span>
                <span className={`pill ${cycleDay > 20 ? 'lime' : cycleDay === 20 ? 'amber' : 'cyan'}`}>
                  {cycleDay > 20
                    ? lang === 'en'
                      ? 'Cleared ✓'
                      : '已考核 ✓'
                    : cycleDay === 20
                      ? lang === 'en'
                        ? 'Today 🔥'
                        : '今日大考 🔥'
                      : `D-${20 - cycleDay}`}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="forecast-row">
                <span>
                  {lang === 'en'
                    ? `Cycle D10 Bill (¥${currentBill.toLocaleString()})`
                    : `周期 D10 刚性账单 (¥${currentBill.toLocaleString()})`}
                </span>
                <span className={`pill ${cycleDay > 10 ? '' : billReady ? 'lime' : 'amber'}`}>
                  {cycleDay > 10
                    ? lang === 'en'
                      ? 'Cleared'
                      : '已过关'
                    : billReady
                      ? lang === 'en'
                        ? 'Ready ✓'
                        : '现金充足 ✓'
                      : `-${(currentBill - state.cash).toLocaleString()}`}
                </span>
              </div>
              <div className="forecast-row">
                <span>
                  {lang === 'en'
                    ? `Cycle D20 Bill (¥${currentBill.toLocaleString()})`
                    : `周期 D20 设备与税费账单`}
                </span>
                <span className={`pill ${cycleDay > 20 ? '' : billReady ? 'lime' : 'amber'}`}>
                  {cycleDay > 20
                    ? lang === 'en'
                      ? 'Cleared'
                      : '已结算'
                    : billReady
                      ? lang === 'en'
                        ? 'Ready ✓'
                        : '现金充足 ✓'
                      : lang === 'en'
                        ? 'Build Cash'
                        : '需留备款'}
                </span>
              </div>
            </>
          )}
          <div className="forecast-row">
            <span>{lang === 'en' ? 'Cycle D25–27 Mega Peak' : '周期 D25~27 超级旺季窗口'}</span>
            <span className="pill cyan">
              {cycleDay > 27
                ? lang === 'en'
                  ? 'Ended'
                  : '已结束'
                : cycleDay >= 25
                  ? lang === 'en'
                    ? 'Active 🔥'
                    : '热卖中 🔥'
                  : `D-${25 - cycleDay}`}
            </span>
          </div>
        </div>

        {recentHistory.length > 0 && (
          <div>
            <div className="kicker" style={{ marginBottom: '4px' }}>
              {lang === 'en' ? `Recent ${recentHistory.length} Days` : `近 ${recentHistory.length} 日战绩`}
            </div>
            <table className="ledger-table">
              <tbody>
                {recentHistory.map((item) => (
                  <tr key={item.day}>
                    <td>D{item.day}</td>
                    <td>{Math.round(item.occ * 100)}%</td>
                    <td>{item.ratingAfter.toFixed(2)}★</td>
                    <td style={{ color: item.operatingProfit >= 0 ? 'var(--lime-bright)' : 'var(--coral)' }}>
                      {item.operatingProfit >= 0 ? '+' : ''}¥{item.operatingProfit.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div>
          <div className="card-row-between" style={{ marginBottom: '5px' }}>
            <span className="kicker">🏆 {lang === 'en' ? 'Achievements' : '成就墙'}</span>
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
                    {pickText(ach.titleI18n, lang)} {ach.unlocked ? '✓' : ''}
                  </div>
                  <div className="ach-cond">{pickText(ach.conditionI18n, lang)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <button id="close-trend-btn" type="button" className="btn-ghost" onClick={onClose}>
          {lang === 'en' ? 'Close' : '返回经营'}
        </button>
      </div>
    </div>
  );
}
