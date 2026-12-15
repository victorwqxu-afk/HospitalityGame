import { useEffect, useState } from 'react';
import { getMacroCycleById, getPolicyCardById } from '../engine/endlessSystem';
import type { GameState } from '../engine/types';
import { pickText, UI_TEXT } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';

interface QuarterTransitionModalProps {
  state: GameState;
  onSelectCard: (cardId: string) => void;
}

export function QuarterTransitionModal({ state, onSelectCard }: QuarterTransitionModalProps) {
  const lang = useMetaStore((s) => s.language);
  const macro = getMacroCycleById(state.activeMacroCycleId);
  const cards = state.policyCardOptions
    .map((id) => getPolicyCardById(id))
    .filter((card): card is NonNullable<typeof card> => card !== null);

  const [selectedId, setSelectedId] = useState<string>(cards[0]?.id ?? '');

  useEffect(() => {
    if (!cards.some((c) => c.id === selectedId)) {
      setSelectedId(cards[0]?.id ?? '');
    }
  }, [cards, selectedId]);

  const title = pickText(UI_TEXT.quarterOutlookTitle, lang).replace(
    '{quarter}',
    String(state.quarter),
  );
  const briefing = state.pendingQuarterBriefing;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      id="quarter-transition-modal"
    >
      <div className="modal-card quarter-transition-modal">
        <div className="laser-line-top" />

        {/* Header Row: Quarter Badge + Inflation Summary */}
        <div className="card-row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span className="pill sky" style={{ fontSize: '12px' }}>
              🏛️ {title}
            </span>
            <span className="pill amber tabular">
              {lang === 'en' ? 'Base Rent +12%' : '日固租 +12%'}
              {briefing
                ? ` · ¥${briefing.prevDailyFc.toLocaleString()} → ¥${briefing.newDailyFc.toLocaleString()}`
                : ` · ${state.inflationMultiplier.toFixed(2)}x`}
            </span>
          </div>
          <span className="tabular" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>
            Day {state.day}
          </span>
        </div>

        {/* Upper Section: Drawn Macro Cycle Hero Card */}
        {macro && (
          <div className="macro-cycle-hero">
            <div className="card-row-between" style={{ marginBottom: '4px', gap: '6px', flexWrap: 'wrap' }}>
              <span className="pill amber">{pickText(macro.badge, lang)}</span>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#0369a1' }}>
                {lang === 'en' ? 'Active All 30 Days' : '本季 30 天生效'}
              </span>
            </div>
            <h3 style={{ margin: '0 0 4px', fontSize: '16px', fontWeight: 900, color: 'var(--text-primary)' }}>
              {pickText(macro.title, lang)}
            </h3>
            <p style={{ margin: '0 0 6px', fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              {pickText(macro.description, lang)}
            </p>
            <div className="macro-rule-callout">
              📌 {pickText(macro.ruleSummary, lang)}
            </div>
          </div>
        )}

        {/* Lower Section: 3-Choose-1 Quarterly Policy Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
          <div className="card-row-between" style={{ gap: '6px' }}>
            <span className="kicker">{pickText(UI_TEXT.quarterPolicyHeading, lang)}</span>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {lang === 'en' ? '1 choice per quarter' : '每季度任选 1 项战略方针'}
            </span>
          </div>

          <div className="policy-cards-grid" role="radiogroup" aria-label={pickText(UI_TEXT.quarterPolicyHeading, lang)}>
            {cards.map((card) => {
              const isSelected = selectedId === card.id;
              return (
                <button
                  key={card.id}
                  id={`policy-card-${card.id}`}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={`policy-card ${isSelected ? 'selected' : ''}`}
                  onClick={() => setSelectedId(card.id)}
                >
                  <div className="card-row-between" style={{ alignItems: 'flex-start', gap: '6px' }}>
                    <span className="policy-card-title">{pickText(card.title, lang)}</span>
                    <span className={`pill ${isSelected ? 'purple' : ''}`} style={{ fontSize: '10px', padding: '1px 6px' }}>
                      {isSelected ? '✓' : lang === 'en' ? 'Pick' : '选择'}
                    </span>
                  </div>
                  <p className="policy-card-desc">{pickText(card.description, lang)}</p>
                  <div className="persona-traits" style={{ marginTop: 'auto' }}>
                    <div className="trait-tag pro">✓ {pickText(card.proTag, lang)}</div>
                    <div className="trait-tag con">⚠ {pickText(card.conTag, lang)}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <button
          id="confirm-policy-card-btn"
          type="button"
          className="btn-lime"
          disabled={!selectedId}
          onClick={() => selectedId && onSelectCard(selectedId)}
        >
          {pickText(UI_TEXT.quarterPolicyConfirm, lang)}
        </button>
      </div>
    </div>
  );
}
