import {
  INITIAL_FC_PER_DAY,
  getDifficultyConfig,
  INITIAL_VC_PER_ROOM,
  MARKET_CONDITIONS,
  MAX_ADR,
  MIN_ADR,
  MIN_FAIR_PRICE_ANCHOR,
  MIN_VC_PER_ROOM,
  OTA_COMMISSION_RATE,
  STAFFING_MODES,
} from './constants';
import {
  getExpansionBonuses,
  getMaxMemberPool,
  getTotalRooms,
} from './expansions';
import type {
  ActiveBuff,
  DailyAuditResult,
  DailyDecision,
  DaySchedule,
  EventResolution,
  GameState,
  MarketConditionConfig,
  RatingReason,
  StaffingMode,
  UpgradeId,
} from './types';
import { UPGRADES } from './upgrades';

export interface ResolvedDayEffects {
  eventCashDelta: number;
  ratingDelta: number;
  fairPricePermanentDelta: number;
  memberPoolDelta: number;
  unavailableRoomsToday: number;
  freeRoomCountToday: number;
  extraFcToday: number;
  extraVcToday: number;
  otaTrafficMultToday: number;
  demandMultToday: number;
  otaCommissionDeltaToday: number;
}

export interface UpgradeBonusSummary {
  fairPriceBonus: number;
  vcReduction: number;
  dailyRatingBonus: number;
  memberConversionBonus: number;
  immuneNoise: boolean;
}

