import { useState } from 'react';
import { PERSONA_LIST, type PersonaId } from '../data/personas';
import { SCENARIO_LIST, type ScenarioId } from '../data/scenarios';
import { DIFFICULTY_LIST } from '../engine/constants';
import type { Difficulty, GameState } from '../engine/types';
import { pickText, UI_TEXT } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';

interface StartWizardProps {
  layoutMode?: 'desktop' | 'mobile';
  savedRun: GameState | null;
  isTapTap: boolean;
  showLeaderboard: boolean;
  showAchievements: boolean;
  onLaunch: (opts: {
    scenarioId: ScenarioId;
    personaId: PersonaId;
    difficulty: Difficulty;
    hotelName?: string;
  }) => void;
  onContinueRun: () => void;
  onOpenLeaderboard: () => void;
  onOpenAchievements: () => void;
}

export function StartWizard({
  layoutMode = 'desktop',
  savedRun,
  isTapTap,
  showLeaderboard,
  showAchievements,
  onLaunch,
  onContinueRun,
  onOpenLeaderboard,
  onOpenAchievements,
}: StartWizardProps) {
  const lang = useMetaStore((s) => s.language);
  const toggleLanguage = useMetaStore((s) => s.toggleLanguage);
  const customHotelName = useMetaStore((s) => s.customHotelName);
  const setCustomHotelName = useMetaStore((s) => s.setCustomHotelName);
  const unlockedScenarioIds = useMetaStore((s) => s.unlockedScenarioIds);
  const unlockAllTestMode = useMetaStore((s) => s.unlockAllTestMode);
  const toggleUnlockAllTestMode = useMetaStore((s) => s.toggleUnlockAllTestMode);
  const highestGrade = useMetaStore((s) => s.highestGrade);
  const unlockedTitles = useMetaStore((s) => s.unlockedTitles);
  const endlessRecords = useMetaStore((s) => s.endlessRecords);
  const hallOfFame = useMetaStore((s) => s.hallOfFame);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [scenarioId, setScenarioId] = useState<ScenarioId>('old_town');
  const [personaId, setPersonaId] = useState<PersonaId>('auditor');
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [hotelName, setHotelName] = useState<string>(customHotelName);

  const isUnlocked = (id: ScenarioId) =>
    unlockAllTestMode || unlockedScenarioIds.includes(id);

  const selectedScenario =
    SCENARIO_LIST.find((s) => s.id === scenarioId) ?? SCENARIO_LIST[0];
  const selectedPersona =
    PERSONA_LIST.find((p) => p.id === personaId) ?? PERSONA_LIST[0];
  const selectedDiff =
    DIFFICULTY_LIST.find((d) => d.id === difficulty) ?? DIFFICULTY_LIST[0];

  return (
    <main className="wizard-shell phase-enter">
      {/* Top Bar */}
      <header className="wizard-header">
        <div className="wizard-brand">
          <div className="wizard-logo" aria-hidden="true">
            🏨
          </div>
          <div>
            <h1 className="wizard-title">{pickText(UI_TEXT.appTitle, lang)}</h1>
            <p className="wizard-sub">{pickText(UI_TEXT.appSubtitle, lang)}</p>
          </div>
        </div>

        <div className="wizard-header-actions">
          {highestGrade && (
            <span className="pill lime tabular">
              {pickText(UI_TEXT.metaBestGrade, lang)}: {highestGrade}
            </span>
          )}
          <span className="pill cyan tabular">
            {pickText(UI_TEXT.metaTitlesCount, lang)}: {unlockedTitles.length}
          </span>
          {savedRun && (
            <button
              id="continue-run-btn"
              type="button"
              className="btn-amber-compact"
              onClick={onContinueRun}
            >
              ▶ {pickText(UI_TEXT.continueSaved, lang)} (D{savedRun.day} · ¥{savedRun.cash.toLocaleString()})
            </button>
          )}
          {!isTapTap && (
            <a
              id={layoutMode === 'mobile' ? 'switch-to-desktop-link' : 'switch-to-mobile-link'}
              href={layoutMode === 'mobile' ? './index.html' : './mobile.html'}
              className="preset-btn edition-link"
            >
              {layoutMode === 'mobile'
                ? lang === 'en'
                  ? '💻 Desktop'
                  : '💻 桌面版'
                : lang === 'en'
                  ? '📱 Mobile'
                  : '📱 手机竖屏版'}
            </a>
          )}
          <button
            id="wizard-lang-toggle-btn"
            type="button"
            className="preset-btn"
            onClick={toggleLanguage}
            aria-label="Switch Language"
          >
            🌐 {pickText(UI_TEXT.langSwitch, lang)}
          </button>
        </div>
      </header>

      {/* Step Breadcrumb Bar */}
      <nav className="wizard-steps-bar" aria-label="Setup Steps">
        {[
          { num: 1 as const, label: pickText(UI_TEXT.step1Short, lang) },
          { num: 2 as const, label: pickText(UI_TEXT.step2Short, lang) },
          { num: 3 as const, label: pickText(UI_TEXT.step3Short, lang) },
        ].map((item) => {
          const canJump = item.num <= step || (item.num === 2 && isUnlocked(scenarioId));
          return (
            <button
              key={item.num}
              type="button"
              disabled={!canJump}
              onClick={() => canJump && setStep(item.num)}
              className={`wizard-step-tab ${step === item.num ? 'active' : step > item.num ? 'done' : ''}`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Step Content */}
      <div className="wizard-body">
        {step === 1 && (
          <section className="wizard-pane phase-enter">
            <div className="card-row-between">
              <h2 className="wizard-heading">{pickText(UI_TEXT.step1Heading, lang)}</h2>
              <button
                id="unlock-all-test-btn"
                type="button"
                className={`preset-btn ${unlockAllTestMode ? 'active' : ''}`}
                onClick={toggleUnlockAllTestMode}
              >
                🔓 {pickText(unlockAllTestMode ? UI_TEXT.unlockAllTestOn : UI_TEXT.unlockAllTestOff, lang)}
              </button>
            </div>

            <div className="wizard-grid-4">
              {SCENARIO_LIST.map((sc) => {
                const unlocked = isUnlocked(sc.id);
                const selected = scenarioId === sc.id;
                const endlessRec = endlessRecords[sc.id];
                const stars = '★'.repeat(sc.difficultyStars) + '☆'.repeat(4 - sc.difficultyStars);

                return (
                  <button
                    key={sc.id}
                    id={`scenario-card-${sc.id}`}
                    type="button"
                    className={`wizard-card ${selected ? 'selected' : ''} ${!unlocked ? 'locked' : ''}`}
                    onClick={() => {
                      if (unlocked) setScenarioId(sc.id);
                    }}
                  >
                    <div className="card-row-between">
                      <span className={`pill ${unlocked ? 'lime' : ''}`}>
                        {unlocked
                          ? pickText(UI_TEXT.unlockedLabel, lang)
                          : `🔒 ${pickText(UI_TEXT.lockedLabel, lang)}`}
                      </span>
                      <span className="tabular" style={{ fontSize: '11px', color: '#d97706', fontWeight: 700 }}>
                        {stars}
                      </span>
                    </div>

                    <div className="wizard-card-title">{pickText(sc.name, lang)}</div>
                    <p className="wizard-card-tagline">{pickText(sc.tagline, lang)}</p>

                    <div className="wizard-card-metrics tabular">
                      <span>{sc.totalRooms} {pickText(UI_TEXT.roomsUnit, lang)}</span>
                      <span>·</span>
                      <span>{pickText(UI_TEXT.dailyRentPrefix, lang)} ¥{sc.dailyFixedCost.toLocaleString()}</span>
                    </div>

                    {!unlocked && sc.unlockRequirement ? (
                      <div className="wizard-lock-note">
                        {pickText(sc.unlockRequirement, lang)}
                      </div>
                    ) : endlessRec ? (
                      <div className="wizard-record-note tabular">
                        🏆 {pickText(UI_TEXT.endlessBestPrefix, lang)}: Q{endlessRec.bestQuarter} · {endlessRec.maxDays}{pickText(UI_TEXT.daysUnit, lang)} · ¥{endlessRec.maxNetWorth.toLocaleString()}
                      </div>
                    ) : (
                      <div className="wizard-ready-note">
                        {selected
                          ? (lang === 'en' ? '✓ Selected' : '✓ 已选择')
                          : (lang === 'en' ? 'Click to select' : '点击选择此门店')}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {hallOfFame.length > 0 && (
              <div className="wizard-hof-strip">
                <span className="kicker">{lang === 'en' ? 'Recent Best:' : '历史最佳：'}</span>
                {hallOfFame.slice(0, 2).map((rec) => (
                  <span key={rec.id} className="pill tabular">
                    [{rec.grade}] {rec.daysSurvived}{pickText(UI_TEXT.daysUnit, lang)} · ¥{(rec.totalWealth ?? rec.endingCash).toLocaleString()}
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {step === 2 && (
          <section className="wizard-pane phase-enter">
            <h2 className="wizard-heading">{pickText(UI_TEXT.step2Heading, lang)}</h2>
            <div className="wizard-grid-4">
              {PERSONA_LIST.map((p) => {
                const selected = personaId === p.id;
                return (
                  <button
                    key={p.id}
                    id={`persona-card-${p.id}`}
                    type="button"
                    className={`wizard-card ${selected ? 'selected' : ''}`}
                    onClick={() => setPersonaId(p.id)}
                  >
                    <div className="card-row-between">
                      <span style={{ fontSize: '22px' }}>{p.icon}</span>
                      {selected && (
                        <span className="pill lime">
                          {lang === 'en' ? 'Active' : '已选定'}
                        </span>
                      )}
                    </div>
                    <div className="wizard-card-title">{pickText(p.name, lang)}</div>
                    <p className="wizard-card-tagline">{pickText(p.summary, lang)}</p>

                    <div className="persona-traits">
                      <div className="trait-tag pro">＋ {pickText(p.prosTag, lang)}</div>
                      <div className="trait-tag con">－ {pickText(p.consTag, lang)}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="wizard-pane phase-enter">
            <h2 className="wizard-heading">{pickText(UI_TEXT.step3Heading, lang)}</h2>
            <div className="wizard-grid-3">
              {DIFFICULTY_LIST.map((d) => {
                const selected = difficulty === d.id;
                return (
                  <button
                    key={d.id}
                    id={`difficulty-card-${d.id}`}
                    type="button"
                    className={`wizard-card ${selected ? 'selected' : ''}`}
                    onClick={() => setDifficulty(d.id)}
                  >
                    <div className="card-row-between">
                      <span style={{ fontSize: '22px' }}>{d.icon}</span>
                      {selected && (
                        <span className="pill lime">
                          {lang === 'en' ? 'Selected' : '当前档位'}
                        </span>
                      )}
                    </div>
                    <div className="wizard-card-title">{pickText(d.labelI18n, lang)}</div>
                    <p className="wizard-card-tagline">{pickText(d.hintI18n, lang)}</p>
                  </button>
                );
              })}
            </div>

            <div className="glass-card lime-edge wizard-build-summary">
              <div className="kicker">{lang === 'en' ? 'Selected Build' : '当前开业配置'}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', margin: '6px 0 8px' }}>
                <label
                  htmlFor="hotel-name-input"
                  style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}
                >
                  {pickText(UI_TEXT.hotelNameLabel, lang)}
                </label>
                <input
                  id="hotel-name-input"
                  type="text"
                  maxLength={12}
                  value={hotelName}
                  onChange={(e) => setHotelName(e.target.value.replace(/[「」]/g, '').slice(0, 12))}
                  placeholder={pickText(UI_TEXT.hotelNamePlaceholder, lang)}
                  style={{
                    flex: '1 1 160px',
                    minWidth: '140px',
                    maxWidth: '240px',
                    height: '32px',
                    padding: '0 10px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    fontSize: '13px',
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    outline: 'none',
                  }}
                />
              </div>
              <div className="wizard-summary-pills">
                <span className="pill lime">
                  🏨 {(hotelName.trim() || '栖梧公馆')} · {pickText(selectedScenario.name, lang)} ({selectedScenario.totalRooms}{pickText(UI_TEXT.roomsUnit, lang)})
                </span>
                <span className="pill cyan">{selectedPersona.icon} {pickText(selectedPersona.name, lang)}</span>
                <span className="pill amber">{selectedDiff.icon} {pickText(selectedDiff.labelI18n, lang)}</span>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Footer Nav */}
      <footer className="wizard-footer">
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {step > 1 && (
            <button
              id="wizard-prev-btn"
              type="button"
              className="btn-ghost"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
            >
              {pickText(UI_TEXT.prevStep, lang)}
            </button>
          )}
          {showLeaderboard && (
            <button
              id="title-leaderboard-btn"
              type="button"
              className="btn-ghost"
              onClick={onOpenLeaderboard}
            >
              {lang === 'en' ? 'TapTap Leaderboard' : 'TapTap 排行榜'}
            </button>
          )}
          {showAchievements && (
            <button
              id="title-achievements-btn"
              type="button"
              className="btn-ghost"
              onClick={onOpenAchievements}
            >
              {pickText(UI_TEXT.tapAchievementsBtn, lang)}
            </button>
          )}
        </div>

        <div>
          {step < 3 ? (
            <button
              id="wizard-next-btn"
              type="button"
              className="btn-lime"
              disabled={step === 1 && !isUnlocked(scenarioId)}
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
            >
              {pickText(UI_TEXT.nextStep, lang)}
            </button>
          ) : (
            <button
              id="start-new-game-btn"
              type="button"
              className="btn-lime"
              onClick={() => {
                setCustomHotelName(hotelName);
                onLaunch({ scenarioId, personaId, difficulty, hotelName });
              }}
            >
              {pickText(UI_TEXT.launchHotel, lang)}
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}
