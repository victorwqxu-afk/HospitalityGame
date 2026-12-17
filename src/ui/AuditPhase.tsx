import { useState } from 'react';
import {
  AMENITY_CONFIG,
  DEFAULT_AMENITIES,
  getStarRepositioningEffectiveCost,
  type AmenityBuildActionId,
  type AmenityToggleTarget,
} from '../data/amenities';
import {
  BRANCH_CONFIG,
  BRANCH_DIRECTIVES,
  BRANCH_MANAGER_STYLES,
  BRANCH_TARGETS,
  type BranchDirective,
  type BranchFinancingMode,
  type BranchManagerStyle,
} from '../data/branchConfig';
import { getEndlessTitleModifiers } from '../data/endlessTitles';
import {
  ENDLESS_V2_BALANCE,
  getScaledStarRepositioningBaseCost,
  getStarRepositioningDemandDecay,
} from '../data/endlessV2';
import {
  DEFAULT_FNB_STATE,
  FNB_CHEF_LIST,
  FNB_CONFIG,
  FNB_INGREDIENT_LIST,
  FNB_POSITIONING_LIST,
  type FnbChefTier,
  type FnbIngredientMode,
  type FnbPositioning,
} from '../data/fnbConfig';
import { PERSONAS } from '../data/personas';
import {
  ROOM_UPGRADE_LIST,
  getRoomUpgradeProgress,
  type RoomUpgradeId,
} from '../data/roomUpgrades';
import { getBranchExpansionQuote } from '../engine/branchSystem';
import {
  BRIDGE_LOAN_CASH_THRESHOLD,
  BRIDGE_LOAN_PRINCIPAL,
  BRIDGE_LOAN_REPAY,
  BRIDGE_LOAN_TERM_DAYS,
  MAX_DAYS,
} from '../engine/constants';
import { getNextExpansionOffer, getTotalRooms } from '../engine/expansions';
import {
  MAINTENANCE_BALANCE,
  estimateMaintenanceIncrease,
  getNextMaintenancePoints,
  getRepairCostBreakdown,
} from '../engine/maintenanceSystem';
import {
  MEMBER_APP_CONFIG,
  getMemberAppDevCost,
} from '../engine/memberAppSystem';
import {
  MEMBER_SYSTEM_CONFIG,
  canRunMemberPromo,
  getMemberPromoCostMultiplier,
} from '../engine/memberSystem';
import { generateNightReviews } from '../engine/reviews';
import type {
  ExpansionActionId,
  GameState,
  MarketingActionId,
  UpgradeId,
} from '../engine/types';
import { MARKETING_ACTION_LIST, UPGRADE_LIST } from '../engine/upgrades';
import { pickText, UI_TEXT } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';

interface AuditPhaseProps {
  state: GameState;
  onBuyUpgrade: (id: UpgradeId) => void;
  onStartRoomUpgradeBatch: (upgradeId: RoomUpgradeId, batch: 5 | 10 | 'all') => void;
  onBuildAmenity: (amenityId: AmenityBuildActionId) => void;
  onToggleAmenityPublicPass: (target: AmenityToggleTarget) => void;
  onBuildFnbRestaurant: () => void;
  onSetFnbConfig: (
    patch: Partial<{
      positioning: FnbPositioning;
      ingredientMode: FnbIngredientMode;
      chefTier: FnbChefTier;
      bundleWithRooms: boolean;
    }>,
  ) => void;
  onOpenBranch: (targetId: string, financingMode: BranchFinancingMode) => void;
  onStartBranchExpansion: (branchId: string) => void;
  onUpdateBranchSettings: (
    branchId: string,
    patch: Partial<{ managerStyle: BranchManagerStyle; directive: BranchDirective }>,
  ) => void;
  onStartMemberAppDev: (targetTier: 'v1_lite' | 'v2_native') => void;
  onRunMarketing: (id: MarketingActionId) => void;
  onRunExpansion: (id: ExpansionActionId) => void;
  onBuyStarRepositioning: () => void;
  onAcquireAnnex: () => void;
  onReplyReview: (index: number) => void;
  onRunMaintenance: () => void;
  onTakeBridgeLoan: () => void;
  onAdvanceDay: () => void;
}

const EXPANSION_ORDER: ExpansionActionId[] = ['expand_rooms', 'renovate_rooms'];

type AuditTabId = 'scale' | 'upgrades' | 'amenities' | 'fnb' | 'marketing' | 'heavy';

