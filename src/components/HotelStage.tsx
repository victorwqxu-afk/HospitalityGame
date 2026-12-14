import { MARKET_CONDITIONS, MAX_DAYS } from '../engine/constants';
import type { DecisionForecastPreview } from '../engine/economy';
import { getMarketFairPrice } from '../engine/economy';
import { getTotalRooms } from '../engine/expansions';
import type { GameState } from '../engine/types';

export interface StagePopup {
  id: string;
  text: string;
  tone: 'lime' | 'amber' | 'cyan' | 'coral';
  xPct: number;
  yPct: number;
}

interface HotelStageProps {
  state: GameState;
  preview: DecisionForecastPreview;
  mode: 'preview' | 'simulating' | 'event' | 'audit';
  simProgress: number;
  floatingPopups: StagePopup[];
  adBusy: boolean;
  onUnlockRadar: () => void;
  onSkipSim: () => void;
  onInspectRoom?: (label: string, tone: StagePopup['tone']) => void;
}

const NIGHT_STARS = [
  { left: '14%', top: '18%', delay: '0s' },
  { left: '34%', top: '11%', delay: '0.6s' },
  { left: '56%', top: '22%', delay: '1.2s' },
  { left: '76%', top: '14%', delay: '0.4s' },
  { left: '89%', top: '26%', delay: '0.9s' },
];

const RAIN_OFFSETS = [8, 17, 26, 35, 44, 53, 62, 71, 80, 89, 95];
const BOKEH_SPOTS = [
  { left: '12%', delay: '0s' },
  { left: '28%', delay: '0.9s' },
  { left: '66%', delay: '0.4s' },
  { left: '84%', delay: '1.5s' },
];

