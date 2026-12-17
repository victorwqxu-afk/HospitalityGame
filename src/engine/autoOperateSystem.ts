import { AMENITY_CONFIG } from '../data/amenities';
import { PERSONAS } from '../data/personas';
import { getRenovationClosedRooms } from '../data/roomUpgrades';
import {
  INITIAL_FC_PER_DAY,
  MARKET_CONDITIONS,
  MAX_DAYS,
  MIN_ADR,
  STAFFING_MODES,
  getDifficultyConfig,
} from './constants';
import {
  clamp,
  getBuffSummary,
  getEffectiveAdrCeiling,
  isOtaLocked,
} from './economy';
import { getEndlessDailyModifiers } from './endlessSystem';
import { getExpansionBonuses, getTotalRooms } from './expansions';
import { getFnbDailyFixedLaborCost } from './fnbSystem';
import { calculateDailyEngineeringFee } from './maintenanceSystem';
import { getMemberAppDailyItOpex } from './memberAppSystem';
import { OTA_WEIGHT_CONFIG } from './otaWeightSystem';
import { nextFloat } from './rng';
import type {
  AutoCircuitBreakerReason,
  DailyDecision,
  GameState,
  LockedStrategy,
} from './types';
import type { LocalizedText } from '../data/scenarios';

export const AUTO_OPERATE_MAX_SILENT_DAYS = 7;

export function canEnableAutoOperate(state: Pick<GameState, 'day'>): boolean {
  return state.day > 3;
}

export function buildLockedStrategyFromState(state: GameState): LockedStrategy {
  const totalRooms = Math.max(1, getTotalRooms(state));
  const buff = getBuffSummary(state.activeBuffs, state.activeModifiers ?? []);
  const renoClosed = getRenovationClosedRooms(
    state.renovationDowntimeQueue,
    state.day,
    totalRooms,
  );
  const avail = Math.max(1, totalRooms - buff.unavailableRooms - renoClosed);
  const ratio = isOtaLocked(state)
    ? 0
    : clamp(state.currentDecision.otaQuota / avail, 0, 1);

  return {
    roomPrice: state.currentDecision.adr,
    otaShareRatio: ratio,
    staffMode: state.currentDecision.staffMode ?? 'standard',
  };
}

export function computeAutoDailyAllocation(
  state: GameState,
  lockedStrategy: LockedStrategy,
): {
  decision: DailyDecision;
  availableRooms: number;
  otaRooms: number;
  memberRooms: number;
} {
  const schedule = state.schedule[state.day - 1];
  const buff = getBuffSummary(state.activeBuffs, state.activeModifiers ?? []);
  const totalRooms = Math.max(1, getTotalRooms(state));
  const renoClosed = getRenovationClosedRooms(
    state.renovationDowntimeQueue,
    state.day,
    totalRooms,
  );
  const availableRooms = Math.max(0, totalRooms - buff.unavailableRooms - renoClosed);
  const adrCeiling = getEffectiveAdrCeiling(state, schedule);
  const adr = clamp(Math.round(lockedStrategy.roomPrice), MIN_ADR, adrCeiling);

  const otaLocked = isOtaLocked(state);
  const appLocked = (state.memberAppState?.tier ?? 'none') === 'none';

  let otaRooms = 0;
  if (!otaLocked) {
    if (appLocked) {
      otaRooms = availableRooms;
    } else {
      otaRooms = clamp(Math.round(availableRooms * lockedStrategy.otaShareRatio), 0, availableRooms);
      if (state.otaQuotaCommitment && state.day <= state.otaQuotaCommitment.endDay) {
        const minCommit = Math.min(
          availableRooms,
          Math.ceil(availableRooms * state.otaQuotaCommitment.minOtaRatio),
        );
        otaRooms = Math.max(otaRooms, minCommit);
      }
      if ((state.otaGoldContractDaysLeft ?? 0) > 0) {
        const minGold = Math.min(
          availableRooms,
          Math.ceil(availableRooms * OTA_WEIGHT_CONFIG.goldContractMinQuotaRatio),
        );
        otaRooms = Math.max(otaRooms, minGold);
      }
    }
  }

  const memberRooms = appLocked ? 0 : Math.max(0, availableRooms - otaRooms);

  return {
    decision: {
      adr,
      otaQuota: otaRooms,
      acceptGroup: false,
      staffMode: lockedStrategy.staffMode,
    },
    availableRooms,
    otaRooms,
    memberRooms,
  };
}

export function computeTotalDailyFixedOutflow(state: GameState): number {
  const persona = PERSONAS[state.personaId ?? 'auditor'];
  const diff = getDifficultyConfig(state.difficulty);
  const exp = getExpansionBonuses(state);
  const endless = getEndlessDailyModifiers(state);
  const staffMode = state.lockedStrategy?.staffMode ?? state.currentDecision.staffMode ?? 'standard';
  const staffDelta = STAFFING_MODES[staffMode].fcDelta;
  const buff = getBuffSummary(state.activeBuffs, state.activeModifiers ?? []);

  const baseFc = Math.round(
    (state.baseFcPerDay ?? INITIAL_FC_PER_DAY) *
      persona.fcMultiplier *
      (state.inflationMultiplier ?? 1) *
      diff.fcMult *
      endless.fcMultiplier,
  );
  const storeFc = Math.max(0, baseFc + exp.extraFc + staffDelta + buff.fcDelta + buff.tempFcDelta);

  const am = state.amenities;
  let amenityOpex = 0;
  if (am?.hasGym) amenityOpex += AMENITY_CONFIG.gym.dailyOpex;
  if (am?.hasSpa) amenityOpex += AMENITY_CONFIG.spa.dailyOpex;
  if (am?.poolTier === 'outdoor') amenityOpex += AMENITY_CONFIG.poolOutdoor.dailyOpex;
  else if (am?.poolTier === 'indoor_heated') amenityOpex += AMENITY_CONFIG.poolIndoor.dailyOpex;

  const pomecFee = calculateDailyEngineeringFee(state);
  const itOpex = getMemberAppDailyItOpex(state);
  const fnbLabor = getFnbDailyFixedLaborCost(state.fnbState);

  return storeFc + amenityOpex + pomecFee + itOpex + fnbLabor;
}

