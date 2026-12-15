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
          title: lang === 'en' ? '2. Real Estate Veteran: Direct & Group Focus' : '2. 地产老炮指南：前 30 天靠直订与团单',
          text:
            lang === 'en'
              ? 'OTA quota stays locked at 0 for Days 1–30. Invest early in Member growth, Renovations, and off-peak Group blocks!'
              : '前 30 天禁用 OTA 渠道，靠 +¥30k 启动资金早做装修升级、会员营销与淡季包房团单照样能滚雪球！',
        }
      : {
          icon: '🔁',
          title: lang === 'en' ? '2. Manage OTA Quota vs. Direct Members' : '2. 淡季全放 OTA，旺季留房给会员',
          text:
            lang === 'en'
              ? 'Use OTAs early for occupancy, then cap OTA quota on peak nights to funnel demand to 0% fee members.'
              : '前期靠 OTA 撑入住；养大自有会员池后，旺季主动调低 OTA 配额把房留给免佣直订客人！',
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
        <div className="laser-line-top" />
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
