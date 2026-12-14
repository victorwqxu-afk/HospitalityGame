import type { EventChoice, GameEvent } from '../engine/types';

interface EventPhaseProps {
  day: number;
  event: GameEvent;
  adBusy: boolean;
  onSelectChoice: (choice: EventChoice) => void;
}

const CATEGORY_BADGES = {
  crisis: { label: '🚨 突发危机', className: 'coral', cardClass: 'coral-edge' },
  opportunity: { label: '✨ 商业机遇', className: 'lime', cardClass: 'lime-edge' },
  competitor: { label: '⚔️ 商圈博弈', className: 'amber', cardClass: 'amber-edge' },
  milestone: { label: '🏛️ 里程碑考', className: 'amber', cardClass: 'amber-edge' },
} as const;

export function EventPhase({ day, event, adBusy, onSelectChoice }: EventPhaseProps) {
  const cat = CATEGORY_BADGES[event.category];

  return (
    <section className="dock-body phase-enter">
      <article className={`glass-card ${cat.cardClass}`}>
        <div className="card-row-between" style={{ marginBottom: '6px' }}>
          <span className={`pill ${cat.className}`}>{cat.label}</span>
          <span className="tabular" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            DAY {day}
          </span>
        </div>

        <h2 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 5px', color: 'var(--text-primary)' }}>
          {event.title}
        </h2>
        <p style={{ fontSize: '13px', margin: 0, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          {event.story}
        </p>
      </article>

      <div className="choice-list" role="group" aria-label="突发事件决策选项">
        {event.choices.map((choice) => (
          <button
            key={choice.id}
            id={`event-choice-${choice.id}`}
            type="button"
            className={`choice-card ${choice.requiresAd ? 'ad-choice' : ''}`}
            disabled={adBusy}
            onClick={() => onSelectChoice(choice)}
          >
            <div className="card-row-between" style={{ alignItems: 'flex-start' }}>
              <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                {choice.label}
              </span>
              <span className={`pill ${choice.requiresAd ? 'amber' : ''}`}>
                {choice.requiresAd ? '▶ 激励视频' : choice.tag}
              </span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              {choice.previewSummary}
            </div>
          </button>
        ))}
      </div>

      {adBusy && (
        <div className="glass-card" style={{ textAlign: 'center', fontSize: '12px', color: 'var(--amber)' }}>
          正在拉起激励视频，请稍候…
        </div>
      )}
    </section>
  );
}
