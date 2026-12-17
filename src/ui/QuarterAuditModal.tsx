import type { QuarterAuditReport } from '../engine/types';
import { pickText, UI_TEXT } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';

interface QuarterAuditModalProps {
  audit: QuarterAuditReport;
  onConfirm: () => void;
}

export function QuarterAuditModal({ audit, onConfirm }: QuarterAuditModalProps) {
  const lang = useMetaStore((s) => s.language);

  const title = pickText(UI_TEXT.quarterAuditTitle, lang).replace(
    '{quarter}',
    String(audit.completedQuarter),
  );
  const confirmLabel = pickText(UI_TEXT.quarterAuditConfirmBtn, lang).replace(
    '{quarter}',
    String(audit.nextQuarter),
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      id="quarter-audit-modal"
    >
      <div className="modal-card quarter-audit-modal">
        <div className="card-row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
          <span className="pill gold-owner" style={{ fontSize: '12px' }}>
            📑 {pickText(UI_TEXT.quarterAuditBadge, lang)}
          </span>
          <span
            className="tabular"
            style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}
          >
            Q{audit.completedQuarter} → Q{audit.nextQuarter} · D{audit.nextDay}
          </span>
        </div>

        <h3 style={{ margin: '2px 0 0', fontSize: '18px', fontWeight: 900, color: 'var(--text-primary)' }}>
          {title}
        </h3>
        <p style={{ margin: '0', fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
          {lang === 'en'
            ? `Corporate finance sweeps surplus cash above the ¥${audit.workingCapitalCushion.toLocaleString()} operating cushion into permanent Owner Valuation.`
            : `集团按季度依法计税并将超出 ¥${audit.workingCapitalCushion.toLocaleString()} 安全营运金的部分利润归集为【老板身价】永久战绩。`}
        </p>

        <table className="ledger-table" style={{ marginTop: '2px' }}>
          <tbody>
            <tr>
              <td>{lang === 'en' ? `Q${audit.completedQuarter} Operating Net Profit` : `Q${audit.completedQuarter} 季度累计净利润`}</td>
              <td
                className="tabular"
                style={{
                  textAlign: 'right',
                  fontWeight: 700,
                  color: audit.quarterlyNetProfit >= 0 ? 'var(--lime-bright)' : 'var(--coral)',
                }}
              >
                {audit.quarterlyNetProfit >= 0 ? '+' : '-'}¥{Math.abs(audit.quarterlyNetProfit).toLocaleString()}
              </td>
            </tr>
            <tr>
              <td>{lang === 'en' ? 'Store Cash Before Audit' : '审计前门店账面现金'}</td>
              <td className="tabular" style={{ textAlign: 'right', fontWeight: 600 }}>
                ¥{audit.cashBeforeAudit.toLocaleString()}
              </td>
            </tr>
            {(audit.capExTaxDeduction ?? 0) > 0 && (
              <tr>
                <td>
                  {lang === 'en'
                    ? `CapEx Tax Shield (50% of ¥${(audit.quarterlyCapExSpent ?? 0).toLocaleString()} CapEx)`
                    : `资本开支 50% 抵税折旧（当季实投 ¥${(audit.quarterlyCapExSpent ?? 0).toLocaleString()}）`}
                </td>
                <td className="tabular" style={{ textAlign: 'right', fontWeight: 700, color: '#0369a1' }}>
                  -¥{audit.capExTaxDeduction.toLocaleString()}
                </td>
              </tr>
            )}
            <tr>
              <td>
                {lang === 'en'
                  ? `Corporate Income Tax (25% of ¥${(audit.taxableProfit ?? Math.max(0, audit.quarterlyNetProfit)).toLocaleString()})`
                  : `企业所得税（应税净利 ¥${(audit.taxableProfit ?? Math.max(0, audit.quarterlyNetProfit)).toLocaleString()} × 25%）`}
              </td>
              <td className="tabular" style={{ textAlign: 'right', fontWeight: 700, color: 'var(--coral)' }}>
                -¥{audit.corporateTax.toLocaleString()}
              </td>
            </tr>
            <tr>
              <td>{lang === 'en' ? 'After-Tax Store Cash' : '完税后门店可分配现金'}</td>
              <td className="tabular" style={{ textAlign: 'right', fontWeight: 700 }}>
                ¥{audit.cashAfterTax.toLocaleString()}
              </td>
            </tr>
            <tr>
              <td>
                {lang === 'en'
                  ? `Owner Profit Sweep (70% > ¥${audit.workingCapitalCushion.toLocaleString()})`
                  : `集团分红归集（超 ¥${audit.workingCapitalCushion.toLocaleString()} 部分抽水 70%）`}
              </td>
              <td className="tabular" style={{ textAlign: 'right', fontWeight: 700, color: '#b45309' }}>
                -¥{audit.distributionToOwner.toLocaleString()}
              </td>
            </tr>
            <tr className="ledger-total">
              <td>{lang === 'en' ? `Retained Operating Cash (Q${audit.nextQuarter})` : `留存门店 Q${audit.nextQuarter} 启动营运金`}</td>
              <td className="tabular" style={{ textAlign: 'right', fontWeight: 800, color: 'var(--lime-bright)' }}>
                ¥{audit.retainedCash.toLocaleString()}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="audit-gold-callout">
          <div className="card-row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#92400e' }}>
                👑 {lang === 'en' ? 'Accumulated Owner Valuation (Permanent Score)' : '归集入【老板身价】（集团永久战绩）'}
              </div>
              <div className="tabular" style={{ fontSize: '11.5px', color: '#78350f', marginTop: '2px' }}>
                {lang === 'en'
                  ? `¥${audit.ownerValuationBefore.toLocaleString()} + ¥${audit.distributionToOwner.toLocaleString()} dividend`
                  : `原身价 ¥${audit.ownerValuationBefore.toLocaleString()} + 本季归集 ¥${audit.distributionToOwner.toLocaleString()}`}
              </div>
            </div>
            <div
              id="audit-owner-valuation-after"
              className="tabular"
              style={{ fontSize: '24px', fontWeight: 900, color: '#b45309', letterSpacing: '-0.02em' }}
            >
              ¥{audit.ownerValuationAfter.toLocaleString()}
            </div>
          </div>
        </div>

        <button
          id="confirm-quarter-audit-btn"
          type="button"
          className="btn-lime"
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}
