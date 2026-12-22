import { IconRadar } from './Icons';
import { MARKET_CONDITIONS } from '../engine/constants';
import type { DecisionForecastPreview } from '../engine/economy';
import { getMarketFairPrice } from '../engine/economy';
import { getTotalRooms } from '../engine/expansions';
import type { GameState } from '../engine/types';
import { pickText, UI_TEXT } from '../i18n';
import { useMetaStore } from '../store/useMetaStore';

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
  const lang = useMetaStore((s) => s.language);
  const schedule = state.schedule[state.day - 1];
  const condition = MARKET_CONDITIONS[schedule.conditionId];
  const audit = state.lastAudit;
  const totalRooms = getTotalRooms(state);
  const renoLv = state.renovationLevel ?? 0;
  const fnbBuilt = Boolean(state.fnbState?.built || (state.restaurantLevel ?? 0) >= 1);
  const fnbStar = state.fnbState?.chefTier === 'star_chef' || Boolean(state.fnbState?.hasGourmetAward);
  const branchCount =
    (state.branches?.length ?? 0) > 0 ? state.branches.length : state.branchCount ?? 0;

  const hasVipLounge = state.ownedUpgrades.includes('vip_lounge');
  const hasMiniapp = (state.memberAppState?.tier ?? 'none') !== 'none';
  const hasSoundproofing = (state.upgradedRoomCounts?.heavy_hardfit ?? 0) >= totalRooms / 2;
  const hasMattress = (state.upgradedRoomCounts?.sleep_core ?? 0) > 0;
  const hasLaundry = state.ownedUpgrades.includes('smart_laundry');
  const hasCoffee = state.ownedUpgrades.includes('lobby_coffee');
  const amenities = state.amenities;

  let groupCount = 0;
  let otaCount = 0;
  let directCount = 0;
  let availableRooms = preview.availableRooms;

  if (mode === 'audit' && audit) {
    groupCount = audit.groupSold;
    otaCount = audit.otaSold;
    directCount = audit.memberSold + audit.walkinSold;
    availableRooms = audit.availableRooms;
  } else {
    const remAfterGroup = Math.max(0, preview.availableRooms - preview.groupRooms);
    const estOtaSold = Math.min(remAfterGroup, preview.otaCap, preview.estOtaDemand);
    const remAfterOta = Math.max(0, remAfterGroup - estOtaSold);
    const estMemberSold = Math.min(remAfterOta, preview.estMemberDemand);
    const estWalkinSold = Math.min(
      Math.max(0, remAfterOta - estMemberSold),
      preview.estWalkinDemand,
    );
    groupCount = preview.groupRooms;
    otaCount = estOtaSold;
    directCount = estMemberSold + estWalkinSold;
  }

  const totalTargetLit = groupCount + otaCount + directCount;
  const visibleLitCap =
    mode === 'simulating' ? Math.round(totalTargetLit * simProgress) : totalTargetLit;

  const unlockedDays = state.schedule.slice(
    state.day,
    Math.min(state.schedule.length, state.forecastUnlockedUntilDay),
  );
  const canUseRadar =
    mode === 'preview' &&
    state.day < state.schedule.length &&
    state.day >= state.forecastRadarCooldownUntilDay &&
    unlockedDays.length === 0;
  const radarCooldown =
    mode === 'preview' &&
    state.day < state.schedule.length &&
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
  const renoTag =
    renoLv >= 3
      ? lang === 'en'
        ? '♛Landmark'
        : '♛地标'
      : renoLv === 2
        ? lang === 'en'
          ? '★Boutique'
          : '★精品'
        : renoLv === 1
          ? lang === 'en'
            ? '✦Refresh'
            : '✦轻奢'
          : '';

  const weatherLabel = pickText(UI_TEXT.weatherLabels[schedule.weather ?? 'sunny'], lang);
  const condName = condition.nameI18n ? pickText(condition.nameI18n, lang) : condition.name;

  return (
    <section
      className={`hotel-stage cond-${schedule.conditionId} mode-${mode}`}
      aria-label={lang === 'en' ? 'Hotel Live Stage' : '精品酒店实时经营场景'}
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

        {(schedule.weather === 'rain' || schedule.weather === 'extreme') &&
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
          <span>{condName}</span>
          <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>· {weatherLabel}</span>
          <span className="tabular" style={{ color: '#1d4ed8' }}>
            {lang === 'en' ? 'Fair' : '参考'} ¥{preview.marketFairPrice}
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
          state.day < state.schedule.length && (
            <button
              id="morning-radar-ad-btn"
              type="button"
              className="radar-btn"
              disabled={!canUseRadar || adBusy}
              onClick={onUnlockRadar}
              title={lang === 'en' ? 'Watch ad for 3-day market radar' : '看视频提前剧透未来3天行情'}
            >
              <IconRadar size={14} />
              {adBusy
                ? '...'
                : radarCooldown
                  ? `D${state.forecastRadarCooldownUntilDay}`
                  : lang === 'en'
                    ? '3d Radar'
                    : '剧透3日'}
            </button>
          )
        )}
      </div>

      {/* Active Modifiers / AR / Deferred Bill Status Pills */}
      {((state.activeModifiers ?? []).length > 0 ||
        (state.accountsReceivable ?? []).length > 0 ||
        (state.deferredBills ?? []).length > 0) && (
        <div className="stage-modifiers-bar">
          {(state.activeModifiers ?? []).map((m) => (
            <span key={m.id} className="stage-weather-badge" style={{ fontSize: '10px' }}>
              {pickText(m.label, lang)} · {m.remainingDays}d
            </span>
          ))}
          {(state.accountsReceivable ?? []).map((ar) => (
            <span key={ar.id} className="stage-weather-badge" style={{ fontSize: '10px', color: '#15803d' }}>
              AR +¥{ar.amount.toLocaleString()} (D{ar.dueDay})
            </span>
          ))}
          {(state.deferredBills ?? []).map((b) => (
            <span key={b.id} className="stage-weather-badge" style={{ fontSize: '10px', color: '#b45309' }}>
              ⏳ {lang === 'en' ? 'Bill' : '延付'} -¥{b.amount.toLocaleString()} (D{b.dueDay})
            </span>
          ))}
        </div>
      )}

      {/* Skyline Row: Optional Branch Towers Flanking Main Hotel */}
      <div className="stage-skyline-row">
        {branchCount >= 1 && (
          <div className="branch-tower">
            <span className="branch-label">{lang === 'en' ? 'Branch 1' : '分店 1'}</span>
            <div className="branch-windows">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="branch-win" />
              ))}
            </div>
          </div>
        )}

        <div className="hotel-building-wrap">
          <div className="rooftop-strip">
            <div style={{ display: 'flex', alignItems: 'center', gap: '3px', flexWrap: 'wrap' }}>
              {renoTag && <span className={`roof-sign ${renoLv >= 3 ? 'gold' : ''}`}>{renoTag}</span>}
              {hasMiniapp && <span className="roof-sign">{lang === 'en' ? 'Direct' : '直订'}</span>}
              {amenities?.hasGym && <span className="roof-sign" title={lang === 'en' ? 'Gym' : '健身房'}>🏋️</span>}
              {amenities?.hasSpa && <span className="roof-sign" title={lang === 'en' ? 'Sauna/SPA' : '桑拿SPA'}>🧖</span>}
              {amenities && amenities.poolTier !== 'none' && (
                <span className="roof-sign" title={lang === 'en' ? 'Pool' : '泳池'}>
                  {amenities.poolTier === 'indoor_heated' ? '🏊♨️' : '🏊'}
                </span>
              )}
              {mode === 'audit' && audit && totalRooms > audit.totalRooms && (
                <span className="roof-sign">+{totalRooms - audit.totalRooms}</span>
              )}
              {hasVipLounge && <span className="roof-lounge-lights">🍸✦</span>}
            </div>

            {mode === 'event' ? (
              <span className="roof-beacon" aria-label="Event Alert">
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
                  ? `${audit.roomsSold}/${audit.totalRooms} (${Math.round(audit.occ * 100)}%)`
                  : `${lang === 'en' ? 'Est' : '预计'} ${totalTargetLit}/${availableRooms}`}
              </span>
            )}
          </div>

          <div
            className={`hotel-facade ${renoClass} ${
              hasSoundproofing ? 'has-soundproofing' : ''
            } ${preview.risk.level === 'gouge' && mode === 'preview' ? 'is-gouge' : ''}`}
          >
            <div className={`rooms-grid ${roomsGridDensity}`} aria-label="Room Facade Grid">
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
                const roomNo = `#${Math.floor(idx / 5) + 1}0${(idx % 5) + 1}`;
                const inspectLabel = isNewlyBuilt
                  ? `${roomNo} · ${lang === 'en' ? 'New Room' : '今夜新建'}`
                  : isOffline
                    ? `${roomNo} · ${lang === 'en' ? 'Temp Closed' : '临时封房停售'}`
                    : litClass === 'lit-group'
                      ? `${roomNo} · ${lang === 'en' ? 'Group Block' : '协议团单'}`
                      : litClass === 'lit-ota'
                        ? `${roomNo} · OTA`
                        : litClass === 'lit-member'
                          ? `${roomNo} · ${lang === 'en' ? 'Direct / Walk-in' : '直订/散客免佣'}`
                          : `${roomNo} · ${lang === 'en' ? 'Vacant' : '空房待售'}`;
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

          <div className="lobby-floor">
            <div style={{ minWidth: '58px' }}>
              {hasCoffee ? (
                <span className="cafe-corner">
                  <span className="cafe-steam">~</span>☕
                </span>
              ) : hasLaundry ? (
                <span className="laundry-led">⚡VC↓</span>
              ) : null}
            </div>

            <div className="lobby-doors" title={state.hotelName || '栖梧公馆'}>
              {state.hotelName || '栖梧公馆'}
            </div>

            <div style={{ minWidth: '72px', textAlign: 'right' }}>
              {fnbBuilt ? (
                <span className="restaurant-wing">
                  🍽️ {lang === 'en' ? (fnbStar ? 'Fine Dining' : 'Bistro') : fnbStar ? '主厨餐厅' : '西餐厅'}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {branchCount >= 2 && (
          <div className="branch-tower">
            <span className="branch-label">{lang === 'en' ? 'Branch 2' : '分店 2'}</span>
            <div className="branch-windows">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="branch-win" />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Animated Sidewalk */}
      <div className="sidewalk-lane" aria-hidden="true">
        {mode !== 'event' &&
          Array.from({ length: guestWalkerCount }, (_, i) => {
            const fromLeft = i % 2 === 0;
            const icon =
              preview.risk.level === 'gouge' && i === 0 && mode === 'preview'
                ? '💢'
                : i === 0 && directCount > 0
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

      {/* Footer Legend */}
      <div className="street-strip">
        <div style={{ display: 'flex', gap: '8px', zIndex: 5 }}>
          <span className="stage-footer-badge">
            <span style={{ color: '#d97706' }}>●</span> OTA {otaCount}
          </span>
          <span className="stage-footer-badge">
            <span style={{ color: '#2563eb' }}>●</span> {lang === 'en' ? 'Direct' : '直订'} {directCount}
          </span>
          {groupCount > 0 && (
            <span className="stage-footer-badge">
              <span style={{ color: '#0284c7' }}>●</span> {lang === 'en' ? 'Group' : '团单'} {groupCount}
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
            {lang === 'en' ? 'Skip ⏭' : '跳过演出 ⏭'}
          </button>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', zIndex: 5 }}>
            <span className="stage-footer-badge tabular">
              {mode === 'audit' && audit
                ? `RevPAR ¥${audit.revPAR}`
                : `ADR ¥${preview.effectiveAdr}`}
            </span>
          </div>
        )}
      </div>

      {/* Floating Popups */}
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
