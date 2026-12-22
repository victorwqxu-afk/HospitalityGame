import { ENDLESS_TITLES } from '../data/endlessTitles';
import { PERSONAS } from '../data/personas';
import { SCENARIOS } from '../data/scenarios';
import { evaluateAchievements } from '../engine/achievements';
import { buildFinalReport } from '../engine/grading';
import type { GameState } from '../engine/types';
import { pickText, UI_TEXT } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';
import { SparklineChart } from './SparklineChart';

interface FinalReportProps {
  state: GameState;
  showLeaderboard: boolean;
  showAchievements: boolean;
  onEnterEndless: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
  onOpenLeaderboard: () => void;
  onOpenAchievements: () => void;
}

export function FinalReport({
  state,
  showLeaderboard,
  showAchievements,
  onEnterEndless,
  onRestart,
  onBackToTitle,
  onOpenLeaderboard,
  onOpenAchievements,
}: FinalReportProps) {
  const lang = useMetaStore((s) => s.language);
  const endlessRec = useMetaStore((s) => s.endlessRecords[state.scenarioId]);
  const scenario = SCENARIOS[state.scenarioId];
  const persona = PERSONAS[state.personaId];
  const report = buildFinalReport(state);
  const achievements = evaluateAchievements(state);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const isLimeSeal = report.grade === 'S' || report.grade === 'A' || report.grade === 'B';

  const statusBadge = report.boardFireReason
    ? pickText(UI_TEXT.boardFiredBadge, lang)
    : !report.isVictory
      ? pickText(UI_TEXT.bankruptBadge, lang)
      : report.isEndless
        ? pickText(UI_TEXT.endlessReportBadge, lang)
        : pickText(UI_TEXT.victoryBadge, lang);

  return (
    <main className="dock-body phase-enter final-report-shell">
      <article className={`glass-card ${report.isVictory ? 'lime-edge' : 'coral-edge'}`}>
        <div className="card-row-between" style={{ marginBottom: '8px' }}>
          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span className={`pill ${report.isVictory ? 'lime' : 'coral'}`}>{statusBadge}</span>
            <span className="pill cyan">
              🏨 {state.hotelName || '栖梧公馆'} · {pickText(scenario.name, lang)} · {persona.icon} {pickText(persona.name, lang)}
            </span>
          </div>
          <span className="tabular" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            Score {report.score.toLocaleString()}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 900, margin: 0, color: 'var(--text-primary)' }}>
              {pickText(report.titleI18n, lang)}
            </h1>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '4px 0 0', lineHeight: 1.5 }}>
              {pickText(report.subtitleI18n, lang)}
            </p>
          </div>

          <div className={`grade-seal ${isLimeSeal ? 'lime' : ''}`} aria-label={`Grade ${report.grade}`}>
            <span className="grade-seal-letter">
              {report.grade === 'BANKRUPT'
                ? report.boardFireReason
                  ? lang === 'en'
                    ? 'FIRE'
                    : '免'
                  : lang === 'en'
                    ? 'KO'
                    : '破'
                : report.grade}
            </span>
            <span className="grade-seal-caption">
              {report.grade === 'BANKRUPT'
                ? lang === 'en'
                  ? 'OUT'
                  : '出局'
                : lang === 'en'
                  ? 'RANK'
                  : '评级'}
            </span>
          </div>
        </div>

        <div style={{ margin: '10px 0' }}>
          <SparklineChart history={state.history} />
        </div>

        <table className="ledger-table" aria-label="Final Financial Summary">
          <tbody>
            <tr>
              <td>{lang === 'en' ? 'Days Survived (Quarter)' : '存活天数（季度）'}</td>
              <td>
                {report.daysSurvived} {pickText(UI_TEXT.daysUnit, lang)} (Q{report.quarter})
              </td>
            </tr>
            <tr>
              <td>{lang === 'en' ? 'Ending Cash' : '期末现金'}</td>
              <td style={{ color: report.endingCash >= 0 ? 'var(--lime-bright)' : 'var(--coral)' }}>
                ¥{report.endingCash.toLocaleString()}
              </td>
            </tr>
            {(state.isEndless || report.ownerValuation > 0) && (
              <tr>
                <td>👑 {lang === 'en' ? 'Owner Valuation (Permanent)' : '累计老板身价（集团归集）'}</td>
                <td style={{ fontWeight: 800, color: '#b45309' }}>
                  ¥{report.ownerValuation.toLocaleString()}
                </td>
              </tr>
            )}
            <tr>
              <td>{lang === 'en' ? 'Total Net Worth (Cash + Valuation + Assets)' : '总战绩估值（现金 + 身价 + 门店资产）'}</td>
              <td style={{ color: report.totalWealth >= 0 ? 'var(--lime-bright)' : 'var(--coral)' }}>
                ¥{report.totalWealth.toLocaleString()}
              </td>
            </tr>
            <tr>
              <td>{lang === 'en' ? 'Avg RevPAR (Peak)' : '平均 RevPAR（峰值）'}</td>
              <td>¥{report.avgRevPAR}（¥{report.peakRevPAR}）</td>
            </tr>
            <tr>
              <td>{lang === 'en' ? 'Avg Occ / Ending Rating' : '平均入住率 / 期末口碑'}</td>
              <td>
                {Math.round(report.avgOcc * 100)}% · {report.endingRating.toFixed(2)}★
              </td>
            </tr>
            <tr>
              <td>{lang === 'en' ? 'Commission Saved by Direct' : '直订省下平台佣金'}</td>
              <td style={{ color: 'var(--lime-bright)' }}>
                ¥{report.totalCommissionSaved.toLocaleString()}
              </td>
            </tr>
            {endlessRec && (
              <tr>
                <td>{lang === 'en' ? 'Scenario Endless Best' : '本剧本无尽最高纪录'}</td>
                <td style={{ color: '#0369a1' }}>
                  Q{endlessRec.bestQuarter} · {endlessRec.maxDays}d · ¥{endlessRec.maxNetWorth.toLocaleString()}
                  {endlessRec.maxOwnerValuation
                    ? ` (👑¥${endlessRec.maxOwnerValuation.toLocaleString()})`
                    : ''}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </article>

      {report.activeEndlessTitles.length > 0 && (
        <article className="glass-card" id="final-endless-titles-card">
          <div className="card-row-between" style={{ marginBottom: '6px' }}>
            <span className="kicker">👑 {pickText(UI_TEXT.endlessTitlesSection, lang)}</span>
            <span className="pill gold-owner tabular">
              {report.activeEndlessTitles.length}/{Object.keys(ENDLESS_TITLES).length}
            </span>
          </div>
          <div className="ach-grid">
            {report.activeEndlessTitles.map((titleId) => {
              const cfg = ENDLESS_TITLES[titleId];
              return (
                <div key={titleId} className="ach-badge unlocked">
                  <span style={{ fontSize: '14px', lineHeight: 1.1 }}>{cfg.icon}</span>
                  <div>
                    <div className="ach-title">{pickText(cfg.name, lang)} ✓</div>
                    <div className="ach-cond" style={{ color: '#047857' }}>
                      {pickText(cfg.proTag, lang)}
                    </div>
                    {cfg.conTag && (
                      <div className="ach-cond" style={{ color: '#b91c1c' }}>
                        {pickText(cfg.conTag, lang)}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </article>
      )}

      <div className="final-secondary-grid">
        <article className="glass-card">
          <div className="kicker" style={{ marginBottom: '5px' }}>
            {lang === 'en' ? 'Executive Insights' : '关键经营复盘'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {report.insightsI18n.map((line, i) => (
              <p key={i} style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                • {pickText(line, lang)}
              </p>
            ))}
          </div>
        </article>

        <article className="glass-card">
          <div className="card-row-between" style={{ marginBottom: '5px' }}>
            <span className="kicker">🏆 {lang === 'en' ? 'Achievements' : '成就图鉴'}</span>
            <span className="pill lime tabular">
              {unlockedCount}/{achievements.length}
            </span>
          </div>
          <div className="ach-grid">
            {achievements.map((ach) => (
              <div key={ach.id} className={`ach-badge ${ach.unlocked ? 'unlocked' : ''}`}>
                <span style={{ fontSize: '14px', lineHeight: 1.1 }}>{ach.icon}</span>
                <div>
                  <div className="ach-title">
                    {pickText(ach.titleI18n, lang)} {ach.unlocked ? '✓' : ''}
                  </div>
                  <div className="ach-cond">{pickText(ach.conditionI18n, lang)}</div>
                </div>
              </div>
            ))}
          </div>
        </article>
      </div>

      {/* Action Buttons: Prominent Endless Mode Trigger on Day 30 Victory! */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {report.isVictory && !state.isEndless && state.cash >= 0 && (
          <button
            id="enter-endless-mode-btn"
            type="button"
            className="btn-amber"
            onClick={onEnterEndless}
          >
            {pickText(UI_TEXT.enterEndlessBtn, lang)}
          </button>
        )}

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            id="final-restart-btn"
            type="button"
            className="btn-lime"
            style={{ flex: 1 }}
            onClick={onRestart}
          >
            {pickText(UI_TEXT.restartSameBtn, lang)}
          </button>

          {showLeaderboard && (
            <button
              id="final-leaderboard-btn"
              type="button"
              className="btn-amber"
              style={{ flex: 1 }}
              onClick={onOpenLeaderboard}
            >
              {lang === 'en' ? 'Leaderboard' : 'TapTap 排行榜'}
            </button>
          )}

          {showAchievements && (
            <button
              id="final-achievements-btn"
              type="button"
              className="btn-ghost"
              style={{ flex: 1 }}
              onClick={onOpenAchievements}
            >
              {pickText(UI_TEXT.tapAchievementsBtn, lang)}
            </button>
          )}

          <button
            id="final-back-title-btn"
            type="button"
            className="btn-ghost"
            onClick={onBackToTitle}
          >
            {pickText(UI_TEXT.backToWizardBtn, lang)}
          </button>
        </div>
      </div>
    </main>
  );
}
