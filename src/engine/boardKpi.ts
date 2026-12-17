import {
  ENDLESS_V2_BALANCE,
  getScaledIdleCashThreshold,
} from '../data/endlessV2';
import type { LocalizedText } from '../data/scenarios';
import type {
  BoardFireReason,
  DailyAuditResult,
  GameState,
  Rolling15dStats,
} from './types';

export interface DailyBoardKpiUpdate {
  rolling15dStats: Rolling15dStats;
  consecutiveLossDays: number;
  brandRedlineDays: number;
  boardTrust: number;
  lastGopMargin: number | null;
  consecutiveHighGopChecks: number;
  gopCheckResult?: {
    day: number;
    margin: number;
    passed: boolean;
  };
  alerts: LocalizedText[];
  firedReason: BoardFireReason | null;
}

export function evaluateDailyBoardKpi(
  state: Pick<
    GameState,
    | 'isEndless'
    | 'day'
    | 'boardTrust'
    | 'consecutiveLossDays'
    | 'brandRedlineDays'
    | 'rolling15dStats'
    | 'lastGopMargin'
    | 'consecutiveHighGopChecks'
  > &
    Partial<Pick<GameState, 'amenities'>>,
  audit: Pick<DailyAuditResult, 'grossRevenue' | 'operatingProfit'>,
  nextRating: number,
  nextFacilityCondition: number,
): DailyBoardKpiUpdate {
  const prevRolling = state.rolling15dStats ?? {
    grossRevenue: 0,
    netProfit: 0,
    daysCounted: 0,
  };
  const nextConsecutiveLossDays =
    audit.operatingProfit < 0 ? (state.consecutiveLossDays ?? 0) + 1 : 0;

  if (!state.isEndless) {
    return {
      rolling15dStats: prevRolling,
      consecutiveLossDays: nextConsecutiveLossDays,
      brandRedlineDays: 0,
      boardTrust: state.boardTrust ?? ENDLESS_V2_BALANCE.initialBoardTrust,
      lastGopMargin: state.lastGopMargin ?? null,
      consecutiveHighGopChecks: state.consecutiveHighGopChecks ?? 0,
      alerts: [],
      firedReason: null,
    };
  }

  let nextRolling: Rolling15dStats = {
    grossRevenue: prevRolling.grossRevenue + audit.grossRevenue,
    netProfit: prevRolling.netProfit + audit.operatingProfit,
    daysCounted: prevRolling.daysCounted + 1,
  };

  const effectiveBrandMinRating = state.amenities?.hasGym
    ? Math.round((ENDLESS_V2_BALANCE.brandMinRating - 0.2) * 10) / 10
    : ENDLESS_V2_BALANCE.brandMinRating;
  const isBrandViolated =
    nextRating < effectiveBrandMinRating ||
    nextFacilityCondition < ENDLESS_V2_BALANCE.brandMinFacilityCondition;
  const nextBrandRedlineDays = isBrandViolated ? (state.brandRedlineDays ?? 0) + 1 : 0;

  let nextBoardTrust = state.boardTrust ?? ENDLESS_V2_BALANCE.initialBoardTrust;
  let nextLastGopMargin = state.lastGopMargin ?? null;
  let nextConsecutiveHighGopChecks = state.consecutiveHighGopChecks ?? 0;
  let gopCheckResult: DailyBoardKpiUpdate['gopCheckResult'];
  const alerts: LocalizedText[] = [];

  const cycleDay = ((Math.max(1, state.day) - 1) % 30) + 1;
  if (
    cycleDay % ENDLESS_V2_BALANCE.gopCheckIntervalDays === 0 &&
    nextRolling.daysCounted > 0
  ) {
    const margin =
      nextRolling.grossRevenue > 0
        ? nextRolling.netProfit / nextRolling.grossRevenue
        : -1;
    nextLastGopMargin = margin;
    const passed = margin >= ENDLESS_V2_BALANCE.gopMinMargin;
    gopCheckResult = { day: state.day, margin, passed };

    const pctStr = (margin * 100).toFixed(1);
    const minPctStr = (ENDLESS_V2_BALANCE.gopMinMargin * 100).toFixed(0);
    if (!passed) {
      nextBoardTrust = Math.max(0, nextBoardTrust - 1);
      nextConsecutiveHighGopChecks = 0;
      alerts.push({
        zh: `⚠️ 董事会半月 GOP 警告：近 15 日净利率 ${pctStr}% 低于 ${minPctStr}% 红线，信任度 -1（剩余 ${nextBoardTrust}）`,
        en: `⚠️ Board GOP Warning: 15d margin ${pctStr}% < ${minPctStr}% floor; Trust -1 (${nextBoardTrust} left)`,
      });
    } else {
      nextConsecutiveHighGopChecks = margin > 0.35 ? nextConsecutiveHighGopChecks + 1 : 0;
      alerts.push({
        zh: `🛡️ 董事会半月考核通过：近 15 日 GOP 净利率 ${pctStr}%（红线 ${minPctStr}%）`,
        en: `🛡️ 15-Day Board GOP Check Passed: ${pctStr}% margin (min ${minPctStr}%)`,
      });
    }

    nextRolling = { grossRevenue: 0, netProfit: 0, daysCounted: 0 };
  }

  if (nextConsecutiveLossDays >= 3 && nextConsecutiveLossDays < ENDLESS_V2_BALANCE.maxConsecutiveLossDays) {
    alerts.push({
      zh: `🚨 连续亏损警报：已连亏 ${nextConsecutiveLossDays}/${ENDLESS_V2_BALANCE.maxConsecutiveLossDays} 天，继续亏损将被董事会解雇！`,
      en: `🚨 Loss Streak Alert: ${nextConsecutiveLossDays}/${ENDLESS_V2_BALANCE.maxConsecutiveLossDays} losing days before Board dismissal!`,
    });
  }

  if (isBrandViolated && nextBrandRedlineDays < ENDLESS_V2_BALANCE.maxBrandRedlineDays) {
    alerts.push({
      zh: `🏷️ 品牌摘牌警告：口碑<${effectiveBrandMinRating.toFixed(1)}或设施<50% 已持续 ${nextBrandRedlineDays}/${ENDLESS_V2_BALANCE.maxBrandRedlineDays} 天！`,
      en: `🏷️ Brand Delisting Warning: Rating<${effectiveBrandMinRating.toFixed(1)} or Facility<50% (${nextBrandRedlineDays}/${ENDLESS_V2_BALANCE.maxBrandRedlineDays}d)!`,
    });
  }

  let firedReason: BoardFireReason | null = null;
  if (nextConsecutiveLossDays >= ENDLESS_V2_BALANCE.maxConsecutiveLossDays) {
    firedReason = 'consecutive_loss';
  } else if (nextBrandRedlineDays >= ENDLESS_V2_BALANCE.maxBrandRedlineDays) {
    firedReason = 'brand_delisted';
  } else if (nextBoardTrust <= 0) {
    firedReason = 'gop_trust_zero';
  }

  return {
    rolling15dStats: nextRolling,
    consecutiveLossDays: nextConsecutiveLossDays,
    brandRedlineDays: nextBrandRedlineDays,
    boardTrust: nextBoardTrust,
    lastGopMargin: nextLastGopMargin,
    consecutiveHighGopChecks: nextConsecutiveHighGopChecks,
    gopCheckResult,
    alerts,
    firedReason,
  };
}

