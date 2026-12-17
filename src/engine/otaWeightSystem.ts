import { hasEndlessTitle } from '../data/endlessTitles';
import { PERSONAS } from '../data/personas';
import type { LocalizedText } from '../data/scenarios';
import type { DaySchedule, GameState } from './types';

export const OTA_WEIGHT_CONFIG = {
  initialWeight: 70,
  tycoonFrozenWeight: 50,
  lowQuotaThreshold: 0.35,
  lowQuotaStreakTrigger: 3,
  lowQuotaDrop: 5,
  zeroQuotaDrop: 12,
  peakDemandThreshold: 1.2,
  peakQuotaThreshold: 0.3,
  peakDropMultiplier: 2,
  fakeQuotaThreshold: 0.4,
  fakeQuotaStreakTrigger: 3,
  fakeQuotaDrop: 3,
  recoveryQuotaThreshold: 0.5,
  recoveryNormalGain: 3,
  recoveryPeakGain: 6,
  cpcBaseCost: 4000,
  cpcDurationDays: 3,
  cpcCooldownDays: 7,
  cpcMinExposure: 1.1,
  cpcInstantWeightGain: 8,
  goldContractSignFeeBase: 6000,
  goldContractDays: 15,
  goldContractCooldownDays: 15,
  goldContractMinQuotaRatio: 0.65,
  goldContractWeightFloor: 85,
  goldContractCommissionDelta: -0.02,
  goldContractBreachBasePenalty: 10000,
  goldContractBreachWeight: 30,
  otaBdDropMultiplier: 0.75,
} as const;

export type OtaWeightTierId = 'gold' | 'normal' | 'demoted' | 'buried';

export interface OtaWeightTierInfo {
  id: OtaWeightTierId;
  mult: number;
  label: LocalizedText;
  tone: 'lime' | 'amber' | 'coral';
}

export function getOtaWeightTier(weight: number): OtaWeightTierInfo {
  const w = Math.max(0, Math.min(100, Math.round(weight)));
  if (w >= 85) {
    return {
      id: 'gold',
      mult: 1.3,
      label: { zh: '金牌特推', en: 'Gold Boost' },
      tone: 'amber',
    };
  }
  if (w >= 60) {
    return {
      id: 'normal',
      mult: 1.0,
      label: { zh: '正常曝光', en: 'Normal' },
      tone: 'lime',
    };
  }
  if (w >= 35) {
    return {
      id: 'demoted',
      mult: 0.6,
      label: { zh: '降权折翼', en: 'Demoted' },
      tone: 'amber',
    };
  }
  return {
    id: 'buried',
    mult: 0.2,
    label: { zh: '雪藏限流', en: 'Shadowbanned' },
    tone: 'coral',
  };
}

export function isOtaPeakDay(daySchedule: DaySchedule, conditionDemandMult = 1): boolean {
  const dayMult = daySchedule.dayDemandMultiplier ?? conditionDemandMult;
  return (
    dayMult > OTA_WEIGHT_CONFIG.peakDemandThreshold ||
    daySchedule.isPeakEvent ||
    daySchedule.isWeekend ||
    daySchedule.conditionId === 'weekend' ||
    daySchedule.conditionId === 'expo' ||
    daySchedule.conditionId === 'concert'
  );
}

function isOtaLockedLocally(
  state: Pick<GameState, 'personaId' | 'day'> & Partial<Pick<GameState, 'activeEndlessTitles'>>,
): boolean {
  if (hasEndlessTitle({ activeEndlessTitles: state.activeEndlessTitles ?? [] }, 'ota_terminator')) {
    return true;
  }
  const persona = PERSONAS[state.personaId ?? 'auditor'];
  return Boolean(persona && persona.otaLockedUntilDay > 0 && state.day <= persona.otaLockedUntilDay);
}

export function isTycoonWeightFrozen(
  state: Pick<GameState, 'personaId' | 'day'>,
): boolean {
  const persona = PERSONAS[state.personaId ?? 'auditor'];
  return Boolean(
    state.personaId === 'tycoon' &&
      persona &&
      persona.otaLockedUntilDay > 0 &&
      state.day <= persona.otaLockedUntilDay,
  );
}

