import { evaluateAchievements } from '../engine/achievements';
import { buildFinalReport } from '../engine/grading';
import type { GameState } from '../engine/types';
import { SparklineChart } from './SparklineChart';

interface FinalReportProps {
  state: GameState;
  isTapTap: boolean;
  onRestart: () => void;
  onBackToTitle: () => void;
  onOpenLeaderboard: () => void;
}

export function FinalReport({
  state,
  isTapTap,
  onRestart,
  onBackToTitle,
  onOpenLeaderboard,
}: FinalReportProps) {
  const report = buildFinalReport(state);
  const achievements = evaluateAchievements(state);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const isLimeSeal = report.grade === 'S' || report.grade === 'A' || report.grade === 'B';

  return (
    <main className="dock-body phase-enter" style={{ paddingTop: '16px', paddingBottom: '26px' }}>
      <article className={`glass-card ${report.isVictory ? 'lime-edge' : 'coral-edge'}`}>
        <div className="card-row-between" style={{ marginBottom: '10px' }}>
          <span className={`pill ${report.isVictory ? 'lime' : 'coral'}`}>
            {report.isVictory ? '30 天求生达成' : '破产清算'}
          </span>
          <span className="tabular" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            总评分 {report.score.toLocaleString()}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 900, margin: 0, color: 'var(--text-primary)' }}>
              {report.title}
            </h1>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '4px 0 0', lineHeight: 1.5 }}>
              {report.subtitle}
            </p>
          </div>

          <div
            className={`grade-seal ${isLimeSeal ? 'lime' : ''}`}
            aria-label={`终局评级 ${report.grade}`}
          >
            <span className="grade-seal-letter">
              {report.grade === 'BANKRUPT' ? '破' : report.grade}
            </span>
            <span className="grade-seal-caption">
              {report.grade === 'BANKRUPT' ? '出局' : '评级'}
            </span>
          </div>
        </div>

        <div style={{ margin: '12px 0' }}>
          <SparklineChart history={state.history} />
        </div>

        <table className="ledger-table" aria-label="终局核心财务指标">
          <tbody>
            <tr>
              <td>存活天数</td>
              <td>{report.daysSurvived} / 30 天</td>
            </tr>
            <tr>
              <td>期末现金</td>
              <td style={{ color: report.endingCash >= 0 ? 'var(--lime-bright)' : 'var(--coral)' }}>
                ¥{report.endingCash.toLocaleString()}
              </td>
            </tr>
            <tr>
              <td>门店资产估值</td>
              <td style={{ color: 'var(--lime-bright)' }}>
                ¥{report.assetValuation.toLocaleString()}
              </td>
            </tr>
            <tr>
              <td>总资产（现金+门店）</td>
              <td style={{ color: report.totalWealth >= 0 ? 'var(--lime-bright)' : 'var(--coral)' }}>
                ¥{report.totalWealth.toLocaleString()}
              </td>
            </tr>
            <tr>
              <td>最终规模</td>
              <td>
                {report.totalRooms}间房
                {report.restaurantLevel > 0
                  ? ` · ${report.restaurantLevel === 2 ? '主厨餐厅' : '西餐厅'}`
                  : ''}
                {report.branchCount > 0 ? ` · ${report.branchCount}家分店` : ''}
              </td>
            </tr>
            <tr>
              <td>平均房均收益（峰值）</td>
              <td>¥{report.avgRevPAR}（¥{report.peakRevPAR}）</td>
            </tr>
            <tr>
              <td>平均入住率 / 期末口碑</td>
              <td>
                {Math.round(report.avgOcc * 100)}% · {report.endingRating.toFixed(2)}★
              </td>
            </tr>
            <tr>
              <td>回头客省下抽成</td>
              <td style={{ color: 'var(--lime-bright)' }}>
                ¥{report.totalCommissionSaved.toLocaleString()}
              </td>
            </tr>
          </tbody>
        </table>
      </article>

      <article className="glass-card">
        <div className="kicker" style={{ marginBottom: '6px' }}>
          关键经营复盘
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
          {report.insights.map((line, i) => (
            <p key={i} style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              • {line}
            </p>
          ))}
        </div>
      </article>

      <article className="glass-card">
        <div className="card-row-between" style={{ marginBottom: '6px' }}>
          <span className="kicker">🏆 经营成就徽章</span>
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
      </article>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <button
          id="final-restart-btn"
          type="button"
          className="btn-lime"
          onClick={onRestart}
        >
          再接管一局 · 冲击 S 级 →
        </button>

        {isTapTap && (
          <button
            id="final-leaderboard-btn"
            type="button"
            className="btn-amber"
            onClick={onOpenLeaderboard}
          >
            打开 TapTap 排行榜
          </button>
        )}

        <button
          id="final-back-title-btn"
          type="button"
          className="btn-ghost"
          onClick={onBackToTitle}
        >
          返回封面
        </button>
      </div>
    </main>
  );
}
