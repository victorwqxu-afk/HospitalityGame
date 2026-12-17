import type { BranchInstance } from '../data/branchConfig';
import { BRANCH_CONFIG } from '../data/branchConfig';
import type { BranchDisposalOption } from '../engine/branchSystem';
import { pickText } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';

interface BranchDisposalModalProps {
  branch: BranchInstance;
  cash: number;
  onResolve: (branchId: string, option: BranchDisposalOption) => void;
}

export function BranchDisposalModal({
  branch,
  cash,
  onResolve,
}: BranchDisposalModalProps) {
  const lang = useMetaStore((s) => s.language);
  const injectCost = BRANCH_CONFIG.injectCapitalCost;
  const gmCost = BRANCH_CONFIG.replaceManagerCost;
  const salvageValue = Math.round(
    branch.totalInvestedCapEx * BRANCH_CONFIG.fireSaleSalvageRatio,
  );
  const netFireSale = salvageValue - branch.remainingLoanDebt;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'en' ? 'Branch Loss Disposal' : '分店持续亏损紧急处置'}
      id="branch-disposal-modal"
    >
      <div className="modal-card quarter-audit-modal">
        <div className="card-row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
          <span className="pill coral" style={{ fontSize: '12px' }}>
            🚨 {lang === 'en' ? 'Branch Bleed Alert' : '分店持续亏损预警'}
          </span>
          <span className="tabular" style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--coral)' }}>
            {lang === 'en'
              ? `${branch.consecutiveLossDays}d loss streak · Cum ${branch.cumulativeNetProfit.toLocaleString()}`
              : `连续亏损 ${branch.consecutiveLossDays} 天 · 累计 ${branch.cumulativeNetProfit.toLocaleString()}`}
          </span>
        </div>

        <h3 style={{ margin: '2px 0 0', fontSize: '18px', fontWeight: 900, color: 'var(--text-primary)' }}>
          {pickText(branch.name, lang)} ({branch.currentRooms}/{branch.maxRooms}{' '}
          {lang === 'en' ? 'Rooms' : '间'})
        </h3>
        <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
          {lang === 'en'
            ? `This branch has triggered the loss disposal redline. Invested principal: ¥${branch.totalInvestedCapEx.toLocaleString()}${
                branch.remainingLoanDebt > 0
                  ? `, remaining loan: ¥${branch.remainingLoanDebt.toLocaleString()}`
                  : ''
              }. Choose an HQ intervention:`
            : `该分店已触及「连续亏损 10 天或累计亏损超 ¥10 万」处置线。累计实投本金 ¥${branch.totalInvestedCapEx.toLocaleString()}${
                branch.remainingLoanDebt > 0
                  ? `，剩余未还贷款 ¥${branch.remainingLoanDebt.toLocaleString()}`
                  : ''
              }，请立即拍板总部处置方案：`}
        </p>

        <div className="choice-list">
          <button
            id="disposal-inject-btn"
            type="button"
            className="choice-card"
            disabled={cash < injectCost}
            onClick={() => onResolve(branch.id, 'inject_capital')}
          >
            <div className="card-row-between">
              <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {lang === 'en'
                  ? `A. HQ Capital Injection (-¥${injectCost.toLocaleString()})`
                  : `A. 母店输血死扛 (-¥${injectCost.toLocaleString()})`}
              </span>
              <span className="pill amber">{cash < injectCost ? (lang === 'en' ? 'No Cash' : '资金不足') : '稳盘'}</span>
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
              {lang === 'en'
                ? 'Replenish cash, reset loss streak, and shorten remaining ramp-up to ≤3 days.'
                : '注资稳住经营、清空亏损预警并加速回暖，若后续仍亏损会再次触发处置。'}
            </div>
          </button>

          <button
            id="disposal-gm-btn"
            type="button"
            className="choice-card"
            disabled={cash < gmCost}
            onClick={() => onResolve(branch.id, 'replace_manager')}
          >
            <div className="card-row-between">
              <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {lang === 'en'
                  ? `B. Deploy Elite GM (-¥${gmCost.toLocaleString()})`
                  : `B. 空降新店长 + 彻底整改 (-¥${gmCost.toLocaleString()})`}
              </span>
              <span className="pill lime">+0.6★</span>
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
              {lang === 'en'
                ? 'Clear active black swan, end ramp-up immediately, and boost branch rating by +0.6★.'
                : '清零区域黑天鹅负面状态、立即结束爬坡期，并将分店口碑直接拉升 +0.6★。'}
            </div>
          </button>

          <button
            id="disposal-firesale-btn"
            type="button"
            className="choice-card"
            onClick={() => onResolve(branch.id, 'fire_sale')}
          >
            <div className="card-row-between">
              <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--coral)' }}>
                {lang === 'en'
                  ? `C. 50% Salvage Fire Sale (${netFireSale >= 0 ? '+' : '-'}¥${Math.abs(netFireSale).toLocaleString()} net)`
                  : `C. 5 折断臂转让止损（净变动 ${netFireSale >= 0 ? '+' : '-'}¥${Math.abs(netFireSale).toLocaleString()}）`}
              </span>
              <span className="pill coral">{lang === 'en' ? 'Divest' : '止损出局'}</span>
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
              {lang === 'en'
                ? `Recover 50% of ¥${branch.totalInvestedCapEx.toLocaleString()} invested CapEx (¥${salvageValue.toLocaleString()}) and clear ¥${branch.remainingLoanDebt.toLocaleString()} debt.`
                : `按累计实投本金 50% 收回残值 ¥${salvageValue.toLocaleString()}，优先冲抵剩余分期贷款 ¥${branch.remainingLoanDebt.toLocaleString()} 并永久出表。`}
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