export function getEffectiveOtaExposure(
  state: Pick<
    GameState,
    | 'personaId'
    | 'day'
    | 'otaWeight'
    | 'otaCpcBoostDaysLeft'
    | 'otaGoldContractDaysLeft'
    | 'activeEndlessTitles'
  >,
): {
  effectiveWeight: number;
  tier: OtaWeightTierInfo;
  exposureMult: number;
  commissionDelta: number;
  cpcActive: boolean;
  goldContractActive: boolean;
  frozenByTycoon: boolean;
} {
  if (isTycoonWeightFrozen(state)) {
    const w = OTA_WEIGHT_CONFIG.tycoonFrozenWeight;
    return {
      effectiveWeight: w,
      tier: getOtaWeightTier(w),
      exposureMult: 1.0,
      commissionDelta: 0,
      cpcActive: false,
      goldContractActive: false,
      frozenByTycoon: true,
    };
  }

  if (hasEndlessTitle({ activeEndlessTitles: state.activeEndlessTitles ?? [] }, 'ota_terminator')) {
    return {
      effectiveWeight: 0,
      tier: getOtaWeightTier(0),
      exposureMult: 0.2,
      commissionDelta: 0,
      cpcActive: false,
      goldContractActive: false,
      frozenByTycoon: false,
    };
  }

  const rawWeight = Math.max(
    0,
    Math.min(100, Math.round(state.otaWeight ?? OTA_WEIGHT_CONFIG.initialWeight)),
  );
  const goldContractActive = (state.otaGoldContractDaysLeft ?? 0) > 0;
  const cpcActive = (state.otaCpcBoostDaysLeft ?? 0) > 0;
  const effectiveWeight = goldContractActive
    ? Math.max(OTA_WEIGHT_CONFIG.goldContractWeightFloor, rawWeight)
    : rawWeight;
  const tier = getOtaWeightTier(effectiveWeight);
  const exposureMult = cpcActive
    ? Math.max(OTA_WEIGHT_CONFIG.cpcMinExposure, tier.mult)
    : tier.mult;

  return {
    effectiveWeight,
    tier,
    exposureMult,
    commissionDelta: goldContractActive ? OTA_WEIGHT_CONFIG.goldContractCommissionDelta : 0,
    cpcActive,
    goldContractActive,
    frozenByTycoon: false,
  };
}

export function getOtaCpcCost(state: Pick<GameState, 'inflationMultiplier'>): number {
  return Math.round(OTA_WEIGHT_CONFIG.cpcBaseCost * (state.inflationMultiplier ?? 1));
}

export function getOtaGoldContractSignFee(state: Pick<GameState, 'inflationMultiplier'>): number {
  return Math.round(OTA_WEIGHT_CONFIG.goldContractSignFeeBase * (state.inflationMultiplier ?? 1));
}

export function getOtaGoldBreachPenalty(state: Pick<GameState, 'inflationMultiplier'>): number {
  return Math.round(
    OTA_WEIGHT_CONFIG.goldContractBreachBasePenalty * (state.inflationMultiplier ?? 1),
  );
}

