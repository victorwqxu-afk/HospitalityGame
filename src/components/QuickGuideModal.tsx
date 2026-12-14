export const GUIDE_SEEN_KEY = 'xwg_hotel_guide_seen_v1';

export function hasSeenQuickGuide(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(GUIDE_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markQuickGuideSeen(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(GUIDE_SEEN_KEY, '1');
    }
  } catch {
    // Ignore storage errors
  }
}

interface QuickGuideModalProps {
  onClose: () => void;
}

const GUIDE_ITEMS = [
  {
    icon: '🏷️',
    title: '1. 滑房价，盯准「参考价」',
    text: '平时贴着参考价稳稳收客；周末和演唱会大胆涨价多赚！别长期低于 85 折甩卖伤口碑。',
  },
  {
    icon: '🔁',
    title: '2. 淡季全放，旺季留房给老客',
    text: '前期靠订房平台（18% 抽成）冲入住；攒起回头客后，旺季少放给平台，把房留给免抽成老客。',
  },
  {
    icon: '🏗️',
    title: '3. 扩房开分店，留钱过关键日',
    text: '第 10 天查消防卫生（需先装1项升级+口碑 ≥3.2★），第 15 天交 ¥8,000 房租；赚到钱就扩房、开西餐厅和分店！',
  },
] as const;

export function QuickGuideModal({ onClose }: QuickGuideModalProps) {
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="新手 3 步经营指南"
    >
      <div className="modal-card" style={{ maxHeight: '88vh', overflowY: 'auto' }}>
        <div className="laser-line-top" />
        <div className="card-row-between">
          <span className="pill lime">30 秒上手速览</span>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>可随时点击右上角 ? 重看</span>
        </div>

        <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 900, color: 'var(--text-primary)' }}>
          栖梧公馆 · 接店 3 招秘诀
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {GUIDE_ITEMS.map((item) => (
            <div
              key={item.title}
              className="glass-card"
              style={{ padding: '9px 11px', background: '#f6fafe' }}
            >
              <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#1d4ed8' }}>
                {item.icon} {item.title}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.45 }}>
                {item.text}
              </div>
            </div>
          ))}
        </div>

        <button
          id="quick-guide-start-btn"
          type="button"
          className="btn-lime"
          onClick={() => {
            markQuickGuideSeen();
            onClose();
          }}
        >
          明白，开始大干一场 →
        </button>
      </div>
    </div>
  );
}
