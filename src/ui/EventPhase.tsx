import type { EventChoice, EventResolution, GameEvent } from '../engine/types';
import { pickText, UI_TEXT } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';

interface EventPhaseProps {
  day: number;
  mode: 'event' | 'event_result';
  event: GameEvent;
  resolution: EventResolution | null;
  adBusy: boolean;
  onSelectChoice: (choice: EventChoice) => void;
  onProceedToAudit: () => void;
}

const CATEGORY_BADGES = {
  crisis: { label: { zh: '🚨 突发危机', en: '🚨 Crisis' }, className: 'coral', cardClass: 'coral-edge' },
  opportunity: { label: { zh: '✨ 商业机遇', en: '✨ Opportunity' }, className: 'lime', cardClass: 'lime-edge' },
  competitor: { label: { zh: '⚔️ 商圈博弈', en: '⚔️ Competition' }, className: 'amber', cardClass: 'amber-edge' },
  milestone: { label: { zh: '🧾 关键节点', en: '🧾 Milestone' }, className: 'amber', cardClass: 'amber-edge' },
} as const;

export function EventPhase({
  day,
  mode,
  event,
  resolution,
  adBusy,
  onSelectChoice,
  onProceedToAudit,
}: EventPhaseProps) {
  const lang = useMetaStore((s) => s.language);
  const cat = CATEGORY_BADGES[event.category];
  const isEndlessExam = Boolean(event.isEndlessMilestone && event.categoryBadgeI18n);
  const badgeClass = isEndlessExam ? 'gold-exam' : cat.className;
  const badgeLabel = isEndlessExam
    ? `🏆 ${pickText(event.categoryBadgeI18n!, lang)}`
    : pickText(cat.label, lang);
  const cardClass = isEndlessExam ? 'gold-exam-edge' : cat.cardClass;
  const eventTitle = event.titleI18n ? pickText(event.titleI18n, lang) : event.title;
  const eventStory = event.storyI18n ? pickText(event.storyI18n, lang) : event.story;

  if (mode === 'event_result' && resolution) {
    const outText = resolution.outcomeTextI18n
      ? pickText(resolution.outcomeTextI18n, lang)
      : resolution.outcomeText;
    const choiceText = resolution.choiceLabelI18n
      ? pickText(resolution.choiceLabelI18n, lang)
      : resolution.choiceLabel;

    return (
      <section className="dock-body phase-enter">
        <article className={`glass-card ${cardClass}`}>
          <div className="card-row-between" style={{ marginBottom: '6px' }}>
            <div style={{ display: 'flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="pill lime">{pickText(UI_TEXT.eventOutcomeHeading, lang)}</span>
              {isEndlessExam && (
                <span className="pill gold-exam">{badgeLabel}</span>
              )}
            </div>
            <span className="tabular" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Day {day}
            </span>
          </div>

          <h2 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 6px', color: 'var(--text-primary)' }}>
            {eventTitle}
          </h2>

          <div
            className="glass-card"
            style={{ background: '#f5f9ff', padding: '9px 11px', marginBottom: '8px' }}
          >
            <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#1d4ed8', marginBottom: '4px' }}>
              {resolution.usedAd ? '▶ ' : ''}
              {choiceText}
            </div>
            <p style={{ fontSize: '13px', margin: 0, color: 'var(--text-primary)', lineHeight: 1.55 }}>
              {outText}
            </p>
          </div>

          {resolution.immunityTriggered && (
            <div
              id="ota-immunity-banner"
              className="pill lime"
              style={{ whiteSpace: 'normal', lineHeight: 1.4, padding: '6px 9px', marginBottom: '8px' }}
            >
              {pickText(UI_TEXT.immunityTriggeredBanner, lang)}
            </div>
          )}

          {/* Actual Numeric Badges Revealed ONLY After Decision */}
          <div className="kicker" style={{ marginBottom: '5px' }}>
            {lang === 'en' ? 'Actual Financial & Metric Impact' : '实际经营数值变动'}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {resolution.modifierTags.map((tag, idx) => {
              const label = pickText(tag, lang);
              const isNeg =
                label.includes(' -') ||
                label.includes('限流') ||
                label.includes('停售') ||
                label.includes('罚') ||
                label.includes('penalty') ||
                label.includes('Throttle') ||
                label.includes('Closed');
              const isPos =
                label.includes(' +') ||
                label.includes('免疫') ||
                label.includes('Immunity') ||
                label.includes('延期') ||
                label.includes('Deferred');
              return (
                <span
                  key={idx}
                  className={`pill tabular ${isNeg ? 'coral' : isPos ? 'lime' : 'cyan'}`}
                >
                  {label}
                </span>
              );
            })}
          </div>
        </article>

        <button
          id="proceed-to-audit-btn"
          type="button"
          className="btn-lime"
          onClick={onProceedToAudit}
        >
          {pickText(UI_TEXT.proceedToAuditBtn, lang)}
        </button>
      </section>
    );
  }

  return (
    <section className="dock-body phase-enter">
      <article className={`glass-card ${cardClass}`}>
        <div className="card-row-between" style={{ marginBottom: '6px' }}>
          <div style={{ display: 'flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' }}>
            <span className={`pill ${badgeClass}`} id={isEndlessExam ? 'endless-milestone-badge' : undefined}>
              {badgeLabel}
            </span>
            {event.isScenarioExclusive && (
              <span className="pill cyan">
                {lang === 'en' ? 'Scenario Event' : '剧本专属'}
              </span>
            )}
          </div>
          <span className="tabular" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            Day {day}
          </span>
        </div>

        <h2 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 5px', color: 'var(--text-primary)' }}>
          {eventTitle}
        </h2>
        <p style={{ fontSize: '13px', margin: 0, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          {eventStory}
        </p>
      </article>

      {/* STRICTLY Semi-Transparent Hints Only: Render riskHint ONLY below choice labels, NO raw delta numbers! */}
      <div className="choice-list" role="group" aria-label={pickText(UI_TEXT.eventChoicesAria, lang)}>
        {event.choices.map((choice) => {
          const choiceLabel = choice.labelI18n ? pickText(choice.labelI18n, lang) : choice.label;
          const choiceTag = choice.requiresAd
            ? lang === 'en'
              ? '▶ Video Ad'
              : '▶ 激励视频'
            : choice.tagI18n
              ? pickText(choice.tagI18n, lang)
              : choice.tag;
          const hintText = choice.riskHint
            ? pickText(choice.riskHint, lang)
            : lang === 'en'
              ? '[Choose to see actual outcome]'
              : '【点击决策并查看实际结果】';

          return (
            <button
              key={choice.id}
              id={`event-choice-${choice.id}`}
              type="button"
              className={`choice-card ${choice.requiresAd ? 'ad-choice' : ''}`}
              disabled={adBusy}
              onClick={() => onSelectChoice(choice)}
            >
              <div className="card-row-between" style={{ alignItems: 'flex-start' }}>
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {choiceLabel}
                </span>
                <span className={`pill ${choice.requiresAd ? 'amber' : ''}`}>{choiceTag}</span>
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>{hintText}</div>
            </button>
          );
        })}
      </div>

      {adBusy && (
        <div className="glass-card" style={{ textAlign: 'center', fontSize: '12px', color: 'var(--amber)' }}>
          {lang === 'en' ? 'Loading rewarded video...' : '正在拉起激励视频，请稍候…'}
        </div>
      )}
    </section>
  );
}