export function AuditPhase({
  state,
  onBuyUpgrade,
  onStartRoomUpgradeBatch,
  onBuildAmenity,
  onToggleAmenityPublicPass,
  onBuildFnbRestaurant,
  onSetFnbConfig,
  onOpenBranch,
  onStartBranchExpansion,
  onUpdateBranchSettings,
  onStartMemberAppDev,
  onRunMarketing,
  onRunExpansion,
  onBuyStarRepositioning,
  onAcquireAnnex,
  onReplyReview,
  onRunMaintenance,
  onTakeBridgeLoan,
  onAdvanceDay,
}: AuditPhaseProps) {
  const lang = useMetaStore((s) => s.language);
  const [activeTab, setActiveTab] = useState<AuditTabId>('scale');
  const [showLedger, setShowLedger] = useState(false);
  const [showPomecBreakdown, setShowPomecBreakdown] = useState(false);

  const audit = state.lastAudit;
  if (!audit) return null;

  const canBorrow =
    !state.bridgeLoan &&
    state.cash < BRIDGE_LOAN_CASH_THRESHOLD &&
    (state.isEndless || state.day <= MAX_DAYS - BRIDGE_LOAN_TERM_DAYS);

  const titleMods = getEndlessTitleModifiers(state);
  const bridgeRepayAmount =
    BRIDGE_LOAN_PRINCIPAL +
    Math.round((BRIDGE_LOAN_REPAY - BRIDGE_LOAN_PRINCIPAL) * titleMods.bridgeLoanInterestMultiplier);

  const netPositive = audit.netCashChange >= 0;
  const persona = PERSONAS[state.personaId];
  const reviews = generateNightReviews(state, audit);

  const repairPoints = getNextMaintenancePoints(state.facilityCondition);
  const pomec = getRepairCostBreakdown(state, repairPoints);
  const canMaintain =
    !state.maintenanceUsedToday &&
    state.cash >= pomec.totalCost &&
    state.facilityCondition < 99.5;
  const canInvest = state.isEndless || state.day < MAX_DAYS;
  const starDecay = state.isEndless ? getStarRepositioningDemandDecay(state) : 0;
  const totalRooms = getTotalRooms(state);
  const am = state.amenities ?? DEFAULT_AMENITIES;
  const starCost = getStarRepositioningEffectiveCost(state);
  const starBaseScaled = getScaledStarRepositioningBaseCost(state);
  const promoMult = getMemberPromoCostMultiplier(state.memberPool);

  const fnb = state.fnbState ?? DEFAULT_FNB_STATE;
  const appState = state.memberAppState ?? { tier: 'none', devInProgress: null, pendingInitialMembers: 0 };
  const branches = state.branches ?? [];
  const canOpenMoreBranches = branches.length < BRANCH_CONFIG.maxBranches;

  const v1Cost = getMemberAppDevCost('v1_lite', appState.tier, state.personaId);
  const v2Cost = getMemberAppDevCost('v2_native', appState.tier, state.personaId);

  const fnbNetProfit = audit.fnbNetProfit ?? audit.restaurantProfit;
  const trevPAR = audit.trevPAR ?? audit.revPAR;

  return (
    <section className="dock-body phase-enter">
      {(state.morningAlerts ?? []).length > 0 && (
        <div id="audit-morning-alerts" className="glass-card amber-edge" style={{ padding: '8px 10px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            {(state.morningAlerts ?? []).map((msg, idx) => (
              <div key={idx} style={{ fontSize: '11px', fontWeight: 700, color: '#92400e', lineHeight: 1.35 }}>
                {pickText(msg, lang)}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Night Profit Card */}
      <article className={`glass-card ${netPositive ? 'lime-edge' : 'coral-edge'}`}>
        <div className="card-row-between">
          <div>
            <div className="kicker">
              {pickText(UI_TEXT.nightSummaryTitle, lang).replace('{day}', String(audit.day))}
            </div>
            <div
              className="tabular"
              style={{
                fontSize: '25px',
                fontWeight: 900,
                color: netPositive ? 'var(--lime-bright)' : 'var(--coral)',
              }}
            >
              {netPositive ? '+' : ''}¥{audit.netCashChange.toLocaleString()}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <span className="pill lime tabular">
                {pickText(UI_TEXT.revparLabel, lang)} ¥{audit.revPAR}
              </span>
              {trevPAR > audit.revPAR && (
                <span id="audit-trevpar-pill" className="pill cyan tabular">
                  {pickText(UI_TEXT.trevparLabel, lang)} ¥{trevPAR}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <span
                className={`pill tabular ${
                  audit.ratingDelta > 0 ? 'lime' : audit.ratingDelta < 0 ? 'coral' : ''
                }`}
              >
                {audit.ratingDelta >= 0 ? '+' : ''}
                {audit.ratingDelta.toFixed(2)}★
              </span>
              {appState.tier !== 'none' && (
                <span className="pill cyan tabular">
                  {lang === 'en' ? 'Members' : '会员'} {audit.memberPoolDelta >= 0 ? '+' : ''}
                  {audit.memberPoolDelta.toFixed(1)}
                </span>
              )}
              {fnb.built && (
                <span className={`pill ${fnbNetProfit >= 0 ? 'amber' : 'coral'} tabular`}>
                  🍽️ {fnbNetProfit >= 0 ? '+' : ''}¥{fnbNetProfit.toLocaleString()}
                </span>
              )}
              {audit.branchProfit !== 0 && (
                <span className={`pill ${audit.branchProfit >= 0 ? 'lime' : 'coral'} tabular`}>
                  🏢 {audit.branchProfit >= 0 ? '+' : ''}¥{audit.branchProfit.toLocaleString()}
                </span>
              )}
              {audit.ancillaryProfit > 0 && (
                <span className="pill amber tabular">
                  💼 +¥{audit.ancillaryProfit.toLocaleString()}
                </span>
              )}
              {audit.clearanceSold > 0 && (
                <span className="pill cyan tabular">
                  🌙 +{audit.clearanceSold}
                </span>
              )}
              {(audit.pointsFreeRooms ?? 0) > 0 && (
                <span className="pill amber tabular">
                  🎁 {lang === 'en' ? `Free Pts ×${audit.pointsFreeRooms}` : `积分免房 ×${audit.pointsFreeRooms}`}
                </span>
              )}
              {(audit.amenityRevenue ?? 0) > 0 && (
                <span className="pill cyan tabular">
                  🧖 {lang === 'en' ? 'Wellness' : '康体'} +¥{audit.amenityRevenue.toLocaleString()}
                </span>
              )}
              {(audit.otaWeightDelta ?? 0) !== 0 && (
                <span className={`pill ${(audit.otaWeightDelta ?? 0) > 0 ? 'lime' : 'coral'} tabular`}>
                  ⚖️ OTA {(audit.otaWeightDelta ?? 0) > 0 ? '+' : ''}{audit.otaWeightDelta}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Income vs Expense Bar */}
        {(() => {
          const totalInflow =
            audit.revenue +
            (audit.fnbRevenue ?? Math.max(0, audit.restaurantProfit)) +
            Math.max(0, audit.branchProfit) +
            audit.ancillaryProfit +
            (audit.amenityRevenue ?? 0);
          const totalOutflow =
            audit.commission +
            audit.vc +
            audit.fc +
            (audit.fnbCost ?? 0) +
            Math.max(0, -audit.branchProfit) +
            (audit.turnoverRent ?? 0) +
            (audit.ffeReserve ?? 0) +
            (audit.engineeringFee ?? 0) +
            (audit.memberAppItOpex ?? 0) +
            (audit.crmMaintenanceCost ?? 0) +
            (audit.memberPerkCost ?? 0) +
            (audit.amenityOpex ?? 0) +
            audit.otaCommitmentPenalty +
            (audit.otaGoldContractPenalty ?? 0);
          const totalFlow = Math.max(1, totalInflow + totalOutflow);
          const inflowPct = Math.round((totalInflow / totalFlow) * 100);
          return (
            <div className="cashflow-bar-wrap">
              <div className="card-row-between" style={{ fontSize: '10.5px', fontWeight: 700 }}>
                <span style={{ color: 'var(--lime-bright)' }}>
                  {lang === 'en' ? 'Total Inflow' : '总进账'} ¥{totalInflow.toLocaleString()}
                </span>
                <span style={{ color: '#b45309' }}>
                  {lang === 'en' ? 'Operating Cost' : '总营业支出'} ¥{totalOutflow.toLocaleString()}
                </span>
              </div>
              <div className="cashflow-bar-track">
                <div className="cashflow-bar-in" style={{ width: `${inflowPct}%` }} />
                <div className="cashflow-bar-out" style={{ width: `${100 - inflowPct}%` }} />
              </div>
            </div>
          );
        })()}

        {audit.coachingTip && (
          <div
            className="pill amber"
            style={{
              marginTop: '7px',
              whiteSpace: 'normal',
              lineHeight: 1.4,
              padding: '5px 8px',
            }}
          >
            💡 {audit.coachingTipI18n ? pickText(audit.coachingTipI18n, lang) : audit.coachingTip}
          </div>
        )}

        <button
          id="toggle-ledger-btn"
          type="button"
          className="preset-btn"
          style={{ width: '100%', marginTop: '8px' }}
          onClick={() => setShowLedger((v) => !v)}
        >
          {pickText(showLedger ? UI_TEXT.toggleLedgerHide : UI_TEXT.toggleLedgerShow, lang)}
        </button>

        {showLedger && (
          <div style={{ marginTop: '8px' }}>
            <table className="ledger-table" aria-label="Night Ledger">
              <tbody>
                <tr>
                  <td>
                    {lang === 'en'
                      ? `Rooms Sold (Grp ${audit.groupSold} / OTA ${audit.otaSold} / Mem ${audit.memberSold} / Walk ${audit.walkinSold}${audit.clearanceSold > 0 ? ` / Clear ${audit.clearanceSold}` : ''})`
                      : `售出客房（团${audit.groupSold} / OTA${audit.otaSold} / 会员${audit.memberSold} / 散${audit.walkinSold}${audit.clearanceSold > 0 ? ` / 尾房${audit.clearanceSold}` : ''}）`}
                  </td>
                  <td>
                    {audit.roomsSold}/{audit.totalRooms} ({Math.round(audit.occ * 100)}%)
                  </td>
                </tr>
                <tr>
                  <td>
                    {lang === 'en'
                      ? `Room Revenue (Saved ¥${audit.commissionSavedByMembers.toLocaleString()} fees${audit.memberCashflowFrozen && audit.memberSold > 0 ? ' · Prepaid Mem ¥0' : ''})`
                      : `总房费营收（直订省佣金 ¥${audit.commissionSavedByMembers.toLocaleString()}${audit.memberCashflowFrozen && audit.memberSold > 0 ? ' · 储值卡冻结会员¥0' : ''}）`}
                  </td>
                  <td style={{ color: 'var(--lime-bright)' }}>+¥{audit.revenue.toLocaleString()}</td>
                </tr>
                {audit.clearanceRevenue > 0 && (
                  <tr>
                    <td>
                      ＋ {lang === 'en' ? `Midnight Clearance (${audit.clearanceSold} rooms)` : `午夜盲盒尾房甩卖 (${audit.clearanceSold} 间)`}
                    </td>
                    <td style={{ color: '#0369a1' }}>+¥{audit.clearanceRevenue.toLocaleString()}</td>
                  </tr>
                )}
                {(audit.pointsFreeRooms ?? 0) > 0 && (
                  <tr>
                    <td>
                      🎁 {lang === 'en'
                        ? `Points Free-Room Redemption (${audit.pointsFreeRooms}R · ¥0 fee, -¥${(audit.pointsRedemptionLostRevenue ?? 0).toLocaleString()} value)`
                        : `积分免房兑换 (${audit.pointsFreeRooms} 间 · 免房费 ¥0，让渡 ¥${(audit.pointsRedemptionLostRevenue ?? 0).toLocaleString()})`}
                    </td>
                    <td style={{ color: '#b45309' }}>¥0</td>
                  </tr>
                )}
                <tr>
                  <td>
                    － {lang === 'en' ? 'OTA Commission' : 'OTA 抽佣'} ({Math.round(audit.effectiveOtaCommissionRate * 100)}%)
                  </td>
                  <td style={{ color: 'var(--coral)' }}>-¥{audit.commission.toLocaleString()}</td>
                </tr>
                <tr>
                  <td>
                    － {lang === 'en' ? 'Variable + Daily Fixed Cost' : '变动耗材 + 每日固定成本'}
                    {audit.quarter > 1 ? ` (${audit.inflationMultiplier.toFixed(2)}x)` : ''}
                  </td>
                  <td>-¥{(audit.vc + audit.fc).toLocaleString()}</td>
                </tr>
                {(audit.memberPerkCost ?? 0) > 0 && (
                  <tr>
                    <td>
                      － {lang === 'en'
                        ? `Member Welcome Perks (${audit.memberSold}R × ¥${audit.memberPerkUnitCost ?? MEMBER_SYSTEM_CONFIG.memberPerkCostPerRoom})`
                        : `会员礼遇成本 (${audit.memberSold} 间 × ¥${audit.memberPerkUnitCost ?? MEMBER_SYSTEM_CONFIG.memberPerkCostPerRoom})`}
                    </td>
                    <td style={{ color: '#b45309' }}>-¥{audit.memberPerkCost.toLocaleString()}</td>
                  </tr>
                )}
                {(audit.turnoverRent ?? 0) > 0 && (
                  <tr>
                    <td>
                      － {lang === 'en'
                        ? `Turnover Rent (${Math.round(ENDLESS_V2_BALANCE.turnoverRentRate * 100)}% Room Rev)`
                        : `房东营业额抽成租金 (${Math.round(ENDLESS_V2_BALANCE.turnoverRentRate * 100)}% 房费)`}
                    </td>
                    <td style={{ color: 'var(--coral)' }}>
                      -¥{audit.turnoverRent.toLocaleString()}
                    </td>
                  </tr>
                )}
                {(audit.ffeReserve ?? 0) > 0 && (
                  <tr>
                    <td>－ {lang === 'en' ? 'FF&E Hardware Reserve (5% Room)' : 'FF&E 硬件重置储备金 (5% 房费)'}</td>
                    <td style={{ color: '#b45309' }}>
                      -¥{audit.ffeReserve.toLocaleString()}
                    </td>
                  </tr>
                )}
                {(audit.engineeringFee ?? 0) > 0 && (
                  <tr>
                    <td>－ {lang === 'en' ? 'Engineering Maintenance (POMEC)' : '工程基础维保（POMEC）'}</td>
                    <td style={{ color: '#b45309' }}>
                      -¥{audit.engineeringFee.toLocaleString()}
                    </td>
                  </tr>
                )}
                {(audit.memberAppItOpex ?? 0) > 0 && (
                  <tr>
                    <td>－ {lang === 'en' ? 'Member App IT OpEx' : '自有会员 App IT 运维费'}</td>
                    <td style={{ color: '#0369a1' }}>
                      -¥{audit.memberAppItOpex.toLocaleString()}
                    </td>
                  </tr>
                )}
                {(audit.crmMaintenanceCost ?? 0) > 0 && (
                  <tr>
                    <td>－ {lang === 'en' ? 'Private CRM Upkeep' : '超百人私域会员维护费'}</td>
                    <td style={{ color: '#b45309' }}>
                      -¥{audit.crmMaintenanceCost.toLocaleString()}
                    </td>
                  </tr>
                )}
                {(audit.fnbRevenue ?? 0) > 0 && (
                  <tr>
                    <td>＋ {lang === 'en' ? 'Bistro F&B Revenue' : '西餐厅营业额'}</td>
                    <td style={{ color: 'var(--lime-bright)' }}>
                      +¥{audit.fnbRevenue.toLocaleString()}
                    </td>
                  </tr>
                )}
                {(audit.fnbCost ?? 0) > 0 && (
                  <tr>
                    <td>
                      － {lang === 'en'
                        ? `Bistro Labor & Ingredients${(audit.fnbSpoilageLoss ?? 0) > 0 ? ` (incl. ¥${audit.fnbSpoilageLoss.toLocaleString()} spoilage)` : ''}`
                        : `西餐厅人力与食材成本${(audit.fnbSpoilageLoss ?? 0) > 0 ? `（含报废 ¥${audit.fnbSpoilageLoss.toLocaleString()}）` : ''}`}
                    </td>
                    <td style={{ color: '#b45309' }}>
                      -¥{audit.fnbCost.toLocaleString()}
                    </td>
                  </tr>
                )}
                {audit.branchProfit !== 0 && (
                  <tr>
                    <td>
                      {audit.branchProfit >= 0 ? '＋' : '－'}{' '}
                      {lang === 'en' ? 'Chain Branches (5d Settlement)' : '连锁分店 5 日汇算净利'}
                    </td>
                    <td style={{ color: audit.branchProfit >= 0 ? 'var(--lime-bright)' : 'var(--coral)' }}>
                      {audit.branchProfit >= 0 ? '+' : '-'}¥{Math.abs(audit.branchProfit).toLocaleString()}
                    </td>
                  </tr>
                )}
                {audit.ancillaryProfit > 0 && (
                  <tr>
                    <td>＋ {lang === 'en' ? 'Ancillary Upsell Profit' : '副业推销净利'}</td>
                    <td style={{ color: '#b45309' }}>
                      +¥{audit.ancillaryProfit.toLocaleString()}
                    </td>
                  </tr>
                )}
                {(audit.spaRevenue ?? 0) > 0 && (
                  <tr>
                    <td>
                      ＋ {lang === 'en'
                        ? `Sauna / SPA Net Revenue${
                            state.schedule[audit.day - 1]?.weather === 'rain' ||
                            state.schedule[audit.day - 1]?.weather === 'extreme' ||
                            state.schedule[audit.day - 1]?.conditionId === 'weekday_rain' ||
                            state.activeMacroCycleId === 'corp_winter'
                              ? ' (🌧️ 50%)'
                              : ''
                          }`
                        : `桑拿 / SPA 独立营收${
                            state.schedule[audit.day - 1]?.weather === 'rain' ||
                            state.schedule[audit.day - 1]?.weather === 'extreme' ||
                            state.schedule[audit.day - 1]?.conditionId === 'weekday_rain' ||
                            state.activeMacroCycleId === 'corp_winter'
                              ? '（🌧️ 反周期 50%）'
                              : ''
                          }`}
                    </td>
                    <td style={{ color: 'var(--lime-bright)' }}>+¥{audit.spaRevenue.toLocaleString()}</td>
                  </tr>
                )}
                {(audit.publicPassRevenue ?? 0) > 0 && (
                  <tr>
                    <td>＋ {lang === 'en' ? 'Wellness Public Monthly Pass' : '康体对外居民月卡营收'}</td>
                    <td style={{ color: '#0369a1' }}>+¥{audit.publicPassRevenue.toLocaleString()}</td>
                  </tr>
                )}
                {(audit.amenityOpex ?? 0) > 0 && (
                  <tr>
                    <td>－ {lang === 'en' ? 'Wellness Amenities Daily OpEx' : '康体配套每日运维成本'}</td>
                    <td style={{ color: '#b45309' }}>-¥{audit.amenityOpex.toLocaleString()}</td>
                  </tr>
                )}
                <tr className="ledger-total">
                  <td>{lang === 'en' ? 'Operating Profit' : '营业净利润'}</td>
                  <td style={{ color: audit.operatingProfit >= 0 ? 'var(--lime-bright)' : 'var(--coral)' }}>
                    {audit.operatingProfit >= 0 ? '+' : ''}¥{audit.operatingProfit.toLocaleString()}
                  </td>
                </tr>
                {audit.otaCommitmentPenalty > 0 && (
                  <tr>
                    <td>{lang === 'en' ? 'OTA Quota Breach Penalty' : 'OTA 保底对赌违约罚金'}</td>
                    <td style={{ color: 'var(--coral)' }}>
                      -¥{audit.otaCommitmentPenalty.toLocaleString()}
                    </td>
                  </tr>
                )}
                {(audit.otaGoldContractPenalty ?? 0) > 0 && (
                  <tr>
                    <td>{lang === 'en' ? 'OTA Gold Contract Breach Penalty' : 'OTA 金牌协议违约罚金'}</td>
                    <td style={{ color: 'var(--coral)' }}>
                      -¥{audit.otaGoldContractPenalty.toLocaleString()}
                    </td>
                  </tr>
                )}
                {audit.eventCashDelta !== 0 && (
                  <tr>
                    <td>{lang === 'en' ? 'Event / Bill Cash Flow' : '事件 / 账单收支'}</td>
                    <td style={{ color: audit.eventCashDelta >= 0 ? 'var(--lime-bright)' : 'var(--coral)' }}>
                      {audit.eventCashDelta >= 0 ? '+' : ''}¥{audit.eventCashDelta.toLocaleString()}
                    </td>
                  </tr>
                )}
                {audit.receivableCollectedAmount > 0 && (
                  <tr>
                    <td>{lang === 'en' ? 'Accounts Receivable Collected' : '企业挂账应收回款'}</td>
                    <td style={{ color: 'var(--lime-bright)' }}>
                      +¥{audit.receivableCollectedAmount.toLocaleString()}
                    </td>
                  </tr>
                )}
                {audit.deferredBillPaidAmount > 0 && (
                  <tr>
                    <td>{lang === 'en' ? 'Deferred Bill Auto-Paid' : '到期延期账单自动扣款'}</td>
                    <td style={{ color: 'var(--coral)' }}>
                      -¥{audit.deferredBillPaidAmount.toLocaleString()}
                    </td>
                  </tr>
                )}
                {audit.loanRepaidAmount > 0 && (
                  <tr>
                    <td>{lang === 'en' ? 'Bridge Loan Repaid' : '应急借款到期扣回'}</td>
                    <td style={{ color: 'var(--coral)' }}>-¥{audit.loanRepaidAmount.toLocaleString()}</td>
                  </tr>
                )}
              </tbody>
            </table>

            {audit.ratingBreakdown.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                {audit.ratingBreakdown.map((item, idx) => (
                  <span key={idx} className={`pill ${item.delta >= 0 ? 'lime' : 'coral'}`}>
                    {item.labelI18n ? pickText(item.labelI18n, lang) : item.label}{' '}
                    {item.delta >= 0 ? '+' : ''}
                    {item.delta.toFixed(2)}★
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </article>

      {/* Interactive Night Guest Reviews (+0.01★ good, +0.03★ neutral/bad) */}
      <div className="review-strip">
        <div className="card-row-between" style={{ marginBottom: '2px' }}>
          <span className="kicker">{pickText(UI_TEXT.nightReviewsTitle, lang)}</span>
          {persona.reviewReplyBonusMultiplier > 1 && (
            <span className="pill lime" style={{ fontSize: '10px' }}>
              📸 {lang === 'en' ? 'Vlogger Reply +25%' : '博主回复 +25%'}
            </span>
          )}
        </div>
        {reviews.map((rev, idx) => {
          const replied = (state.repliedReviewIndices ?? []).includes(idx);
          const gainBase = rev.tone === 'good' ? 0.01 : 0.03;
          const replyGain = (Math.round(gainBase * persona.reviewReplyBonusMultiplier * 100) / 100).toFixed(2);
          return (
            <div key={idx} className={`review-row ${rev.tone}`} style={{ justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: '7px', alignItems: 'flex-start' }}>
                <span className="review-avatar">{rev.icon}</span>
                <div className="review-body">
                  <span className="review-who">{pickText(rev.guestTypeI18n, lang)}</span>
                  <span className="review-stars">{'★'.repeat(rev.stars)}</span>
                  <span>「{pickText(rev.textI18n, lang)}」</span>
                </div>
              </div>
              <button
                id={`reply-review-${idx}`}
                type="button"
                className={`preset-btn ${replied ? 'active' : ''}`}
                disabled={replied}
                style={{ flexShrink: 0, minHeight: '26px', padding: '2px 7px', fontSize: '10.5px' }}
                onClick={() => onReplyReview(idx)}
              >
                {replied
                  ? pickText(UI_TEXT.repliedDone, lang)
                  : `${pickText(UI_TEXT.replyBtn, lang)} +${replyGain}★`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Dynamic POMEC Engineering Maintenance Bar */}
      {canInvest && (
        <div className="glass-card" style={{ padding: '8px 11px' }}>
          <div className="card-row-between" style={{ gap: '8px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {pickText(UI_TEXT.maintenanceTitle, lang)} ·{' '}
                  <span className="tabular" style={{ color: state.facilityCondition < 45 ? 'var(--coral)' : 'var(--lime-bright)' }}>
                    {Math.round(state.facilityCondition)}%
                  </span>
                </span>
                <button
                  id="toggle-pomec-breakdown-btn"
                  type="button"
                  className="preset-btn"
                  style={{ minHeight: '20px', padding: '0 6px', fontSize: '10px' }}
                  onClick={() => setShowPomecBreakdown((v) => !v)}
                >
                  {pickText(UI_TEXT.pomecBreakdownBtn, lang)}
                </button>
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                {lang === 'en'
                  ? `Restore +${repairPoints}% condition · Daily POMEC ¥${pomec.dailyFee.toLocaleString()}/d`
                  : `保养恢复 +${repairPoints}% 新旧度 · 每日基础维保 ¥${pomec.dailyFee.toLocaleString()}/天`}
              </div>
            </div>
            <button
              id="run-maintenance-btn"
              type="button"
              className="shop-buy-btn"
              style={{ width: 'auto', padding: '0 10px' }}
              disabled={!canMaintain}
              onClick={onRunMaintenance}
            >
              {state.maintenanceUsedToday
                ? pickText(UI_TEXT.maintenanceDone, lang)
                : state.facilityCondition >= 99.5
                  ? '100%'
                  : `${pickText(UI_TEXT.maintenanceBtn, lang)} ¥${pomec.totalCost.toLocaleString()}`}
            </button>
          </div>
          {showPomecBreakdown && (
            <div id="pomec-breakdown-panel" className="pomec-breakdown tabular">
              <div>
                {lang === 'en'
                  ? `Managed Asset Base (Weighted): ¥${pomec.breakdown.weightedCapEx.toLocaleString()} (Rooms ¥${pomec.breakdown.roomUpgradeCapEx.toLocaleString()} + Expand/F&B ¥${pomec.breakdown.expansionCapEx.toLocaleString()} + Wellness ¥${pomec.breakdown.amenityCapEx.toLocaleString()}×1.3 + Heavy ¥${pomec.breakdown.heavyAssetCapEx.toLocaleString()}×0.8)`
                  : `当前在管资产基数：加权 ¥${pomec.breakdown.weightedCapEx.toLocaleString()}（客房改造 ¥${pomec.breakdown.roomUpgradeCapEx.toLocaleString()} + 扩大经营 ¥${pomec.breakdown.expansionCapEx.toLocaleString()} + 康体配套 ¥${pomec.breakdown.amenityCapEx.toLocaleString()}×1.3 + 重资产 ¥${pomec.breakdown.heavyAssetCapEx.toLocaleString()}×0.8）`}
              </div>
              <div>
                {lang === 'en'
                  ? `Base Fee ¥${pomec.baseCost.toLocaleString()} + Asset Surcharge ¥${pomec.assetSurcharge.toLocaleString()} (${repairPoints} pts) · Branches & App IT excluded`
                  : `基础养护费 ¥${pomec.baseCost.toLocaleString()} + 资产附加维保 ¥${pomec.assetSurcharge.toLocaleString()}（按 +${repairPoints} 点测算 · 连锁分店与 IT 独立核算不计入）`}
              </div>
              {pomec.breakdown.hasHighUpkeepAmenities && (
                <div style={{ color: '#b45309', fontWeight: 700 }}>
                  {lang === 'en'
                    ? '💡 Wellness HVAC & pool equipment carry a higher 1.3× engineering multiplier.'
                    : '💡 康体水电暖通设备养护系数较高（1.3× 权重）。'}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Emergency Bridge Loan */}
      {canBorrow && (
        <div className="glass-card amber-edge card-row-between">
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#b45309' }}>
              💰 {lang === 'en' ? 'Emergency Bridge Loan' : '商会应急过桥借款'} +¥{BRIDGE_LOAN_PRINCIPAL.toLocaleString()}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              {lang === 'en'
                ? `Repays ¥${bridgeRepayAmount.toLocaleString()} in ${BRIDGE_LOAN_TERM_DAYS} days`
                : `${BRIDGE_LOAN_TERM_DAYS} 天后自动扣回 ¥${bridgeRepayAmount.toLocaleString()}`}
            </div>
          </div>
          <button
            id="take-bridge-loan-btn"
            type="button"
            className="shop-buy-btn"
            style={{ width: 'auto', padding: '0 10px' }}
            onClick={onTakeBridgeLoan}
          >
            {lang === 'en' ? 'Borrow' : '借款救急'}
          </button>
        </div>
      )}

      {/* 6-Tab Investment & Operations Panel */}
      {canInvest && (
        <article className="glass-card">
          <div className="card-row-between" style={{ marginBottom: '8px' }}>
            <span className="kicker">
              {lang === 'en' ? 'Growth, Dining & Assets' : '扩张 · 配套 · 餐厅与资产'}
            </span>
            <span className="tabular" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--lime-bright)' }}>
              {pickText(UI_TEXT.cashLabel, lang)} ¥{state.cash.toLocaleString()}
            </span>
          </div>

          <div className="tab-bar cols-6" style={{ marginBottom: '8px' }}>
            <button
              id="tab-scale"
              type="button"
              className={`tab-btn ${activeTab === 'scale' ? 'active' : ''}`}
              onClick={() => setActiveTab('scale')}
            >
              {lang === 'en' ? 'Scale' : '扩大规模'}
            </button>
            <button
              id="tab-upgrades"
              type="button"
              className={`tab-btn ${activeTab === 'upgrades' ? 'active' : ''}`}
              onClick={() => setActiveTab('upgrades')}
            >
              {pickText(UI_TEXT.roomUpgradesTab, lang)}
            </button>
            <button
              id="tab-amenities"
              type="button"
              className={`tab-btn ${activeTab === 'amenities' ? 'active' : ''}`}
              onClick={() => setActiveTab('amenities')}
            >
              {pickText(UI_TEXT.amenitiesTab, lang)}
            </button>
            <button
              id="tab-fnb"
              type="button"
              className={`tab-btn ${activeTab === 'fnb' ? 'active' : ''}`}
              onClick={() => setActiveTab('fnb')}
            >
              {pickText(UI_TEXT.fnbTab, lang)}
              {fnb.built ? ' ✓' : fnb.constructionDaysLeft > 0 ? ' ⏳' : ''}
            </button>
            <button
              id="tab-marketing"
              type="button"
              className={`tab-btn ${activeTab === 'marketing' ? 'active' : ''}`}
              onClick={() => setActiveTab('marketing')}
            >
              {lang === 'en' ? 'Members' : '会员推广'}{state.marketingUsedToday ? ' ✓' : ''}
            </button>
            <button
              id="tab-heavy"
              type="button"
              className={`tab-btn ${activeTab === 'heavy' ? 'active' : ''}`}
              onClick={() => setActiveTab('heavy')}
            >
              {pickText(UI_TEXT.heavyAssetsTab, lang)}
            </button>
          </div>

          {activeTab === 'scale' ? (
            <div className="shop-grid">
              {EXPANSION_ORDER.map((id) => {
                const offer = getNextExpansionOffer(state, id);
                const disabled = offer.isMaxed || !offer.affordable || Boolean(offer.lockReason);
                const pomecDelta = offer.isMaxed
                  ? 0
                  : estimateMaintenanceIncrease(offer.cost, MAINTENANCE_BALANCE.weights.expansion);
                return (
                  <div key={offer.id} className={`shop-tile ${offer.isMaxed ? 'owned' : ''}`}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {offer.icon} {lang === 'en' ? offer.titleEn : offer.title}
                        </span>
                        <span className="pill cyan tabular" style={{ fontSize: '10px', padding: '1px 5px' }}>
                          Lv.{offer.level}/{offer.maxLevel}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--lime)', marginTop: '3px', lineHeight: 1.35 }}>
                        {lang === 'en' ? offer.benefitTextEn : offer.benefitText}
                      </div>
                      {pomecDelta > 0 && (
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          {lang === 'en'
                            ? `Est. maintenance +¥${pomecDelta.toLocaleString()}/repair`
                            : `预计增加工程养护成本 +¥${pomecDelta.toLocaleString()}/次`}
                        </div>
                      )}
                    </div>
                    <button
                      id={`expand-${offer.id}`}
                      type="button"
                      className="shop-buy-btn"
                      disabled={disabled}
                      onClick={() => onRunExpansion(offer.id)}
                    >
                      {offer.isMaxed
                        ? lang === 'en'
                          ? 'Maxed ✓'
                          : '已满级 ✓'
                        : offer.lockReason
                          ? lang === 'en'
                            ? offer.lockReasonEn
                            : offer.lockReason
                          : `¥${offer.cost.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}

              {UPGRADE_LIST.map((upg) => {
                const owned = state.ownedUpgrades.includes(upg.id);
                const pomecDelta = owned
                  ? 0
                  : estimateMaintenanceIncrease(upg.cost, MAINTENANCE_BALANCE.weights.expansion);
                return (
                  <div key={upg.id} className={`shop-tile ${owned ? 'owned' : ''}`}>
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        ✨ {upg.nameI18n ? pickText(upg.nameI18n, lang) : upg.name}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--lime)', marginTop: '3px', lineHeight: 1.35 }}>
                        {upg.effectSummaryI18n ? pickText(upg.effectSummaryI18n, lang) : upg.effectSummary}
                      </div>
                      {pomecDelta > 0 && (
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          {lang === 'en'
                            ? `Est. maintenance +¥${pomecDelta.toLocaleString()}/repair`
                            : `预计增加工程养护成本 +¥${pomecDelta.toLocaleString()}/次`}
                        </div>
                      )}
                    </div>
                    <button
                      id={`buy-upgrade-${upg.id}`}
                      type="button"
                      className="shop-buy-btn"
                      disabled={owned || state.cash < upg.cost}
                      onClick={() => onBuyUpgrade(upg.id)}
                    >
                      {owned
                        ? lang === 'en'
                          ? 'Installed ✓'
                          : '已配备 ✓'
                        : `¥${upg.cost.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : activeTab === 'upgrades' ? (
            <div className="room-upgrade-stack">
              {ROOM_UPGRADE_LIST.map((cfg) => {
                const prog = getRoomUpgradeProgress(state, cfg.id, totalRooms);
                const completedPct = Math.min(100, (prog.completed / Math.max(1, totalRooms)) * 100);
                const wipPct = Math.min(100 - completedPct, (prog.inProgress / Math.max(1, totalRooms)) * 100);
                const pomecPer10 = estimateMaintenanceIncrease(
                  cfg.costPerRoom * 10,
                  MAINTENANCE_BALANCE.weights.roomUpgrade,
                );
                return (
                  <div key={cfg.id} className="room-upgrade-card">
                    <div className="card-row-between" style={{ gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-primary)' }}>
                          {cfg.icon} {pickText(cfg.name, lang)}
                        </span>
                        <span className="pill cyan tabular" style={{ fontSize: '10px', padding: '1px 5px' }}>
                          ¥{cfg.costPerRoom.toLocaleString()}/{lang === 'en' ? 'rm' : '间'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                        <span className={`pill ${cfg.downtimeDays > 0 ? 'amber' : 'lime'} tabular`} style={{ fontSize: '10px', padding: '1px 5px' }}>
                          {cfg.downtimeDays > 0
                            ? lang === 'en'
                              ? `Close ${cfg.downtimeDays}d`
                              : `停售${cfg.downtimeDays}天`
                            : lang === 'en'
                              ? '0d Close'
                              : '免封房'}
                        </span>
                        <span className="pill tabular" style={{ fontSize: '10px', padding: '1px 5px' }}>
                          {prog.completed}/{totalRooms} {lang === 'en' ? 'rm' : '间'}
                        </span>
                      </div>
                    </div>

                    <div className="room-progress-track" aria-label={`${pickText(cfg.name, lang)} ${prog.completed}/${totalRooms}`}>
                      <div className="room-progress-fill" style={{ width: `${completedPct}%` }} />
                      {wipPct > 0 && <div className="room-progress-wip" style={{ width: `${wipPct}%` }} />}
                    </div>

                    <div className="card-row-between" style={{ fontSize: '10.5px', color: 'var(--text-secondary)', gap: '6px' }}>
                      <span>
                        +¥{cfg.fairPriceBonusPerRoom}/{lang === 'en' ? 'rm' : '间'} {lang === 'en' ? 'fair rate' : '公允价'}
                        {cfg.vcReductionRatio > 0 ? ` · -${Math.round(cfg.vcReductionRatio * 100)}% VC` : ''}
                        {cfg.grantsNoiseImmunityAtHalf ? (lang === 'en' ? ' · Quiet ≥50%' : ' · 半数防噪') : ''}
                        {' · '}
                        <span style={{ color: 'var(--text-muted)' }}>
                          {lang === 'en'
                            ? `+¥${pomecPer10}/10R upkeep`
                            : `预计增加养护 +¥${pomecPer10}/次(按10间)`}
                        </span>
                      </span>
                      {prog.inProgress > 0 && (
                        <span style={{ color: '#b45309', fontWeight: 700 }} className="tabular">
                          🚧 {lang === 'en' ? `${prog.inProgress} wip (${prog.activeDaysLeft}d)` : `施工 ${prog.inProgress}间 (${prog.activeDaysLeft}d)`}
                        </span>
                      )}
                    </div>

                    <div className="room-batch-row">
                      {cfg.batchOptions.map((opt) => {
                        const batchCount =
                          opt === 'all' ? prog.remaining : Math.min(opt, prog.remaining);
                        const batchCost = batchCount * cfg.costPerRoom;
                        const disabled = batchCount <= 0 || state.cash < batchCost;
                        return (
                          <button
                            key={String(opt)}
                            id={`room-upgrade-${cfg.id}-${opt}`}
                            type="button"
                            className="shop-buy-btn"
                            disabled={disabled}
                            onClick={() => onStartRoomUpgradeBatch(cfg.id, opt)}
                          >
                            {prog.remaining <= 0
                              ? lang === 'en'
                                ? 'Done ✓'
                                : '已排满 ✓'
                              : opt === 'all'
                                ? lang === 'en'
                                  ? `All (${batchCount}) · ¥${batchCost.toLocaleString()}`
                                  : `全改 (${batchCount}) · ¥${batchCost.toLocaleString()}`
                                : lang === 'en'
                                  ? `+${opt}R · ¥${batchCost.toLocaleString()}`
                                  : `改${opt}间 · ¥${batchCost.toLocaleString()}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : activeTab === 'amenities' ? (
            <div className="amenities-stack">
              {/* Fitness Gym */}
              <div className={`amenity-card ${am.hasGym ? 'owned' : ''}`}>
                <div className="card-row-between" style={{ gap: '6px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    🏋️ {lang === 'en' ? 'Fitness Gym' : '酒店健身房'}
                  </span>
                  <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                    <span className="pill amber tabular" style={{ fontSize: '10px', padding: '1px 5px' }}>
                      OpEx ¥{AMENITY_CONFIG.gym.dailyOpex}/{lang === 'en' ? 'd' : '天'}
                    </span>
                    <span className="pill lime tabular" style={{ fontSize: '10px', padding: '1px 5px' }}>
                      +¥{AMENITY_CONFIG.gym.fairPriceBonus} · 4★-¥50k
                    </span>
                  </div>
                </div>
                <div style={{ fontSize: '10.5px', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                  {lang === 'en'
                    ? `Weekday biz +15%, Fair +¥${AMENITY_CONFIG.gym.fairPriceBonus}, floor 3.8★, -¥50k 4-Star discount.`
                    : `工作日商旅需求 +15%、公允价 +¥${AMENITY_CONFIG.gym.fairPriceBonus}、口碑红线 3.8★，抵扣四星换牌 ¥50,000。`}
                  {!am.hasGym && (
                    <span style={{ color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>
                      {lang === 'en'
                        ? `Est. maintenance +¥${estimateMaintenanceIncrease(AMENITY_CONFIG.gym.capex, MAINTENANCE_BALANCE.weights.amenity)}/repair (1.3× HVAC weight)`
                        : `预计增加工程养护成本 +¥${estimateMaintenanceIncrease(AMENITY_CONFIG.gym.capex, MAINTENANCE_BALANCE.weights.amenity)} / 次（康体 1.3×）`}
                    </span>
                  )}
                </div>
                <button
                  id="build-amenity-gym"
                  type="button"
                  className="shop-buy-btn"
                  disabled={am.hasGym || state.cash < AMENITY_CONFIG.gym.capex}
                  onClick={() => onBuildAmenity('gym')}
                >
                  {am.hasGym
                    ? lang === 'en'
                      ? 'Built ✓'
                      : '已建成营业 ✓'
                    : lang === 'en'
                      ? `Build Gym · ¥${AMENITY_CONFIG.gym.capex.toLocaleString()}`
                      : `建健身房 · ¥${AMENITY_CONFIG.gym.capex.toLocaleString()}`}
                </button>
                {am.hasGym && (
                  <button
                    id="toggle-gym-pass-btn"
                    type="button"
                    className={`amenity-pass-btn ${am.gymPublicPass ? 'active' : ''}`}
                    onClick={() => onToggleAmenityPublicPass('gym_public_pass')}
                  >
                    {pickText(UI_TEXT.publicPassToggle, lang)}：
                    {am.gymPublicPass
                      ? lang === 'en'
                        ? `ON (+¥${AMENITY_CONFIG.gym.publicPassRevenue}/d · -0.015★/d)`
                        : `已开启 (+¥${AMENITY_CONFIG.gym.publicPassRevenue}/天 · 口碑 -0.015★/天)`
                      : lang === 'en'
                        ? `OFF (+¥${AMENITY_CONFIG.gym.publicPassRevenue}/d vs crowding)`
                        : `已关闭 (开启 +¥${AMENITY_CONFIG.gym.publicPassRevenue}/天 · 客诉微增)`}
                  </button>
                )}
              </div>

              {/* Sauna / SPA */}
              <div className={`amenity-card ${am.hasSpa ? 'owned' : ''}`}>
                <div className="card-row-between" style={{ gap: '6px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    🧖 {lang === 'en' ? 'Sauna / SPA Center' : '桑拿 / SPA 中心'}
                  </span>
                  <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                    <span className="pill amber tabular" style={{ fontSize: '10px', padding: '1px 5px' }}>
                      OpEx ¥{AMENITY_CONFIG.spa.dailyOpex.toLocaleString()}/{lang === 'en' ? 'd' : '天'}
                    </span>
                    <span className="pill cyan" style={{ fontSize: '10px', padding: '1px 5px' }}>
                      {lang === 'en' ? 'Anti-Cyclical' : '反周期二消'}
                    </span>
                  </div>
                </div>
                <div style={{ fontSize: '10.5px', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                  {lang === 'en'
                    ? `Upsell: ${Math.round(AMENITY_CONFIG.spa.normalConversion * 100)}% × ¥${AMENITY_CONFIG.spa.spendPerGuest} — surges to ${Math.round(AMENITY_CONFIG.spa.counterCyclicalConversion * 100)}% on Rain, Storm & Corp Winter!`
                    : `独立二次消费：常规 ${Math.round(AMENITY_CONFIG.spa.normalConversion * 100)}% × ¥${AMENITY_CONFIG.spa.spendPerGuest}；🌧️ 雨天/台风/寒冬暴涨至 ${Math.round(AMENITY_CONFIG.spa.counterCyclicalConversion * 100)}%！`}
                  {!am.hasSpa && (
                    <span style={{ color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>
                      {lang === 'en'
                        ? `Est. maintenance +¥${estimateMaintenanceIncrease(AMENITY_CONFIG.spa.capex, MAINTENANCE_BALANCE.weights.amenity)}/repair (1.3× HVAC weight)`
                        : `预计增加工程养护成本 +¥${estimateMaintenanceIncrease(AMENITY_CONFIG.spa.capex, MAINTENANCE_BALANCE.weights.amenity)} / 次（康体 1.3×）`}
                    </span>
                  )}
                </div>
                <button
                  id="build-amenity-spa"
                  type="button"
                  className="shop-buy-btn"
                  disabled={am.hasSpa || state.cash < AMENITY_CONFIG.spa.capex}
                  onClick={() => onBuildAmenity('spa')}
                >
                  {am.hasSpa
                    ? lang === 'en'
                      ? 'Built ✓'
                      : '已建成营业 ✓'
                    : lang === 'en'
                      ? `Build SPA · ¥${AMENITY_CONFIG.spa.capex.toLocaleString()}`
                      : `建桑拿 SPA · ¥${AMENITY_CONFIG.spa.capex.toLocaleString()}`}
                </button>
              </div>

              {/* Swimming Pool */}
              <div className={`amenity-card ${am.poolTier !== 'none' ? 'owned' : ''}`}>
                <div className="card-row-between" style={{ gap: '6px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    🏊 {lang === 'en'
                      ? am.poolTier === 'indoor_heated'
                        ? 'Indoor Heated Pool'
                        : am.poolTier === 'outdoor'
                          ? 'Outdoor Pool'
                          : 'Swimming Pool'
                      : am.poolTier === 'indoor_heated'
                        ? '室内恒温泳池'
                        : am.poolTier === 'outdoor'
                          ? '露天泳池'
                          : '泳池配套 (二选一/可升级)'}
                  </span>
                  <span className="pill amber tabular" style={{ fontSize: '10px', padding: '1px 5px' }}>
                    OpEx ¥{(am.poolTier === 'indoor_heated' ? AMENITY_CONFIG.poolIndoor.dailyOpex : AMENITY_CONFIG.poolOutdoor.dailyOpex).toLocaleString()}/{lang === 'en' ? 'd' : '天'}
                  </span>
                </div>
                <div style={{ fontSize: '10.5px', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                  {am.poolTier === 'indoor_heated'
                    ? lang === 'en'
                      ? `All-weather +¥${AMENITY_CONFIG.poolIndoor.fairPriceBonus} fair, +20% demand & +45% member conv (OpEx ¥${AMENITY_CONFIG.poolIndoor.dailyOpex.toLocaleString()}/d).`
                      : `全天候生效：公允价 +¥${AMENITY_CONFIG.poolIndoor.fairPriceBonus}、需求 +20%、私域自然增长 +45%（日运维 ¥${AMENITY_CONFIG.poolIndoor.dailyOpex.toLocaleString()}）。`
                    : lang === 'en'
                      ? `Outdoor (¥${(AMENITY_CONFIG.poolOutdoor.capex / 1000).toFixed(0)}k, ¥${AMENITY_CONFIG.poolOutdoor.dailyOpex}/d): +¥${AMENITY_CONFIG.poolOutdoor.fairPriceBonus} fair, sunny/wknd +25% | Heated (¥${(AMENITY_CONFIG.poolIndoor.capex / 1000).toFixed(0)}k, ¥${AMENITY_CONFIG.poolIndoor.dailyOpex}/d): all-weather.`
                      : `露天 ¥${(AMENITY_CONFIG.poolOutdoor.capex / 10000).toFixed(0)}万(运维¥${AMENITY_CONFIG.poolOutdoor.dailyOpex}/天)：+¥${AMENITY_CONFIG.poolOutdoor.fairPriceBonus}公允价·晴天周末+25% | 恒温 ¥${(AMENITY_CONFIG.poolIndoor.capex / 10000).toFixed(0)}万(运维¥${AMENITY_CONFIG.poolIndoor.dailyOpex}/天)：全天候。`}
                  {am.poolTier !== 'indoor_heated' && (
                    <span style={{ color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>
                      {lang === 'en'
                        ? `Est. maintenance +¥${estimateMaintenanceIncrease(am.poolTier === 'outdoor' ? AMENITY_CONFIG.poolIndoor.upgradeFromOutdoorCapex : AMENITY_CONFIG.poolOutdoor.capex, MAINTENANCE_BALANCE.weights.amenity)}/repair (1.3× weight)`
                        : `预计增加工程养护成本 +¥${estimateMaintenanceIncrease(am.poolTier === 'outdoor' ? AMENITY_CONFIG.poolIndoor.upgradeFromOutdoorCapex : AMENITY_CONFIG.poolOutdoor.capex, MAINTENANCE_BALANCE.weights.amenity)} / 次（1.3× 权重）`}
                    </span>
                  )}
                </div>

                {am.poolTier === 'none' ? (
                  <div className="amenity-build-row">
                    <button
                      id="build-amenity-pool-outdoor"
                      type="button"
                      className="shop-buy-btn"
                      disabled={state.cash < AMENITY_CONFIG.poolOutdoor.capex}
                      onClick={() => onBuildAmenity('pool_outdoor')}
                    >
                      {lang === 'en'
                        ? `Outdoor · ¥${AMENITY_CONFIG.poolOutdoor.capex.toLocaleString()}`
                        : `建露天池 · ¥${AMENITY_CONFIG.poolOutdoor.capex.toLocaleString()}`}
                    </button>
                    <button
                      id="build-amenity-pool-indoor"
                      type="button"
                      className="shop-buy-btn"
                      disabled={state.cash < AMENITY_CONFIG.poolIndoor.capex}
                      onClick={() => onBuildAmenity('pool_indoor')}
                    >
                      {lang === 'en'
                        ? `Heated · ¥${AMENITY_CONFIG.poolIndoor.capex.toLocaleString()}`
                        : `建恒温池 · ¥${AMENITY_CONFIG.poolIndoor.capex.toLocaleString()}`}
                    </button>
                  </div>
                ) : am.poolTier === 'outdoor' ? (
                  <button
                    id="build-amenity-pool-indoor"
                    type="button"
                    className="shop-buy-btn"
                    disabled={state.cash < AMENITY_CONFIG.poolIndoor.upgradeFromOutdoorCapex}
                    onClick={() => onBuildAmenity('pool_indoor')}
                  >
                    {lang === 'en'
                      ? `Upgrade Indoor Heated · ¥${AMENITY_CONFIG.poolIndoor.upgradeFromOutdoorCapex.toLocaleString()}`
                      : `补差价升级室内恒温 · ¥${AMENITY_CONFIG.poolIndoor.upgradeFromOutdoorCapex.toLocaleString()}`}
                  </button>
                ) : (
                  <button id="build-amenity-pool-indoor" type="button" className="shop-buy-btn" disabled>
                    {lang === 'en' ? 'Indoor Heated Built ✓' : '室内恒温泳池已建成 ✓'}
                  </button>
                )}

                {am.poolTier !== 'none' &&
                  (() => {
                    const passRev =
                      am.poolTier === 'indoor_heated'
                        ? AMENITY_CONFIG.poolIndoor.publicPassRevenue
                        : AMENITY_CONFIG.poolOutdoor.publicPassRevenue;
                    return (
                      <button
                        id="toggle-pool-pass-btn"
                        type="button"
                        className={`amenity-pass-btn ${am.poolPublicPass ? 'active' : ''}`}
                        onClick={() => onToggleAmenityPublicPass('pool_public_pass')}
                      >
                        {pickText(UI_TEXT.publicPassToggle, lang)}：
                        {am.poolPublicPass
                          ? lang === 'en'
                            ? `ON (+¥${passRev.toLocaleString()}/d · -0.015★/d)`
                            : `已开启 (+¥${passRev.toLocaleString()}/天 · 口碑 -0.015★/天)`
                          : lang === 'en'
                            ? `OFF (+¥${passRev.toLocaleString()}/d vs crowding)`
                            : `已关闭 (开启 +¥${passRev.toLocaleString()}/天 · 客诉微增)`}
                      </button>
                    );
                  })()}
              </div>
            </div>
          ) : activeTab === 'fnb' ? (
            <div className="fnb-stack">
              {!fnb.built && fnb.constructionDaysLeft <= 0 ? (
                <div className="heavy-asset-card">
                  <div>
                    <div className="card-row-between" style={{ marginBottom: '4px' }}>
                      <span style={{ fontSize: '12.5px', fontWeight: 800 }}>
                        🍽️ {lang === 'en' ? 'Build Hotel Restaurant (F&B)' : '筹建酒店精品西餐厅（独立运营）'}
                      </span>
                      <span className="pill amber tabular">
                        ¥{FNB_CONFIG.buildCapEx.toLocaleString()} · {FNB_CONFIG.buildDays}d
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {lang === 'en'
                        ? '3-day build unlocks 3 F&B positioning modes, Fresh vs Premade sourcing, Celebrity Chef, and Room+Dining bundles that lift TRevPAR.'
                        : '装修 3 天后解锁 3 种餐饮定位、冷链现做 vs 预制菜博弈、明星主厨与房餐联动套餐，全面抬升酒店 TRevPAR。'}
                    </p>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px' }}>
                      {lang === 'en'
                        ? `Est. maintenance +¥${estimateMaintenanceIncrease(FNB_CONFIG.buildCapEx, MAINTENANCE_BALANCE.weights.expansion)}/repair`
                        : `预计增加工程养护成本 +¥${estimateMaintenanceIncrease(FNB_CONFIG.buildCapEx, MAINTENANCE_BALANCE.weights.expansion)} / 次`}
                    </div>
                  </div>
                  <button
                    id="build-fnb-btn"
                    type="button"
                    className="shop-buy-btn"
                    disabled={state.cash < FNB_CONFIG.buildCapEx}
                    onClick={onBuildFnbRestaurant}
                  >
                    {lang === 'en'
                      ? `Construct Restaurant · ¥${FNB_CONFIG.buildCapEx.toLocaleString()}`
                      : `开工筹建西餐厅 · ¥${FNB_CONFIG.buildCapEx.toLocaleString()}`}
                  </button>
                </div>
              ) : fnb.constructionDaysLeft > 0 ? (
                <div className="heavy-asset-card">
                  <div className="card-row-between">
                    <span style={{ fontSize: '12.5px', fontWeight: 800 }}>
                      🛠️ {lang === 'en' ? 'Restaurant Under Construction' : '西餐厅装修改造施工中'}
                    </span>
                    <span className="pill amber tabular">
                      {lang === 'en'
                        ? `${fnb.constructionDaysLeft}d remaining`
                        : `剩余 ${fnb.constructionDaysLeft} 天完工`}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-secondary)' }}>
                    {lang === 'en'
                      ? 'Kitchen equipment & dining hall finishes are being installed. Opens automatically upon completion.'
                      : '正在安装后厨冷链设备与前厅软装，完工当日清晨将自动发公告并开放运营策略面板。'}
                  </p>
                </div>
              ) : (
                <>
                  {/* F&B Metrics Strip */}
                  <div className="promo-limit-bar tabular" style={{ marginBottom: 0 }}>
                    <span>
                      📊 {pickText(UI_TEXT.trevparLabel, lang)}：<strong>¥{trevPAR}</strong>
                    </span>
                    <span>
                      🍽️ {lang === 'en' ? 'F&B Net' : '餐饮净利'}：
                      <strong style={{ color: fnbNetProfit >= 0 ? 'var(--lime-bright)' : 'var(--coral)' }}>
                        {fnbNetProfit >= 0 ? '+' : ''}¥{fnbNetProfit.toLocaleString()}
                      </strong>
                    </span>
                    {(audit.fnbSpoilageLoss ?? 0) > 0 && (
                      <span className="pill coral" style={{ fontSize: '10px', padding: '1px 5px' }}>
                        🥬 {lang === 'en' ? 'Spoiled' : '报废'} -¥{audit.fnbSpoilageLoss.toLocaleString()}
                      </span>
                    )}
                    {fnb.hasGourmetAward && (
                      <span className="pill gold-owner" style={{ fontSize: '10px', padding: '1px 5px' }}>
                        🏅 {lang === 'en' ? 'Must-Eat Award (+¥75)' : '必吃榜推荐 (+¥75)'}
                      </span>
                    )}
                    {fnb.ingredientMode === 'premade' && fnb.premadeRisk >= 24 && (
                      <span className="pill coral" style={{ fontSize: '10px', padding: '1px 5px' }}>
                        ⚠️ {lang === 'en' ? `Premade PR Risk ${fnb.premadeRisk}%` : `预制菜舆情风险 ${fnb.premadeRisk}%`}
                      </span>
                    )}
                  </div>

                  {/* Lever 1: Positioning */}
                  <div>
                    <div className="kicker" style={{ marginBottom: '4px' }}>
                      1. {lang === 'en' ? 'Dining Positioning' : '餐饮定位（随时切换）'}
                    </div>
                    <div className="fnb-group-grid">
                      {FNB_POSITIONING_LIST.map((pos) => (
                        <button
                          key={pos.id}
                          id={`fnb-pos-${pos.id}`}
                          type="button"
                          className={`fnb-option-btn ${fnb.positioning === pos.id ? 'active' : ''}`}
                          onClick={() => onSetFnbConfig({ positioning: pos.id })}
                        >
                          <span style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                            {pickText(pos.name, lang)}
                          </span>
                          <span style={{ fontSize: '10px', lineHeight: 1.3 }}>{pickText(pos.desc, lang)}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Lever 2: Ingredients */}
                  <div>
                    <div className="kicker" style={{ marginBottom: '4px' }}>
                      2. {lang === 'en' ? 'Sourcing Strategy' : '食材供应博弈'}
                    </div>
                    <div className="fnb-two-grid">
                      {FNB_INGREDIENT_LIST.map((ing) => (
                        <button
                          key={ing.id}
                          id={`fnb-ing-${ing.id}`}
                          type="button"
                          className={`fnb-option-btn ${fnb.ingredientMode === ing.id ? 'active' : ''}`}
                          onClick={() => onSetFnbConfig({ ingredientMode: ing.id })}
                        >
                          <span style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                            {pickText(ing.name, lang)}
                          </span>
                          <span style={{ fontSize: '10px', lineHeight: 1.3 }}>{pickText(ing.desc, lang)}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Lever 3: Chef Tier */}
                  <div>
                    <div className="kicker" style={{ marginBottom: '4px' }}>
                      3. {lang === 'en' ? 'Kitchen Team' : '主厨班底配置'}
                    </div>
                    <div className="fnb-two-grid">
                      {FNB_CHEF_LIST.map((chef) => (
                        <button
                          key={chef.id}
                          id={`fnb-chef-${chef.id}`}
                          type="button"
                          className={`fnb-option-btn ${fnb.chefTier === chef.id ? 'active' : ''}`}
                          onClick={() => onSetFnbConfig({ chefTier: chef.id })}
                        >
                          <span style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                            {pickText(chef.name, lang)}
                          </span>
                          <span style={{ fontSize: '10px', lineHeight: 1.3 }}>{pickText(chef.desc, lang)}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    id="fnb-bundle-toggle-btn"
                    type="button"
                    className={`amenity-pass-btn ${fnb.bundleWithRooms ? 'active' : ''}`}
                    onClick={() => onSetFnbConfig({ bundleWithRooms: !fnb.bundleWithRooms })}
                  >
                    {lang === 'en'
                      ? `🎁 Complimentary Breakfast / High Tea Bundle: ${fnb.bundleWithRooms ? 'ON (+18% off-peak room demand · deducts kitchen food cost)' : 'OFF'}`
                      : `🎁 房餐联动【住店含双早 / 赠双人下午茶】：${fnb.bundleWithRooms ? '已开启（平日/淡季客房需求 +18% · 扣餐厅食材成本）' : '已关闭'}`}
                  </button>
                </>
              )}
            </div>
          ) : activeTab === 'marketing' ? (
            <div>
              {/* Paid Member App R&D Gate Card */}
              <div id="audit-member-app-card" className="member-app-card">
                <div className="card-row-between" style={{ gap: '6px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#1d4ed8' }}>
                    📱 {pickText(UI_TEXT.memberAppTitle, lang)}
                  </span>
                  <span className={`pill ${appState.tier === 'v2_native' ? 'lime' : appState.tier === 'v1_lite' ? 'cyan' : 'amber'} tabular`} style={{ fontSize: '10px' }}>
                    {appState.tier === 'v2_native'
                      ? lang === 'en'
                        ? `V2 Native · IT ¥${MEMBER_APP_CONFIG.v2_native.dailyItOpex}/d`
                        : `V2 独立 App · 日运维 ¥${MEMBER_APP_CONFIG.v2_native.dailyItOpex}`
                      : appState.tier === 'v1_lite'
                        ? lang === 'en'
                          ? `V1 Lite (Cap 120) · IT ¥${MEMBER_APP_CONFIG.v1_lite.dailyItOpex}/d`
                          : `V1 小程序 (上限120) · 日运维 ¥${MEMBER_APP_CONFIG.v1_lite.dailyItOpex}`
                        : lang === 'en'
                          ? `Locked (${appState.pendingInitialMembers} queued fans)`
                          : `未开发（待导入 ${appState.pendingInitialMembers} 粉丝）`}
                  </span>
                </div>

                <div style={{ fontSize: '10.5px', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                  {appState.devInProgress
                    ? lang === 'en'
                      ? `🚧 Developing ${appState.devInProgress.targetTier === 'v2_native' ? 'Native Brand App' : 'Lite Loyalty App'} — ${appState.devInProgress.daysLeft} day(s) remaining.`
                      : `🚧 正在研发【${appState.devInProgress.targetTier === 'v2_native' ? '自研独立品牌 App' : '基础会员小程序'}】，还剩 ${appState.devInProgress.daysLeft} 天正式上线！`
                    : appState.tier === 'none'
                      ? lang === 'en'
                        ? `Pay ¥${v1Cost.toLocaleString()} (2d build${state.personaId === 'influencer' ? ' · 50% Influencer discount' : ''}) to unlock member bookings & campaigns.`
                        : `花费 ¥${v1Cost.toLocaleString()} 研发（2 天上线${state.personaId === 'influencer' ? ' · 网红人设享 5 折' : ''}），方可使用会员配额与限次招募。`
                      : appState.tier === 'v1_lite'
                        ? lang === 'en'
                          ? `Upgrade to Native V2 (¥${v2Cost.toLocaleString()}, 5d): uncapped pool, +40% signup conv, ¥10/room perks & +8% mature branch traffic!`
                          : `升级【自研独立 App】仅需补差价 ¥${v2Cost.toLocaleString()}（5 天）：解除 120 人上限、转化 +40%、礼遇降至 ¥10/间、成熟分店 +8% 客流！`
                        : lang === 'en'
                          ? 'Native Loyalty V2 active: Uncapped pool, +40% signup conversion, ¥10/room perks & +8% cross-store traffic.'
                          : '独立品牌会员体系已全面上线：无限会员池 · +40% 转化率 · ¥10/间礼遇 · +8% 分店导流！'}
                </div>

                {!appState.devInProgress && appState.tier === 'none' && (
                  <button
                    id="build-member-app-v1-btn"
                    type="button"
                    className="shop-buy-btn"
                    disabled={state.cash < v1Cost}
                    onClick={() => onStartMemberAppDev('v1_lite')}
                  >
                    {pickText(UI_TEXT.memberAppBuildV1Btn, lang)} · ¥{v1Cost.toLocaleString()} (2d)
                  </button>
                )}

                {!appState.devInProgress && appState.tier === 'v1_lite' && (
                  <button
                    id="upgrade-member-app-v2-btn"
                    type="button"
                    className="shop-buy-btn"
                    disabled={state.cash < v2Cost}
                    onClick={() => onStartMemberAppDev('v2_native')}
                  >
                    {pickText(UI_TEXT.memberAppUpgradeV2Btn, lang)} · ¥{v2Cost.toLocaleString()} (5d)
                  </button>
                )}
              </div>

              <div className="promo-limit-bar tabular">
                <span>
                  🎁 {pickText(UI_TEXT.memberPointsLabel, lang)}：
                  <strong>{state.memberRoomNightsAcc ?? 0}/{MEMBER_SYSTEM_CONFIG.pointsRedemptionThresholdNights}</strong>
                </span>
                <span>
                  {pickText(UI_TEXT.memberPromoQuotaLabel, lang)}：
                  <strong>{state.memberPromoCountQuarter ?? 0}/{MEMBER_SYSTEM_CONFIG.promoQuarterLimit}</strong>
                </span>
                <span>
                  {pickText(UI_TEXT.memberPromoCooldownLabel, lang)}：
                  <strong>{state.memberPromoCooldown ?? 0}d</strong>
                </span>
                <span className={`pill ${promoMult > 1 ? 'amber' : 'cyan'}`} style={{ fontSize: '10px', padding: '1px 5px' }}>
                  ×{promoMult.toFixed(1)}
                </span>
              </div>
              <div className="shop-grid">
                {MARKETING_ACTION_LIST.map((act) => {
                  const usedThis = state.marketingUsedToday === act.id;
                  const promo = canRunMemberPromo(state, act.cost);
                  const btnText = usedThis
                    ? lang === 'en'
                      ? 'Active ✓'
                      : '今日已投 ✓'
                    : promo.reason === 'app_locked'
                      ? lang === 'en'
                        ? 'Need V1 App'
                        : '需先研App'
                      : promo.reason === 'cooldown'
                        ? lang === 'en'
                          ? `CD ${promo.cooldownLeft}d`
                          : `冷却 ${promo.cooldownLeft}天`
                        : promo.reason === 'quarter_limit'
                          ? lang === 'en'
                            ? `Cap ${promo.quarterUsed}/${promo.quarterLimit}`
                            : `本季上限 ${promo.quarterUsed}/${promo.quarterLimit}`
                          : `¥${promo.cost.toLocaleString()}`;
                  return (
                    <div key={act.id} className={`shop-tile ${usedThis ? 'owned' : ''}`}>
                      <div>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {act.nameI18n ? pickText(act.nameI18n, lang) : act.name}
                        </div>
                        <div style={{ fontSize: '11px', color: '#b45309', marginTop: '2px' }}>
                          {act.effectSummaryI18n ? pickText(act.effectSummaryI18n, lang) : act.effectSummary}
                        </div>
                      </div>
                      <button
                        id={`run-marketing-${act.id}`}
                        type="button"
                        className="shop-buy-btn"
                        disabled={!promo.allowed}
                        onClick={() => onRunMarketing(act.id)}
                      >
                        {btnText}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="branch-stack">
              {/* Endless V2 Heavy Assets (Q2+ Only) */}
              {state.isEndless && (
                <div className="heavy-assets-grid">
                  {/* Project A: 4-Star Brand Repositioning */}
                  <div className={`heavy-asset-card ${state.hasStarRepositioning ? 'owned' : ''}`}>
                    <div>
                      <div className="card-row-between" style={{ gap: '4px', marginBottom: '4px' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
                          🌟 {lang === 'en' ? '4-Star Repositioning' : '四星级换牌全面翻新'}
                        </span>
                        <div style={{ display: 'flex', gap: '3px', alignItems: 'center' }}>
                          {!state.hasStarRepositioning && am.hasGym && (
                            <span className="pill lime tabular" style={{ fontSize: '9.5px', padding: '1px 5px' }}>
                              🏋️ -¥50k
                            </span>
                          )}
                          <span className={`pill ${state.hasStarRepositioning ? 'lime' : starDecay > 0 ? 'coral' : 'amber'}`}>
                            {state.hasStarRepositioning
                              ? lang === 'en'
                                ? 'Done'
                                : '已翻新'
                              : starDecay > 0
                                ? `-${Math.round(starDecay * 100)}%`
                                : lang === 'en'
                                  ? 'Urgent'
                                  : '待升级'}
                          </span>
                        </div>
                      </div>
                      <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                        {lang === 'en'
                          ? 'Halts aging decay (-15%/10d), restores 100% condition, +¥180 fair rate (uncapped), +15% demand & +¥360k Owner Val.'
                          : '止损客流衰减，设施回满 100%，公允房价净享 +¥180（免软上限折损）、需求 +15% 并计入 +¥36万身价！'}
                      </p>
                      {!state.hasStarRepositioning && (
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '3px' }}>
                          {lang === 'en'
                            ? `Scale price ¥${starBaseScaled.toLocaleString()} · Est. maintenance +¥${estimateMaintenanceIncrease(starCost, MAINTENANCE_BALANCE.weights.heavyAsset)}/repair`
                            : `当前规模价 ¥${starBaseScaled.toLocaleString()} · 预计增加工程养护 +¥${estimateMaintenanceIncrease(starCost, MAINTENANCE_BALANCE.weights.heavyAsset)} / 次`}
                        </div>
                      )}
                    </div>
                    <button
                      id="buy-star-repositioning-btn"
                      type="button"
                      className="shop-buy-btn"
                      disabled={state.hasStarRepositioning || state.cash < starCost}
                      onClick={onBuyStarRepositioning}
                    >
                      {state.hasStarRepositioning
                        ? lang === 'en'
                          ? 'Completed ✓'
                          : '已换牌 ✓'
                        : `¥${starCost.toLocaleString()}`}
                    </button>
                  </div>

                  {/* Project B: Mortgage Annex Acquisition */}
                  <div className={`heavy-asset-card ${state.hasAnnexAcquired ? 'owned' : ''}`}>
                    <div>
                      <div className="card-row-between" style={{ gap: '4px', marginBottom: '4px' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
                          🏗️ {lang === 'en' ? 'Annex Mortgage (+20R)' : '按揭并购副楼 (+20间)'}
                        </span>
                        <span className="pill cyan tabular">
                          {state.hasAnnexAcquired
                            ? `${state.annexInstallmentsPaid}/${ENDLESS_V2_BALANCE.annexInstallmentCount}`
                            : `¥${Math.round((ENDLESS_V2_BALANCE.annexDownPayment + ENDLESS_V2_BALANCE.annexInstallmentCount * ENDLESS_V2_BALANCE.annexInstallmentAmount) / 1000)}k`}
                        </span>
                      </div>
                      <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                        {state.hasAnnexAcquired
                          ? lang === 'en'
                            ? state.annexDebtRemaining > 0
                              ? `Remaining debt ¥${state.annexDebtRemaining.toLocaleString()} (¥${ENDLESS_V2_BALANCE.annexInstallmentAmount.toLocaleString()} / ${ENDLESS_V2_BALANCE.annexInstallmentIntervalDays}d)`
                              : `All ${ENDLESS_V2_BALANCE.annexInstallmentCount} mortgage installments paid off!`
                            : state.annexDebtRemaining > 0
                              ? `待还按揭 ¥${state.annexDebtRemaining.toLocaleString()}（每 ${ENDLESS_V2_BALANCE.annexInstallmentIntervalDays} 天扣 ¥${ENDLESS_V2_BALANCE.annexInstallmentAmount.toLocaleString()} · 每期计入身价）`
                              : `${ENDLESS_V2_BALANCE.annexInstallmentCount} 期按揭已全部还清！+20 间净资产归属门店。`
                          : lang === 'en'
                            ? `Down ¥${ENDLESS_V2_BALANCE.annexDownPayment.toLocaleString()} + ${ENDLESS_V2_BALANCE.annexInstallmentCount}×¥${ENDLESS_V2_BALANCE.annexInstallmentAmount.toLocaleString()} / ${ENDLESS_V2_BALANCE.annexInstallmentIntervalDays}d (+20 rooms).`
                            : `首付 ¥${ENDLESS_V2_BALANCE.annexDownPayment.toLocaleString()} + ${ENDLESS_V2_BALANCE.annexInstallmentCount} 期每 ${ENDLESS_V2_BALANCE.annexInstallmentIntervalDays} 天扣 ¥${ENDLESS_V2_BALANCE.annexInstallmentAmount.toLocaleString()}（合计本息 ¥${(ENDLESS_V2_BALANCE.annexDownPayment + ENDLESS_V2_BALANCE.annexInstallmentCount * ENDLESS_V2_BALANCE.annexInstallmentAmount).toLocaleString()}）。`}
                      </p>
                      {!state.hasAnnexAcquired && (
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '3px' }}>
                          {lang === 'en'
                            ? `Est. maintenance +¥${estimateMaintenanceIncrease(ENDLESS_V2_BALANCE.annexTotalPrice, MAINTENANCE_BALANCE.weights.heavyAsset)}/repair (0.8× weight)`
                            : `预计增加工程养护成本 +¥${estimateMaintenanceIncrease(ENDLESS_V2_BALANCE.annexTotalPrice, MAINTENANCE_BALANCE.weights.heavyAsset)} / 次`}
                        </div>
                      )}
                    </div>
                    <button
                      id="acquire-annex-btn"
                      type="button"
                      className="shop-buy-btn"
                      disabled={state.hasAnnexAcquired || state.cash < ENDLESS_V2_BALANCE.annexDownPayment}
                      onClick={onAcquireAnnex}
                    >
                      {state.hasAnnexAcquired
                        ? state.annexDebtRemaining > 0
                          ? lang === 'en'
                            ? `Repaying (${state.annexInstallmentsPaid}/${ENDLESS_V2_BALANCE.annexInstallmentCount})`
                            : `还贷中 (${state.annexInstallmentsPaid}/${ENDLESS_V2_BALANCE.annexInstallmentCount})`
                          : lang === 'en'
                            ? 'Debt Free ✓'
                            : '已还清 ✓'
                        : lang === 'en'
                          ? `Down ¥${ENDLESS_V2_BALANCE.annexDownPayment.toLocaleString()}`
                          : `首付 ¥${ENDLESS_V2_BALANCE.annexDownPayment.toLocaleString()}`}
                    </button>
                  </div>
                </div>
              )}

              {/* Owned Chain Branch Portfolio */}
              <div>
                <div className="card-row-between" style={{ marginBottom: '5px' }}>
                  <span className="kicker">
                    🏢 {lang === 'en' ? 'Chain Branch Portfolio (5d Settlement)' : '连锁分店管理（独立核算 · 每 5 日汇总入账）'}
                  </span>
                  <span className="pill cyan tabular" style={{ fontSize: '10px' }}>
                    {branches.length}/{BRANCH_CONFIG.maxBranches}
                  </span>
                </div>

                {branches.length > 0 && (
                  <div className="branch-stack" style={{ marginBottom: '8px' }}>
                    {branches.map((b) => {
                      const quote = getBranchExpansionQuote(b);
                      const isBleeding = b.consecutiveLossDays >= 5 || b.cumulativeNetProfit <= -50000;
                      const pct = Math.min(100, (b.currentRooms / Math.max(1, b.maxRooms)) * 100);
                      return (
                        <div key={b.id} id={`branch-card-${b.id}`} className={`branch-card ${isBleeding ? 'bleeding' : ''}`}>
                          <div className="card-row-between" style={{ gap: '4px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-primary)' }}>
                              {pickText(b.name, lang)}{' '}
                              <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                                ({Math.round(b.equityRatio * 100)}% {lang === 'en' ? 'equity' : '持股'})
                              </span>
                            </span>
                            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                              <span className="pill tabular" style={{ fontSize: '10px', padding: '1px 5px' }}>
                                {b.rating.toFixed(1)}★
                              </span>
                              {b.rampUpDaysLeft > 0 ? (
                                <span className="pill amber tabular" style={{ fontSize: '10px', padding: '1px 5px' }}>
                                  {lang === 'en' ? `Ramp ${b.rampUpDaysLeft}d` : `爬坡 ${b.rampUpDaysLeft}d`}
                                </span>
                              ) : (
                                <span className="pill lime" style={{ fontSize: '10px', padding: '1px 5px' }}>
                                  {lang === 'en' ? 'Mature' : '成熟店'}
                                </span>
                              )}
                              {b.activeBlackSwan && (
                                <span className="pill coral" style={{ fontSize: '10px', padding: '1px 5px' }}>
                                  ⚠️ {pickText(b.activeBlackSwan.name, lang)} ({b.activeBlackSwan.remainingDays}d)
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="card-row-between tabular" style={{ fontSize: '10.5px', color: 'var(--text-secondary)' }}>
                            <span>
                              {b.currentRooms}/{b.maxRooms} {lang === 'en' ? 'Rooms' : '间房'} · FC ¥{b.baseDailyFC.toLocaleString()}/d
                            </span>
                            <span>
                              {lang === 'en' ? '5d Sum' : '近5日'}:{' '}
                              <strong style={{ color: b.last5dProfitSummary >= 0 ? 'var(--lime-bright)' : 'var(--coral)' }}>
                                {b.last5dProfitSummary >= 0 ? '+' : ''}¥{b.last5dProfitSummary.toLocaleString()}
                              </strong>
                              {b.remainingLoanDebt > 0 ? ` · 贷 ¥${b.remainingLoanDebt.toLocaleString()}` : ''}
                            </span>
                          </div>

                          <div className="room-progress-track">
                            <div className="room-progress-fill" style={{ width: `${pct}%` }} />
                          </div>

                          <div className="branch-select-row">
                            <select
                              aria-label={lang === 'en' ? 'Branch Manager Style' : '委派店长风格'}
                              className="branch-select"
                              value={b.managerStyle}
                              onChange={(e) =>
                                onUpdateBranchSettings(b.id, {
                                  managerStyle: e.target.value as BranchManagerStyle,
                                })
                              }
                            >
                              {(Object.keys(BRANCH_MANAGER_STYLES) as BranchManagerStyle[]).map((st) => (
                                <option key={st} value={st}>
                                  {pickText(BRANCH_MANAGER_STYLES[st].name, lang)}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label={lang === 'en' ? 'Branch Directive' : '经营指令'}
                              className="branch-select"
                              value={b.directive}
                              onChange={(e) =>
                                onUpdateBranchSettings(b.id, {
                                  directive: e.target.value as BranchDirective,
                                })
                              }
                            >
                              {(Object.keys(BRANCH_DIRECTIVES) as BranchDirective[]).map((dr) => (
                                <option key={dr} value={dr}>
                                  {pickText(BRANCH_DIRECTIVES[dr].name, lang)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <button
                            id={`expand-branch-${b.id}`}
                            type="button"
                            className="shop-buy-btn"
                            disabled={!quote.canExpand || state.cash < quote.playerCost}
                            onClick={() => onStartBranchExpansion(b.id)}
                          >
                            {b.expansionInProgress
                              ? lang === 'en'
                                ? `Expanding +${b.expansionInProgress.addedRooms}R (${b.expansionInProgress.daysLeft}d left · -15% demand)`
                                : `扩房施工中 +${b.expansionInProgress.addedRooms}间 (剩 ${b.expansionInProgress.daysLeft}天 · 需求-15%)`
                              : quote.reason === 'max_rooms'
                                ? lang === 'en'
                                  ? `Max ${b.maxRooms} Rooms ✓`
                                  : `已达上限 ${b.maxRooms} 间 ✓`
                                : lang === 'en'
                                  ? `Expand +${quote.addedRooms}R · ¥${quote.playerCost.toLocaleString()} (3d, FC +¥${quote.extraDailyFc}/d)`
                                  : `扩建 +${quote.addedRooms}间 · ¥${quote.playerCost.toLocaleString()}（施工3天-15% · 完工日固成+¥${quote.extraDailyFc}）`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Acquire New Branch Targets */}
                <div className="kicker" style={{ marginBottom: '5px' }}>
                  {lang === 'en' ? 'New Branch Expansion Targets (Choose Financing)' : '待收购新开连锁分店（3 种重资产融资方案）'}
                </div>
                <div className="branch-stack">
                  {BRANCH_TARGETS.filter((t) => !branches.some((b) => b.targetId === t.id)).map((t) => {
                    const down40 = Math.round(t.price * BRANCH_CONFIG.bankLoanDownRatio);
                    const jv51 = Math.round(t.price * BRANCH_CONFIG.jvEquityRatio);
                    return (
                      <div key={t.id} className="branch-card">
                        <div className="card-row-between" style={{ gap: '6px' }}>
                          <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-primary)' }}>
                            {t.icon} {pickText(t.name, lang)}
                          </span>
                          <span className="pill cyan tabular" style={{ fontSize: '10px', padding: '1px 5px' }}>
                            ¥{t.price.toLocaleString()} · {t.initialRooms}→{t.maxRooms}R
                          </span>
                        </div>
                        <div style={{ fontSize: '10.5px', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                          {pickText(t.tagline, lang)} ·{' '}
                          <span style={{ color: '#b45309' }}>
                            {lang === 'en'
                              ? `15d ramp-up loss · ADR ¥${t.baseFairRate} · FC ¥${t.baseDailyFC}/d`
                              : `新店含 15 天爬坡亏损期 · 锚定 ¥${t.baseFairRate} · 日固定 ¥${t.baseDailyFC.toLocaleString()}`}
                          </span>
                        </div>
                        <div className="branch-finance-grid">
                          <button
                            id={`open-branch-${t.id}-full`}
                            type="button"
                            className="shop-buy-btn"
                            disabled={!canOpenMoreBranches || state.cash < t.price}
                            onClick={() => onOpenBranch(t.id, 'full_cash')}
                          >
                            {lang === 'en'
                              ? `Full 100% · ¥${(t.price / 10000).toFixed(0)}w`
                              : `全款独资 · ¥${(t.price / 10000).toFixed(1)}万`}
                          </button>
                          <button
                            id={`open-branch-${t.id}-loan`}
                            type="button"
                            className="shop-buy-btn"
                            disabled={!canOpenMoreBranches || state.cash < down40}
                            onClick={() => onOpenBranch(t.id, 'bank_loan')}
                          >
                            {lang === 'en'
                              ? `Loan 40% · ¥${(down40 / 10000).toFixed(0)}w`
                              : `首付40%按揭 · ¥${(down40 / 10000).toFixed(1)}万`}
                          </button>
                          <button
                            id={`open-branch-${t.id}-jv`}
                            type="button"
                            className="shop-buy-btn"
                            disabled={!canOpenMoreBranches || state.cash < jv51}
                            onClick={() => onOpenBranch(t.id, 'joint_venture')}
                          >
                            {lang === 'en'
                              ? `JV 51% · ¥${(jv51 / 10000).toFixed(1)}w`
                              : `合资51%控股 · ¥${(jv51 / 10000).toFixed(1)}万`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </article>
      )}

      <button
        id="advance-next-day-btn"
        type="button"
        className="btn-lime"
        onClick={onAdvanceDay}
      >
        {!state.isEndless && state.day >= MAX_DAYS
          ? pickText(UI_TEXT.day30FinishBtn, lang)
          : pickText(UI_TEXT.advanceDayBtn, lang).replace('{day}', String(state.day + 1))}
      </button>
    </section>
  );
}
