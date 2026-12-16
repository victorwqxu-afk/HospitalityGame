import { useState } from 'react';
import {
  AMENITY_CONFIG,
  DEFAULT_AMENITIES,
  getStarRepositioningEffectiveCost,
  type AmenityBuildActionId,
  type AmenityToggleTarget,
} from '../data/amenities';
import { getEndlessTitleModifiers } from '../data/endlessTitles';
import { ENDLESS_V2_BALANCE, getStarRepositioningDemandDecay } from '../data/endlessV2';
import { PERSONAS } from '../data/personas';
import {
  ROOM_UPGRADE_LIST,
  getRoomUpgradeProgress,
  type RoomUpgradeId,
} from '../data/roomUpgrades';
import {
  BRIDGE_LOAN_CASH_THRESHOLD,
  BRIDGE_LOAN_PRINCIPAL,
  BRIDGE_LOAN_REPAY,
  BRIDGE_LOAN_TERM_DAYS,
  MAINTENANCE_COST,
  MAINTENANCE_RESTORE,
  MAX_DAYS,
} from '../engine/constants';
import { getNextExpansionOffer, getTotalRooms } from '../engine/expansions';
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
import { MARKETING_ACTION_LIST } from '../engine/upgrades';
import { pickText, UI_TEXT } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';

interface AuditPhaseProps {
  state: GameState;
  onBuyUpgrade?: (id: UpgradeId) => void;
  onStartRoomUpgradeBatch: (upgradeId: RoomUpgradeId, batch: 5 | 10 | 'all') => void;
  onBuildAmenity: (amenityId: AmenityBuildActionId) => void;
  onToggleAmenityPublicPass: (target: AmenityToggleTarget) => void;
  onRunMarketing: (id: MarketingActionId) => void;
  onRunExpansion: (id: ExpansionActionId) => void;
  onBuyStarRepositioning: () => void;
  onAcquireAnnex: () => void;
  onReplyReview: (index: number) => void;
  onRunMaintenance: () => void;
  onTakeBridgeLoan: () => void;
  onAdvanceDay: () => void;
}

const EXPANSION_ORDER: ExpansionActionId[] = [
  'expand_rooms',
  'renovate_rooms',
  'upgrade_restaurant',
  'open_branch',
];