export function getOtaQuotaWarningState(
  state: Pick<
    GameState,
    | 'personaId'
    | 'day'
    | 'otaWeight'
    | 'otaCpcBoostDaysLeft'
    | 'otaGoldContractDaysLeft'
    | 'inflationMultiplier'
    | 'activeEndlessTitles'
  >,
  daySchedule: DaySchedule,
  otaCap: number,
  availableRooms: number,
): {
  level: 'none' | 'low' | 'peak_danger' | 'gold_breach';
  quotaRatio: number;
  isPeakDay: boolean;
  message?: LocalizedText;
} {
  if (isOtaLockedLocally(state) || availableRooms <= 0) {
    return { level: 'none', quotaRatio: 0, isPeakDay: false };
  }

  const quotaRatio = otaCap / availableRooms;
  const peak = isOtaPeakDay(daySchedule);
  const goldActive = (state.otaGoldContractDaysLeft ?? 0) > 0;

  if (goldActive && quotaRatio + 1e-9 < OTA_WEIGHT_CONFIG.goldContractMinQuotaRatio) {
    const pct = Math.round(OTA_WEIGHT_CONFIG.goldContractMinQuotaRatio * 100);
    const minRooms = Math.ceil(availableRooms * OTA_WEIGHT_CONFIG.goldContractMinQuotaRatio);
    const penalty = getOtaGoldBreachPenalty(state);
    return {
      level: 'gold_breach',
      quotaRatio,
      isPeakDay: peak,
      message: {
        zh: `🚨 违约预警：金牌房量协议须留 ≥${pct}%（${minRooms} 间），开店将赔付 ¥${penalty.toLocaleString()} 且权重砸至 30！`,
        en: `🚨 Contract Breach Risk: Must keep ≥${pct}% (${minRooms} rooms) for OTA or pay ¥${penalty.toLocaleString()} & drop to Weight 30!`,
      },
    };
  }

  if (peak && quotaRatio + 1e-9 < OTA_WEIGHT_CONFIG.peakQuotaThreshold) {
    return {
      level: 'peak_danger',
      quotaRatio,
      isPeakDay: peak,
      message: {
        zh: '🔥 旺季压量将触发双倍降权！（OTA 经理紧盯高需求日房量）',
        en: '🔥 Peak-day throttling triggers 2× OTA weight penalty!',
      },
    };
  }

  if (quotaRatio + 1e-9 < OTA_WEIGHT_CONFIG.lowQuotaThreshold) {
    return {
      level: 'low',
      quotaRatio,
      isPeakDay: peak,
      message: {
        zh:
          otaCap === 0
            ? '⚠️ 全量锁房：今晚将直接扣减 OTA 推流权重（旺季翻倍）'
            : '⚠️ 配额偏低（<35%）：持续压量将损失平台推流权重',
        en:
          otaCap === 0
            ? '⚠️ Zero OTA allocation: immediate weight penalty tonight (2× on peaks)'
            : '⚠️ Low quota (<35%): sustained throttling will drop OTA weight',
      },
    };
  }

  return { level: 'none', quotaRatio, isPeakDay: peak };
}

export interface DailyOtaWeightUpdateResult {
  weightBefore: number;
  weightAfter: number;
  weightDelta: number;
  nextLowOtaQuotaStreak: number;
  nextHighQuotaZeroOtaSalesStreak: number;
  nextGoldContractDaysLeft: number;
  breachPenalty: number;
  alerts: LocalizedText[];
}

