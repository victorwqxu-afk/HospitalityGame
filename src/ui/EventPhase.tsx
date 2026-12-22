import type {
  AutoSkipSummary,
  BoardFireReason,
  EventChoice,
  EventResolution,
  GameEvent,
} from '../engine/types';
import { pickText, UI_TEXT } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';

interface EventPhaseProps {
  day: number;
  mode: 'event' | 'event_result';
  event: GameEvent;
  resolution: EventResolution | null;
  adBusy: boolean;
  autoOperateEnabled?: boolean;
  lastAutoSkipSummary?: AutoSkipSummary | null;
  boardFireReason?: BoardFireReason | null;
  cash?: number;
  hotelName?: string;
  onSelectChoice: (choice: EventChoice) => void;
  onProceedToAudit: () => void;
  onContinueAutoOperate?: () => void;
  onPauseAutoOperate?: () => void;
}

function applyHotelName(text: string, hotelName?: string): string {
  if (!hotelName || hotelName === '栖梧公馆') return text;
  return text.replaceAll('栖梧公馆', hotelName);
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
  autoOperateEnabled = false,
  lastAutoSkipSummary = null,
  boardFireReason = null,
  cash = 0,
  hotelName,
  onSelectChoice,
  onProceedToAudit,
  onContinueAutoOperate,
  onPauseAutoOperate,
}: EventPhaseProps) {
  const lang = useMetaStore((s) => s.language);
  const cat = CATEGORY_BADGES[event.category];
  const isEndlessExam = Boolean(event.isEndlessMilestone && event.categoryBadgeI18n);
  const badgeClass = isEndlessExam ? 'gold-exam' : cat.className;
  const badgeLabel = isEndlessExam
    ? `🏆 ${pickText(event.categoryBadgeI18n!, lang)}`
    : pickText(cat.label, lang);
  const cardClass = isEndlessExam ? 'gold-exam-edge' : cat.cardClass;
  const eventTitle = applyHotelName(
    event.titleI18n ? pickText(event.titleI18n, lang) : event.title,
    hotelName,
  );
  const eventStory = applyHotelName(
    event.storyI18n ? pickText(event.storyI18n, lang) : event.story,
    hotelName,
  );

  const autoSkipBanner =
    lastAutoSkipSummary && lastAutoSkipSummary.daysSkipped > 0 ? (
      <div
        id="auto-skip-summary-banner"
        className="glass-card cyan-edge"
        style={{ padding: '7px 10px', background: '#f0f9ff' }}
      >
        <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#0369a1' }}>
          {lang === 'en'
            ? `⚡ Auto-Operate Summary (D${lastAutoSkipSummary.startDay}–D${lastAutoSkipSummary.endDay} · ${lastAutoSkipSummary.daysSkipped} quiet day(s))`
            : `⚡ 策略托管快报（D${lastAutoSkipSummary.startDay}–D${lastAutoSkipSummary.endDay} · 跳过 ${lastAutoSkipSummary.daysSkipped} 天静默营业）`}
        </div>
        <div
          className="tabular"
          style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.4 }}
        >
          {lang === 'en'
            ? `Op Profit ${lastAutoSkipSummary.totalOperatingProfit >= 0 ? '+' : ''}¥${lastAutoSkipSummary.totalOperatingProfit.toLocaleString()} · Net Cash ${lastAutoSkipSummary.totalNetCashChange >= 0 ? '+' : ''}¥${lastAutoSkipSummary.totalNetCashChange.toLocaleString()} · Rep ${lastAutoSkipSummary.ratingDelta >= 0 ? '+' : ''}${lastAutoSkipSummary.ratingDelta.toFixed(2)}★ · Cond ${lastAutoSkipSummary.facilityDelta >= 0 ? '+' : ''}${lastAutoSkipSummary.facilityDelta.toFixed(1)}%`
            : `累计营业净利 ${lastAutoSkipSummary.totalOperatingProfit >= 0 ? '+' : ''}¥${lastAutoSkipSummary.totalOperatingProfit.toLocaleString()} · 现金 ${lastAutoSkipSummary.totalNetCashChange >= 0 ? '+' : ''}¥${lastAutoSkipSummary.totalNetCashChange.toLocaleString()} · 口碑 ${lastAutoSkipSummary.ratingDelta >= 0 ? '+' : ''}${lastAutoSkipSummary.ratingDelta.toFixed(2)}★ · 设施 ${lastAutoSkipSummary.facilityDelta >= 0 ? '+' : ''}${lastAutoSkipSummary.facilityDelta.toFixed(1)}%`}
        </div>
      </div>
    ) : null;

  if (mode === 'event_result' && resolution) {
    const outText = applyHotelName(
      resolution.outcomeTextI18n ? pickText(resolution.outcomeTextI18n, lang) : resolution.outcomeText,
      hotelName,
    );
    const choiceText = resolution.choiceLabelI18n
      ? pickText(resolution.choiceLabelI18n, lang)
      : resolution.choiceLabel;
    const canContinueAuto =
      autoOperateEnabled && !boardFireReason && cash >= 0 && onContinueAutoOperate && onPauseAutoOperate;

    return (
      <section className="dock-body phase-enter">
        {autoSkipBanner}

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
                label.includes('扣') ||
                label.includes('停售') ||
                label.includes('Closed');
              const isPos =
                label.includes(' +') ||
                label.includes('免死') ||
                label.includes('回款') ||
                label.includes('美食') ||
                label.includes('冷链') ||
                label.includes('Receivable') ||
                label.includes('Immunity');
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

        {canContinueAuto ? (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              id="continue-auto-operate-btn"
              type="button"
              className="btn-lime"
              style={{ flex: '1 1 60%' }}
              onClick={onContinueAutoOperate}
            >
              {pickText(UI_TEXT.continueAutoOperateBtn, lang)}
            </button>
            <button
              id="pause-auto-operate-btn"
              type="button"
              className="btn-ghost"
              style={{ flex: '1 1 35%' }}
              onClick={onPauseAutoOperate}
            >
              {pickText(UI_TEXT.pauseAutoOperateBtn, lang)}
            </button>
          </div>
        ) : (
          <button
            id="proceed-to-audit-btn"
            type="button"
            className="btn-lime"
            onClick={onProceedToAudit}
          >
            {pickText(UI_TEXT.proceedToAuditBtn, lang)}
          </button>
        )}
      </section>
    );
  }

  return (
    <section className="dock-body phase-enter">
      {autoSkipBanner}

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
