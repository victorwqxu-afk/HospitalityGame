import { useEffect, useState } from 'react';
import type { AdPlacement } from '../engine/types';

interface MockAdModalProps {
  placement: AdPlacement;
  onComplete: (rewarded: boolean) => void;
}

const AD_LABELS: Record<AdPlacement, { title: string; sponsor: string; reward: string }> = {
  forecast_radar: {
    title: '行业情报雷达 · 未来3日剧透',
    sponsor: 'TapTap 激励视频模拟 · 酒店云雷达',
    reward: '解锁未来3日天气、活动与团单线索',
  },
  event_rescue: {
    title: '应急公关专线 · 无损化解',
    sponsor: 'TapTap 激励视频模拟 · 供应链援助',
    reward: '立即启用隐藏方案化解当前危机',
  },
  bankruptcy_revival: {
    title: '白衣骑士紧急过桥注资',
    sponsor: 'TapTap 激励视频模拟 · 文旅振兴基金',
    reward: '注入 ¥6,000 急救现金继续求生',
  },
};

export function MockAdModal({ placement, onComplete }: MockAdModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(3);
  const info = AD_LABELS[placement];

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="激励视频广告模拟">
      <div className="modal-card">
        <div className="laser-line-top" />
        <div className="card-row-between">
          <span className="pill amber">WEB 模拟激励视频</span>
          <span className="tabular" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {secondsLeft > 0 ? `剩余 ${secondsLeft}s` : '已完播 ✓'}
          </span>
        </div>

        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>
          {info.title}
        </h3>
        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{info.sponsor}</div>

        <div
          className="glass-card lime-edge"
          style={{ textAlign: 'center', padding: '14px 12px' }}
        >
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>
            上线 TapTap H5 后自动拉起原生激励视频
          </div>
          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--lime-bright)' }}>
            奖励：{info.reward}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            id="mock-ad-cancel-btn"
            type="button"
            className="btn-ghost"
            style={{ flex: 1, fontSize: '13px', whiteSpace: 'nowrap' }}
            onClick={() => onComplete(false)}
          >
            跳过不领奖
          </button>
          <button
            id="mock-ad-claim-btn"
            type="button"
            className="btn-amber"
            style={{ flex: 1.25, fontSize: '13px', whiteSpace: 'nowrap' }}
            disabled={secondsLeft > 0}
            onClick={() => onComplete(true)}
          >
            {secondsLeft > 0 ? `请稍候 (${secondsLeft}s)` : '领取奖励 ✓'}
          </button>
        </div>
      </div>
    </div>
  );
}
