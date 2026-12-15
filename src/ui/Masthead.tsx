import { PERSONAS } from '../data/personas';
import { SCENARIOS } from '../data/scenarios';
import { MAX_DAYS } from '../engine/constants';
import { getMacroCycleById, getPolicyCardById } from '../engine/endlessSystem';
import { getTotalRooms } from '../engine/expansions';
import type { GameState } from '../engine/types';
import { pickText, UI_TEXT } from '../i18n';
import { IconChart, IconHelp, IconMonitor, IconPhone, IconVolumeOff, IconVolumeOn } from './Icons';
import { useMetaStore } from '../store/useMetaStore';

interface MastheadProps {
  state: GameState;
  layoutMode?: 'desktop' | 'mobile';
  isTapTap?: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onOpenTrend: () => void;
  onOpenGuide: () => void;
  onRetireEndless: () => void;
}

export function Masthead({
  state,
  layoutMode = 'desktop',
  isTapTap = false,
  muted,
  onToggleMute,
  onOpenTrend,
  onOpenGuide,
  onRetireEndless,
}: MastheadProps) {
  const lang = useMetaStore((s) => s.language);
  const toggleLanguage = useMetaStore((s) => s.toggleLanguage);

  const schedule = state.schedule[state.day - 1];
  const scenario = SCENARIOS[state.scenarioId];
  const persona = PERSONAS[state.personaId];
  const cashClass = state.cash < 5000 ? 'coral' : state.cash >= 40000 ? 'lime' : '';
  const totalRooms = getTotalRooms(state);
  const cycleDay = schedule.cycleDay ?? (((state.day - 1) % 30) + 1);
  const weekdayLabel = schedule.weekdayLabelI18n
    ? pickText(schedule.weekdayLabelI18n, lang)
    : schedule.weekdayLabel;

  const macro = state.isEndless ? getMacroCycleById(state.activeMacroCycleId) : null;
  const policyCard = state.isEndless ? getPolicyCardById(state.activePolicyCardId) : null;
  const freezeDaysLeft = state.memberCashflowFreezeDaysLeft ?? 0;
  const otaCommit = state.otaQuotaCommitment;
  const commitDaysLeft =
    otaCommit && state.day <= otaCommit.endDay ? otaCommit.endDay - state.day + 1 : 0;

  return (
    <header className="hud-masthead">
      <div className="hud-top-row">
        <div className="hud-day-group">
          <span className="hud-day-badge">
            {state.isEndless
              ? `D${state.day} · Q${state.quarter}`
              : `D${String(state.day).padStart(2, '0')}/${MAX_DAYS}`}
          </span>
          <span className="hud-weekday">{weekdayLabel}</span>
          <span className="pill hud-scenario-pill" style={{ fontSize: '10px' }}>
            {persona.icon} {pickText(scenario.name, lang)}
          </span>
          {state.isEndless && (
            <span className="pill amber tabular" title={pickText(UI_TEXT.inflationShort, lang)}>
              📈 Q{state.quarter} · {state.inflationMultiplier.toFixed(2)}x
            </span>
          )}
          {state.isEndless && macro && (
            <div className="hud-tooltip-trigger">
              <span
                id="hud-macro-badge"
                tabIndex={0}
                className={`pill ${
                  macro.id === 'vc_price_war' || macro.id === 'viral_city_boom' ? 'amber' : 'sky'
                }`}
              >
                🌊 {pickText(macro.badge, lang)}
              </span>
              <div className="hud-tooltip-card" role="tooltip">
                <div className="hud-tooltip-title">{pickText(macro.title, lang)}</div>
                <div className="hud-tooltip-text">{pickText(macro.ruleSummary, lang)}</div>
                {macro.modifiers.phasedDemand && (
                  <div className="hud-tooltip-meta">
                    {cycleDay <= macro.modifiers.phasedDemand.phase1EndDayInQuarter
                      ? lang === 'en'
                        ? `Phase 1 (D${cycleDay}/20): 72% Demand`
                        : `阶段一 (D${cycleDay}/20)：竞品补贴压低需求 (0.72x)`
                      : lang === 'en'
                        ? `Phase 2 (D${cycleDay}/30): 155% Demand Surge!`
                        : `阶段二 (D${cycleDay}/30)：竞品退场，需求暴涨 (1.55x)!`}
                  </div>
                )}
                {macro.modifiers.minConditionForBonus !== undefined && (
                  <div className="hud-tooltip-meta">
                    {state.facilityCondition >= macro.modifiers.minConditionForBonus
                      ? lang === 'en'
                        ? `✓ Facility ≥${macro.modifiers.minConditionForBonus}%: Bonus Active`
                        : `✓ 设施 ≥${macro.modifiers.minConditionForBonus}%：免签红利生效中`
                      : lang === 'en'
                        ? `⚠ Facility <${macro.modifiers.minConditionForBonus}%: Bonus Paused`
                        : `⚠ 设施 <${macro.modifiers.minConditionForBonus}%：需先维护才能吃满红利`}
                  </div>
                )}
              </div>
            </div>
          )}
          {state.isEndless && policyCard && (
            <div className="hud-tooltip-trigger">
              <span id="hud-policy-badge" tabIndex={0} className="pill purple hud-policy-pill">
                📜 {pickText(policyCard.title, lang)}
                {freezeDaysLeft > 0 ? ` · ❄️${freezeDaysLeft}d` : ''}
                {commitDaysLeft > 0 ? ` · 🤝${commitDaysLeft}d` : ''}
              </span>
              <div className="hud-tooltip-card" role="tooltip">
                <div className="hud-tooltip-title">{pickText(policyCard.title, lang)}</div>
                <div className="hud-tooltip-text" style={{ color: '#047857' }}>
                  ✓ {pickText(policyCard.proTag, lang)}
                </div>
                <div className="hud-tooltip-text" style={{ color: '#b91c1c' }}>
                  ⚠ {pickText(policyCard.conTag, lang)}
                </div>
                {freezeDaysLeft > 0 && (
                  <div className="hud-tooltip-meta">
                    {lang === 'en'
                      ? `❄️ Member Cashflow Freeze: ${freezeDaysLeft} day(s) remaining`
                      : `❄️ 储值卡会员免现金期：剩余 ${freezeDaysLeft} 天`}
                  </div>
                )}
                {commitDaysLeft > 0 && otaCommit && (
                  <div className="hud-tooltip-meta">
                    {lang === 'en'
                      ? `🤝 OTA Quota ≥${Math.round(otaCommit.minOtaRatio * 100)}%: ${commitDaysLeft} day(s) left (Until D${otaCommit.endDay})`
                      : `🤝 OTA 配额对赌 ≥${Math.round(otaCommit.minOtaRatio * 100)}%：剩余 ${commitDaysLeft} 天（至 D${otaCommit.endDay}）`}
                  </div>
                )}
              </div>
            </div>
          )}
          {state.bridgeLoan && (
            <span className="pill amber">
              ¥{state.bridgeLoan.repayAmount}·D{state.bridgeLoan.dueDay}
            </span>
          )}
        </div>

        <div className="hud-right-tools">
          <span className="pill cyan tabular">
            {totalRooms}
            {lang === 'en' ? 'R' : '间'}
            {state.branchCount > 0 ? `·${state.branchCount}${lang === 'en' ? 'B' : '分店'}` : ''}
          </span>
          {state.isEndless && (
            <button
              id="retire-endless-btn"
              type="button"
              className="preset-btn"
              onClick={onRetireEndless}
            >
              {pickText(UI_TEXT.retireEndlessBtn, lang)}
            </button>
          )}
          {!isTapTap && (
            <a
              href={layoutMode === 'mobile' ? './index.html' : './mobile.html'}
              className="icon-btn edition-link"
              title={
                layoutMode === 'mobile'
                  ? lang === 'en'
                    ? 'Desktop Edition'
                    : '切换桌面版'
                  : lang === 'en'
                    ? 'Mobile Portrait'
                    : '切换手机竖屏版'
              }
              aria-label={layoutMode === 'mobile' ? 'Desktop Edition' : 'Mobile Portrait Edition'}
            >
              {layoutMode === 'mobile' ? <IconMonitor size={18} /> : <IconPhone size={18} />}
            </a>
          )}
          <button
            id="hud-lang-toggle-btn"
            type="button"
            className="preset-btn"
            style={{ minHeight: '26px', padding: '0 6px' }}
            onClick={toggleLanguage}
            aria-label="Switch Language"
          >
            {pickText(UI_TEXT.langSwitch, lang)}
          </button>
          <button
            id="open-trend-btn"
            type="button"
            className="icon-btn"
            aria-label={lang === 'en' ? 'Reports & Milestones' : '经营战报与里程碑'}
            onClick={onOpenTrend}
          >
            <IconChart size={18} />
          </button>
          <button
            id="open-guide-btn"
            type="button"
            className="icon-btn"
            aria-label={lang === 'en' ? 'Quick Guide' : '玩法速览'}
            onClick={onOpenGuide}
          >
            <IconHelp size={18} />
          </button>
          <button
            id="toggle-sfx-btn"
            type="button"
            className="icon-btn"
            aria-label={muted ? 'Unmute' : 'Mute'}
            onClick={onToggleMute}
          >
            {muted ? <IconVolumeOff size={18} /> : <IconVolumeOn size={18} />}
          </button>
        </div>
      </div>

      <div className="hud-metrics-4">
        <div className="hud-metric">
          <span className="hud-label">{pickText(UI_TEXT.cashLabel, lang)}</span>
          <span className={`hud-val tabular ${cashClass}`}>
            ¥{state.cash.toLocaleString()}
          </span>
        </div>
        <div className="hud-metric">
          <span className="hud-label">{pickText(UI_TEXT.ratingLabel, lang)}</span>
          <span className="hud-val tabular">{state.rating.toFixed(2)}★</span>
        </div>
        <div className="hud-metric">
          <span className="hud-label">{pickText(UI_TEXT.facilityLabel, lang)}</span>
          <span className={`hud-val tabular ${state.facilityCondition < 45 ? 'coral' : ''}`}>
            {Math.round(state.facilityCondition)}%
          </span>
        </div>
        <div className="hud-metric">
          <span className="hud-label">{pickText(UI_TEXT.membersLabel, lang)}</span>
          <span className="hud-val tabular lime">{Math.round(state.memberPool)}</span>
        </div>
      </div>

      <div className="ribbon-wrap" aria-label="Cycle Progress">
        <div className="ribbon-track">
          {Array.from({ length: MAX_DAYS }, (_, idx) => {
            const d = idx + 1;
            const isMs = d === 10 || d === 20 || d === 25;
            const cls = d < cycleDay ? 'past' : d === cycleDay ? 'current' : '';
            return (
              <div
                key={d}
                className={`ribbon-node ${cls} ${isMs ? 'milestone' : ''}`}
                title={`D${d}`}
              />
            );
          })}
        </div>
        <div className="ribbon-milestones">
          <span className={`ribbon-ms ${cycleDay === 10 ? 'active' : cycleDay > 10 ? 'done' : ''}`}>
            {pickText(state.isEndless ? UI_TEXT.cycleExam10 : UI_TEXT.cycleMilestone10, lang)}
          </span>
          <span className={`ribbon-ms ${cycleDay === 20 ? 'active' : cycleDay > 20 ? 'done' : ''}`}>
            {pickText(state.isEndless ? UI_TEXT.cycleExam20 : UI_TEXT.cycleMilestone20, lang)}
          </span>
          <span
            className={`ribbon-ms ${
              cycleDay >= 25 && cycleDay <= 27 ? 'active' : cycleDay > 27 ? 'done' : ''
            }`}
          >
            {pickText(UI_TEXT.cycleMilestone25, lang)}
          </span>
        </div>
      </div>
    </header>
  );
}
