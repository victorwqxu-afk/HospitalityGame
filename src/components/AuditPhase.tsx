import { useState } from 'react';
import {
  BRIDGE_LOAN_CASH_THRESHOLD,
  BRIDGE_LOAN_PRINCIPAL,
  BRIDGE_LOAN_REPAY,
  BRIDGE_LOAN_TERM_DAYS,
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

interface AuditPhaseProps {
  state: GameState;
  onBuyUpgrade: (id: UpgradeId) => void;
  onRunMarketing: (id: MarketingActionId) => void;
  onRunExpansion: (id: ExpansionActionId) => void;
  onTakeBridgeLoan: () => void;
  onAdvanceDay: () => void;
}

const EXPANSION_ORDER: ExpansionActionId[] = [
  'expand_rooms',
  'renovate_rooms',
  'upgrade_restaurant',
  'open_branch',
];

const UPGRADE_ICONS: Record<UpgradeId, string> = {
  mattress: '🛏️',
  smart_laundry: '⚡',
  lobby_coffee: '☕',
  soundproofing: '🔇',
  vip_lounge: '🍸',
  direct_miniapp: '📱',
};

const UPGRADE_SHORT: Record<UpgradeId, string> = {
  mattress: '参考价 +¥20 · 口碑+0.01',
  smart_laundry: '打扫耗材 -¥9/间',
  lobby_coffee: '参考价+¥15 · 留客+6%',
  soundproofing: '不怕吵闹 · 口碑+0.01',
  vip_lounge: '参考价+¥25 · 回头客+2.5',
  direct_miniapp: '转老客+10% · +2人',
};

const MARKETING_ICONS: Record<MarketingActionId, string> = {
  frontdesk_gift: '🎁',
  member_coupon: '🎫',
  xhs_campaign: '📣',
};

const MARKETING_SHORT: Record<MarketingActionId, string> = {
  frontdesk_gift: '明转老客 +25%',
  member_coupon: '老客+45% · +1人',
  xhs_campaign: '2天客流+20% · +1.5人',
};

export function AuditPhase({
  state,
  onBuyUpgrade,
  onRunMarketing,
  onRunExpansion,
  onTakeBridgeLoan,
  onAdvanceDay,
}: AuditPhaseProps) {
  const [activeTab, setActiveTab] = useState<'scale' | 'upgrades' | 'marketing'>('scale');
  const [showLedger, setShowLedger] = useState(false);

  const audit = state.lastAudit;
  if (!audit) return null;

  const canBorrow =
    !state.bridgeLoan &&
    state.cash < BRIDGE_LOAN_CASH_THRESHOLD &&
    state.day <= MAX_DAYS - BRIDGE_LOAN_TERM_DAYS;

  const netPositive = audit.netCashChange >= 0;

  return (
    <section className="dock-body phase-enter">
      {/* Hero Profit & Night Summary Card */}
      <article className={`glass-card ${netPositive ? 'lime-edge' : 'coral-edge'}`}>
        <div className="card-row-between">
          <div>
            <div className="kicker">第 {audit.day} 夜结算净变动</div>
            <div
              className="tabular"
              style={{
                fontSize: '26px',
                fontWeight: 900,
                color: netPositive ? 'var(--lime-bright)' : 'var(--coral)',
              }}
            >
              {netPositive ? '+' : ''}¥{audit.netCashChange.toLocaleString()}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
            <span className="pill lime tabular">房均收益 ¥{audit.revPAR}</span>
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
                回头客 {audit.memberPoolDelta >= 0 ? '+' : ''}
                {audit.memberPoolDelta.toFixed(1)}
              </span>
              {audit.staffMode !== 'standard' && (
                <span className={`pill tabular ${audit.staffMode === 'lean' ? 'amber' : 'lime'}`}>
                  {audit.staffMode === 'lean' ? '🧹 精简省¥450' : '🌟 金牌管家'}
                </span>
              )}
              {audit.restaurantProfit > 0 && (
                <span className="pill amber tabular">
                  🍽️ 西餐厅 +¥{audit.restaurantProfit.toLocaleString()}
                </span>
              )}
              {audit.branchProfit > 0 && (
                <span className="pill lime tabular">
                  🏢 分店分红 +¥{audit.branchProfit.toLocaleString()}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Visual Income vs Expense Bar */}
        {(() => {
          const totalInflow = audit.revenue + audit.restaurantProfit + audit.branchProfit;
          const totalOutflow = audit.commission + audit.vc + audit.fc;
          const totalFlow = Math.max(1, totalInflow + totalOutflow);
          const inflowPct = Math.round((totalInflow / totalFlow) * 100);
          return (
            <div className="cashflow-bar-wrap" aria-label="今日总进账与总支出占比对比">
              <div className="card-row-between" style={{ fontSize: '10.5px', fontWeight: 700 }}>
                <span style={{ color: 'var(--lime-bright)' }}>
                  总进账 ¥{totalInflow.toLocaleString()}
                </span>
                <span style={{ color: '#b45309' }}>
                  总支出 ¥{totalOutflow.toLocaleString()}
                </span>
              </div>
              <div className="cashflow-bar-track">
                <div className="cashflow-bar-in" style={{ width: `${inflowPct}%` }} />
                <div className="cashflow-bar-out" style={{ width: `${100 - inflowPct}%` }} />
              </div>
            </div>
          );
        })()}

        {/* Compact Event Receipt Strip */}
        {audit.eventResolution && (
          <div
            style={{
              marginTop: '8px',
              paddingTop: '8px',
              borderTop: '1px solid var(--border-subtle)',
              fontSize: '12px',
              color: 'var(--text-secondary)',
            }}
          >
            <strong style={{ color: 'var(--text-primary)' }}>
              {audit.eventResolution.usedAd ? '▶ 看广告救场 · ' : ''}
              {audit.eventResolution.choiceLabel}：
            </strong>
            <span>{audit.eventResolution.outcomeText}</span>
          </div>
        )}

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
            💡 {audit.coachingTip}
          </div>
        )}

        {/* Expandable Full Accounting Ledger */}
        <button
          id="toggle-ledger-btn"
          type="button"
          className="preset-btn"
          style={{ width: '100%', marginTop: '8px' }}
          onClick={() => setShowLedger((v) => !v)}
        >
          {showLedger ? '收起财务明细账单 ▴' : '查看财务明细账单 ▾'}
        </button>

        {showLedger && (
          <div style={{ marginTop: '8px' }}>
            <table className="ledger-table" aria-label="当日夜审财务报表">
              <tbody>
                <tr>
                  <td>售出客房（团单{audit.groupSold} / 平台{audit.otaSold} / 回头客{audit.memberSold}）</td>
                  <td>
                    {audit.roomsSold}/{audit.totalRooms} ({Math.round(audit.occ * 100)}%)
                  </td>
                </tr>
                <tr>
                  <td>总房费营收（回头客省抽成 ¥{audit.commissionSavedByMembers.toLocaleString()}）</td>
                  <td style={{ color: 'var(--lime-bright)' }}>+¥{audit.revenue.toLocaleString()}</td>
                </tr>
                <tr>
                  <td>－ 平台抽成 (18%)</td>
                  <td style={{ color: 'var(--coral)' }}>-¥{audit.commission.toLocaleString()}</td>
                </tr>
                <tr>
                  <td>
                    － 打扫耗材 + 房租工资
                    {audit.staffCostDelta !== 0
                      ? `（${audit.staffMode === 'lean' ? '精简省¥450' : '管家+¥550'}）`
                      : ''}
                  </td>
                  <td>-¥{(audit.vc + audit.fc).toLocaleString()}</td>
                </tr>
                {audit.restaurantProfit > 0 && (
                  <tr>
                    <td>＋ 西餐厅净赚</td>
                    <td style={{ color: 'var(--lime-bright)' }}>
                      +¥{audit.restaurantProfit.toLocaleString()}
                    </td>
                  </tr>
                )}
                {audit.branchProfit > 0 && (
                  <tr>
                    <td>＋ 分店分红</td>
                    <td style={{ color: 'var(--lime-bright)' }}>
                      +¥{audit.branchProfit.toLocaleString()}
                    </td>
                  </tr>
                )}
                <tr className="ledger-total">
                  <td>今日营业净赚</td>
                  <td style={{ color: audit.operatingProfit >= 0 ? 'var(--lime-bright)' : 'var(--coral)' }}>
                    {audit.operatingProfit >= 0 ? '+' : ''}¥{audit.operatingProfit.toLocaleString()}
                  </td>
                </tr>
                {audit.eventCashDelta !== 0 && (
                  <tr>
                    <td>突发/里程碑收支</td>
                    <td style={{ color: audit.eventCashDelta >= 0 ? 'var(--lime-bright)' : 'var(--coral)' }}>
                      {audit.eventCashDelta >= 0 ? '+' : ''}¥{audit.eventCashDelta.toLocaleString()}
                    </td>
                  </tr>
                )}
                {audit.loanRepaidAmount > 0 && (
                  <tr>
                    <td>应急借款到期扣回</td>
                    <td style={{ color: 'var(--coral)' }}>-¥{audit.loanRepaidAmount.toLocaleString()}</td>
                  </tr>
                )}
              </tbody>
            </table>

            {audit.ratingBreakdown.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                {audit.ratingBreakdown.map((item, idx) => (
                  <span key={idx} className={`pill ${item.delta >= 0 ? 'lime' : 'coral'}`}>
                    {item.label} {item.delta >= 0 ? '+' : ''}
                    {item.delta.toFixed(2)}★
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </article>

      {/* Dynamic Night Guest Reviews */}
      <div className="review-strip" aria-label="今夜住客评价">
        <div className="kicker" style={{ marginBottom: '2px' }}>💬 今夜住客评价</div>
        {generateNightReviews(state, audit).map((rev, idx) => (
          <div key={idx} className={`review-row ${rev.tone}`}>
            <span className="review-avatar">{rev.icon}</span>
            <div className="review-body">
              <span className="review-who">{rev.guestType}</span>
              <span className="review-stars">{'★'.repeat(rev.stars)}</span>
              <span>「{rev.text}」</span>
            </div>
          </div>
        ))}
      </div>

      {/* Emergency Bridge Loan */}
      {canBorrow && (
        <div className="glass-card amber-edge card-row-between">
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#b45309' }}>
              💰 商会应急借款 +¥{BRIDGE_LOAN_PRINCIPAL.toLocaleString()}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              {BRIDGE_LOAN_TERM_DAYS} 天后自动扣回 ¥{BRIDGE_LOAN_REPAY.toLocaleString()}
            </div>
          </div>
          <button
            id="take-bridge-loan-btn"
            type="button"
            className="shop-buy-btn"
            style={{ width: 'auto', padding: '0 10px' }}
            onClick={onTakeBridgeLoan}
          >
            借款救急
          </button>
        </div>
      )}

      {/* 3-Tab Investment & Expansion Panel */}
      {state.day < MAX_DAYS && (
        <article className="glass-card">
          <div className="card-row-between" style={{ marginBottom: '8px' }}>
            <span className="kicker">扩大规模 & 门店改造</span>
            <span className="tabular" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--lime-bright)' }}>
              现金 ¥{state.cash.toLocaleString()}
            </span>
          </div>

          <div className="tab-bar cols-3" style={{ marginBottom: '8px' }}>
            <button
              id="tab-scale"
              type="button"
              className={`tab-btn ${activeTab === 'scale' ? 'active' : ''}`}
              onClick={() => setActiveTab('scale')}
            >
              扩大规模
            </button>
            <button
              id="tab-upgrades"
              type="button"
              className={`tab-btn ${activeTab === 'upgrades' ? 'active' : ''}`}
              onClick={() => setActiveTab('upgrades')}
            >
              设施升级 ({state.ownedUpgrades.length}/{UPGRADE_LIST.length})
            </button>
            <button
              id="tab-marketing"
              type="button"
              className={`tab-btn ${activeTab === 'marketing' ? 'active' : ''}`}
              onClick={() => setActiveTab('marketing')}
            >
              招揽老客 {state.marketingUsedToday ? '(已投)' : ''}
            </button>
          </div>

          {activeTab === 'scale' ? (
            <div className="shop-grid">
              {EXPANSION_ORDER.map((id) => {
                const offer = getNextExpansionOffer(state, id);
                const disabled = offer.isMaxed || !offer.affordable || Boolean(offer.lockReason);
                return (
                  <div key={offer.id} className={`shop-tile ${offer.isMaxed ? 'owned' : ''}`}>
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '4px',
                        }}
                      >
                        <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {offer.icon} {offer.title}
                        </span>
                        <span className="pill cyan tabular" style={{ fontSize: '10px', padding: '1px 5px' }}>
                          Lv.{offer.level}/{offer.maxLevel}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--lime)', marginTop: '3px', lineHeight: 1.35 }}>
                        {offer.benefitText}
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
                        ? '已满级 ✓'
                        : offer.lockReason
                          ? offer.lockReason
                          : `¥${offer.cost.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : activeTab === 'upgrades' ? (
            <div className="shop-grid">
              {UPGRADE_LIST.map((upg) => {
                const owned = state.ownedUpgrades.includes(upg.id);
                const affordable = state.cash >= upg.cost;
                return (
                  <div key={upg.id} className={`shop-tile ${owned ? 'owned' : ''}`}>
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {UPGRADE_ICONS[upg.id]} {upg.name}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--lime)', marginTop: '2px' }}>
                        {UPGRADE_SHORT[upg.id]}
                      </div>
                    </div>
                    <button
                      id={`buy-upgrade-${upg.id}`}
                      type="button"
                      className="shop-buy-btn"
                      disabled={owned || !affordable}
                      onClick={() => onBuyUpgrade(upg.id)}
                    >
                      {owned ? '已安装 ✓' : `¥${upg.cost.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="shop-grid">
              {MARKETING_ACTION_LIST.map((act) => {
                const usedThis = state.marketingUsedToday === act.id;
                const locked = Boolean(state.marketingUsedToday) || state.cash < act.cost;
                return (
                  <div key={act.id} className={`shop-tile ${usedThis ? 'owned' : ''}`}>
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {MARKETING_ICONS[act.id]} {act.name}
                      </div>
                      <div style={{ fontSize: '11px', color: '#b45309', marginTop: '2px' }}>
                        {MARKETING_SHORT[act.id]}
                      </div>
                    </div>
                    <button
                      id={`run-marketing-${act.id}`}
                      type="button"
                      className="shop-buy-btn"
                      disabled={locked}
                      onClick={() => onRunMarketing(act.id)}
                    >
                      {usedThis ? '今日已投 ✓' : `¥${act.cost.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}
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
        {state.day >= MAX_DAYS
          ? '第 30 夜打烊 · 查看最终成绩单 →'
          : `进入第 ${state.day + 1} 天 →`}
      </button>
    </section>
  );
}
