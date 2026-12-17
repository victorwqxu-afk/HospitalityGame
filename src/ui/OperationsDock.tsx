import { hasEndlessTitle } from '../data/endlessTitles';
import { canEnableAutoOperate } from '../engine/autoOperateSystem';
import {
  ADR_STEP,
  MAX_ADR,
  MILESTONE_INFO,
  MIN_ADR,
  STAFFING_MODE_LIST,
  STAFFING_MODES,
} from '../engine/constants';
import type { DecisionForecastPreview } from '../engine/economy';
import {
  MEMBER_APP_CONFIG,
  getMemberAppDevCost,
} from '../engine/memberAppSystem';
import {
  OTA_WEIGHT_CONFIG,
  getEffectiveOtaExposure,
  getOtaCpcCost,
  getOtaGoldContractSignFee,
  getOtaQuotaWarningState,
} from '../engine/otaWeightSystem';
import type { DailyDecision, GameState } from '../engine/types';
import { pickText, UI_TEXT } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';
import { playTick } from '../utils/sound';

interface OperationsDockProps {
  state: GameState;
  preview: DecisionForecastPreview;
  onUpdateDecision: (patch: Partial<DailyDecision>) => void;
  onBuyOtaCpcBoost: () => void;
  onSignOtaGoldContract: () => void;
  onStartMemberAppDev: (targetTier: 'v1_lite' | 'v2_native') => void;
  onToggleAutoOperate: (enabled?: boolean) => void;
  onSetAutoStopBigMarket: (enabled: boolean) => void;
  onRunAutoOperateStep: () => void;
  onDismissAutoAlert: () => void;
  onConfirmDecision: () => void;
}

