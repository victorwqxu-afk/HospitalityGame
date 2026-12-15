import type { QuarterBriefing } from '../engine/types';
import { pickText, UI_TEXT } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';

interface QuarterInflationModalProps {
  briefing: QuarterBriefing;
  onDismiss: () => void;
}

export function QuarterInflationModal({ briefing, onDismiss }: QuarterInflationModalProps) {
  const lang = useMetaStore((s) => s.language);
  const title = pickText(UI_TEXT.quarterBriefingTitle, lang).replace(
    '{quarter}',
    String(briefing.quarter),
  );

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-card">
        <div className="laser-line-top" />
        <div className="card-row-between">
          <span className="pill amber">{pickText(UI_TEXT.quarterBriefingBadge, lang)}</span>
          <span className="tabular" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>
            Day {briefing.day}
          </span>
        </div>

        <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 900, color: 'var(--text-primary)' }}>
          {title}
        </h3>
        <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          {lang === 'en'
            ? 'Entering a new 30-day cycle! The landlord hiked base rent, mandatory utility bills climbed, and upgraded neighborhood rivals are competing harder for spot traffic.'
            : '进入全新 30 天无尽周期！房东顺势调高物业底租，刚性账单同步上浮，街区新锐竞品也在分流自然客源——请靠高口碑、硬件翻新与精准提价对抗通胀！'}
        </p>

        <table className="ledger-table">
          <tbody>
            <tr>
              <td>{lang === 'en' ? 'Daily Fixed Cost (+18%)' : '每日固定成本 (+18%)'}</td>
              <td style={{ color: 'var(--coral)' }}>
                ¥{briefing.prevDailyFc.toLocaleString()} → ¥{briefing.newDailyFc.toLocaleString()} ({briefing.inflationMultiplier.toFixed(2)}x)
              </td>
            </tr>
            <tr>
              <td>{lang === 'en' ? 'Cycle D10/D20 Bill (+15%)' : 'D10/D20 刚性账单 (+15%)'}</td>
              <td style={{ color: 'var(--coral)' }}>
                ¥{briefing.prevBillAmount.toLocaleString()} → ¥{briefing.newBillAmount.toLocaleString()} ({briefing.billInflationMultiplier.toFixed(2)}x)
              </td>
            </tr>
            <tr>
              <td>{lang === 'en' ? 'District Rival Demand Drag' : '街区竞品自然客流挤压'}</td>
              <td style={{ color: '#b45309' }}>
                BaseDemand -{(briefing.demandPressurePenalty * 100).toFixed(0)}%
              </td>
            </tr>
          </tbody>
        </table>

        <button
          id="dismiss-quarter-briefing-btn"
          type="button"
          className="btn-lime"
          onClick={onDismiss}
        >
          {pickText(UI_TEXT.quarterBriefingBtn, lang)}
        </button>
      </div>
    </div>
  );
}
