import { useState } from 'react';
import { getEndlessTitleModifiers } from '../data/endlessTitles';
import { ENDLESS_V2_BALANCE, getStarRepositioningDemandDecay } from '../data/endlessV2';
import { PERSONAS } from '../data/personas';
import {
  BRIDGE_LOAN_CASH_THRESHOLD,
  BRIDGE_LOAN_PRINCIPAL,
  BRIDGE_LOAN_REPAY,
  BRIDGE_LOAN_TERM_DAYS,
  MAINTENANCE_COST,
  MAINTENANCE_RESTORE,
  MAX_DAYS,
} from '../engine/constants';
import { getNextExpansionOffer } from '../engine/expansions';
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
  onBuyUpgrade,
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
  const [activeTab, setActiveTab] = useState<'scale' | 'upgrades' | 'marketing' | 'heavy'>('scale');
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
            </div>
          </div>
        </div>

        {/* Income vs Expense Bar */}
        {(() => {
          const totalInflow =
            audit.revenue + audit.restaurantProfit + audit.branchProfit + audit.ancillaryProfit;
          const totalOutflow =
            audit.commission +
            audit.vc +
            audit.fc +
            (audit.turnoverRent ?? 0) +
            (audit.ffeReserve ?? 0) +
            (audit.crmMaintenanceCost ?? 0) +
            audit.otaCommitmentPenalty;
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

          <div className={`tab-bar ${state.isEndless ? 'cols-4' : 'cols-3'}`} style={{ marginBottom: '8px' }}>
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
              {lang === 'en' ? 'Hardware' : '设施升级'} ({state.ownedUpgrades.length}/{UPGRADE_LIST.length})
            </button>
            <button
              id="tab-marketing"
              type="button"
              className={`tab-btn ${currentTab === 'marketing' ? 'active' : ''}`}
              onClick={() => setActiveTab('marketing')}
            >
              {lang === 'en' ? 'Marketing' : '招揽会员'} {state.marketingUsedToday ? '✓' : ''}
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
            <div className="shop-grid">
              {UPGRADE_LIST.map((upg) => {
                const owned = state.ownedUpgrades.includes(upg.id);
                const affordable = state.cash >= upg.cost;
                return (
                  <div key={upg.id} className={`shop-tile ${owned ? 'owned' : ''}`}>
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {upg.nameI18n ? pickText(upg.nameI18n, lang) : upg.name}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--lime)', marginTop: '2px' }}>
                        {upg.effectSummaryI18n ? pickText(upg.effectSummaryI18n, lang) : upg.effectSummary}
                      </div>
                    </div>
                    <button
                      id={`buy-upgrade-${upg.id}`}
                      type="button"
                      className="shop-buy-btn"
                      disabled={owned || !affordable}
                      onClick={() => onBuyUpgrade(upg.id)}
                    >
                      {owned ? (lang === 'en' ? 'Installed ✓' : '已安装 ✓') : `¥${upg.cost.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : currentTab === 'marketing' ? (
            <div className="shop-grid">
              {MARKETING_ACTION_LIST.map((act) => {
                const usedThis = state.marketingUsedToday === act.id;
                const locked = Boolean(state.marketingUsedToday) || state.cash < act.cost;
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
                      disabled={locked}
                      onClick={() => onRunMarketing(act.id)}
                    >
                      {usedThis ? (lang === 'en' ? 'Active ✓' : '今日已投 ✓') : `¥${act.cost.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}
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
                  disabled={state.hasStarRepositioning || state.cash < ENDLESS_V2_BALANCE.starRepositioningCost}
                  onClick={onBuyStarRepositioning}
                >
                  {state.hasStarRepositioning
                    ? lang === 'en'
                      ? 'Completed ✓'
                      : '已换牌 ✓'
                    : `¥${ENDLESS_V2_BALANCE.starRepositioningCost.toLocaleString()}`}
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
                        : '¥875k'}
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