export function OperationsDock({
  state,
  preview,
  onUpdateDecision,
  onBuyOtaCpcBoost,
  onSignOtaGoldContract,
  onStartMemberAppDev,
  onToggleAutoOperate,
  onSetAutoStopBigMarket,
  onRunAutoOperateStep,
  onDismissAutoAlert,
  onConfirmDecision,
}: OperationsDockProps) {
  const lang = useMetaStore((s) => s.language);
  const schedule = state.schedule[state.day - 1];
  const decision = state.currentDecision;
  const remAfterGroup = Math.max(0, preview.availableRooms - preview.groupRooms);
  const cycleDay = schedule.cycleDay ?? (((state.day - 1) % 30) + 1);

  const otaExposure = getEffectiveOtaExposure(state);
  const otaWarning = getOtaQuotaWarningState(state, schedule, preview.otaCap, preview.availableRooms);
  const cpcCost = getOtaCpcCost(state);
  const cpcCooldownLeft = Math.max(0, state.otaCpcCooldownDays ?? 0);
  const cpcBoostDaysLeft = Math.max(0, state.otaCpcBoostDaysLeft ?? 0);
  const goldDaysLeft = Math.max(0, state.otaGoldContractDaysLeft ?? 0);
  const goldCooldownLeft = Math.max(0, state.otaGoldContractCooldownDays ?? 0);
  const goldSignFee = getOtaGoldContractSignFee(state);

  const appState = state.memberAppState ?? { tier: 'none', devInProgress: null, pendingInitialMembers: 0 };
  const appTier = appState.tier;
  const appDev = appState.devInProgress;
  const v1DevCost = getMemberAppDevCost('v1_lite', appTier, state.personaId);
  const v2UpgradeCost = getMemberAppDevCost('v2_native', appTier, state.personaId);

  const autoAllowed = canEnableAutoOperate(state);
  const lockedRate = state.lockedStrategy?.roomPrice ?? preview.effectiveAdr;
  const lockedOtaPct = Math.round(
    (state.lockedStrategy?.otaShareRatio ?? (remAfterGroup > 0 ? preview.otaCap / remAfterGroup : 0)) *
      100,
  );

  const upcomingMilestone = [
    MILESTONE_INFO.bill_day_10,
    MILESTONE_INFO.bill_day_20,
    MILESTONE_INFO.quarter_festival,
  ].find((ms) => ms.day >= cycleDay && ms.day - cycleDay <= 2);

  const upcomingLabel = upcomingMilestone
    ? state.isEndless && upcomingMilestone.day === 10
      ? pickText(UI_TEXT.endlessExam10Short, lang)
      : state.isEndless && upcomingMilestone.day === 20
        ? pickText(UI_TEXT.endlessExam20Short, lang)
        : pickText(upcomingMilestone.shortLabel, lang)
    : null;

  const riskPillClass =
    preview.risk.level === 'gouge'
      ? 'coral'
      : preview.risk.level === 'dumping'
        ? 'amber'
        : preview.risk.level === 'premium'
          ? 'cyan'
          : 'lime';

  const snapToFairPrice = () => {
    playTick();
    const snapped = Math.min(
      preview.adrCeiling,
      Math.max(MIN_ADR, Math.round(preview.marketFairPrice / ADR_STEP) * ADR_STEP),
    );
    onUpdateDecision({ adr: snapped });
  };

  const applyQuotaPreset = (mode: 'all_ota' | 'balanced' | 'private_only') => {
    if (preview.otaLocked) return;
    if (appTier === 'none' && mode !== 'all_ota') return;
    playTick();
    if (mode === 'all_ota') {
      onUpdateDecision({ otaQuota: remAfterGroup });
    } else if (mode === 'private_only') {
      onUpdateDecision({ otaQuota: 0 });
    } else {
      const reserve = Math.min(remAfterGroup, Math.max(2, Math.round(state.memberPool * 0.25)));
      onUpdateDecision({ otaQuota: Math.max(0, remAfterGroup - reserve) });
    }
  };

  const diffPct = Math.round(
    ((preview.effectiveAdr - preview.marketFairPrice) / Math.max(1, preview.marketFairPrice)) * 100,
  );

  return (
    <section className="dock-body phase-enter" aria-label={lang === 'en' ? 'Operations Console' : '今日经营控制台'}>
      {/* Circuit Breaker Alert Banner */}
      {state.autoCircuitBreakerAlert && (
        <div
          id="auto-circuit-breaker-banner"
          className="glass-card coral-edge"
          style={{ padding: '7px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}
        >
          <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--coral)', lineHeight: 1.4 }}>
            {pickText(state.autoCircuitBreakerAlert.message, lang)}
          </span>
          <button
            id="dismiss-auto-alert-btn"
            type="button"
            className="preset-btn"
            style={{ flexShrink: 0, minHeight: '24px', padding: '0 7px' }}
            onClick={onDismissAutoAlert}
          >
            {lang === 'en' ? 'OK' : '知悉'}
          </button>
        </div>
      )}

      {/* Auto-Operate Control Bar */}
      <div className={`auto-operate-bar ${state.autoOperateEnabled ? 'active' : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', minWidth: 0 }}>
          <button
            id="toggle-auto-operate-btn"
            type="button"
            className={`preset-btn ${state.autoOperateEnabled ? 'active' : ''}`}
            disabled={!autoAllowed}
            title={!autoAllowed ? pickText(UI_TEXT.autoOperateUnlockHint, lang) : undefined}
            onClick={() => {
              playTick();
              onToggleAutoOperate();
            }}
          >
            {pickText(UI_TEXT.autoOperateBtn, lang)}
            {state.autoOperateEnabled
              ? ` · ¥${lockedRate} / OTA ${lockedOtaPct}%`
              : !autoAllowed
                ? ` (${pickText(UI_TEXT.autoOperateUnlockHint, lang)})`
                : ''}
          </button>
        </div>
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '11px',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            userSelect: 'none',
          }}
        >
          <input
            id="auto-stop-big-market-checkbox"
            type="checkbox"
            checked={state.autoStopOnBigMarket}
            onChange={(e) => onSetAutoStopBigMarket(e.target.checked)}
          />
          {pickText(UI_TEXT.autoStopBigMarketLabel, lang)}
        </label>
      </div>

      {/* Endless Morning Alerts */}
      {(state.morningAlerts ?? []).length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {(state.morningAlerts ?? []).map((alert, idx) => {
            const text = pickText(alert, lang);
            const isDebit =
              text.includes(' -¥') ||
              text.includes('扣款') ||
              text.includes('Debit') ||
              text.includes('流失') ||
              text.includes('违约') ||
              text.includes('熔断');
            return (
              <div
                key={idx}
                id={`morning-alert-${idx}`}
                className={`pill ${isDebit ? 'coral' : 'amber'}`}
                style={{ whiteSpace: 'normal', lineHeight: 1.4, padding: '5px 8px' }}
              >
                {text}
              </div>
            );
          })}
        </div>
      )}

      {/* Milestone, Renovation Closure & Morning Briefing Chip */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
        <span className="pill" style={{ whiteSpace: 'normal', lineHeight: 1.35 }}>
          📰 {pickText(schedule.morningHeadlineI18n, lang)}
        </span>
        {upcomingMilestone && upcomingLabel && (
          <span className="pill amber">
            {upcomingMilestone.day === cycleDay ? '🚨 ' : `⏳ D${state.day + (upcomingMilestone.day - cycleDay)} `}
            {upcomingLabel}
          </span>
        )}
        {preview.renovationClosedRooms > 0 && (
          <span id="renovation-closed-notice" className="pill coral tabular">
            🛠️ {lang === 'en' ? `Reno Closed ${preview.renovationClosedRooms}R` : `改造停售 ${preview.renovationClosedRooms}间`}
          </span>
        )}
      </div>

      {/* Group Offer */}
      {schedule.groupOffer && (
        <div className={`glass-card ${decision.acceptGroup ? 'cyan-edge' : ''}`}>
          <div className="card-row-between">
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#0369a1' }}>
                🚌 {pickText(UI_TEXT.groupOfferTitle, lang)}：
                {schedule.groupOffer.clientNameI18n
                  ? pickText(schedule.groupOffer.clientNameI18n, lang)
                  : schedule.groupOffer.clientName}
              </div>
              <div className="tabular" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                {schedule.groupOffer.rooms} {pickText(UI_TEXT.roomsUnit, lang)} × ¥{schedule.groupOffer.pricePerRoom} ·{' '}
                {lang === 'en' ? '0% Fee' : '免抽成'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
              <button
                id="group-decline-btn"
                type="button"
                className={`preset-btn ${!decision.acceptGroup ? 'active' : ''}`}
                onClick={() => {
                  playTick();
                  onUpdateDecision({ acceptGroup: false });
                }}
              >
                {pickText(UI_TEXT.groupDecline, lang)}
              </button>
              <button
                id="group-accept-btn"
                type="button"
                className={`preset-btn ${decision.acceptGroup ? 'active' : ''}`}
                onClick={() => {
                  playTick();
                  onUpdateDecision({ acceptGroup: true });
                }}
              >
                {pickText(UI_TEXT.groupAccept, lang)} ({schedule.groupOffer.rooms})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Room Price Control */}
      <div className="glass-card lime-edge" style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
        <div className="card-row-between">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
            <span className="kicker">{pickText(UI_TEXT.roomPriceLabel, lang)}</span>
            <span className="tabular" style={{ fontSize: '21px', fontWeight: 800, color: 'var(--lime-bright)' }}>
              ¥{preview.effectiveAdr}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <span className={`pill ${riskPillClass}`}>
              {lang === 'en' ? preview.risk.labelEn : preview.risk.label}
            </span>
            <button
              id="snap-fair-price-btn"
              type="button"
              className="preset-btn"
              onClick={snapToFairPrice}
            >
              {pickText(UI_TEXT.snapFairPrice, lang)} ¥{preview.marketFairPrice}
            </button>
          </div>
        </div>

        <div className="card-row-between" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
          <span>
            {diffPct === 0
              ? lang === 'en'
                ? '= Fair market rate'
                : '＝ 贴合今日参考价'
              : diffPct > 0
                ? lang === 'en'
                  ? `+${diffPct}% vs fair`
                  : `高于参考价 +${diffPct}%`
                : lang === 'en'
                  ? `-${Math.abs(diffPct)}% vs fair`
                  : `低于参考价 ${Math.abs(diffPct)}%`}
          </span>
          <span className="tabular">¥{MIN_ADR}~¥{preview.adrCeiling}</span>
        </div>

        <div className="slider-row">
          <button
            id="adr-minus-btn"
            type="button"
            className="stepper-btn"
            aria-label="-10 ADR"
            disabled={preview.effectiveAdr <= MIN_ADR}
            onClick={() => {
              playTick();
              onUpdateDecision({ adr: preview.effectiveAdr - ADR_STEP });
            }}
          >
            -10
          </button>
          <input
            id="adr-slider"
            type="range"
            className="tactical-slider"
            aria-label={pickText(UI_TEXT.roomPriceLabel, lang)}
            min={MIN_ADR}
            max={preview.adrCeiling}
            step={ADR_STEP}
            value={preview.effectiveAdr}
            onChange={(e) => onUpdateDecision({ adr: Number(e.target.value) })}
          />
          <button
            id="adr-plus-btn"
            type="button"
            className="stepper-btn"
            aria-label="+10 ADR"
            disabled={preview.effectiveAdr >= preview.adrCeiling}
            onClick={() => {
              playTick();
              onUpdateDecision({ adr: preview.effectiveAdr + ADR_STEP });
            }}
          >
            +10
          </button>
        </div>

        {preview.adrCeiling < MAX_ADR && (
          <div className="pill amber" style={{ alignSelf: 'flex-start' }}>
            {lang === 'en' ? `Cap ¥${preview.adrCeiling}` : `限价上限 ¥${preview.adrCeiling}`}
          </div>
        )}
      </div>

      {/* OTA Quota Control + Weight Game Theory + Inline Member App Gate */}
      <div
        className={`glass-card ${preview.otaLocked || otaWarning.level === 'low' ? 'amber-edge' : otaWarning.level === 'peak_danger' || otaWarning.level === 'gold_breach' ? 'coral-edge' : ''}`}
        style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}
      >
        <div className="card-row-between" style={{ gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0, flexWrap: 'wrap' }}>
            <span className="kicker">{pickText(UI_TEXT.otaQuotaLabel, lang)}</span>
            <span
              id="ota-weight-badge"
              className={`pill ${otaExposure.frozenByTycoon ? '' : otaExposure.tier.tone} tabular`}
              style={{ fontSize: '10px', padding: '1px 6px' }}
            >
              {otaExposure.frozenByTycoon
                ? `${pickText(UI_TEXT.otaWeightPrefix, lang)}：${pickText(UI_TEXT.otaWeightFrozenLabel, lang)}`
                : `${pickText(UI_TEXT.otaWeightPrefix, lang)}：${pickText(otaExposure.tier.label, lang)} ${otaExposure.effectiveWeight} (${otaExposure.exposureMult.toFixed(2)}x)`}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '5px', fontSize: '11px', flexShrink: 0 }} className="tabular">
            <span style={{ color: '#b45309', fontWeight: 700 }}>
              {pickText(UI_TEXT.otaQuotaAllocated, lang)} {preview.otaCap}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>|</span>
            <span
              style={{
                color: appTier === 'none' ? 'var(--text-muted)' : 'var(--lime-bright)',
                fontWeight: 700,
              }}
            >
              {pickText(UI_TEXT.otaQuotaMembers, lang)} {preview.reservedForMembers}
              {appTier === 'none' ? (lang === 'en' ? ' (Walk-in only)' : ' (仅散客)') : ''}
            </span>
          </div>
        </div>

        {/* Inline Member App Lock / V1->V2 Upgrade Prompt */}
        {appTier === 'none' && (
          <div id="dock-member-app-card" className="member-app-card" style={{ marginBottom: 0 }}>
            <div className="card-row-between" style={{ gap: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#1d4ed8' }}>
                📱 {appDev
                  ? lang === 'en'
                    ? `Building Lite Loyalty App · ${appDev.daysLeft}d left`
                    : `基础会员小程序研发中 · 剩 ${appDev.daysLeft} 天 (待导入 ${appState.pendingInitialMembers} 粉)`
                  : pickText(UI_TEXT.memberAppLockedHint, lang)}
              </span>
              {!appDev && (
                <button
                  id="dock-build-v1-app-btn"
                  type="button"
                  className="preset-btn active"
                  style={{ flexShrink: 0, minHeight: '26px', padding: '0 8px' }}
                  disabled={state.cash < v1DevCost}
                  onClick={() => onStartMemberAppDev('v1_lite')}
                >
                  {pickText(UI_TEXT.memberAppBuildV1Btn, lang)} · ¥{v1DevCost.toLocaleString()}
                </button>
              )}
            </div>
          </div>
        )}

        {appTier === 'v1_lite' && state.memberPool >= 100 && (
          <div id="dock-member-app-cap-card" className="member-app-card" style={{ marginBottom: 0 }}>
            <div className="card-row-between" style={{ gap: '6px' }}>
              <span className="tabular" style={{ fontSize: '11px', fontWeight: 700, color: '#b45309' }}>
                ⚠️ {appDev
                  ? lang === 'en'
                    ? `Upgrading Native App V2 · ${appDev.daysLeft}d left`
                    : `独立会员 App V2 研发中 · 剩 ${appDev.daysLeft} 天`
                  : lang === 'en'
                    ? `V1 Pool ${Math.round(state.memberPool)}/${MEMBER_APP_CONFIG.v1_lite.memberPoolCap} (Near Cap)`
                    : `会员池 ${Math.round(state.memberPool)}/${MEMBER_APP_CONFIG.v1_lite.memberPoolCap} 即将触顶`}
              </span>
              {!appDev && (
                <button
                  id="dock-upgrade-v2-app-btn"
                  type="button"
                  className="preset-btn active"
                  style={{ flexShrink: 0, minHeight: '26px', padding: '0 8px' }}
                  disabled={state.cash < v2UpgradeCost}
                  onClick={() => onStartMemberAppDev('v2_native')}
                >
                  {pickText(UI_TEXT.memberAppUpgradeV2Btn, lang)} · ¥{v2UpgradeCost.toLocaleString()}
                </button>
              )}
            </div>
          </div>
        )}

        {preview.otaLocked && (
          <div
            id="tycoon-ota-lock-notice"
            data-lock-reason={hasEndlessTitle(state, 'ota_terminator') ? 'ota_terminator' : 'tycoon'}
            className="pill amber"
            style={{ whiteSpace: 'normal', lineHeight: 1.35 }}
          >
            {hasEndlessTitle(state, 'ota_terminator')
              ? `⚔️ ${pickText(UI_TEXT.otaTerminatorNotice, lang)}`
              : `🏢 ${pickText(UI_TEXT.tycoonOtaNotice, lang)}`}
          </div>
        )}

        {otaWarning.level !== 'none' && otaWarning.message && (
          <div
            id="ota-weight-warning"
            data-warning-level={otaWarning.level}
            className={`pill ${otaWarning.level === 'low' ? 'amber' : 'coral'}`}
            style={{ whiteSpace: 'normal', lineHeight: 1.35 }}
          >
            {pickText(otaWarning.message, lang)}
          </div>
        )}

        {!preview.otaLocked &&
          state.otaQuotaCommitment &&
          state.day <= state.otaQuotaCommitment.endDay &&
          (() => {
            const minRooms = Math.ceil(
              preview.availableRooms * state.otaQuotaCommitment.minOtaRatio,
            );
            const isBreach = preview.otaCap < minRooms;
            return (
              <div
                id="ota-commitment-notice"
                className={`pill ${isBreach ? 'coral' : 'amber'}`}
                style={{ whiteSpace: 'normal', lineHeight: 1.35 }}
              >
                {isBreach
                  ? lang === 'en'
                    ? `⚠️ Below guaranteed OTA share (${minRooms} rooms)! Opening now will pay ¥${state.otaQuotaCommitment.penaltyCash.toLocaleString()} penalty.`
                    : `⚠️ 当前 OTA 配额低于保底要求（需 ≥${minRooms} 间），开店将赔付 ¥${state.otaQuotaCommitment.penaltyCash.toLocaleString()} 违约金！`
                  : lang === 'en'
                    ? `🤝 Active OTA Commitment: Keep OTA ≥ ${minRooms} rooms through D${state.otaQuotaCommitment.endDay}`
                    : `🤝 平台对赌协议中：须保持 OTA ≥ ${minRooms} 间（至 D${state.otaQuotaCommitment.endDay}）`}
              </div>
            );
          })()}

        <div className="slider-row">
          <button
            id="ota-minus-btn"
            type="button"
            className="stepper-btn"
            aria-label="-1 OTA"
            disabled={preview.otaLocked || preview.otaCap <= 0}
            onClick={() => {
              playTick();
              onUpdateDecision({ otaQuota: preview.otaCap - 1 });
            }}
          >
            -1
          </button>
          <input
            id="ota-quota-slider"
            type="range"
            className="tactical-slider amber-thumb"
            aria-label={pickText(UI_TEXT.otaQuotaLabel, lang)}
            min={0}
            max={remAfterGroup}
            step={1}
            disabled={preview.otaLocked}
            value={preview.otaCap}
            onChange={(e) => onUpdateDecision({ otaQuota: Number(e.target.value) })}
          />
          <button
            id="ota-plus-btn"
            type="button"
            className="stepper-btn"
            aria-label="+1 OTA"
            disabled={preview.otaLocked || preview.otaCap >= remAfterGroup}
            onClick={() => {
              playTick();
              onUpdateDecision({ otaQuota: preview.otaCap + 1 });
            }}
          >
            +1
          </button>
        </div>

        {!preview.otaLocked && (
          <>
            <div className="preset-row">
              <button
                id="preset-all-ota"
                type="button"
                className={`preset-btn ${preview.otaCap === remAfterGroup ? 'active' : ''}`}
                onClick={() => applyQuotaPreset('all_ota')}
              >
                {pickText(UI_TEXT.presetAllOta, lang)}
              </button>
              <button
                id="preset-balanced"
                type="button"
                className="preset-btn"
                disabled={appTier === 'none'}
                onClick={() => applyQuotaPreset('balanced')}
              >
                {pickText(UI_TEXT.presetBalanced, lang)}
              </button>
              <button
                id="preset-private-only"
                type="button"
                className={`preset-btn ${preview.otaCap === 0 ? 'active' : ''}`}
                disabled={appTier === 'none'}
                onClick={() => applyQuotaPreset('private_only')}
              >
                {pickText(UI_TEXT.presetPrivateOnly, lang)}
              </button>
            </div>

            <div className="ota-tools-row">
              <button
                id="buy-ota-cpc-btn"
                type="button"
                className={`preset-btn ${cpcBoostDaysLeft > 0 ? 'active' : ''}`}
                disabled={cpcCooldownLeft > 0 || state.cash < cpcCost}
                onClick={onBuyOtaCpcBoost}
              >
                {cpcBoostDaysLeft > 0
                  ? `${pickText(UI_TEXT.otaCpcActiveBadge, lang)} (${cpcBoostDaysLeft}d)`
                  : cpcCooldownLeft > 0
                    ? `${pickText(UI_TEXT.otaCpcBtn, lang)} (${lang === 'en' ? `CD ${cpcCooldownLeft}d` : `冷却${cpcCooldownLeft}天`})`
                    : `${pickText(UI_TEXT.otaCpcBtn, lang)} · ¥${cpcCost.toLocaleString()}`}
              </button>
              <button
                id="sign-ota-gold-btn"
                type="button"
                className={`preset-btn ${goldDaysLeft > 0 ? 'active' : ''}`}
                disabled={goldDaysLeft > 0 || goldCooldownLeft > 0 || state.cash < goldSignFee}
                onClick={onSignOtaGoldContract}
              >
                {goldDaysLeft > 0
                  ? `${pickText(UI_TEXT.otaGoldActiveBadge, lang)} (${goldDaysLeft}d · ≥${Math.round(OTA_WEIGHT_CONFIG.goldContractMinQuotaRatio * 100)}%)`
                  : goldCooldownLeft > 0
                    ? `${pickText(UI_TEXT.otaGoldBtn, lang)} (${lang === 'en' ? `CD ${goldCooldownLeft}d` : `冷却${goldCooldownLeft}天`})`
                    : `${pickText(UI_TEXT.otaGoldBtn, lang)} · ¥${goldSignFee.toLocaleString()}`}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Daily Staffing Mode */}
      <div
        className="glass-card"
        style={{ display: 'flex', flexDirection: 'column', gap: '5px', padding: '8px 10px' }}
      >
        <div className="card-row-between">
          <span className="kicker">{pickText(UI_TEXT.staffingTitle, lang)}</span>
          <span
            style={{
              fontSize: '10.5px',
              fontWeight: 600,
              color:
                preview.staffMode === 'lean' && preview.estOccHigh >= 0.72
                  ? '#b45309'
                  : preview.staffMode === 'premium'
                    ? 'var(--lime-bright)'
                    : 'var(--text-muted)',
            }}
          >
            {pickText(STAFFING_MODES[preview.staffMode].shortHintI18n, lang)}
          </span>
        </div>
        <div className="preset-row">
          {STAFFING_MODE_LIST.map((mode) => (
            <button
              key={mode.id}
              id={`staff-mode-${mode.id}`}
              type="button"
              className={`preset-btn ${preview.staffMode === mode.id ? 'active' : ''}`}
              onClick={() => {
                playTick();
                onUpdateDecision({ staffMode: mode.id });
              }}
            >
              {mode.icon} {pickText(mode.labelI18n, lang)}
            </button>
          ))}
        </div>
      </div>

      {/* STRICTLY ONLY Expected Occupancy (NO expected profit!) */}
      <div
        className="glass-card card-row-between"
        style={{ padding: '8px 12px', background: '#f1f6fd' }}
      >
        <div>
          <div className="hud-label">{pickText(UI_TEXT.expectedOccupancyTitle, lang)}</div>
          <div className="tabular" style={{ fontSize: '14px', fontWeight: 800, color: 'var(--lime-bright)' }}>
            {Math.round(preview.estOccLow * 100)}% ~ {Math.round(preview.estOccHigh * 100)}%
          </div>
        </div>
        <span className="pill cyan tabular">
          {preview.estRoomsLow} ~ {preview.estRoomsHigh} / {preview.totalRooms} {pickText(UI_TEXT.roomsUnit, lang)}
        </span>
      </div>

      <button
        id="confirm-decision-btn"
        type="button"
        className="btn-lime"
        onClick={state.autoOperateEnabled && autoAllowed ? onRunAutoOperateStep : onConfirmDecision}
      >
        {state.autoOperateEnabled && autoAllowed
          ? lang === 'en'
            ? '⚡ Run Auto-Operate →'
            : '⚡ 托管推进营业 →'
          : pickText(UI_TEXT.openBusinessBtn, lang)}
      </button>
    </section>
  );
}