export function HotelStage({
  state,
  preview,
  mode,
  simProgress,
  floatingPopups,
  adBusy,
  onUnlockRadar,
  onSkipSim,
  onInspectRoom,
}: HotelStageProps) {
  const schedule = state.schedule[state.day - 1];
  const condition = MARKET_CONDITIONS[schedule.conditionId];
  const audit = state.lastAudit;
  const totalRooms = getTotalRooms(state);
  const renoLv = state.renovationLevel ?? 0;
  const restLv = state.restaurantLevel ?? 0;
  const branchCount = state.branchCount ?? 0;

  const hasVipLounge = state.ownedUpgrades.includes('vip_lounge');
  const hasMiniapp = state.ownedUpgrades.includes('direct_miniapp');
  const hasSoundproofing = state.ownedUpgrades.includes('soundproofing');
  const hasMattress = state.ownedUpgrades.includes('mattress');
  const hasLaundry = state.ownedUpgrades.includes('smart_laundry');
  const hasCoffee = state.ownedUpgrades.includes('lobby_coffee');

  let groupCount = 0;
  let otaCount = 0;
  let memberCount = 0;
  let availableRooms = preview.availableRooms;

  if (mode === 'audit' && audit) {
    groupCount = audit.groupSold;
    otaCount = audit.otaSold;
    memberCount = audit.memberSold;
    availableRooms = audit.availableRooms;
  } else {
    const remAfterGroup = Math.max(0, preview.availableRooms - preview.groupRooms);
    const estOtaSold = Math.min(remAfterGroup, preview.otaCap, preview.estOtaDemand);
    const estMemberSold = Math.min(
      Math.max(0, remAfterGroup - estOtaSold),
      preview.estMemberDemand,
    );
    groupCount = preview.groupRooms;
    otaCount = estOtaSold;
    memberCount = estMemberSold;
  }

  const totalTargetLit = groupCount + otaCount + memberCount;
  const visibleLitCap =
    mode === 'simulating' ? Math.round(totalTargetLit * simProgress) : totalTargetLit;

  const unlockedDays = state.schedule.slice(
    state.day,
    Math.min(MAX_DAYS, state.forecastUnlockedUntilDay),
  );
  const canUseRadar =
    mode === 'preview' &&
    state.day < MAX_DAYS &&
    state.day >= state.forecastRadarCooldownUntilDay &&
    unlockedDays.length === 0;
  const radarCooldown =
    mode === 'preview' &&
    state.day < MAX_DAYS &&
    unlockedDays.length === 0 &&
    state.day < state.forecastRadarCooldownUntilDay;

  const eventIcon =
    state.currentEvent?.category === 'crisis'
      ? '🚨'
      : state.currentEvent?.category === 'opportunity'
        ? '✨'
        : state.currentEvent?.category === 'competitor'
          ? '⚔️'
          : '🏛️';

  const guestWalkerCount =
    mode === 'simulating'
      ? 5
      : preview.estRoomsHigh >= 24
        ? 4
        : preview.estRoomsHigh >= 13
          ? 2
          : 1;

  const roomsGridDensity =
    totalRooms >= 45 ? 'ultra-compact' : totalRooms >= 35 ? 'compact' : '';

  const renoClass = renoLv >= 3 ? 'reno-lv3' : renoLv === 2 ? 'reno-lv2' : renoLv === 1 ? 'reno-lv1' : '';
  const renoTag = renoLv >= 3 ? '♛地标' : renoLv === 2 ? '★精品' : renoLv === 1 ? '✦轻奢' : '';

  return (
    <section
      className={`hotel-stage cond-${schedule.conditionId} mode-${mode}`}
      aria-label="精品酒店实时经营场景"
    >
      {/* Dynamic Atmospheric Sky FX */}
      <div className="stage-sky-fx" aria-hidden="true">
        {mode === 'audit' &&
          NIGHT_STARS.map((star, i) => (
            <div
              key={i}
              className="night-star"
              style={{
                left: star.left,
                top: star.top,
                animationDelay: star.delay,
              }}
            />
          ))}

        {schedule.conditionId === 'weekday_rain' &&
          RAIN_OFFSETS.map((leftPct, i) => (
            <div
              key={leftPct}
              className="rain-streak"
              style={{
                left: `${leftPct}%`,
                animationDelay: `${(i * 0.14) % 0.85}s`,
              }}
            />
          ))}

        {(schedule.conditionId === 'concert' || schedule.conditionId === 'expo') && (
          <>
            <div className="sky-beam left" />
            <div className="sky-beam right" />
          </>
        )}

        {(schedule.conditionId === 'weekend' || schedule.conditionId === 'concert') &&
          BOKEH_SPOTS.map((spot, i) => (
            <div
              key={i}
              className="bokeh-dot"
              style={{ left: spot.left, animationDelay: spot.delay }}
            />
          ))}
      </div>

      {/* Top Floating Weather + Radar Strip */}
      <div className="stage-top-bar">
        <span className="stage-weather-badge">
          <span>{condition.weatherIcon}</span>
          <span>{condition.name}</span>
          <span className="tabular" style={{ color: '#1d4ed8' }}>
            参考¥{preview.marketFairPrice}
          </span>
        </span>

        {unlockedDays.length > 0 ? (
          <span className="stage-weather-badge" style={{ gap: '6px' }}>
            {unlockedDays.slice(0, 3).map((d) => (
              <span key={d.day} className="tabular" style={{ fontSize: '10px' }}>
                D{d.day}
                {MARKET_CONDITIONS[d.conditionId].weatherIcon}
                {getMarketFairPrice(state, d)}
              </span>
            ))}
          </span>
        ) : (
          mode === 'preview' &&
          state.day < MAX_DAYS && (
            <button
              id="morning-radar-ad-btn"
              type="button"
              className="radar-btn"
              disabled={!canUseRadar || adBusy}
              onClick={onUnlockRadar}
              title="看视频提前剧透未来3天行情"
            >
              {adBusy
                ? '雷达中…'
                : radarCooldown
                  ? `📡 D${state.forecastRadarCooldownUntilDay}`
                  : '📡 剧透3日'}
            </button>
          )
        )}
      </div>

      {/* Skyline Row: Optional Branch Towers Flanking Main Boutique Hotel */}
      <div className="stage-skyline-row">
        {branchCount >= 1 && (
          <div className="branch-tower" aria-label="滨海度假分店">
            <span className="branch-label">滨海分店</span>
            <div className="branch-windows">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="branch-win" />
              ))}
            </div>
          </div>
        )}

        {/* Main Boutique Hotel */}
        <div className="hotel-building-wrap">
          <div className="rooftop-strip">
            <div style={{ display: 'flex', alignItems: 'center', gap: '3px', flexWrap: 'wrap' }}>
              {renoTag && <span className={`roof-sign ${renoLv >= 3 ? 'gold' : ''}`}>{renoTag}</span>}
              {hasMiniapp && <span className="roof-sign">直订</span>}
              {mode === 'audit' && audit && totalRooms > audit.totalRooms && (
                <span className="roof-sign">+{totalRooms - audit.totalRooms}新房</span>
              )}
              {hasVipLounge && <span className="roof-lounge-lights">🍸✦</span>}
            </div>

            {mode === 'event' ? (
              <span className="roof-beacon" aria-label="突发事件提醒">
                {eventIcon}
              </span>
            ) : (
              <span
                className="tabular"
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  padding: '1px 7px',
                  borderRadius: '999px',
                  background: 'rgba(255, 255, 255, 0.92)',
                  border: '1px solid #bfdbfe',
                  color:
                    mode === 'audit' && audit
                      ? '#1d4ed8'
                      : preview.risk.level === 'gouge'
                        ? '#dc2626'
                        : '#0f2442',
                }}
              >
                {mode === 'audit' && audit
                  ? `入住 ${audit.roomsSold}/${audit.totalRooms} (${Math.round(audit.occ * 100)}%)`
                  : `预计 ${totalTargetLit}/${availableRooms} 间`}
              </span>
            )}
          </div>

          {/* 30~45 Dynamic Room Windows */}
          <div
            className={`hotel-facade ${renoClass} ${
              hasSoundproofing ? 'has-soundproofing' : ''
            } ${preview.risk.level === 'gouge' && mode === 'preview' ? 'is-gouge' : ''}`}
          >
            <div className={`rooms-grid ${roomsGridDensity}`} aria-label="客房入住可视化网格">
              {Array.from({ length: totalRooms }, (_, idx) => {
                const isNewlyBuilt =
                  mode === 'audit' && audit != null && idx >= audit.totalRooms;
                const isOffline = !isNewlyBuilt && idx >= availableRooms;
                let litClass = '';
                if (!isNewlyBuilt && !isOffline && idx < visibleLitCap) {
                  if (idx < groupCount) litClass = 'lit-group';
                  else if (idx < groupCount + otaCount) litClass = 'lit-ota';
                  else litClass = 'lit-member';
                }
                const justLit =
                  mode === 'simulating' &&
                  litClass !== '' &&
                  idx >= Math.max(0, visibleLitCap - 4);
                const roomNo = `${Math.floor(idx / 5) + 1}0${(idx % 5) + 1}房`;
                const inspectLabel = isNewlyBuilt
                  ? `${roomNo} · 今夜新建`
                  : isOffline
                    ? `${roomNo} · 停售维修`
                    : litClass === 'lit-group'
                      ? `${roomNo} · 团单包房`
                      : litClass === 'lit-ota'
                        ? `${roomNo} · 订房平台`
                        : litClass === 'lit-member'
                          ? `${roomNo} · 回头客免抽成`
                          : `${roomNo} · 空房待售`;
                const inspectTone: StagePopup['tone'] = isNewlyBuilt
                  ? 'cyan'
                  : isOffline
                    ? 'coral'
                    : litClass === 'lit-ota'
                      ? 'amber'
                      : litClass === 'lit-member'
                        ? 'lime'
                        : 'cyan';

                return (
                  <button
                    key={idx}
                    type="button"
                    className={`room-window ${litClass} ${isNewlyBuilt ? 'newly-built' : ''} ${
                      isOffline ? 'offline' : ''
                    } ${hasMattress ? 'has-mattress' : ''} ${justLit ? 'just-lit' : ''}`}
                    aria-label={inspectLabel}
                    title={inspectLabel}
                    onClick={() => onInspectRoom?.(inspectLabel, inspectTone)}
                  />
                );
              })}
            </div>
          </div>

          {/* Ground Floor Boutique Lobby + Optional Western Restaurant Wing */}
          <div className="lobby-floor">
            <div style={{ minWidth: '58px' }}>
              {hasCoffee ? (
                <span className="cafe-corner" title="大堂现磨咖啡角">
                  <span className="cafe-steam">~</span>☕ 咖啡
                </span>
              ) : hasLaundry ? (
                <span className="laundry-led" title="自助洗烘与智能锁">
                  ⚡降本
                </span>
              ) : null}
            </div>

            <div className="lobby-doors">栖梧</div>

            <div style={{ minWidth: '72px', textAlign: 'right' }}>
              {restLv >= 1 ? (
                <span className="restaurant-wing" title="酒店自营西餐厅">
                  🍽️ {restLv >= 2 ? '主厨餐厅' : '西餐厅'}
                </span>
              ) : hasCoffee && hasLaundry ? (
                <span className="laundry-led">⚡降本</span>
              ) : null}
            </div>
          </div>
        </div>

        {branchCount >= 2 && (
          <div className="branch-tower" aria-label="CBD旗舰分店">
            <span className="branch-label">CBD分店</span>
            <div className="branch-windows">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="branch-win" />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Dedicated Animated Boulevard Sidewalk for Walking Guests */}
      <div className="sidewalk-lane" aria-hidden="true">
        {mode !== 'event' &&
          Array.from({ length: guestWalkerCount }, (_, i) => {
            const fromLeft = i % 2 === 0;
            const icon =
              preview.risk.level === 'gouge' && i === 0 && mode === 'preview'
                ? '💢'
                : i === 0 && memberCount > 0
                  ? '🧳'
                  : '🚶';
            return (
              <span
                key={i}
                className={`guest-dot ${fromLeft ? 'from-left' : 'from-right'} ${
                  mode === 'simulating' ? 'fast' : ''
                }`}
                style={{ animationDelay: `${i * 0.55}s` }}
              >
                {icon}
              </span>
            );
          })}
      </div>

      {/* Clean Legend & Live Status Footer */}
      <div className="street-strip">
        <div style={{ display: 'flex', gap: '8px', zIndex: 5 }}>
          <span className="stage-footer-badge">
            <span style={{ color: '#d97706' }}>●</span> 平台 {otaCount}
          </span>
          <span className="stage-footer-badge">
            <span style={{ color: '#2563eb' }}>●</span> 回头客 {memberCount}
          </span>
          {groupCount > 0 && (
            <span className="stage-footer-badge">
              <span style={{ color: '#0284c7' }}>●</span> 团单 {groupCount}
            </span>
          )}
        </div>

        {mode === 'simulating' ? (
          <button
            id="skip-sim-btn"
            type="button"
            className="skip-sim-btn"
            onClick={onSkipSim}
          >
            营业演出中 · 跳过 ⏭
          </button>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', zIndex: 5 }}>
            {preview.staffMode !== 'standard' && mode !== 'audit' && (
              <span className="stage-footer-badge">
                {preview.staffMode === 'lean' ? '🧹精简' : '🌟管家'}
              </span>
            )}
            <span className="stage-footer-badge tabular">
              {mode === 'audit' && audit ? `房均 ¥${audit.revPAR}` : `房价 ¥${preview.effectiveAdr}`}
            </span>
          </div>
        )}
      </div>

      {/* Floating Currency / Feedback Popups */}
      {floatingPopups.map((pop) => (
        <div
          key={pop.id}
          className={`stage-popup ${pop.tone}`}
          style={{ left: `${pop.xPct}%`, top: `${pop.yPct}%` }}
        >
          {pop.text}
        </div>
      ))}
    </section>
  );
}