export function AuditPhase({
  state,
  onStartRoomUpgradeBatch,
  onBuildAmenity,
  onToggleAmenityPublicPass,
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
  const [activeTab, setActiveTab] = useState<'scale' | 'upgrades' | 'amenities' | 'marketing' | 'heavy'>('scale');
  const [showLedger, setShowLedger] = useState(false);

  const audit = state.lastAudit;
  if (!audit) return null;

  const currentTab = !state.isEndless && activeTab === 'heavy' ? 'scale' : activeTab;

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
  const replyGain = (0.04 * persona.reviewReplyBonusMultiplier).toFixed(2);
  const reviews = generateNightReviews(state, audit);
  const canMaintain =
    !state.maintenanceUsedToday &&
    state.cash >= MAINTENANCE_COST &&
    state.facilityCondition < 99.5;
  const canInvest = state.isEndless || state.day < MAX_DAYS;
  const starDecay = state.isEndless ? getStarRepositioningDemandDecay(state) : 0;
  const totalRooms = getTotalRooms(state);
  const am = state.amenities ?? DEFAULT_AMENITIES;
  const starCost = getStarRepositioningEffectiveCost(state);
  const promoMult = getMemberPromoCostMultiplier(state.memberPool);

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
            <span className="pill lime tabular">
              {pickText(UI_TEXT.revparLabel, lang)} ¥{audit.revPAR}
            </span>
            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <span
                className={`pill tabular ${
                  audit.ratingDelta > 0 ? 'lime' : audit.ratingDelta < 0 ? 'coral' : ''
                }`}
              >
                {audit.ratingDelta >= 0 ? '+' : ''}
                {audit.ratingDelta.toFixed(2)}★
              </span>
              <span className="pill cyan tabular">
                {lang === 'en' ? 'Members' : '会员'} {audit.memberPoolDelta >= 0 ? '+' : ''}
                {audit.memberPoolDelta.toFixed(1)}
              </span>
              {audit.restaurantProfit > 0 && (
                <span className="pill amber tabular">
                  🍽️ +¥{audit.restaurantProfit.toLocaleString()}
                </span>
              )}
              {audit.branchProfit > 0 && (
                <span className="pill lime tabular">
                  +¥{audit.branchProfit.toLocaleString()}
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
            audit.restaurantProfit +
            audit.branchProfit +
            audit.ancillaryProfit +
            (audit.amenityRevenue ?? 0);
          const totalOutflow =
            audit.commission +
            audit.vc +
            audit.fc +
            (audit.turnoverRent ?? 0) +
            (audit.ffeReserve ?? 0) +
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
                        ? `Member Welcome Perks (${audit.memberSold}R × ¥30)`
                        : `会员礼遇成本 (${audit.memberSold} 间 × ¥30)`}
                    </td>
                    <td style={{ color: '#b45309' }}>-¥{audit.memberPerkCost.toLocaleString()}</td>
                  </tr>
                )}
                {(audit.turnoverRent ?? 0) > 0 && (
                  <tr>
                    <td>
                      － {lang === 'en'
                        ? `Turnover Rent (${Math.round(ENDLESS_V2_BALANCE.turnoverRentRate * 100)}% Rev)`
                        : `房东营业额抽成租金 (${Math.round(ENDLESS_V2_BALANCE.turnoverRentRate * 100)}%)`}
                    </td>
                    <td style={{ color: 'var(--coral)' }}>
                      -¥{audit.turnoverRent.toLocaleString()}
                    </td>
                  </tr>
                )}
                {(audit.ffeReserve ?? 0) > 0 && (
                  <tr>
                    <td>－ {lang === 'en' ? 'FF&E Hardware Reserve (5%)' : 'FF&E 硬件重置储备金 (5%)'}</td>
                    <td style={{ color: '#b45309' }}>
                      -¥{audit.ffeReserve.toLocaleString()}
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
                {audit.restaurantProfit > 0 && (
                  <tr>
                    <td>＋ {lang === 'en' ? 'Bistro Margin' : '西餐厅净赚'}</td>
                    <td style={{ color: 'var(--lime-bright)' }}>
                      +¥{audit.restaurantProfit.toLocaleString()}
                    </td>
                  </tr>
                )}
                {audit.branchProfit > 0 && (
                  <tr>
                    <td>＋ {lang === 'en' ? 'Branch Dividend' : '分店分红'}</td>
                    <td style={{ color: 'var(--lime-bright)' }}>
                      +¥{audit.branchProfit.toLocaleString()}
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
                              ? ' (🌧️ 45%)'
                              : ''
                          }`
                        : `桑拿 / SPA 独立营收${
                            state.schedule[audit.day - 1]?.weather === 'rain' ||
                            state.schedule[audit.day - 1]?.weather === 'extreme' ||
                            state.schedule[audit.day - 1]?.conditionId === 'weekday_rain' ||
                            state.activeMacroCycleId === 'corp_winter'
                              ? '（🌧️ 反周期 45%）'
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

      {/* Interactive Night Guest Reviews (supports Influencer +25% reply boost) */}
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

      {/* Facility Maintenance Bar */}
      {canInvest && (
        <div className="glass-card card-row-between" style={{ padding: '8px 11px' }}>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
              {pickText(UI_TEXT.maintenanceTitle, lang)} ·{' '}
              <span className="tabular" style={{ color: state.facilityCondition < 45 ? 'var(--coral)' : 'var(--lime-bright)' }}>
                {Math.round(state.facilityCondition)}%
              </span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {lang === 'en'
                ? `Restore +${MAINTENANCE_RESTORE}% condition cleanly`
                : `保养恢复 +${MAINTENANCE_RESTORE}% 新旧度，防止设施老化扣口碑`}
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
                : `${pickText(UI_TEXT.maintenanceBtn, lang)} ¥${MAINTENANCE_COST.toLocaleString()}`}
          </button>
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

      {/* 3/4-Tab Investment & Expansion Panel */}
      {canInvest && (
        <article className="glass-card">
          <div className="card-row-between" style={{ marginBottom: '8px' }}>
            <span className="kicker">
              {lang === 'en' ? 'Growth & Upgrades' : '扩大规模 & 门店升级'}
            </span>
            <span className="tabular" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--lime-bright)' }}>
              {pickText(UI_TEXT.cashLabel, lang)} ¥{state.cash.toLocaleString()}
            </span>
          </div>

          <div className={`tab-bar ${state.isEndless ? 'cols-5' : 'cols-4'}`} style={{ marginBottom: '8px' }}>
            <button
              id="tab-scale"
              type="button"
              className={`tab-btn ${currentTab === 'scale' ? 'active' : ''}`}
              onClick={() => setActiveTab('scale')}
            >
              {lang === 'en' ? 'Scale' : '扩大规模'}
            </button>
            <button
              id="tab-upgrades"
              type="button"
              className={`tab-btn ${currentTab === 'upgrades' ? 'active' : ''}`}
              onClick={() => setActiveTab('upgrades')}
            >
              {pickText(UI_TEXT.roomUpgradesTab, lang)}
            </button>
            <button
              id="tab-amenities"
              type="button"
              className={`tab-btn ${currentTab === 'amenities' ? 'active' : ''}`}
              onClick={() => setActiveTab('amenities')}
            >
              {pickText(UI_TEXT.amenitiesTab, lang)}
            </button>
            <button
              id="tab-marketing"
              type="button"
              className={`tab-btn ${currentTab === 'marketing' ? 'active' : ''}`}
              onClick={() => setActiveTab('marketing')}
            >
              {lang === 'en' ? 'Members' : '会员推广'}{state.marketingUsedToday ? ' ✓' : ''}
            </button>
            {state.isEndless && (
              <button
                id="tab-heavy"
                type="button"
                className={`tab-btn ${currentTab === 'heavy' ? 'active' : ''}`}
                onClick={() => setActiveTab('heavy')}
              >
                {pickText(UI_TEXT.heavyAssetsTab, lang)}
              </button>
            )}
          </div>

          {currentTab === 'scale' ? (
            <div className="shop-grid">
              {EXPANSION_ORDER.map((id) => {
                const offer = getNextExpansionOffer(state, id);
                const disabled = offer.isMaxed || !offer.affordable || Boolean(offer.lockReason);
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
            </div>
          ) : currentTab === 'upgrades' ? (
            <div className="room-upgrade-stack">
              {ROOM_UPGRADE_LIST.map((cfg) => {
                const prog = getRoomUpgradeProgress(state, cfg.id, totalRooms);
                const completedPct = Math.min(100, (prog.completed / Math.max(1, totalRooms)) * 100);
                const wipPct = Math.min(100 - completedPct, (prog.inProgress / Math.max(1, totalRooms)) * 100);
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
          ) : currentTab === 'amenities' ? (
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
                      {lang === 'en' ? '4★ -¥50k' : '换牌-¥5万'}
                    </span>
                  </div>
                </div>
                <div style={{ fontSize: '10.5px', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                  {lang === 'en'
                    ? 'Weekday biz demand +15% · Brand floor lowered to 3.8★ · -¥50k off 4-Star Repositioning.'
                    : '工作日商旅需求 +15% · 口碑红线护盾降至 3.8★ · 抵扣四星换牌 ¥50,000。'}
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
                        ? 'ON (+¥450/d · -0.015★/d)'
                        : '已开启 (+¥450/天 · 口碑 -0.015★/天)'
                      : lang === 'en'
                        ? 'OFF (+¥450/d vs crowding)'
                        : '已关闭 (开启 +¥450/天 · 客诉微增)'}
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
                    ? 'Direct guest upsell: 22% × ¥160 — surges to 45% conversion on Rain, Storm & Corp Winter!'
                    : '独立二次消费：常规 22% × ¥160；🌧️ 雨天/台风/商旅寒冬转化暴涨至 45%！'}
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
                      ? 'All-weather +¥170 fair rate, +20% demand & +45% organic member growth (OpEx ¥3,400/d).'
                      : '全天候生效：公允价 +¥170、需求 +20%、私域自然增长 +45%（日运维 ¥3,400）。'
                    : lang === 'en'
                      ? 'Outdoor (¥400k, ¥2.2k/d): +¥110 fair, sunny/wknd +25% (rain +0%) | Heated (¥750k, ¥3.4k/d): all-weather.'
                      : '露天 ¥40万(运维¥2.2k/天)：+¥110公允价·晴天周末+25%(雨天无加成) | 恒温 ¥75万(运维¥3.4k/天)：全天候。'}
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
                      {lang === 'en' ? 'Outdoor · ¥400,000' : '建露天池 · ¥400,000'}
                    </button>
                    <button
                      id="build-amenity-pool-indoor"
                      type="button"
                      className="shop-buy-btn"
                      disabled={state.cash < AMENITY_CONFIG.poolIndoor.capex}
                      onClick={() => onBuildAmenity('pool_indoor')}
                    >
                      {lang === 'en' ? 'Indoor Heated · ¥750,000' : '建恒温池 · ¥750,000'}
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

                {am.poolTier !== 'none' && (
                  <button
                    id="toggle-pool-pass-btn"
                    type="button"
                    className={`amenity-pass-btn ${am.poolPublicPass ? 'active' : ''}`}
                    onClick={() => onToggleAmenityPublicPass('pool_public_pass')}
                  >
                    {pickText(UI_TEXT.publicPassToggle, lang)}：
                    {am.poolPublicPass
                      ? lang === 'en'
                        ? 'ON (+¥1,600/d · -0.015★/d)'
                        : '已开启 (+¥1,600/天 · 口碑 -0.015★/天)'
                      : lang === 'en'
                        ? 'OFF (+¥1,600/d vs crowding)'
                        : '已关闭 (开启 +¥1,600/天 · 客诉微增)'}
                  </button>
                )}
              </div>
            </div>
          ) : currentTab === 'marketing' ? (
            <div>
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
                      ? 'Halts aging decay (-15%/10d), restores 100% condition, +¥180 fair rate, +15% demand & +¥360k Owner Val.'
                      : '止损客流衰减，设施回满 100%，公允房价 +¥180、需求 +15%，并计入 +¥36万老板身价！'}
                  </p>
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
                          ? `Remaining debt ¥${state.annexDebtRemaining.toLocaleString()} (¥${ENDLESS_V2_BALANCE.annexInstallmentAmount.toLocaleString()} / ${ENDLESS_V2_BALANCE.annexInstallmentIntervalDays}d) · Equity builds Owner Val`
                          : 'All 5 mortgage installments paid off! +20 rooms owned debt-free.'
                        : state.annexDebtRemaining > 0
                          ? `待还按揭 ¥${state.annexDebtRemaining.toLocaleString()}（每 ${ENDLESS_V2_BALANCE.annexInstallmentIntervalDays} 天扣 ¥${ENDLESS_V2_BALANCE.annexInstallmentAmount.toLocaleString()} · 每期计入身价）`
                          : '5 期按揭已全部还清！+20 间净资产归属门店。'
                      : lang === 'en'
                        ? `Pay ¥${ENDLESS_V2_BALANCE.annexDownPayment.toLocaleString()} down + 5×¥${ENDLESS_V2_BALANCE.annexInstallmentAmount.toLocaleString()} / ${ENDLESS_V2_BALANCE.annexInstallmentIntervalDays}d mortgage. +20 rooms & equity builds Owner Val.`
                        : `首付 ¥${ENDLESS_V2_BALANCE.annexDownPayment.toLocaleString()} + 5 期每 ${ENDLESS_V2_BALANCE.annexInstallmentIntervalDays} 天扣 ¥${ENDLESS_V2_BALANCE.annexInstallmentAmount.toLocaleString()}，扩充 20 间房，首付及还贷同步计入老板身价！`}
                  </p>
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
                        ? `Repaying (${state.annexInstallmentsPaid}/5)`
                        : `还贷中 (${state.annexInstallmentsPaid}/5)`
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