export interface IdleCashAssessmentResult {
  nextCash: number;
  nextOwnerValuation: number;
  nextBoardTrust: number;
  nextIdleCashDays: number;
  sweptAmount: number;
  valuationCredit: number;
  alerts: LocalizedText[];
  firedReason: BoardFireReason | null;
}

export function evaluateIdleCashAssessment(
  state: Pick<
    GameState,
    | 'isEndless'
    | 'cash'
    | 'ownerValuation'
    | 'boardTrust'
    | 'idleCashDays'
    | 'hasStarRepositioning'
    | 'hasAnnexAcquired'
  > &
    Partial<Pick<GameState, 'baseTotalRooms' | 'scenarioId'>>,
): IdleCashAssessmentResult {
  const trust = state.boardTrust ?? ENDLESS_V2_BALANCE.initialBoardTrust;
  const ownerVal = state.ownerValuation ?? 0;
  const threshold = getScaledIdleCashThreshold(state);

  if (!state.isEndless || (state.hasStarRepositioning && state.hasAnnexAcquired)) {
    return {
      nextCash: state.cash,
      nextOwnerValuation: ownerVal,
      nextBoardTrust: trust,
      nextIdleCashDays: 0,
      sweptAmount: 0,
      valuationCredit: 0,
      alerts: [],
      firedReason: null,
    };
  }

  if (state.cash <= threshold) {
    return {
      nextCash: state.cash,
      nextOwnerValuation: ownerVal,
      nextBoardTrust: trust,
      nextIdleCashDays: 0,
      sweptAmount: 0,
      valuationCredit: 0,
      alerts: [],
      firedReason: null,
    };
  }

  const thresholdK = Math.round(threshold / 1000);
  const nextIdle = (state.idleCashDays ?? 0) + 1;
  if (nextIdle < ENDLESS_V2_BALANCE.idleCashMaxDays) {
    const alerts: LocalizedText[] = [];
    if (nextIdle >= 5) {
      alerts.push({
        zh: `🏦 集团资金监控：账上闲置现金连续 ${nextIdle}/${ENDLESS_V2_BALANCE.idleCashMaxDays} 天超 ¥${threshold.toLocaleString()}，请尽快用于重资产投资！`,
        en: `🏦 Capital Audit: Cash >¥${thresholdK}k idle for ${nextIdle}/${ENDLESS_V2_BALANCE.idleCashMaxDays} days—invest in Heavy Assets soon!`,
      });
    }
    return {
      nextCash: state.cash,
      nextOwnerValuation: ownerVal,
      nextBoardTrust: trust,
      nextIdleCashDays: nextIdle,
      sweptAmount: 0,
      valuationCredit: 0,
      alerts,
      firedReason: null,
    };
  }

  // Trigger Group Capital Sweep!
  const sweptAmount = Math.floor(state.cash * ENDLESS_V2_BALANCE.idleCashSweepRatio);
  const valuationCredit = Math.floor(
    sweptAmount * ENDLESS_V2_BALANCE.idleCashValuationCreditRatio,
  );
  const nextCash = Math.round(state.cash - sweptAmount);
  const nextOwnerValuation = ownerVal + valuationCredit;
  const nextTrust = Math.max(0, trust - 1);

  return {
    nextCash,
    nextOwnerValuation,
    nextBoardTrust: nextTrust,
    nextIdleCashDays: 0,
    sweptAmount,
    valuationCredit,
    alerts: [
      {
        zh: `🚨 集团资金调拨：闲置现金超 ¥${threshold.toLocaleString()} 满 7 天，董事会强制抽调 ¥${sweptAmount.toLocaleString()}（仅 50% 计入身价 +¥${valuationCredit.toLocaleString()}），信任 -1！`,
        en: `🚨 Group Cash Sweep: Idle >¥${thresholdK}k for 7d! Board swept ¥${sweptAmount.toLocaleString()} (50% credited to Owner Valuation), Trust -1!`,
      },
    ],
    firedReason: nextTrust <= 0 ? 'idle_cash_trust_zero' : null,
  };
}

