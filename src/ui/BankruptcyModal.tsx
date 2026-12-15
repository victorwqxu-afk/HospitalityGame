import { REVIVAL_CASH_AMOUNT } from '../engine/constants';
import { useMetaStore } from '../store/useMetaStore';

interface BankruptcyModalProps {
  day: number;
  cash: number;
  revivalUsed: boolean;
  adBusy: boolean;
  onReviveWithAd: () => void;
  onAcceptBankruptcy: () => void;
}

export function BankruptcyModal({
  day,
  cash,
  revivalUsed,
  adBusy,
  onReviveWithAd,
  onAcceptBankruptcy,
}: BankruptcyModalProps) {
  const lang = useMetaStore((s) => s.language);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Cash Alert">
      <div className="modal-card" style={{ borderColor: 'rgba(220, 38, 38, 0.35)' }}>
        <div className="card-row-between">
          <span className="pill coral">
            D{day} {lang === 'en' ? 'CASH CRITICAL' : '现金流告急'}
          </span>
          <span className="tabular" style={{ fontWeight: 800, color: 'var(--coral)' }}>
            ¥{cash.toLocaleString()}
          </span>
        </div>

        <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 900, color: 'var(--coral)' }}>
          {lang === 'en' ? 'Cash Reserve Below Zero' : '账面现金跌破警戒线'}
        </h3>
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          {lang === 'en'
            ? 'You cannot cover today’s suppliers and rent. Without emergency cash injection, your hotel enters bankruptcy settlement.'
            : '无法支付当日供应商与物业费用，若不及时注入流动性，门店将立刻破产清算。'}
        </p>

        {!revivalUsed ? (
          <div className="glass-card amber-edge" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#b45309' }}>
              {lang === 'en' ? 'White-Knight Bailout (1x per run)' : '白衣骑士急救注资（每局限 1 次）'}
            </div>
            <button
              id="bankruptcy-revive-btn"
              type="button"
              className="btn-amber"
              disabled={adBusy}
              onClick={onReviveWithAd}
            >
              {adBusy
                ? '...'
                : lang === 'en'
                  ? `▶ Watch Ad for +¥${REVIVAL_CASH_AMOUNT.toLocaleString()} Rescue`
                  : `▶ 激励视频注资 +¥${REVIVAL_CASH_AMOUNT.toLocaleString()} 续命`}
            </button>
          </div>
        ) : (
          <div className="pill coral" style={{ whiteSpace: 'normal', padding: '8px' }}>
            {lang === 'en' ? 'Rescue bailout already used this run' : '本局白衣骑士应急额度已用尽'}
          </div>
        )}

        <button
          id="bankruptcy-accept-btn"
          type="button"
          className="btn-coral"
          disabled={adBusy}
          onClick={onAcceptBankruptcy}
        >
          {lang === 'en' ? 'Enter Final Settlement' : '进入破产结算报告'}
        </button>
      </div>
    </div>
  );
}