export function evaluateDailyOtaWeightUpdate(
  state: Pick<
    GameState,
    | 'personaId'
    | 'day'
    | 'otaWeight'
    | 'lowOtaQuotaStreak'
    | 'highQuotaZeroOtaSalesStreak'
    | 'otaGoldContractDaysLeft'
    | 'inflationMultiplier'
    | 'activeEndlessTitles'
  >,
  params: {
    daySchedule: DaySchedule;
    availableRooms: number;
    effectiveOtaQuota: number;
    otaSold: number;
  },
): DailyOtaWeightUpdateResult {
  const { daySchedule, availableRooms, effectiveOtaQuota, otaSold } = params;

  if (isTycoonWeightFrozen(state)) {
    return {
      weightBefore: OTA_WEIGHT_CONFIG.tycoonFrozenWeight,
      weightAfter: OTA_WEIGHT_CONFIG.tycoonFrozenWeight,
      weightDelta: 0,
      nextLowOtaQuotaStreak: 0,
      nextHighQuotaZeroOtaSalesStreak: 0,
      nextGoldContractDaysLeft: 0,
      breachPenalty: 0,
      alerts: [],
    };
  }

  if (hasEndlessTitle({ activeEndlessTitles: state.activeEndlessTitles ?? [] }, 'ota_terminator')) {
    return {
      weightBefore: 0,
      weightAfter: 0,
      weightDelta: 0,
      nextLowOtaQuotaStreak: 0,
      nextHighQuotaZeroOtaSalesStreak: 0,
      nextGoldContractDaysLeft: 0,
      breachPenalty: 0,
      alerts: [],
    };
  }

  const prevWeight = Math.max(
    0,
    Math.min(100, Math.round(state.otaWeight ?? OTA_WEIGHT_CONFIG.initialWeight)),
  );
  const goldDaysLeft = Math.max(0, Math.round(state.otaGoldContractDaysLeft ?? 0));
  const quotaRatio = availableRooms > 0 ? effectiveOtaQuota / availableRooms : 0;
  const peak = isOtaPeakDay(daySchedule);
  const isOtaBd = state.personaId === 'ota_bd';
  const alerts: LocalizedText[] = [];

  // Gold contract breach check
  if (
    goldDaysLeft > 0 &&
    availableRooms > 0 &&
    quotaRatio + 1e-9 < OTA_WEIGHT_CONFIG.goldContractMinQuotaRatio
  ) {
    const pct = Math.round(OTA_WEIGHT_CONFIG.goldContractMinQuotaRatio * 100);
    const breachPenalty = getOtaGoldBreachPenalty(state);
    const weightAfter = OTA_WEIGHT_CONFIG.goldContractBreachWeight;
    alerts.push({
      zh: `💥 违反【15天金牌房量协议】：配额不足 ${pct}%，赔付违约金 ¥${breachPenalty.toLocaleString()} 且 OTA 权重砸至 ${weightAfter}！`,
      en: `💥 Breached OTA Gold Contract (<${pct}% quota): Paid ¥${breachPenalty.toLocaleString()} penalty & weight slashed to ${weightAfter}!`,
    });
    return {
      weightBefore: prevWeight,
      weightAfter,
      weightDelta: weightAfter - prevWeight,
      nextLowOtaQuotaStreak: quotaRatio < OTA_WEIGHT_CONFIG.lowQuotaThreshold ? 1 : 0,
      nextHighQuotaZeroOtaSalesStreak: 0,
      nextGoldContractDaysLeft: 0,
      breachPenalty,
      alerts,
    };
  }

  const nextLowStreak =
    availableRooms > 0 && quotaRatio + 1e-9 < OTA_WEIGHT_CONFIG.lowQuotaThreshold
      ? (state.lowOtaQuotaStreak ?? 0) + 1
      : 0;

  let rawDrop = 0;
  if (availableRooms > 0) {
    if (effectiveOtaQuota <= 0) {
      rawDrop = OTA_WEIGHT_CONFIG.zeroQuotaDrop;
    } else if (nextLowStreak >= OTA_WEIGHT_CONFIG.lowQuotaStreakTrigger) {
      rawDrop = OTA_WEIGHT_CONFIG.lowQuotaDrop;
    }
  }

  if (rawDrop > 0 && peak && quotaRatio + 1e-9 < OTA_WEIGHT_CONFIG.peakQuotaThreshold) {
    rawDrop *= OTA_WEIGHT_CONFIG.peakDropMultiplier;
    alerts.push({
      zh: '📩 OTA 区域经理警告：旺季高需求日严重锁房，平台已双倍扣减推流权重！',
      en: '📩 OTA Manager Warning: Heavy peak-day room throttling triggered 2× weight penalty!',
    });
  }

  const nextZeroSalesStreak =
    availableRooms > 0 &&
    quotaRatio + 1e-9 >= OTA_WEIGHT_CONFIG.fakeQuotaThreshold &&
    otaSold === 0
      ? (state.highQuotaZeroOtaSalesStreak ?? 0) + 1
      : 0;

  if (nextZeroSalesStreak >= OTA_WEIGHT_CONFIG.fakeQuotaStreakTrigger) {
    rawDrop += OTA_WEIGHT_CONFIG.fakeQuotaDrop;
    alerts.push({
      zh: '📉 OTA 转化校验警告：连续 3 天高配额零成交（疑似虚高定价“假给房”），推流权重 -3。',
      en: '📉 OTA Conversion Alert: 3 straight days of ≥40% quota with 0 sales (-3 weight).',
    });
  }

  const rawGain =
    availableRooms > 0 &&
    quotaRatio + 1e-9 >= OTA_WEIGHT_CONFIG.recoveryQuotaThreshold &&
    otaSold > 0
      ? peak
        ? OTA_WEIGHT_CONFIG.recoveryPeakGain
        : OTA_WEIGHT_CONFIG.recoveryNormalGain
      : 0;

  const effectiveDrop = isOtaBd
    ? Math.round(rawDrop * OTA_WEIGHT_CONFIG.otaBdDropMultiplier)
    : rawDrop;
  const effectiveGain = isOtaBd ? Math.round(rawGain * 1.5) : rawGain;

  let weightAfter = Math.max(0, Math.min(100, prevWeight - effectiveDrop + effectiveGain));
  if (goldDaysLeft > 0) {
    weightAfter = Math.max(OTA_WEIGHT_CONFIG.goldContractWeightFloor, weightAfter);
  }

  return {
    weightBefore: prevWeight,
    weightAfter,
    weightDelta: weightAfter - prevWeight,
    nextLowOtaQuotaStreak: nextLowStreak,
    nextHighQuotaZeroOtaSalesStreak: nextZeroSalesStreak,
    nextGoldContractDaysLeft: goldDaysLeft,
    breachPenalty: 0,
    alerts,
  };
}
