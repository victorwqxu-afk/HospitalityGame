import {
  ADR_STEP,
  MAX_ADR,
  MILESTONE_INFO,
  MIN_ADR,
  STAFFING_MODE_LIST,
  STAFFING_MODES,
} from '../engine/constants';
import type { DecisionForecastPreview } from '../engine/economy';
import type { DailyDecision, GameState } from '../engine/types';
import { playTick } from '../utils/sound';

interface OperationsDockProps {
  state: GameState;
  preview: DecisionForecastPreview;
  onUpdateDecision: (patch: Partial<DailyDecision>) => void;
  onConfirmDecision: () => void;
}

export function OperationsDock({
  state,
  preview,
  onUpdateDecision,
  onConfirmDecision,
}: OperationsDockProps) {
  const schedule = state.schedule[state.day - 1];
  const decision = state.currentDecision;
  const remAfterGroup = Math.max(0, preview.availableRooms - preview.groupRooms);

  const upcomingMilestone = [
    MILESTONE_INFO.day10_inspection,
    MILESTONE_INFO.day15_rent,
    MILESTONE_INFO.day25_festival,
  ].find((ms) => ms.day >= state.day && ms.day - state.day <= 2);

  const riskPillClass =
    preview.risk.level === 'gouge'
      ? 'coral'
      : preview.risk.level === 'dumping'
        ? 'amber'
        : preview.risk.level === 'premium'
          ? 'cyan'
          : 'lime';

  const riskShortLabel =
    preview.risk.level === 'gouge'
      ? '⚠️ 涨太高了'
      : preview.risk.level === 'dumping'
        ? '⚠️ 太便宜伤口碑'
        : preview.risk.level === 'premium'
          ? '📈 旺季多赚'
          : '✓ 价格合适';

  const snapToFairPrice = () => {
    playTick();
    const snapped = Math.min(
      preview.adrCeiling,
      Math.max(MIN_ADR, Math.round(preview.marketFairPrice / ADR_STEP) * ADR_STEP),
    );
    onUpdateDecision({ adr: snapped });
  };

  const applyQuotaPreset = (mode: 'all_ota' | 'balanced' | 'private_only') => {
    playTick();
    if (mode === 'all_ota') {
      onUpdateDecision({ otaQuota: remAfterGroup });
    } else if (mode === 'private_only') {
      onUpdateDecision({ otaQuota: 0 });
    } else {
      const reserve = Math.min(remAfterGroup, Math.round(state.memberPool));
      onUpdateDecision({ otaQuota: Math.max(0, remAfterGroup - reserve) });
    }
  };

  return (
    <section className="dock-body phase-enter" aria-label="今日经营控制台">
      {/* Compact Milestone / Active Buff Chips */}
      {(upcomingMilestone || state.activeBuffs.length > 0) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
          {upcomingMilestone && (
            <span className="pill amber">
              {upcomingMilestone.day === state.day
                ? `🚨 今日：${upcomingMilestone.shortLabel}`
                : `⏳ D${upcomingMilestone.day} ${upcomingMilestone.shortLabel}`}
            </span>
          )}
          {state.activeBuffs.map((b) => (
            <span key={b.id} className="pill cyan" title={b.description}>
              {b.label} · {b.remainingDays}天
            </span>
          ))}
        </div>
      )}

      {/* Compact 1-Tap Group Offer Row */}
      {schedule.groupOffer && (
        <div className={`glass-card ${decision.acceptGroup ? 'cyan-edge' : ''}`}>
          <div className="card-row-between">
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#0369a1' }}>
                🚌 团单：{schedule.groupOffer.clientName}
              </div>
              <div className="tabular" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                {schedule.groupOffer.rooms}间 × ¥{schedule.groupOffer.pricePerRoom} · 免抽成
              </div>
            </div>
            <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
              <button
                id="group-decline-btn"
                type="button"
                className={`preset-btn ${!decision.acceptGroup ? 'active' : ''}`}
                onClick={() => {
                  playTick();
                  onUpdateDecision({ acceptGroup: false });
                }}
              >
                婉拒
              </button>
              <button
                id="group-accept-btn"
                type="button"
                className={`preset-btn ${decision.acceptGroup ? 'active' : ''}`}
                onClick={() => {
                  playTick();
                  onUpdateDecision({ acceptGroup: true });
                }}
              >
                接团({schedule.groupOffer.rooms}间)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Room Price Control Card */}
      <div className="glass-card lime-edge" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div className="card-row-between">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
            <span className="kicker">房间价格</span>
            <span className="tabular" style={{ fontSize: '22px', fontWeight: 800, color: 'var(--lime-bright)' }}>
              ¥{preview.effectiveAdr}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <span className={`pill ${riskPillClass}`}>{riskShortLabel}</span>
            <button
              id="snap-fair-price-btn"
              type="button"
              className="preset-btn"
              onClick={snapToFairPrice}
            >
              按参考价 ¥{preview.marketFairPrice}
            </button>
          </div>
        </div>

        {(() => {
          const diffPct = Math.round(
            ((preview.effectiveAdr - preview.marketFairPrice) /
              Math.max(1, preview.marketFairPrice)) *
              100,
          );
          return (
            <div className="card-row-between" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              <span>
                {diffPct === 0
                  ? '✓ 贴合今日参考价'
                  : diffPct > 0
                    ? `📈 比参考价高 ${diffPct}%`
                    : `📉 低于参考价 ${Math.abs(diffPct)}%`}
              </span>
              <span className="tabular">调价范围 ¥{MIN_ADR}~¥{preview.adrCeiling}</span>
            </div>
          );
        })()}

        <div className="slider-row">
          <button
            id="adr-minus-btn"
            type="button"
            className="stepper-btn"
            aria-label="房价降 10 元"
            disabled={preview.effectiveAdr <= MIN_ADR}
            onClick={() => {
              playTick();
              onUpdateDecision({ adr: preview.effectiveAdr - ADR_STEP });
            }}
          >
            -10
          </button>
          <input
            id="adr-slider"
            type="range"
            className="tactical-slider"
            aria-label="今日房间价格滑块"
            min={MIN_ADR}
            max={preview.adrCeiling}
            step={ADR_STEP}
            value={preview.effectiveAdr}
            onChange={(e) => onUpdateDecision({ adr: Number(e.target.value) })}
          />
          <button
            id="adr-plus-btn"
            type="button"
            className="stepper-btn"
            aria-label="房价涨 10 元"
            disabled={preview.effectiveAdr >= preview.adrCeiling}
            onClick={() => {
              playTick();
              onUpdateDecision({ adr: preview.effectiveAdr + ADR_STEP });
            }}
          >
            +10
          </button>
        </div>

        {preview.adrCeiling < MAX_ADR && (
          <div className="pill amber" style={{ alignSelf: 'flex-start' }}>
            价格战限价上限 ¥{preview.adrCeiling}
          </div>
        )}
      </div>

      {/* Compact Platform Channel Quota Control */}
      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div className="card-row-between">
          <span className="kicker">给订房平台放几间</span>
          <div style={{ display: 'flex', gap: '6px', fontSize: '11px' }} className="tabular">
            <span style={{ color: '#b45309', fontWeight: 700 }}>平台 {preview.otaCap}</span>
            <span style={{ color: 'var(--text-muted)' }}>|</span>
            <span style={{ color: 'var(--lime-bright)', fontWeight: 700 }}>
              留给回头客 {preview.reservedForMembers}
            </span>
          </div>
        </div>

        <div className="slider-row">
          <button
            id="ota-minus-btn"
            type="button"
            className="stepper-btn"
            aria-label="减少 1 间平台放房"
            disabled={preview.otaCap <= 0}
            onClick={() => {
              playTick();
              onUpdateDecision({ otaQuota: preview.otaCap - 1 });
            }}
          >
            -1
          </button>
          <input
            id="ota-quota-slider"
            type="range"
            className="tactical-slider amber-thumb"
            aria-label="平台放房配额滑块"
            min={0}
            max={remAfterGroup}
            step={1}
            value={preview.otaCap}
            onChange={(e) => onUpdateDecision({ otaQuota: Number(e.target.value) })}
          />
          <button
            id="ota-plus-btn"
            type="button"
            className="stepper-btn"
            aria-label="增加 1 间平台放房"
            disabled={preview.otaCap >= remAfterGroup}
            onClick={() => {
              playTick();
              onUpdateDecision({ otaQuota: preview.otaCap + 1 });
            }}
          >
            +1
          </button>
        </div>

        <div className="preset-row">
          <button
            id="preset-all-ota"
            type="button"
            className={`preset-btn ${preview.otaCap === remAfterGroup ? 'active' : ''}`}
            onClick={() => applyQuotaPreset('all_ota')}
          >
            全给平台
          </button>
          <button
            id="preset-balanced"
            type="button"
            className="preset-btn"
            onClick={() => applyQuotaPreset('balanced')}
          >
            留{Math.min(remAfterGroup, Math.round(state.memberPool))}间给老客
          </button>
          <button
            id="preset-private-only"
            type="button"
            className={`preset-btn ${preview.otaCap === 0 ? 'active' : ''}`}
            onClick={() => applyQuotaPreset('private_only')}
          >
            不给平台
          </button>
        </div>
      </div>

      {/* Compact Daily Staffing Mode Control */}
      <div
        className="glass-card"
        style={{ display: 'flex', flexDirection: 'column', gap: '5px', padding: '8px 10px' }}
      >
        <div className="card-row-between">
          <span className="kicker">今日员工排班</span>
          <span
            style={{
              fontSize: '10.5px',
              fontWeight: 600,
              color:
                preview.staffMode === 'lean' && preview.estOccHigh >= 0.72
                  ? '#b45309'
                  : preview.staffMode === 'premium'
                    ? 'var(--lime-bright)'
                    : 'var(--text-muted)',
            }}
          >
            {preview.staffMode === 'lean' && preview.estOccHigh >= 0.72
              ? '⚠️ 住满72%易忙不过来'
              : STAFFING_MODES[preview.staffMode].shortHint}
          </span>
        </div>
        <div className="preset-row">
          {STAFFING_MODE_LIST.map((mode) => (
            <button
              key={mode.id}
              id={`staff-mode-${mode.id}`}
              type="button"
              className={`preset-btn ${preview.staffMode === mode.id ? 'active' : ''}`}
              onClick={() => {
                playTick();
                onUpdateDecision({ staffMode: mode.id });
              }}
            >
              {mode.icon}{' '}
              {mode.id === 'lean'
                ? '精简 -¥450'
                : mode.id === 'standard'
                  ? '标准班次'
                  : '管家 +¥550'}
            </button>
          ))}
        </div>
      </div>

      {/* Live Profit Estimate + Launch Button */}
      <div
        className="glass-card card-row-between"
        style={{ padding: '8px 12px', background: '#f1f6fd' }}
      >
        <div>
          <div className="hud-label">预计入住率</div>
          <div className="tabular" style={{ fontSize: '13px', fontWeight: 700 }}>
            {Math.round(preview.estOccLow * 100)}% ~ {Math.round(preview.estOccHigh * 100)}%
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="hud-label">预计今日净赚</div>
          <div
            className="tabular"
            style={{
              fontSize: '13px',
              fontWeight: 800,
              color:
                preview.estProfitHigh < 0
                  ? 'var(--coral)'
                  : preview.estProfitLow >= 0
                    ? 'var(--lime-bright)'
                    : 'var(--text-primary)',
            }}
          >
            {preview.estProfitLow >= 0 ? '+' : ''}¥{preview.estProfitLow.toLocaleString()} ~{' '}
            {preview.estProfitHigh >= 0 ? '+' : ''}¥{preview.estProfitHigh.toLocaleString()}
          </div>
          {(preview.estRestaurantHigh > 0 || preview.estBranchProfit > 0) && (
            <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
              含{preview.estRestaurantHigh > 0 ? '西餐厅' : ''}
              {preview.estRestaurantHigh > 0 && preview.estBranchProfit > 0 ? '与' : ''}
              {preview.estBranchProfit > 0 ? '分店' : ''}收益
            </div>
          )}
        </div>
      </div>

      {state.day === 1 && (
        <div
          style={{
            fontSize: '11px',
            color: 'var(--lime-bright)',
            textAlign: 'center',
            fontWeight: 600,
          }}
        >
          💡 小贴士：试着滑动房间价格看预计净赚变化，满意后点开店营业
        </div>
      )}

      <button
        id="confirm-decision-btn"
        type="button"
        className="btn-lime"
        onClick={onConfirmDecision}
      >
        ▶ 开店营业 · 查看今晚客流
      </button>
    </section>
  );
}
