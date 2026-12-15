import { useEffect, useState } from 'react';
import type { AdPlacement } from '../engine/types';
import { useMetaStore } from '../store/useMetaStore';

interface MockAdModalProps {
  placement: AdPlacement;
  onComplete: (rewarded: boolean) => void;
}

const AD_LABELS: Record<
  AdPlacement,
  {
    title: { zh: string; en: string };
    sponsor: { zh: string; en: string };
    reward: { zh: string; en: string };
  }
> = {
  forecast_radar: {
    title: { zh: '行业情报雷达 · 未来 3 日剧透', en: 'Market Radar · 3-Day Forecast' },
    sponsor: { zh: 'TapTap 激励视频模拟 · 酒店云雷达', en: 'Rewarded Video Sim · Hotel Radar' },
    reward: { zh: '解锁未来 3 日天气、活动与团单线索', en: 'Reveals next 3 days weather, events & group offers' },
  },
  event_rescue: {
    title: { zh: '应急公关专线 · 无损化解', en: 'PR Crisis Hotline · Clean Rescue' },
    sponsor: { zh: 'TapTap 激励视频模拟 · 供应链援助', en: 'Rewarded Video Sim · Vendor Aid' },
    reward: { zh: '立即启用隐藏方案化解当前危机', en: 'Triggers emergency backup fix cleanly' },
  },
  bankruptcy_revival: {
    title: { zh: '白衣骑士紧急过桥注资', en: 'White Knight Emergency Cash' },
    sponsor: { zh: 'TapTap 激励视频模拟 · 文旅振兴基金', en: 'Rewarded Video Sim · Hospitality Rescue' },
    reward: { zh: '注入 ¥6,000 急救现金继续求生', en: 'Injects ¥6,000 rescue cash to keep operating' },
  },
};

export function MockAdModal({ placement, onComplete }: MockAdModalProps) {
  const lang = useMetaStore((s) => s.language);
  const [secondsLeft, setSecondsLeft] = useState(2);
  const info = AD_LABELS[placement];

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Rewarded Ad">
      <div className="modal-card">
        <div className="laser-line-top" />
        <div className="card-row-between">
          <span className="pill amber">{lang === 'en' ? 'REWARDED AD SIM' : 'WEB 模拟激励视频'}</span>
          <span className="tabular" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {secondsLeft > 0
              ? `${secondsLeft}s`
              : lang === 'en'
                ? 'Ready ✓'
                : '已完播 ✓'}
          </span>
        </div>

        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>
          {lang === 'en' ? info.title.en : info.title.zh}
        </h3>
        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          {lang === 'en' ? info.sponsor.en : info.sponsor.zh}
        </div>

        <div className="glass-card lime-edge" style={{ textAlign: 'center', padding: '12px' }}>
          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--lime-bright)' }}>
            {lang === 'en' ? info.reward.en : info.reward.zh}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            id="mock-ad-cancel-btn"
            type="button"
            className="btn-ghost"
            style={{ flex: 1, fontSize: '13px' }}
            onClick={() => onComplete(false)}
          >
            {lang === 'en' ? 'Skip' : '跳过不领奖'}
          </button>
          <button
            id="mock-ad-claim-btn"
            type="button"
            className="btn-amber"
            style={{ flex: 1.25, fontSize: '13px' }}
            disabled={secondsLeft > 0}
            onClick={() => onComplete(true)}
          >
            {secondsLeft > 0
              ? `${lang === 'en' ? 'Wait' : '请稍候'} (${secondsLeft}s)`
              : lang === 'en'
                ? 'Claim Reward ✓'
                : '领取奖励 ✓'}
          </button>
        </div>
      </div>
    </div>
  );
}
