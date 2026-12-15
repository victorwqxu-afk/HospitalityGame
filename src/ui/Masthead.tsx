import { PERSONAS } from '../data/personas';
import { SCENARIOS } from '../data/scenarios';
import { MAX_DAYS } from '../engine/constants';
import { getTotalRooms } from '../engine/expansions';
import type { GameState } from '../engine/types';
import { pickText, UI_TEXT } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';

interface MastheadProps {
  state: GameState;
  layoutMode?: 'desktop' | 'mobile';
  muted: boolean;
  onToggleMute: () => void;
  onOpenTrend: () => void;
  onOpenGuide: () => void;
  onRetireEndless: () => void;
}

export function Masthead({
  state,
  layoutMode = 'desktop',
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
              📈 Q{state.quarter} · {pickText(UI_TEXT.inflationShort, lang)} {state.inflationMultiplier.toFixed(2)}x
            </span>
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
            {layoutMode === 'mobile' ? '💻' : '📱'}
          </a>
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
            📊
          </button>
          <button
            id="open-guide-btn"
            type="button"
            className="icon-btn"
            aria-label={lang === 'en' ? 'Quick Guide' : '玩法速览'}
            onClick={onOpenGuide}
          >
            ?
          </button>
          <button
            id="toggle-sfx-btn"
            type="button"
            className="icon-btn"
            aria-label={muted ? 'Unmute' : 'Mute'}
            onClick={onToggleMute}
          >
            {muted ? '🔇' : '🔊'}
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
            {pickText(UI_TEXT.cycleMilestone10, lang)}
          </span>
          <span className={`ribbon-ms ${cycleDay === 20 ? 'active' : cycleDay > 20 ? 'done' : ''}`}>
            {pickText(UI_TEXT.cycleMilestone20, lang)}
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