export function evaluateAutoCircuitBreaker(state: GameState): {
  triggered: boolean;
  reason?: AutoCircuitBreakerReason;
  message?: LocalizedText;
} {
  if ((state.memberAppJustLaunchedDay ?? 0) === state.day) {
    return {
      triggered: true,
      reason: 'member_app_launched',
      message: {
        zh: '🛑 策略托管已暂停：会员 App 今日正式研发完工上线，请重新分配直订会员房量与策略！',
        en: '🛑 Auto-Operate Paused: Member App launched today—review direct-booking allocation!',
      },
    };
  }

  const dailyTotalFc = computeTotalDailyFixedOutflow(state);
  if (state.cash < dailyTotalFc * 2) {
    return {
      triggered: true,
      reason: 'low_cash_buffer',
      message: {
        zh: `🛑 策略托管熔断：收盘现金（¥${state.cash.toLocaleString()}）低于 2 日固定成本警戒线（¥${(dailyTotalFc * 2).toLocaleString()}）！`,
        en: `🛑 Circuit Breaker: Cash (¥${state.cash.toLocaleString()}) fell below 2× daily fixed costs (¥${(dailyTotalFc * 2).toLocaleString()})!`,
      },
    };
  }

  if ((state.consecutiveLossDays ?? 0) >= 3) {
    return {
      triggered: true,
      reason: 'consecutive_loss_3d',
      message: {
        zh: `🛑 策略托管熔断：门店已连续亏损 ${state.consecutiveLossDays} 天，请立刻调整定价或降本！`,
        en: `🛑 Circuit Breaker: ${state.consecutiveLossDays} consecutive losing days—adjust rates & costs now!`,
      },
    };
  }

  if (state.facilityCondition < 60) {
    return {
      triggered: true,
      reason: 'low_facility',
      message: {
        zh: `🛑 策略托管熔断：设施新旧度跌破 60%（当前 ${Math.round(state.facilityCondition)}%），请及时进行工程养护！`,
        en: `🛑 Circuit Breaker: Facility condition dropped below 60% (${Math.round(state.facilityCondition)}%)!`,
      },
    };
  }

  if (state.rating < 4.1) {
    return {
      triggered: true,
      reason: 'low_rating',
      message: {
        zh: `🛑 策略托管熔断：门店口碑跌破 4.1★ 警戒线（当前 ${state.rating.toFixed(2)}★），请手动介入止损！`,
        en: `🛑 Circuit Breaker: Rating dropped below 4.1★ (${state.rating.toFixed(2)}★)—intervene manually!`,
      },
    };
  }

  const schedule = state.schedule[state.day - 1];
  if (state.autoStopOnBigMarket && schedule) {
    const cond = MARKET_CONDITIONS[schedule.conditionId];
    const effMult = schedule.dayDemandMultiplier ?? cond.demandMult;
    const isBigMarket =
      schedule.weather === 'extreme' ||
      effMult >= 1.5 ||
      schedule.conditionId === 'expo' ||
      schedule.conditionId === 'concert';
    if (isBigMarket) {
      return {
        triggered: true,
        reason: 'big_market_day',
        message: {
          zh: `⚡ 大行情提醒：今日迎来「${cond.nameI18n?.zh ?? cond.name}」${schedule.weather === 'extreme' ? ' / 极端天气' : ''}，托管已自动暂停以便手动调价！`,
          en: `⚡ Big Market Day: [${cond.nameI18n?.en ?? cond.name}]—Auto-Operate paused for manual pricing!`,
        },
      };
    }
  }

  return { triggered: false };
}

export function shouldTriggerAutoEventNight(
  state: GameState,
  rngState: number,
  silentDaysSoFar: number,
): { shouldStopForEvent: boolean; rngState: number } {
  const schedule = state.schedule[state.day - 1];
  const cycleDay = schedule?.cycleDay ?? (((state.day - 1) % 30) + 1);

  // Mandatory stops: bill days, endless milestones, festival start, Day 30, ready F&B milestones
  if (
    cycleDay === 10 ||
    cycleDay === 20 ||
    cycleDay === 25 ||
    (!state.isEndless && state.day >= MAX_DAYS) ||
    (state.isEndless && cycleDay === 30)
  ) {
    return { shouldStopForEvent: true, rngState };
  }

  const hasUrgentFnb =
    Boolean(
      state.fnbState?.built &&
        state.fnbState.ingredientMode === 'premade' &&
        (state.fnbState.premadeRisk ?? 0) >= 45,
    ) ||
    Boolean(
      state.fnbState?.built &&
        state.fnbState.chefTier === 'star_chef' &&
        (state.fnbState.starChefDaysActive ?? 0) >= 10 &&
        !state.fnbState.hasGourmetAward,
    );

  if (hasUrgentFnb || silentDaysSoFar >= AUTO_OPERATE_MAX_SILENT_DAYS) {
    return { shouldStopForEvent: true, rngState };
  }

  const roll = nextFloat(rngState);
  return {
    shouldStopForEvent: roll.value < 0.45,
    rngState: roll.rngState,
  };
}