export interface BoardKpiHudSummary {
  rollingGopMargin: number | null;
  daysUntilNextCheck: number;
  boardTrust: number;
  maxBoardTrust: number;
  gopMinMargin: number;
  brandMinRating: number;
  consecutiveLossDays: number;
  maxConsecutiveLossDays: number;
  brandRedlineDays: number;
  maxBrandRedlineDays: number;
  idleCashDays: number;
  maxIdleCashDays: number;
  idleCashThreshold: number;
  idleCheckActive: boolean;
}

export function getBoardKpiHudSummary(
  state: Pick<
    GameState,
    | 'day'
    | 'rolling15dStats'
    | 'lastGopMargin'
    | 'boardTrust'
    | 'maxBoardTrust'
    | 'consecutiveLossDays'
    | 'brandRedlineDays'
    | 'idleCashDays'
    | 'hasStarRepositioning'
    | 'hasAnnexAcquired'
  > &
    Partial<Pick<GameState, 'amenities' | 'baseTotalRooms' | 'scenarioId'>>,
): BoardKpiHudSummary {
  const rolling = state.rolling15dStats ?? { grossRevenue: 0, netProfit: 0, daysCounted: 0 };
  const rollingGopMargin =
    rolling.daysCounted > 0 && rolling.grossRevenue > 0
      ? rolling.netProfit / rolling.grossRevenue
      : state.lastGopMargin ?? null;

  const cycleDay = ((Math.max(1, state.day) - 1) % 30) + 1;
  const mod15 = cycleDay % ENDLESS_V2_BALANCE.gopCheckIntervalDays;
  const daysUntilNextCheck =
    mod15 === 0 ? 0 : ENDLESS_V2_BALANCE.gopCheckIntervalDays - mod15;

  const brandMinRating = state.amenities?.hasGym
    ? Math.round((ENDLESS_V2_BALANCE.brandMinRating - 0.2) * 10) / 10
    : ENDLESS_V2_BALANCE.brandMinRating;

  return {
    rollingGopMargin,
    daysUntilNextCheck,
    boardTrust: state.boardTrust ?? ENDLESS_V2_BALANCE.initialBoardTrust,
    maxBoardTrust: state.maxBoardTrust ?? ENDLESS_V2_BALANCE.initialBoardTrust,
    gopMinMargin: ENDLESS_V2_BALANCE.gopMinMargin,
    brandMinRating,
    consecutiveLossDays: state.consecutiveLossDays ?? 0,
    maxConsecutiveLossDays: ENDLESS_V2_BALANCE.maxConsecutiveLossDays,
    brandRedlineDays: state.brandRedlineDays ?? 0,
    maxBrandRedlineDays: ENDLESS_V2_BALANCE.maxBrandRedlineDays,
    idleCashDays: state.idleCashDays ?? 0,
    maxIdleCashDays: ENDLESS_V2_BALANCE.idleCashMaxDays,
    idleCashThreshold: getScaledIdleCashThreshold(state),
    idleCheckActive: !(state.hasStarRepositioning && state.hasAnnexAcquired),
  };
}