export interface BuffSummary {
  demandMult: number;
  memberDemandMult: number;
  vcDelta: number;
  fcDelta: number;
  fairPriceMod: number;
  otaCommissionDelta: number;
  otaTrafficMult: number;
  unavailableRooms: number;
  lockedAdrDiscount: number;
  conversionRateBonus: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function roundRating(val: number): number {
  return Math.round(clamp(val, 1.0, 5.0) * 100) / 100;
}

export function calculateBaseDemand(rating: number): number {
  const r = clamp(rating, 1.0, 5.0);
  if (r >= 3.0) {
    return 0.4 + (r - 3.0) * 0.11;
  }
  return Math.max(0.14, 0.4 - (3.0 - r) * 0.16);
}

export function getUpgradeBonuses(ownedUpgrades: UpgradeId[]): UpgradeBonusSummary {
  let fairPriceBonus = 0;
  let vcReduction = 0;
  let dailyRatingBonus = 0;
  let memberConversionBonus = 0;
  let immuneNoise = false;

  for (const id of ownedUpgrades) {
    const cfg = UPGRADES[id];
    if (!cfg) continue;
    fairPriceBonus += cfg.fairPriceBonus ?? 0;
    vcReduction += cfg.vcReduction ?? 0;
    dailyRatingBonus += cfg.dailyRatingBonus ?? 0;
    memberConversionBonus += cfg.memberConversionBonus ?? 0;
    if (cfg.immuneNoise) immuneNoise = true;
  }

  return {
    fairPriceBonus,
    vcReduction,
    dailyRatingBonus,
    memberConversionBonus,
    immuneNoise,
  };
}

export function getBuffSummary(activeBuffs: ActiveBuff[]): BuffSummary {
  let demandMult = 1.0;
  let memberDemandMult = 1.0;
  let vcDelta = 0;
  let fcDelta = 0;
  let fairPriceMod = 0;
  let otaCommissionDelta = 0;
  let otaTrafficMult = 1.0;
  let unavailableRooms = 0;
  let lockedAdrDiscount = 0;
  let conversionRateBonus = 0;

  for (const b of activeBuffs) {
    if (b.demandMultMod) demandMult *= 1 + b.demandMultMod;
    if (b.memberDemandMultMod) memberDemandMult *= 1 + b.memberDemandMultMod;
    if (b.vcDelta) vcDelta += b.vcDelta;
    if (b.fcDelta) fcDelta += b.fcDelta;
    if (b.fairPriceMod) fairPriceMod += b.fairPriceMod;
    if (b.otaCommissionDelta) otaCommissionDelta += b.otaCommissionDelta;
    if (b.otaTrafficMult !== undefined) otaTrafficMult *= b.otaTrafficMult;
    if (b.unavailableRooms) unavailableRooms += b.unavailableRooms;
    if (b.lockedAdrDiscount) {
      lockedAdrDiscount = Math.max(lockedAdrDiscount, b.lockedAdrDiscount);
    }
    if (b.conversionRateBonus) conversionRateBonus += b.conversionRateBonus;
  }

  return {
    demandMult: Math.max(0.2, demandMult),
    memberDemandMult: Math.max(0.2, memberDemandMult),
    vcDelta,
    fcDelta,
    fairPriceMod,
    otaCommissionDelta,
    otaTrafficMult: Math.max(0.1, otaTrafficMult),
    unavailableRooms,
    lockedAdrDiscount,
    conversionRateBonus,
  };
}

export function getEffectiveBaseFairPrice(state: GameState): number {
  const upg = getUpgradeBonuses(state.ownedUpgrades);
  const exp = getExpansionBonuses(state);
  const buff = getBuffSummary(state.activeBuffs);
  return Math.max(
    MIN_FAIR_PRICE_ANCHOR,
    state.fairPrice + upg.fairPriceBonus + exp.fairPriceBonus + buff.fairPriceMod,
  );
}

export function getMarketFairPrice(state: GameState, daySchedule: DaySchedule): number {
  const condition = MARKET_CONDITIONS[daySchedule.conditionId];
  const baseFair = getEffectiveBaseFairPrice(state);
  return Math.round((baseFair * condition.priceMult) / 5) * 5;
}

export function getEffectiveAdrCeiling(state: GameState, daySchedule: DaySchedule): number {
  const buff = getBuffSummary(state.activeBuffs);
  if (buff.lockedAdrDiscount <= 0) return MAX_ADR;
  const marketFair = getMarketFairPrice(state, daySchedule);
  return clamp(
    Math.floor((marketFair * (1 - buff.lockedAdrDiscount)) / 10) * 10,
    MIN_ADR,
    MAX_ADR,
  );
}

export function calculateElasticity(
  adr: number,
  marketFairPrice: number,
  condition: MarketConditionConfig,
  isMember: boolean,
): number {
  const delta = (adr - marketFairPrice) / Math.max(1, marketFairPrice);
  if (delta >= 0) {
    const dampener = isMember ? 0.72 : 1.0;
    return Math.exp(-dampener * condition.upElasticity * delta);
  }
  return 1 + 0.7 * (1 - Math.exp(condition.downElasticity * 2.2 * delta));
}

export function getPricingRiskTag(
  adr: number,
  marketFairPrice: number,
  condition: MarketConditionConfig,
  gougeBonus = 0,
): {
  level: 'dumping' | 'fair' | 'premium' | 'gouge';
  label: string;
  hint: string;
} {
  if (adr < marketFairPrice * 0.85) {
    return {
      level: 'dumping',
      label: '低价伤口碑',
      hint: '低于市场参考价 85%，容易引来低素质差评并拉低长期参考房价。',
    };
  }
  if (adr > marketFairPrice * (condition.gougeThreshold + gougeBonus)) {
    return {
      level: 'gouge',
      label: '涨价过猛风险',
      hint: '明显超出客人心理预期，容易被吐槽“太贵宰客”导致口碑大跌！',
    };
  }
  if (adr > marketFairPrice * 1.08) {
    return {
      level: 'premium',
      label: '高价多赚区间',
      hint: '趁客流旺季适度加价，能明显拉高每间房毛利。',
    };
  }
  return {
    level: 'fair',
    label: '价格合适',
    hint: '贴合今天市场预期，既能保入住又能稳步涨口碑。',
  };
}

export interface DecisionForecastPreview {
  totalRooms: number;
  marketFairPrice: number;
  adrCeiling: number;
  effectiveAdr: number;
  staffMode: StaffingMode;
  staffCostDelta: number;
  availableRooms: number;
  groupRooms: number;
  otaCap: number;
  reservedForMembers: number;
  estOtaDemand: number;
  estMemberDemand: number;
  estRoomsLow: number;
  estRoomsHigh: number;
  estOccLow: number;
  estOccHigh: number;
  estProfitLow: number;
  estProfitHigh: number;
  estRestaurantLow: number;
  estRestaurantHigh: number;
  estBranchProfit: number;
  risk: ReturnType<typeof getPricingRiskTag>;
}

function computeBranchProfit(
  branchBaseProfit: number,
  condition: MarketConditionConfig,
  rating: number,
): number {
  if (branchBaseProfit <= 0) return 0;
  return Math.round(
    branchBaseProfit *
      (0.72 + 0.36 * condition.demandMult) *
      (0.85 + 0.1 * Math.max(0, rating - 3.0)),
  );
}

export function estimateDecisionPreview(
  state: GameState,
  decision: DailyDecision,
): DecisionForecastPreview {
  const safeDay = clamp(Math.round(Number.isFinite(state.day) ? state.day : 1), 1, state.schedule.length);
  const daySchedule = state.schedule[safeDay - 1];
  const condition = MARKET_CONDITIONS[daySchedule.conditionId];
  const upg = getUpgradeBonuses(state.ownedUpgrades);
  const exp = getExpansionBonuses(state);
  const buff = getBuffSummary(state.activeBuffs);
  const totalRooms = Math.max(1, getTotalRooms(state));
  const safeRating = Number.isFinite(state.rating) ? clamp(state.rating, 1.0, 5.0) : 3.3;
  const safeMemberPool = Number.isFinite(state.memberPool) ? Math.max(0, state.memberPool) : 2.0;

  const staffMode: StaffingMode =
    decision.staffMode === 'lean' ||
    decision.staffMode === 'standard' ||
    decision.staffMode === 'premium'
      ? decision.staffMode
      : 'standard';
  const staffCostDelta = STAFFING_MODES[staffMode].fcDelta;
  const staffGougeBonus = staffMode === 'premium' ? 0.06 : 0;

  const marketFairPrice = Math.max(1, getMarketFairPrice(state, daySchedule));
  const adrCeiling = getEffectiveAdrCeiling(state, daySchedule);
  const rawAdr = Number.isFinite(decision.adr) ? decision.adr : marketFairPrice;
  const effectiveAdr = clamp(rawAdr, MIN_ADR, adrCeiling);
  const availableRooms = Math.max(0, totalRooms - buff.unavailableRooms);

  const groupRooms =
    decision.acceptGroup && daySchedule.groupOffer
      ? Math.min(availableRooms, daySchedule.groupOffer.rooms)
      : 0;
  const remAfterGroup = Math.max(0, availableRooms - groupRooms);
  const rawQuota = Number.isFinite(decision.otaQuota) ? decision.otaQuota : remAfterGroup;
  const otaCap = clamp(rawQuota, 0, remAfterGroup);
  const reservedForMembers = Math.max(0, remAfterGroup - otaCap);

  const baseDemand = calculateBaseDemand(safeRating);
  const eOta = calculateElasticity(effectiveAdr, marketFairPrice, condition, false);
  const eMember = calculateElasticity(effectiveAdr, marketFairPrice, condition, true);

  const estOtaDemand = Math.round(
    totalRooms * baseDemand * condition.demandMult * buff.demandMult * getDifficultyConfig(state.difficulty).demandMult * buff.otaTrafficMult * eOta,
  );
  const estMemberDemand = Math.round(
    safeMemberPool *
      (0.55 + 0.32 * condition.demandMult) *
      buff.demandMult *
      buff.memberDemandMult *
      eMember,
  );

  const branchProfit = computeBranchProfit(exp.branchBaseProfit, condition, safeRating);

  const calcNetForFactor = (factor: number) => {
    const otaDemandVar = Math.max(0, Math.round(estOtaDemand * factor));
    const memberDemandVar = Math.max(0, Math.round(estMemberDemand * factor));
    const otaSold = Math.min(remAfterGroup, otaCap, otaDemandVar);
    const memberSold = Math.min(Math.max(0, remAfterGroup - otaSold), memberDemandVar);
    const totalSold = groupRooms + otaSold + memberSold;
    const groupRev =
      groupRooms > 0 && daySchedule.groupOffer
        ? groupRooms * daySchedule.groupOffer.pricePerRoom
        : 0;
    const otaRev = otaSold * effectiveAdr;
    const memberRev = memberSold * effectiveAdr;
    const commRate = Math.max(0.05, OTA_COMMISSION_RATE + buff.otaCommissionDelta);
    const commission = Math.round(otaRev * commRate);
    const restaurantProfit = Math.round(totalSold * exp.restaurantProfitPerRoom);
    const effectiveVc = Math.max(
      MIN_VC_PER_ROOM,
      INITIAL_VC_PER_ROOM - upg.vcReduction + buff.vcDelta,
    );
    const vc = totalSold * effectiveVc;
    const fc = Math.max(0, INITIAL_FC_PER_DAY + getDifficultyConfig(state.difficulty).fcExtra + exp.extraFc + staffCostDelta + buff.fcDelta);
    const profit = Math.round(
      groupRev + otaRev + memberRev - commission + restaurantProfit + branchProfit - vc - fc,
    );
    return { totalSold, profit, restaurantProfit };
  };

  const low = calcNetForFactor(0.85);
  const high = calcNetForFactor(1.12);

  return {
    totalRooms,
    marketFairPrice,
    adrCeiling,
    effectiveAdr,
    staffMode,
    staffCostDelta,
    availableRooms,
    groupRooms,
    otaCap,
    reservedForMembers,
    estOtaDemand,
    estMemberDemand,
    estRoomsLow: Math.min(low.totalSold, high.totalSold),
    estRoomsHigh: Math.max(low.totalSold, high.totalSold),
    estOccLow: Math.min(low.totalSold, high.totalSold) / totalRooms,
    estOccHigh: Math.max(low.totalSold, high.totalSold) / totalRooms,
    estProfitLow: Math.min(low.profit, high.profit),
    estProfitHigh: Math.max(low.profit, high.profit),
    estRestaurantLow: Math.min(low.restaurantProfit, high.restaurantProfit),
    estRestaurantHigh: Math.max(low.restaurantProfit, high.restaurantProfit),
    estBranchProfit: branchProfit,
    risk: getPricingRiskTag(
      effectiveAdr,
      marketFairPrice,
      condition,
      exp.gougeBonus + staffGougeBonus,
    ),
  };
}

export const EMPTY_RESOLVED_EFFECTS: ResolvedDayEffects = {
  eventCashDelta: 0,
  ratingDelta: 0,
  fairPricePermanentDelta: 0,
  memberPoolDelta: 0,
  unavailableRoomsToday: 0,
  freeRoomCountToday: 0,
  extraFcToday: 0,
  extraVcToday: 0,
  otaTrafficMultToday: 1,
  demandMultToday: 1,
  otaCommissionDeltaToday: 0,
};

export function simulateDaySettlement(
  state: GameState,
  decision: DailyDecision,
  eventEffects: ResolvedDayEffects = EMPTY_RESOLVED_EFFECTS,
  eventResolution?: EventResolution,
  loanRepaidAmount = 0,
): {
  audit: DailyAuditResult;
  nextFairPrice: number;
  nextRating: number;
  nextMemberPool: number;
  nextCash: number;
} {
  const safeDay = clamp(Math.round(Number.isFinite(state.day) ? state.day : 1), 1, state.schedule.length);
  const daySchedule = state.schedule[safeDay - 1];
  const condition = MARKET_CONDITIONS[daySchedule.conditionId];
  const upg = getUpgradeBonuses(state.ownedUpgrades);
  const exp = getExpansionBonuses(state);
  const buff = getBuffSummary(state.activeBuffs);
  const totalRooms = Math.max(1, getTotalRooms(state));
  const maxMemberPool = getMaxMemberPool(state);

  const marketFairPrice = Math.max(1, getMarketFairPrice(state, daySchedule));
  const adrCeiling = getEffectiveAdrCeiling(state, daySchedule);
  const rawAdr = Number.isFinite(decision.adr) ? decision.adr : marketFairPrice;
  const effectiveAdr = clamp(rawAdr, MIN_ADR, adrCeiling);

  const baseAvailable = Math.max(
    0,
    totalRooms - buff.unavailableRooms - eventEffects.unavailableRoomsToday,
  );
  const compedRooms = Math.min(baseAvailable, eventEffects.freeRoomCountToday);
  const availableRooms = Math.max(0, baseAvailable - compedRooms);

  // Channel waterfall:
  // 1. Accepted group offer locks rooms first (0% platform commission)
  const groupOffer = daySchedule.groupOffer;
  const groupSold =
    decision.acceptGroup && groupOffer
      ? Math.min(availableRooms, groupOffer.rooms)
      : 0;
  const groupRevenue = groupSold > 0 && groupOffer ? groupSold * groupOffer.pricePerRoom : 0;

  const remAfterGroup = Math.max(0, availableRooms - groupSold);
  const rawQuota = Number.isFinite(decision.otaQuota) ? decision.otaQuota : remAfterGroup;
  const effectiveOtaQuota = clamp(rawQuota, 0, remAfterGroup);

  const safeRating = Number.isFinite(state.rating) ? clamp(state.rating, 1.0, 5.0) : 3.3;
  const baseDemand = calculateBaseDemand(safeRating);
  const eOta = calculateElasticity(effectiveAdr, marketFairPrice, condition, false);
  const eMember = calculateElasticity(effectiveAdr, marketFairPrice, condition, true);

  const totalDemandMult = buff.demandMult * eventEffects.demandMultToday * getDifficultyConfig(state.difficulty).demandMult;
  const totalOtaTrafficMult = buff.otaTrafficMult * eventEffects.otaTrafficMultToday;

  const safeMemberPool = Number.isFinite(state.memberPool) ? Math.max(0, state.memberPool) : 2.0;
  const otaDemand = Math.max(
    0,
    Math.round(totalRooms * baseDemand * condition.demandMult * totalDemandMult * totalOtaTrafficMult * eOta),
  );
  const memberDemand = Math.max(
    0,
    Math.round(
      safeMemberPool *
        (0.55 + 0.32 * condition.demandMult) *
        totalDemandMult *
        buff.memberDemandMult *
        eMember,
    ),
  );

  // 2. Platform channel books early up to quota cap
  const otaSold = Math.min(remAfterGroup, effectiveOtaQuota, otaDemand);
  const otaRevenue = otaSold * effectiveAdr;

  // 3. Returning guests book remaining available rooms with 0% commission
  const remAfterOta = Math.max(0, remAfterGroup - otaSold);
  const memberSold = Math.min(remAfterOta, memberDemand);
  const memberRevenue = memberSold * effectiveAdr;
  const memberTurnedAway = Math.max(0, memberDemand - memberSold);

  const roomsSold = groupSold + otaSold + memberSold;
  const occ = roomsSold / totalRooms;
  const revenue = groupRevenue + otaRevenue + memberRevenue;

  const effectiveCommRate = Math.max(
    0.05,
    OTA_COMMISSION_RATE + buff.otaCommissionDelta + eventEffects.otaCommissionDeltaToday,
  );
  const commission = Math.round(otaRevenue * effectiveCommRate);
  const commissionSavedByMembers = Math.round(memberRevenue * effectiveCommRate);

  const staffMode: StaffingMode =
    decision.staffMode === 'lean' ||
    decision.staffMode === 'standard' ||
    decision.staffMode === 'premium'
      ? decision.staffMode
      : 'standard';
  const staffCostDelta = STAFFING_MODES[staffMode].fcDelta;
  const staffGougeBonus = staffMode === 'premium' ? 0.06 : 0;

  const restaurantProfit = Math.round(roomsSold * exp.restaurantProfitPerRoom);
  const branchProfit = computeBranchProfit(exp.branchBaseProfit, condition, safeRating);

  const effectiveVcPerRoom = Math.max(
    MIN_VC_PER_ROOM,
    INITIAL_VC_PER_ROOM - upg.vcReduction + buff.vcDelta + eventEffects.extraVcToday,
  );
  const vc = (roomsSold + compedRooms) * effectiveVcPerRoom;
  const fc = Math.max(
    0,
    INITIAL_FC_PER_DAY + getDifficultyConfig(state.difficulty).fcExtra + exp.extraFc + staffCostDelta + buff.fcDelta + eventEffects.extraFcToday,
  );

  const operatingProfit = Math.round(
    revenue - commission + restaurantProfit + branchProfit - vc - fc,
  );
  const netCashChange = Math.round(operatingProfit + eventEffects.eventCashDelta - loanRepaidAmount);
  const baseCash = Number.isFinite(state.cash) ? state.cash : 0;
  const nextCash = Math.round(baseCash + netCashChange);
  const revPAR = Math.round(revenue / totalRooms);

  const ratingBreakdown: RatingReason[] = [];
  const safeFairAnchor = Number.isFinite(state.fairPrice) ? state.fairPrice : 300;
  let nextFairPrice = Math.max(
    MIN_FAIR_PRICE_ANCHOR,
    safeFairAnchor + eventEffects.fairPricePermanentDelta,
  );

  const effectiveGouge = condition.gougeThreshold + exp.gougeBonus + staffGougeBonus;

  if (effectiveAdr < marketFairPrice * 0.85 && otaSold + memberSold > 0) {
    ratingBreakdown.push({ label: '低价招揽拉低客群体验', delta: -0.08 });
    nextFairPrice = Math.max(MIN_FAIR_PRICE_ANCHOR, nextFairPrice - 3);
  } else if (
    effectiveAdr > marketFairPrice * effectiveGouge &&
    otaSold + memberSold > 0
  ) {
    const overRatio = effectiveAdr / (marketFairPrice * effectiveGouge);
    const gougePenalty = overRatio > 1.2 ? -0.28 : -0.18;
    ratingBreakdown.push({ label: '定价过高遭住客差评投诉', delta: gougePenalty });
  } else if (
    effectiveAdr <= marketFairPrice * 1.06 &&
    roomsSold >= 16 &&
    (state.ownedUpgrades.length >= 2 || (state.renovationLevel ?? 0) >= 1)
  ) {
    ratingBreakdown.push({ label: '价格公道且装修舒适获好评', delta: 0.04 });
  }

  if (groupSold > 0 && !upg.immuneNoise) {
    ratingBreakdown.push({ label: '团队客人夜间略喧哗影响评分', delta: -0.04 });
  }

  if (staffMode === 'lean' && occ >= 0.72) {
    ratingBreakdown.push({ label: '精简班次满房保洁忙不过来', delta: -0.08 });
  } else if (staffMode === 'premium' && roomsSold >= 14) {
    ratingBreakdown.push({ label: '金牌管家细致服务获好评', delta: 0.05 });
  }

  const passiveRatingGain = upg.dailyRatingBonus + exp.dailyRatingBonus;
  if (passiveRatingGain > 0) {
    ratingBreakdown.push({ label: '高品质设施与西餐厅日常加分', delta: passiveRatingGain });
  }

  const renoLv = state.renovationLevel ?? 0;
  if (renoLv === 0) {
    if (state.ownedUpgrades.length === 0) {
      ratingBreakdown.push({ label: '房间老旧折旧扣分（建议装修或升级）', delta: -0.04 });
    } else if (state.ownedUpgrades.length === 1) {
      ratingBreakdown.push({ label: '局部设施老化轻微扣分', delta: -0.02 });
    }
  }

  if (eventEffects.ratingDelta !== 0) {
    ratingBreakdown.push({ label: '突发事件口碑变化', delta: eventEffects.ratingDelta });
  }

  let rawRatingDelta = ratingBreakdown.reduce((acc, item) => acc + item.delta, 0);
  if (rawRatingDelta > 0 && safeRating >= 4.2) {
    rawRatingDelta = Math.round(rawRatingDelta * 0.35 * 100) / 100;
  } else if (rawRatingDelta > 0 && safeRating >= 3.9) {
    rawRatingDelta = Math.round(rawRatingDelta * 0.6 * 100) / 100;
  }
  const otaShare = roomsSold > 0 ? otaSold / roomsSold : 0;
  if (rawRatingDelta < 0 && otaShare >= 0.7 && eventEffects.ratingDelta <= 0) {
    const amplifiedExtra = Math.round(rawRatingDelta * 0.25 * 100) / 100;
    if (amplifiedExtra < 0) {
      ratingBreakdown.push({ label: '过度依赖平台放大差评影响', delta: amplifiedExtra });
      rawRatingDelta += amplifiedExtra;
    }
  }

  const nextRating = roundRating(safeRating + rawRatingDelta);
  const actualRatingDelta = Math.round((nextRating - safeRating) * 100) / 100;

  let memberPoolDelta = eventEffects.memberPoolDelta;
  const staffConvBonus = staffMode === 'premium' && roomsSold >= 14 ? 0.06 : 0;
  if (otaSold > 0 && (nextRating >= 3.7 || staffConvBonus > 0)) {
    const basePart =
      nextRating >= 3.7
        ? 0.035 +
          (nextRating - 3.7) * 0.02 +
          upg.memberConversionBonus +
          exp.memberConvBonus +
          buff.conversionRateBonus
        : 0;
    memberPoolDelta += otaSold * (basePart + staffConvBonus);
  }
  if (nextRating < 3.0) {
    memberPoolDelta -= 0.6;
  }
  const nextMemberPool =
    Math.round(clamp(safeMemberPool + memberPoolDelta, 1.0, maxMemberPool) * 10) / 10;
  const actualMemberDelta = Math.round((nextMemberPool - safeMemberPool) * 10) / 10;

  let coachingTip: string | undefined;
  if (memberTurnedAway >= 2 && otaSold >= 4) {
    const potentialSaved = Math.round(
      Math.min(memberTurnedAway, otaSold) * effectiveAdr * effectiveCommRate,
    );
    coachingTip = `今天有 ${memberTurnedAway} 位免抽成回头客因满房没住上！下次少给平台留点房，就能多省约 ¥${potentialSaved} 抽成。`;
  } else if (
    groupSold > 0 &&
    effectiveAdr > (groupOffer?.pricePerRoom ?? 0) * 1.45 &&
    roomsSold >= totalRooms - 2
  ) {
    coachingTip = `今天客流很旺，7折团单占用了 ${groupSold} 间高价房，少赚了不少散客钱。`;
  } else if (staffMode === 'lean' && occ >= 0.72) {
    coachingTip = `今天入住率达 ${Math.round(occ * 100)}%，精简班次保洁忙不过来扣了口碑；人多时切回「标准」或「管家」更划算！`;
  }

  const audit: DailyAuditResult = {
    day: state.day,
    conditionId: daySchedule.conditionId,
    marketFairPrice,
    adr: effectiveAdr,
    otaQuota: effectiveOtaQuota,
    staffMode,
    staffCostDelta,
    totalRooms,
    availableRooms,
    groupSold,
    groupRevenue,
    otaSold,
    otaRevenue,
    memberSold,
    memberRevenue,
    roomsSold,
    occ,
    revenue,
    commission,
    commissionSavedByMembers,
    restaurantProfit,
    branchProfit,
    vc,
    fc,
    operatingProfit,
    eventCashDelta: eventEffects.eventCashDelta,
    loanRepaidAmount,
    netCashChange,
    endingCash: nextCash,
    revPAR,
    ratingBefore: state.rating,
    ratingAfter: nextRating,
    ratingDelta: actualRatingDelta,
    ratingBreakdown,
    memberPoolBefore: state.memberPool,
    memberPoolAfter: nextMemberPool,
    memberPoolDelta: actualMemberDelta,
    memberTurnedAway,
    coachingTip,
    eventResolution,
  };

  return {
    audit,
    nextFairPrice,
    nextRating,
    nextMemberPool,
    nextCash,
  };
}
