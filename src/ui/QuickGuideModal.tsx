import type { PersonaId } from '../data/personas';
import { useMetaStore } from '../store/useMetaStore';

export const GUIDE_SEEN_KEY = 'revpar_tycoon_guide_seen_v2';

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
  personaId: PersonaId;
  onClose: () => void;
}

export function QuickGuideModal({ personaId, onClose }: QuickGuideModalProps) {
  const lang = useMetaStore((s) => s.language);
  const isTycoon = personaId === 'tycoon';

  const items = [
    {
      icon: '🏷️',
      title: lang === 'en' ? '1. Price Against Market Fair Rate' : '1. 贴合参考价，旺季果断提价',
      text:
        lang === 'en'
          ? 'Stay near Fair Rate on regular days and hike rates during weekends or festivals. Avoid <85% dumping.'
          : '平日贴着参考价稳收客，周末和峰会果断加价！长期低于 85 折甩卖会伤口碑和参考价锚点。',
    },
    isTycoon
      ? {
          icon: '🏢',
          title: lang === 'en' ? '2. Real Estate Veteran: Build App & Direct Pool' : '2. 地产老炮指南：速研会员 App 与团单',
          text:
            lang === 'en'
              ? 'OTA stays locked Days 1–30. Start Lite Member App R&D (¥22k, 2d) right on Day 1 while walk-ins and Group deals carry cash flow!'
              : '前 30 天禁用 OTA！Day 1 直接花 ¥22,000 启动【基础会员小程序】研发（2 天上线导入粉丝），前两天靠散客和协议团平稳过渡！',
        }
      : {
          icon: '🔁',
          title: lang === 'en' ? '2. Build Loyalty App, Then Funnel Direct' : '2. 研发会员 App，控 OTA 权重留直订',
          text:
            lang === 'en'
              ? 'Save ¥22,000 for the Lite Member App first, balance OTA quota (avoid <35% on peak days) and steer peak nights to members!'
              : '先攒 ¥22,000 研发【基础会员小程序】解锁会员池；旺季别过度砍 OTA 放房以免掉推流权重！',
        },
    {
      icon: '🧾',
      title: lang === 'en' ? '3. Prepare for Cycle Day 10 & 20 Bills' : '3. 备好账单日现金，冲刺第 30 天无尽模式',
      text:
        lang === 'en'
          ? 'Mandatory bills hit on Cycle Days 10 & 20. Clear Day 30 to enter Endless Inflation Mode!'
          : '每 30 天周期的第 10、20 天有刚性物业账单，记得提前留现金。通关第 30 天还能挑战无尽通胀模式！',
    },
  ];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Quick Guide">
      <div className="modal-card" style={{ maxHeight: '88vh', overflowY: 'auto' }}>
        <div className="card-row-between">
          <span className="pill lime">{lang === 'en' ? '30-SECOND BRIEF' : '30 秒上手指南'}</span>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {lang === 'en' ? 'Click ? anytime to reopen' : '随时点右上角 ? 重看'}
          </span>
        </div>

        <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 900, color: 'var(--text-primary)' }}>
          {lang === 'en' ? 'RevPAR Tycoon · 3 Core Rules' : '栖梧公馆 · 核心经营三原则'}
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {items.map((item) => (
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
          {lang === 'en' ? 'Got It, Let’s Operate →' : '明白，开始营业 →'}
        </button>
      </div>
    </div>
  );
}
