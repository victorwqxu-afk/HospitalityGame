import { getAmenityDailyEffects, getAmenityFairPriceBonus } from '../data/amenities';
import { getEndlessTitleModifiers, hasEndlessTitle } from '../data/endlessTitles';
import {
  ENDLESS_V2_BALANCE,
  applySoftCap,
  getStarRepositioningDemandDecay,
} from '../data/endlessV2';
import { PERSONAS } from '../data/personas';
import { getRenovationClosedRooms, getRoomUpgradeBonuses } from '../data/roomUpgrades';
import { SCENARIOS, type ScenarioConfig } from '../data/scenarios';
import {
  ENDLESS_QUARTER_DEMAND_PRESSURE,
  INITIAL_FACILITY_CONDITION,
  INITIAL_FC_PER_DAY,
  INITIAL_OTA_SCORE,
  INITIAL_RATING,
  INITIAL_VC_PER_ROOM,
  MARKET_CONDITIONS,
  MAX_ADR,
  MIN_ADR,
  MIN_FAIR_PRICE_ANCHOR,
  MIN_OTA_COMMISSION_RATE,
  MIN_VC_PER_ROOM,
  OTA_COMMISSION_RATE,
  STAFFING_MODES,
  getDifficultyConfig,
  type DifficultyConfig,
} from './constants';
import { getEndlessDailyModifiers, type EndlessDailyModifiers } from './endlessSystem';
import {
  getExpansionBonuses,
  getMaxMemberPool,
  getTotalRooms,
} from './expansions';
import { getFnbRoomBonuses, simulateFnbDaily } from './fnbSystem';
import { calculateDailyEngineeringFee } from './maintenanceSystem';
import {
  getMemberAppConversionMult,
  getMemberAppDailyItOpex,
  getMemberAppPerkCost,
} from './memberAppSystem';
import {
  MEMBER_SYSTEM_CONFIG,
  calculateMemberNightSettlement,
  getMemberNaturalConversionMultiplier,
  shouldApplyMemberBacklash,
} from './memberSystem';
import {
  evaluateDailyOtaWeightUpdate,
  getEffectiveOtaExposure,
  type DailyOtaWeightUpdateResult,
} from './otaWeightSystem';
import type {
  ActiveBuff,
  ActiveModifier,
  DailyAuditResult,
  DailyDecision,
  DaySchedule,
  EventResolution,
  GameState,
  MarketConditionConfig,
  MarketConditionId,
  RatingReason,
  StaffingMode,
  UpgradeId,
} from './types';
import { UPGRADES } from './upgrades';

export interface ResolvedDayEffects {
  eventCashDelta: number;
  ratingDelta: number;
  otaScoreDelta: number;
  otaRelationDelta: number;
  facilityConditionDelta: number;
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
  demandDeltaSum: number;
  memberDemandMult: number;
  vcDelta: number;
  fcDelta: number;
  fairPriceMod: number;
  otaCommissionDelta: number;
  otaTrafficMult: number;
  unavailableRooms: number;
  lockedAdrDiscount: number;
  conversionRateBonus: number;
  tempClosedRooms: number;
  tempFcDelta: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function roundRating(val: number): number {
  return Math.round(clamp(val, 1.0, 5.0) * 100) / 100;
}

export function calculateBaseDemand(
  rating: number,
  reputationSensitivity = 1.0,
  quarter = 1,
): number {
  const r = clamp(rating, 1.0, 5.0);
  const slope = r >= 3.0 ? 0.2 : 0.3;
  const repEffect = (r - 4.0) * slope * reputationSensitivity;
  const competitionPenalty = Math.max(0, quarter - 1) * ENDLESS_QUARTER_DEMAND_PRESSURE;
  return clamp(0.65 + repEffect - competitionPenalty, 0.08, 1.25);
}

export function calculatePriceElasticity(
  adr: number,
  marketFairPrice: number,
  priceElasticity: number,
): number {
  const delta = (adr - marketFairPrice) / Math.max(1, marketFairPrice);
  return Math.exp(-priceElasticity * delta);
}

export function calculateElasticity(
  adr: number,
  marketFairPrice: number,
  priceElasticity: number,
  isLoyalMember: boolean,
  conditionId?: MarketConditionId,
): number {
  let adjustedK = priceElasticity;
  if (conditionId) {
    const cond = MARKET_CONDITIONS[conditionId];
    if (cond) {
      if (adr > marketFairPrice) {
        adjustedK *= cond.upElasticity / 2.2;
      } else if (adr < marketFairPrice) {
        adjustedK *= cond.downElasticity / 2.2;
      }
    }
  }
  const effectiveK =
    isLoyalMember && adr > marketFairPrice ? adjustedK * 0.78 : adjustedK;
  return calculatePriceElasticity(adr, marketFairPrice, effectiveK);
}

export function isOtaLocked(
  state: Pick<GameState, 'personaId' | 'day'> & Partial<Pick<GameState, 'activeEndlessTitles'>>,
): boolean {
  if (hasEndlessTitle({ activeEndlessTitles: state.activeEndlessTitles ?? [] }, 'ota_terminator')) {
    return true;
  }
  const persona = PERSONAS[state.personaId ?? 'auditor'];
  return Boolean(persona && persona.otaLockedUntilDay > 0 && state.day <= persona.otaLockedUntilDay);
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

export function getBuffSummary(
  activeBuffs: ActiveBuff[],
  activeModifiers: ActiveModifier[] = [],
): BuffSummary {
  let demandDeltaSum = 0;
  let memberDemandMult = 1.0;
  let vcDelta = 0;
  let fcDelta = 0;
  let fairPriceMod = 0;
  let otaCommissionDelta = 0;
  let otaTrafficMult = 1.0;
  let unavailableRooms = 0;
  let lockedAdrDiscount = 0;
  let conversionRateBonus = 0;
  let tempClosedRooms = 0;
  let tempFcDelta = 0;

  for (const b of activeBuffs) {
    if (b.demandMultMod) demandDeltaSum += b.demandMultMod;
    if (b.memberDemandMultMod) memberDemandMult += b.memberDemandMultMod;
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

  for (const m of activeModifiers) {
    if (m.tempClosedRooms) tempClosedRooms += m.tempClosedRooms;
    if (m.tempFcDelta) tempFcDelta += m.tempFcDelta;
    if (m.demandMultiplier !== undefined) demandDeltaSum += m.demandMultiplier - 1;
    if (m.otaTrafficMult !== undefined) otaTrafficMult *= m.otaTrafficMult;
    if (m.vcDelta) vcDelta += m.vcDelta;
    if (m.fairPriceMod) fairPriceMod += m.fairPriceMod;
    if (m.otaCommissionDelta) otaCommissionDelta += m.otaCommissionDelta;
  }

  return {
    demandMult: Math.max(0.2, 1 + demandDeltaSum),
    demandDeltaSum,
    memberDemandMult: Math.max(0.2, memberDemandMult),
    vcDelta,
    fcDelta,
    fairPriceMod,
    otaCommissionDelta,
    otaTrafficMult: Math.max(0.1, otaTrafficMult),
    unavailableRooms: unavailableRooms + tempClosedRooms,
    lockedAdrDiscount,
    conversionRateBonus,
    tempClosedRooms,
    tempFcDelta,
  };
}

export function computeCombinedDemandFactor(params: {
  daySchedule: DaySchedule;
  conditionDemandMult: number;
  scenario: ScenarioConfig;
  buff: BuffSummary;
  diff: DifficultyConfig;
  endless: EndlessDailyModifiers;
  eventDemandMult: number;
  starDecayPenalty: number;
  hasStarRepositioning: boolean;
  amenityDemandDelta?: number;
  fnbDemandDelta?: number;
  isMemberChannel?: boolean;
}): number {
  const {
    daySchedule,
    conditionDemandMult,
    scenario,
    buff,
    diff,
    endless,
    eventDemandMult,
    starDecayPenalty,
    hasStarRepositioning,
    amenityDemandDelta = 0,
    fnbDemandDelta = 0,
    isMemberChannel = false,
  } = params;

  const extremeWeatherMult =
    daySchedule.weather === 'extreme'
      ? daySchedule.isPeakEvent
        ? 0.78
        : scenario.demandCurve.extremeWeatherMultiplier
      : 1.0;

  const rawDayMult = daySchedule.dayDemandMultiplier ?? conditionDemandMult;
  const normalDayMult =
    daySchedule.weather === 'extreme'
      ? rawDayMult / Math.max(0.1, extremeWeatherMult)
      : rawDayMult;

  const effectiveDayBase = isMemberChannel
    ? 0.55 + 0.45 * normalDayMult
    : normalDayMult;

  const eventExtremeMult = eventDemandMult <= 0.65 ? eventDemandMult : 1.0;
  const normalEventDelta = eventDemandMult <= 0.65 ? 0 : eventDemandMult - 1;

  const sumOfDeltas =
    (effectiveDayBase - 1) +
    buff.demandDeltaSum +
    (diff.demandMult - 1) +
    (endless.demandMultiplier - 1) +
    normalEventDelta +
    amenityDemandDelta +
    fnbDemandDelta +
    (hasStarRepositioning ? ENDLESS_V2_BALANCE.starRepositioningDemandBonus : 0);

  const rawDemandFactor =
    Math.max(0.2, 1 + sumOfDeltas) *
    extremeWeatherMult *
    eventExtremeMult *
    Math.max(0.2, 1 - starDecayPenalty);

  return applySoftCap(
    rawDemandFactor,
    ENDLESS_V2_BALANCE.demandFactorSoftCap,
    ENDLESS_V2_BALANCE.demandFactorOverflowScale,
  );
}

export function getEffectiveBaseFairPrice(state: GameState): number {
  const upg = getUpgradeBonuses(state.ownedUpgrades);
  const exp = getExpansionBonuses(state);
  const totalRooms = Math.max(1, getTotalRooms(state));
  const roomUpg = getRoomUpgradeBonuses(state, totalRooms);
  const amenityFairBonus = getAmenityFairPriceBonus(state.amenities);
  const fallbackSchedule: DaySchedule = {
    day: state.day ?? 1,
    cycleDay: 1,
    weekdayIndex: 0,
    weekdayLabel: '周一',
    weekdayLabelI18n: { zh: '周一', en: 'Mon' },
    conditionId: 'weekday_normal',
    weather: 'sunny',
    dayDemandMultiplier: 1,
    isWeekend: false,
    isPeakEvent: false,
    morningHeadline: '',
    morningHeadlineI18n: { zh: '', en: '' },
  };
  const safeIdx = Math.min(Math.max(0, (state.day ?? 1) - 1), Math.max(0, (state.schedule?.length ?? 1) - 1));
  const todaySchedule = state.schedule?.[safeIdx] ?? fallbackSchedule;
  const fnbBonuses = getFnbRoomBonuses(state, todaySchedule);
  const buff = getBuffSummary(state.activeBuffs, state.activeModifiers ?? []);
  const endless = getEndlessDailyModifiers(state);
  const titleMods = getEndlessTitleModifiers(state);
  const starBonus = state.hasStarRepositioning
    ? ENDLESS_V2_BALANCE.starRepositioningFairPriceBonus
    : 0;
  const rawBonus =
    upg.fairPriceBonus +
    exp.fairPriceBonus +
    roomUpg.fairPriceBonus +
    amenityFairBonus +
    fnbBonuses.fairPriceBonus +
    buff.fairPriceMod +
    endless.pFairBonus;
  const cappedPosBonus = applySoftCap(
    Math.max(0, rawBonus),
    ENDLESS_V2_BALANCE.fairPriceBonusSoftCap,
    ENDLESS_V2_BALANCE.fairPriceBonusOverflowScale,
  );
  const netBonus = (rawBonus < 0 ? rawBonus : cappedPosBonus) + starBonus;
  return Math.max(
    MIN_FAIR_PRICE_ANCHOR,
    Math.round((state.fairPrice + netBonus) * titleMods.fairPriceMultiplier),
  );
}

export function getMarketFairPrice(state: GameState, daySchedule: DaySchedule): number {
  const condition = MARKET_CONDITIONS[daySchedule.conditionId];
  const baseFair = getEffectiveBaseFairPrice(state);
  return Math.round((baseFair * condition.priceMult) / 5) * 5;
}

export function getEffectiveAdrCeiling(state: GameState, daySchedule: DaySchedule): number {
  const buff = getBuffSummary(state.activeBuffs, state.activeModifiers ?? []);
  if (buff.lockedAdrDiscount <= 0) return MAX_ADR;
  const marketFair = getMarketFairPrice(state, daySchedule);
  return clamp(
    Math.floor((marketFair * (1 - buff.lockedAdrDiscount)) / 10) * 10,
    MIN_ADR,
    MAX_ADR,
  );
}

export function getPricingRiskTag(
  adr: number,
  marketFairPrice: number,
  condition: MarketConditionConfig,
  gougeBonus = 0,
): {
  level: 'dumping' | 'fair' | 'premium' | 'gouge';
  label: string;
  labelEn: string;
  hint: string;
  hintEn: string;
} {
  if (adr < marketFairPrice * 0.85) {
    return {
      level: 'dumping',
      label: '低价伤口碑',
      labelEn: 'Discount Risk',
      hint: '低于市场参考价 85%，容易引来低价差评并拉低公允房价锚点。',
      hintEn: 'Below 85% fair price; hurts guest quality & lowers future rate anchor.',
    };
  }
  if (adr > marketFairPrice * (condition.gougeThreshold + gougeBonus)) {
    return {
      level: 'gouge',
      label: '涨价过猛风险',
      labelEn: 'Overpriced Risk',
      hint: '明显超出客人心理预期，容易被吐槽“宰客”导致口碑大跌！',
      hintEn: 'Far above market expectations; high risk of gouge complaints.',
    };
  }
  if (adr > marketFairPrice * 1.08) {
    return {
      level: 'premium',
      label: '高价溢价区间',
      labelEn: 'Premium Margin',
      hint: '趁客流旺季适度加价，能明显拉高单房净贡献。',
      hintEn: 'Solid premium pricing on strong demand days.',
    };
  }
  return {
    level: 'fair',
    label: '价格合适',
    labelEn: 'Fair Rate',
    hint: '贴合今日市场公允价，入住与口碑平衡稳妥。',
    hintEn: 'Aligned with market expectations—healthy occupancy & reputation.',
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
  tempClosedRooms: number;
  renovationClosedRooms: number;
  otaLocked: boolean;
  groupRooms: number;
  otaCap: number;
  reservedForMembers: number;
  estOtaDemand: number;
  estMemberDemand: number;
  estWalkinDemand: number;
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

function getEffectiveDailyFc(
  state: GameState,
  expExtraFc: number,
  staffCostDelta: number,
  buff: BuffSummary,
  extraFcToday = 0,
  endlessFcMultiplier = 1,
): number {
  const persona = PERSONAS[state.personaId ?? 'auditor'];
  const diff = getDifficultyConfig(state.difficulty);
  const scenarioFc = state.baseFcPerDay ?? INITIAL_FC_PER_DAY;
  const inflation = state.inflationMultiplier ?? 1;
  const baseFc = Math.round(
    scenarioFc * persona.fcMultiplier * inflation * diff.fcMult * endlessFcMultiplier,
  );
  return Math.max(0, baseFc + expExtraFc + staffCostDelta + buff.fcDelta + buff.tempFcDelta + extraFcToday);
}

export function estimateDecisionPreview(
  state: GameState,
  decision: DailyDecision,
): DecisionForecastPreview {
  const safeDay = clamp(Math.round(Number.isFinite(state.day) ? state.day : 1), 1, state.schedule.length);
  const daySchedule = state.schedule[safeDay - 1];
  const scenario = SCENARIOS[state.scenarioId ?? 'old_town'];
  const condition = MARKET_CONDITIONS[daySchedule.conditionId];
  const upg = getUpgradeBonuses(state.ownedUpgrades);
  const exp = getExpansionBonuses(state);
  const buff = getBuffSummary(state.activeBuffs, state.activeModifiers ?? []);
  const diff = getDifficultyConfig(state.difficulty);
  const totalRooms = Math.max(1, getTotalRooms(state));
  const roomUpg = getRoomUpgradeBonuses(state, totalRooms);
  const safeRating = Number.isFinite(state.rating) ? clamp(state.rating, 1.0, 5.0) : INITIAL_RATING;
  const safeOtaScore = Number.isFinite(state.otaScore) ? clamp(state.otaScore, 1.0, 5.0) : INITIAL_OTA_SCORE;
  const memberChannelUnlocked = (state.memberAppState?.tier ?? 'none') !== 'none';
  const safeMemberPool = memberChannelUnlocked
    ? Number.isFinite(state.memberPool)
      ? Math.max(0, state.memberPool)
      : 0
    : 0;

  const staffMode: StaffingMode =
    decision.staffMode === 'lean' ||
    decision.staffMode === 'standard' ||
    decision.staffMode === 'premium'
      ? decision.staffMode
      : 'standard';
  const staffCostDelta = STAFFING_MODES[staffMode].fcDelta;
  const staffGougeBonus = staffMode === 'premium' ? 0.06 : 0;

  const titleMods = getEndlessTitleModifiers(state);
  const hasStar = Boolean(state.hasStarRepositioning);
  const starDecayPenalty = getStarRepositioningDemandDecay(state);

  const marketFairPrice = Math.max(1, getMarketFairPrice(state, daySchedule));
  const adrCeiling = getEffectiveAdrCeiling(state, daySchedule);
  const rawAdr = Number.isFinite(decision.adr) ? decision.adr : marketFairPrice;
  const effectiveAdr = clamp(rawAdr, MIN_ADR, adrCeiling);
  const renovationClosedRooms = getRenovationClosedRooms(
    state.renovationDowntimeQueue,
    safeDay,
    totalRooms,
  );
  const availableRooms = Math.max(0, totalRooms - buff.unavailableRooms - renovationClosedRooms);
  const otaLocked = isOtaLocked(state);

  const endless = getEndlessDailyModifiers(state, effectiveAdr, marketFairPrice);
  const otaExposure = getEffectiveOtaExposure(state);
  const amenityBase = getAmenityDailyEffects(state, daySchedule, 0);
  const fnbBonuses = getFnbRoomBonuses(state, daySchedule);

  const groupRooms =
    decision.acceptGroup && daySchedule.groupOffer
      ? Math.min(availableRooms, daySchedule.groupOffer.rooms)
      : 0;
  const remAfterGroup = Math.max(0, availableRooms - groupRooms);
  const rawQuota = otaLocked
    ? 0
    : Number.isFinite(decision.otaQuota)
      ? decision.otaQuota
      : remAfterGroup;
  const otaCap = otaLocked ? 0 : clamp(rawQuota, 0, remAfterGroup);
  const reservedForMembers = Math.max(0, remAfterGroup - otaCap);

  const baseDemand = clamp(
    calculateBaseDemand(safeRating, scenario.reputationSensitivity, state.quarter ?? 1) +
      endless.baseDemandDelta,
    0.08,
    1.6,
  );
  const effectiveElasticityK = Math.max(0.4, scenario.priceElasticity + endless.priceElasticityDelta);
  const eOta = calculateElasticity(
    effectiveAdr,
    marketFairPrice,
    effectiveElasticityK,
    false,
    daySchedule.conditionId,
  );
  const eMember = calculateElasticity(
    effectiveAdr,
    marketFairPrice,
    effectiveElasticityK,
    true,
    daySchedule.conditionId,
  );

  const otaScoreFactor = clamp(0.88 + (safeOtaScore - 3.6) * 0.08, 0.7, 1.15);
  const combinedDemandFactor = computeCombinedDemandFactor({
    daySchedule,
    conditionDemandMult: condition.demandMult,
    scenario,
    buff,
    diff,
    endless,
    eventDemandMult: 1,
    starDecayPenalty,
    hasStarRepositioning: hasStar,
    amenityDemandDelta: amenityBase.demandDelta,
    fnbDemandDelta: fnbBonuses.bundleDemandDelta,
    isMemberChannel: false,
  });
  const combinedMemberFactor = computeCombinedDemandFactor({
    daySchedule,
    conditionDemandMult: condition.demandMult,
    scenario,
    buff,
    diff,
    endless,
    eventDemandMult: 1,
    starDecayPenalty,
    hasStarRepositioning: hasStar,
    amenityDemandDelta: amenityBase.demandDelta,
    fnbDemandDelta: fnbBonuses.bundleDemandDelta,
    isMemberChannel: true,
  });
  const totalOtaTrafficMult =
    buff.otaTrafficMult * endless.otaTrafficMultiplier * otaExposure.exposureMult;

  const estOtaDemand = otaLocked
    ? 0
    : Math.max(
        0,
        Math.round(
          totalRooms *
            baseDemand *
            combinedDemandFactor *
            totalOtaTrafficMult *
            otaScoreFactor *
            eOta *
            0.72,
        ),
      );
  const estWalkinDemand = Math.max(
    0,
    Math.round(
      totalRooms *
        baseDemand *
        combinedDemandFactor *
        endless.directDemandMultiplier *
        eOta *
        (otaLocked ? 0.40 : 0.26),
    ),
  );
  const estMemberDemand = !memberChannelUnlocked
    ? 0
    : Math.max(
        0,
        Math.round(
          safeMemberPool *
            0.19 *
            combinedMemberFactor *
            endless.directDemandMultiplier *
            buff.memberDemandMult *
            titleMods.memberDemandMultiplier *
            eMember,
        ),
      );

  const estBranchProfit = (state.branches ?? []).reduce((sum, b) => {
    const dailyEst =
      b.daysOpen >= 5
        ? b.last5dProfitSummary / 5
        : b.daysOpen > 0
          ? b.cumulativeNetProfit / b.daysOpen
          : 0;
    return sum + Math.round(dailyEst);
  }, 0);
  const baseCommRate = state.baseOtaCommissionRate ?? OTA_COMMISSION_RATE;
  const baseVc = state.baseVcPerRoom ?? INITIAL_VC_PER_ROOM;
  const engineeringFee = calculateDailyEngineeringFee(state);
  const memberAppItOpex = getMemberAppDailyItOpex(state);
  const memberPerkUnitCost = getMemberAppPerkCost(state);
  const crmCost = state.isEndless && safeMemberPool > ENDLESS_V2_BALANCE.crmFreeMemberThreshold
    ? Math.round(
        Math.floor(
          (safeMemberPool - ENDLESS_V2_BALANCE.crmFreeMemberThreshold) *
            ENDLESS_V2_BALANCE.crmCostPerExtraMember,
        ) * titleMods.crmCostMultiplier,
      )
    : 0;

  const calcNetForFactor = (factor: number) => {
    const otaDemandVar = Math.max(0, Math.round(estOtaDemand * factor));
    const memberDemandVar = Math.max(0, Math.round(estMemberDemand * factor));
    const walkinDemandVar = Math.max(0, Math.round(estWalkinDemand * factor));

    const otaSold = Math.min(remAfterGroup, otaCap, otaDemandVar);
    const remAfterOta = Math.max(0, remAfterGroup - otaSold);
    const memberSold = Math.min(remAfterOta, memberDemandVar);
    const remAfterMem = Math.max(0, remAfterOta - memberSold);
    const walkinSold = Math.min(remAfterMem, walkinDemandVar);

    const regSold = groupRooms + otaSold + memberSold + walkinSold;
    const unsoldRooms = Math.max(0, availableRooms - regSold);
    const clearanceSold = endless.midnightClearance
      ? Math.floor(unsoldRooms * endless.midnightClearance.sellRatio)
      : 0;
    const totalSold = regSold + clearanceSold;

    const groupRev =
      groupRooms > 0 && daySchedule.groupOffer
        ? groupRooms * daySchedule.groupOffer.pricePerRoom
        : 0;
    const otaRev = otaSold * effectiveAdr;
    const memSettlement = calculateMemberNightSettlement({
      memberSold,
      effectiveAdr,
      prevMemberRoomNightsAcc: state.memberRoomNightsAcc ?? 0,
      memberCashflowFrozen: endless.memberCashflowFrozen,
      memberPerkCostPerRoom: memberPerkUnitCost,
    });
    const directRev = memSettlement.memberRevenue + walkinSold * effectiveAdr;
    const clearanceRev =
      clearanceSold > 0 && endless.midnightClearance
        ? clearanceSold * Math.round(marketFairPrice * endless.midnightClearance.priceRatioOfFair)
        : 0;

    const rawCommRate =
      baseCommRate +
      buff.otaCommissionDelta +
      endless.otaCommissionDelta +
      otaExposure.commissionDelta;
    const commFloor =
      buff.otaCommissionDelta < 0 || otaExposure.commissionDelta < 0
        ? 0.06
        : MIN_OTA_COMMISSION_RATE;
    const uncappedComm = Math.max(commFloor, rawCommRate);
    const commRate =
      endless.otaCommissionCap !== null
        ? Math.min(uncappedComm, endless.otaCommissionCap)
        : uncappedComm;
    const commission = Math.round(otaRev * commRate);

    const fnbRes = simulateFnbDaily(state, daySchedule, totalSold, totalRooms);
    const restaurantProfit = fnbRes.fnbNetProfit;
    const ancillaryProfit = Math.round(totalSold * endless.ancillaryRevenuePerRoom);
    const amenityForRun = getAmenityDailyEffects(state, daySchedule, totalSold);
    const roomRevenue = groupRev + otaRev + directRev + clearanceRev;
    const turnoverRent = state.isEndless
      ? Math.round(roomRevenue * ENDLESS_V2_BALANCE.turnoverRentRate)
      : 0;
    const ffeReserve = state.isEndless
      ? Math.round(roomRevenue * ENDLESS_V2_BALANCE.ffeReserveRate)
      : 0;
    const effectiveVc = Math.max(
      MIN_VC_PER_ROOM,
      Math.round((baseVc - upg.vcReduction + buff.vcDelta + endless.vcDeltaPerRoom) * roomUpg.vcMultiplier),
    );
    const vc = totalSold * effectiveVc;
    const fc = getEffectiveDailyFc(
      state,
      exp.extraFc,
      staffCostDelta,
      buff,
      0,
      endless.fcMultiplier,
    );
    const profit = Math.round(
      roomRevenue +
        fnbRes.fnbNetProfit +
        estBranchProfit +
        ancillaryProfit +
        amenityForRun.amenityRevenue -
        commission -
        vc -
        fc -
        turnoverRent -
        ffeReserve -
        engineeringFee -
        memberAppItOpex -
        crmCost -
        memSettlement.memberPerkCost -
        amenityForRun.dailyOpex,
    );
    return { totalSold, profit, restaurantProfit };
  };

  const low = calcNetForFactor(0.86);
  const high = calcNetForFactor(1.12);

  return {
    totalRooms,
    marketFairPrice,
    adrCeiling,
    effectiveAdr,
    staffMode,
    staffCostDelta,
    availableRooms,
    tempClosedRooms: buff.tempClosedRooms + renovationClosedRooms,
    renovationClosedRooms,
    otaLocked,
    groupRooms,
    otaCap,
    reservedForMembers,
    estOtaDemand,
    estMemberDemand,
    estWalkinDemand,
    estRoomsLow: Math.min(low.totalSold, high.totalSold),
    estRoomsHigh: Math.max(low.totalSold, high.totalSold),
    estOccLow: Math.min(low.totalSold, high.totalSold) / totalRooms,
    estOccHigh: Math.max(low.totalSold, high.totalSold) / totalRooms,
    estProfitLow: Math.min(low.profit, high.profit),
    estProfitHigh: Math.max(low.profit, high.profit),
    estRestaurantLow: Math.min(low.restaurantProfit, high.restaurantProfit),
    estRestaurantHigh: Math.max(low.restaurantProfit, high.restaurantProfit),
    estBranchProfit,
    risk: getPricingRiskTag(
      effectiveAdr,
      marketFairPrice,
      condition,
      exp.gougeBonus + staffGougeBonus + (hasStar ? ENDLESS_V2_BALANCE.starRepositioningGougeBonus : 0),
    ),
  };
}

export const EMPTY_RESOLVED_EFFECTS: ResolvedDayEffects = {
  eventCashDelta: 0,
  ratingDelta: 0,
  otaScoreDelta: 0,
  otaRelationDelta: 0,
  facilityConditionDelta: 0,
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

export interface DaySettlementExtraCash {
  loanRepaidAmount?: number;
  receivableCollectedAmount?: number;
  deferredBillPaidAmount?: number;
  otaCommitmentPenalty?: number;
  branchSettlementCash?: number;
}

export function simulateDaySettlement(
  state: GameState,
  decision: DailyDecision,
  eventEffects: ResolvedDayEffects = EMPTY_RESOLVED_EFFECTS,
  eventResolution?: EventResolution,
  extraCash: number | DaySettlementExtraCash = 0,
): {
  audit: DailyAuditResult;
  nextFairPrice: number;
  nextRating: number;
  nextOtaScore: number;
  nextOtaRelation: number;
  nextFacilityCondition: number;
  nextMemberPool: number;
  nextCash: number;
  nextMemberRoomNightsAcc: number;
  nextFnbPremadeRisk: number;
  nextFnbStarChefDaysActive: number;
  otaWeightUpdate: DailyOtaWeightUpdateResult;
} {
  const cashMeta: DaySettlementExtraCash =
    typeof extraCash === 'number' ? { loanRepaidAmount: extraCash } : extraCash;
  const loanRepaidAmount = cashMeta.loanRepaidAmount ?? 0;
  const receivableCollectedAmount = cashMeta.receivableCollectedAmount ?? 0;
  const deferredBillPaidAmount = cashMeta.deferredBillPaidAmount ?? 0;
  const otaCommitmentPenalty = cashMeta.otaCommitmentPenalty ?? 0;
  const branchSettlementCash = cashMeta.branchSettlementCash ?? 0;

  const safeDay = clamp(Math.round(Number.isFinite(state.day) ? state.day : 1), 1, state.schedule.length);
  const daySchedule = state.schedule[safeDay - 1];
  const scenario = SCENARIOS[state.scenarioId ?? 'old_town'];
  const persona = PERSONAS[state.personaId ?? 'auditor'];
  const condition = MARKET_CONDITIONS[daySchedule.conditionId];
  const upg = getUpgradeBonuses(state.ownedUpgrades);
  const exp = getExpansionBonuses(state);
  const buff = getBuffSummary(state.activeBuffs, state.activeModifiers ?? []);
  const diff = getDifficultyConfig(state.difficulty);
  const totalRooms = Math.max(1, getTotalRooms(state));
  const roomUpg = getRoomUpgradeBonuses(state, totalRooms);
  const maxMemberPool = getMaxMemberPool(state);

  const titleMods = getEndlessTitleModifiers(state);
  const hasStar = Boolean(state.hasStarRepositioning);
  const starDecayPenalty = getStarRepositioningDemandDecay(state);

  const marketFairPrice = Math.max(1, getMarketFairPrice(state, daySchedule));
  const adrCeiling = getEffectiveAdrCeiling(state, daySchedule);
  const rawAdr = Number.isFinite(decision.adr) ? decision.adr : marketFairPrice;
  const effectiveAdr = clamp(rawAdr, MIN_ADR, adrCeiling);

  const endless = getEndlessDailyModifiers(state, effectiveAdr, marketFairPrice);
  const otaExposure = getEffectiveOtaExposure(state);
  const amenityPreview = getAmenityDailyEffects(state, daySchedule, 0);
  const fnbBonuses = getFnbRoomBonuses(state, daySchedule);

  const renovationClosedRooms = getRenovationClosedRooms(
    state.renovationDowntimeQueue,
    safeDay,
    totalRooms,
  );
  const baseAvailable = Math.max(
    0,
    totalRooms - buff.unavailableRooms - renovationClosedRooms - eventEffects.unavailableRoomsToday,
  );
  const compedRooms = Math.min(baseAvailable, eventEffects.freeRoomCountToday);
  const availableRooms = Math.max(0, baseAvailable - compedRooms);

  const otaLocked = isOtaLocked(state);

  const groupOffer = daySchedule.groupOffer;
  const groupSold =
    decision.acceptGroup && groupOffer
      ? Math.min(availableRooms, groupOffer.rooms)
      : 0;
  const groupRevenue = groupSold > 0 && groupOffer ? groupSold * groupOffer.pricePerRoom : 0;

  const remAfterGroup = Math.max(0, availableRooms - groupSold);
  const rawQuota = otaLocked
    ? 0
    : Number.isFinite(decision.otaQuota)
      ? decision.otaQuota
      : remAfterGroup;
  const effectiveOtaQuota = otaLocked ? 0 : clamp(rawQuota, 0, remAfterGroup);

  const safeRating = Number.isFinite(state.rating) ? clamp(state.rating, 1.0, 5.0) : INITIAL_RATING;
  const safeOtaScore = Number.isFinite(state.otaScore) ? clamp(state.otaScore, 1.0, 5.0) : INITIAL_OTA_SCORE;
  const safeOtaRel = Number.isFinite(state.otaRelation) ? clamp(state.otaRelation, 0, 100) : 60;
  const facilityBefore = Number.isFinite(state.facilityCondition)
    ? clamp(state.facilityCondition, 0, 100)
    : INITIAL_FACILITY_CONDITION;

  const baseDemand = clamp(
    calculateBaseDemand(safeRating, scenario.reputationSensitivity, state.quarter ?? 1) +
      endless.baseDemandDelta,
    0.08,
    1.6,
  );
  const effectiveElasticityK = Math.max(0.4, scenario.priceElasticity + endless.priceElasticityDelta);
  const eOta = calculateElasticity(
    effectiveAdr,
    marketFairPrice,
    effectiveElasticityK,
    false,
    daySchedule.conditionId,
  );
  const eMember = calculateElasticity(
    effectiveAdr,
    marketFairPrice,
    effectiveElasticityK,
    true,
    daySchedule.conditionId,
  );

  const otaScoreFactor = clamp(0.88 + (safeOtaScore - 3.6) * 0.08, 0.7, 1.15);
  const combinedDemandFactor = computeCombinedDemandFactor({
    daySchedule,
    conditionDemandMult: condition.demandMult,
    scenario,
    buff,
    diff,
    endless,
    eventDemandMult: eventEffects.demandMultToday,
    starDecayPenalty,
    hasStarRepositioning: hasStar,
    amenityDemandDelta: amenityPreview.demandDelta,
    fnbDemandDelta: fnbBonuses.bundleDemandDelta,
    isMemberChannel: false,
  });
  const combinedMemberFactor = computeCombinedDemandFactor({
    daySchedule,
    conditionDemandMult: condition.demandMult,
    scenario,
    buff,
    diff,
    endless,
    eventDemandMult: eventEffects.demandMultToday,
    starDecayPenalty,
    hasStarRepositioning: hasStar,
    amenityDemandDelta: amenityPreview.demandDelta,
    fnbDemandDelta: fnbBonuses.bundleDemandDelta,
    isMemberChannel: true,
  });
  const totalOtaTrafficMult =
    buff.otaTrafficMult *
    eventEffects.otaTrafficMultToday *
    endless.otaTrafficMultiplier *
    otaExposure.exposureMult;

  const memberChannelUnlocked = (state.memberAppState?.tier ?? 'none') !== 'none';
  const safeMemberPool = memberChannelUnlocked
    ? Number.isFinite(state.memberPool)
      ? Math.max(0, state.memberPool)
      : 0
    : 0;
  const otaDemand = otaLocked
    ? 0
    : Math.max(
        0,
        Math.round(
          totalRooms *
            baseDemand *
            combinedDemandFactor *
            totalOtaTrafficMult *
            otaScoreFactor *
            eOta *
            0.72,
        ),
      );
  const walkinDemand = Math.max(
    0,
    Math.round(
      totalRooms *
        baseDemand *
        combinedDemandFactor *
        endless.directDemandMultiplier *
        eOta *
        (otaLocked ? 0.40 : 0.26),
    ),
  );
  const memberDemand = !memberChannelUnlocked
    ? 0
    : Math.max(
        0,
        Math.round(
          safeMemberPool *
            0.19 *
            combinedMemberFactor *
            endless.directDemandMultiplier *
            buff.memberDemandMult *
            titleMods.memberDemandMultiplier *
            eMember,
        ),
      );

  // Channel waterfall: Group -> OTA -> Loyal Members -> Direct Walk-in -> Midnight Clearance
  const otaSold = otaLocked ? 0 : Math.min(remAfterGroup, effectiveOtaQuota, otaDemand);
  const otaRevenue = otaSold * effectiveAdr;

  const remAfterOta = Math.max(0, remAfterGroup - otaSold);
  const memberSold = Math.min(remAfterOta, memberDemand);
  const memberPerkUnitCost = getMemberAppPerkCost(state);
  const memberSettlement = calculateMemberNightSettlement({
    memberSold,
    effectiveAdr,
    prevMemberRoomNightsAcc: state.memberRoomNightsAcc ?? 0,
    memberCashflowFrozen: endless.memberCashflowFrozen,
    memberPerkCostPerRoom: memberPerkUnitCost,
  });
  const memberRevenue = memberSettlement.memberRevenue;
  const memberTurnedAway = Math.max(0, memberDemand - memberSold);

  const remAfterMembers = Math.max(0, remAfterOta - memberSold);
  const walkinSold = Math.min(remAfterMembers, walkinDemand);
  const walkinRevenue = walkinSold * effectiveAdr;

  const regularRoomsSold = groupSold + otaSold + memberSold + walkinSold;
  const unsoldRooms = Math.max(0, availableRooms - regularRoomsSold);
  const clearanceSold = endless.midnightClearance
    ? Math.floor(unsoldRooms * endless.midnightClearance.sellRatio)
    : 0;
  const clearancePrice = endless.midnightClearance
    ? Math.round(marketFairPrice * endless.midnightClearance.priceRatioOfFair)
    : 0;
  const clearanceRevenue = clearanceSold * clearancePrice;

  const roomsSold = regularRoomsSold + clearanceSold;
  const occ = roomsSold / totalRooms;
  const revenue = groupRevenue + otaRevenue + memberRevenue + walkinRevenue + clearanceRevenue;

  const baseCommRate = state.baseOtaCommissionRate ?? OTA_COMMISSION_RATE;
  const rawCommRate =
    baseCommRate +
    buff.otaCommissionDelta +
    eventEffects.otaCommissionDeltaToday +
    endless.otaCommissionDelta +
    otaExposure.commissionDelta;
  const commFloor =
    buff.otaCommissionDelta < 0 ||
    eventEffects.otaCommissionDeltaToday < 0 ||
    otaExposure.commissionDelta < 0
      ? 0.06
      : MIN_OTA_COMMISSION_RATE;
  const uncappedCommRate = Math.max(commFloor, rawCommRate);
  const effectiveCommRate =
    endless.otaCommissionCap !== null
      ? Math.min(uncappedCommRate, endless.otaCommissionCap)
      : uncappedCommRate;
  const commission = Math.round(otaRevenue * effectiveCommRate);
  const commissionSavedByMembers = Math.round(
    (memberRevenue + walkinRevenue) * effectiveCommRate,
  );

  const staffMode: StaffingMode =
    decision.staffMode === 'lean' ||
    decision.staffMode === 'standard' ||
    decision.staffMode === 'premium'
      ? decision.staffMode
      : 'standard';
  const staffCostDelta = STAFFING_MODES[staffMode].fcDelta;
  const staffGougeBonus = staffMode === 'premium' ? 0.06 : 0;

  const fnbRes = simulateFnbDaily(state, daySchedule, roomsSold, totalRooms);
  const restaurantProfit = fnbRes.fnbNetProfit;
  const branchProfit = branchSettlementCash;
  const ancillaryProfit = Math.round(roomsSold * endless.ancillaryRevenuePerRoom);
  const amenityEffects = getAmenityDailyEffects(state, daySchedule, roomsSold);
  const amenityRevenue = amenityEffects.amenityRevenue;
  const amenityOpex = amenityEffects.dailyOpex;

  const grossRevenue =
    revenue + fnbRes.fnbRevenue + Math.max(0, branchSettlementCash) + ancillaryProfit + amenityRevenue;

  const baseVc = state.baseVcPerRoom ?? INITIAL_VC_PER_ROOM;
  const effectiveVcPerRoom = Math.max(
    MIN_VC_PER_ROOM,
    Math.round(
      (baseVc - upg.vcReduction + buff.vcDelta + eventEffects.extraVcToday + endless.vcDeltaPerRoom) *
        roomUpg.vcMultiplier,
    ),
  );
  const vc = (roomsSold + compedRooms) * effectiveVcPerRoom;
  const fc = getEffectiveDailyFc(
    state,
    exp.extraFc,
    staffCostDelta,
    buff,
    eventEffects.extraFcToday,
    endless.fcMultiplier,
  );

  const turnoverRent = state.isEndless
    ? Math.round(revenue * ENDLESS_V2_BALANCE.turnoverRentRate)
    : 0;
  const ffeReserve = state.isEndless
    ? Math.round(revenue * ENDLESS_V2_BALANCE.ffeReserveRate)
    : 0;
  const engineeringFee = calculateDailyEngineeringFee(state);
  const memberAppItOpex = getMemberAppDailyItOpex(state);
  const baseCrmCost =
    state.isEndless && safeMemberPool > ENDLESS_V2_BALANCE.crmFreeMemberThreshold
      ? Math.floor(
          (safeMemberPool - ENDLESS_V2_BALANCE.crmFreeMemberThreshold) *
            ENDLESS_V2_BALANCE.crmCostPerExtraMember,
        )
      : 0;
  const crmMaintenanceCost = state.isEndless
    ? Math.round(baseCrmCost * titleMods.crmCostMultiplier)
    : 0;
  const memberPerkCost = memberSettlement.memberPerkCost;

  const operatingProfit = Math.round(
    revenue +
      fnbRes.fnbNetProfit +
      branchSettlementCash +
      ancillaryProfit +
      amenityRevenue -
      commission -
      vc -
      fc -
      turnoverRent -
      ffeReserve -
      engineeringFee -
      memberAppItOpex -
      crmMaintenanceCost -
      memberPerkCost -
      amenityOpex,
  );

  const otaUpdate = evaluateDailyOtaWeightUpdate(state, {
    daySchedule,
    availableRooms,
    effectiveOtaQuota,
    otaSold,
  });

  const netCashChange = Math.round(
    operatingProfit +
      eventEffects.eventCashDelta +
      receivableCollectedAmount -
      deferredBillPaidAmount -
      loanRepaidAmount -
      otaCommitmentPenalty -
      otaUpdate.breachPenalty,
  );
  const baseCash = Number.isFinite(state.cash) ? state.cash : 0;
  const nextCash = Math.round(baseCash + netCashChange);
  const revPAR = Math.round(revenue / totalRooms);
  const trevPAR = Math.round((revenue + fnbRes.fnbRevenue + amenityRevenue) / totalRooms);

  // Facility wear & tear (driven by scenario, persona & Endless Q2+ 1.3x acceleration, capped at 5.5%/day)
  const renoLv = state.renovationLevel ?? 0;
  const renoProtection = renoLv >= 3 ? 0.72 : renoLv === 2 ? 0.85 : 1.0;
  const endlessWearMult = state.isEndless
    ? ENDLESS_V2_BALANCE.endlessFacilityDecayMultiplier * endless.facilityDecayMultiplier
    : endless.facilityDecayMultiplier;
  const rawDailyWear =
    (1.2 + occ * 0.9) *
    scenario.facilityDecayMultiplier *
    persona.facilityDecayMultiplier *
    renoProtection *
    endlessWearMult;
  const dailyWear = Math.min(5.5, rawDailyWear);
  const nextFacilityCondition =
    Math.round(clamp(facilityBefore - dailyWear + eventEffects.facilityConditionDelta, 0, 100) * 10) /
    10;

  const ratingBreakdown: RatingReason[] = [];
  const safeFairAnchor = Number.isFinite(state.fairPrice) ? state.fairPrice : scenario.initialFairPrice;
  let nextFairPrice = Math.max(
    MIN_FAIR_PRICE_ANCHOR,
    safeFairAnchor + eventEffects.fairPricePermanentDelta,
  );

  const effectiveGouge =
    condition.gougeThreshold +
    exp.gougeBonus +
    staffGougeBonus +
    (hasStar ? ENDLESS_V2_BALANCE.starRepositioningGougeBonus : 0);
  const dumpingThreshold = endless.lowPriceBonusApplied ? 0.72 : 0.85;

  if (effectiveAdr < marketFairPrice * dumpingThreshold && otaSold + memberSold + walkinSold > 0) {
    ratingBreakdown.push({
      label: '低价招揽拉低客群体验',
      labelI18n: { zh: '低价招揽拉低客群体验', en: 'Heavy discounting lowered guest quality' },
      delta: -0.08,
    });
    nextFairPrice = Math.max(MIN_FAIR_PRICE_ANCHOR, nextFairPrice - 3);
  } else if (
    effectiveAdr > marketFairPrice * effectiveGouge &&
    otaSold + memberSold + walkinSold > 0
  ) {
    const overRatio = effectiveAdr / (marketFairPrice * effectiveGouge);
    const gougePenalty = overRatio > 1.2 ? -0.28 : -0.18;
    ratingBreakdown.push({
      label: '定价过高遭住客差评投诉',
      labelI18n: { zh: '定价过高遭住客差评投诉', en: 'Overpricing sparked guest complaints' },
      delta: gougePenalty,
    });
  } else if (
    effectiveAdr <= marketFairPrice * 1.06 &&
    roomsSold >= Math.round(totalRooms * 0.5) &&
    (state.ownedUpgrades.length >= 2 || renoLv >= 1 || roomUpg.totalUpgradedRooms >= 10)
  ) {
    ratingBreakdown.push({
      label: '价格公道且装修舒适获好评',
      labelI18n: { zh: '价格公道且装修舒适获好评', en: 'Fair rate & cozy rooms earned praise' },
      delta: 0.04,
    });
  }

  const effectiveNoiseImmune = upg.immuneNoise || roomUpg.immuneNoise;
  const groupNoiseMishap = groupSold > 0 && !effectiveNoiseImmune;
  if (groupNoiseMishap) {
    ratingBreakdown.push({
      label: '团队客人夜间略喧哗影响评分',
      labelI18n: { zh: '团队客人夜间略喧哗影响评分', en: 'Tour group chatter disturbed neighbors' },
      delta: -0.04,
    });
  }

  const leanOccThreshold = titleMods.staffMoraleSensitive ? 0.6 : 0.72;
  const leanPenalty = titleMods.staffMoraleSensitive ? -0.12 : -0.08;
  const leanMishap = staffMode === 'lean' && occ >= leanOccThreshold;
  if (leanMishap) {
    ratingBreakdown.push({
      label: '精简班次满房保洁忙不过来',
      labelI18n: { zh: '精简班次满房保洁忙不过来', en: 'Lean housekeeping overloaded at high occ' },
      delta: leanPenalty,
    });
  } else if (staffMode === 'premium' && roomsSold >= 14) {
    ratingBreakdown.push({
      label: '金牌管家细致服务获好评',
      labelI18n: { zh: '金牌管家细致服务获好评', en: 'Butler concierge service wowed guests' },
      delta: 0.05,
    });
  }

  const passiveRatingGain = upg.dailyRatingBonus + exp.dailyRatingBonus;
  if (passiveRatingGain > 0) {
    ratingBreakdown.push({
      label: '公区升级与翻新舒适加分',
      labelI18n: { zh: '公区升级与翻新舒适加分', en: 'Public upgrades & decor boosted stay' },
      delta: passiveRatingGain,
    });
  }

  if (fnbRes.dailyRatingDelta !== 0) {
    ratingBreakdown.push({
      label:
        fnbRes.dailyRatingDelta > 0
          ? '西餐厅品质与冷链现做加分'
          : '西餐厅预制菜体验略拖口碑',
      labelI18n: {
        zh:
          fnbRes.dailyRatingDelta > 0
            ? '西餐厅品质与冷链现做加分'
            : '西餐厅预制菜体验略拖口碑',
        en:
          fnbRes.dailyRatingDelta > 0
            ? 'Bistro dining & fresh kitchen boosted stay'
            : 'Premade F&B quality slightly dragged rating',
      },
      delta: fnbRes.dailyRatingDelta,
    });
  }

  if (endless.dailyReputationDrift !== 0) {
    ratingBreakdown.push({
      label: '全员推销策略引发部分住客反感',
      labelI18n: { zh: '激进推销策略引起住客反感', en: 'Aggressive upsell policy annoyed guests' },
      delta: endless.dailyReputationDrift,
    });
  }

  if (amenityEffects.publicPassRatingDelta < 0) {
    ratingBreakdown.push({
      label: '对外月卡引发住客拥挤吐槽',
      labelI18n: {
        zh: '对外月卡引发住客拥挤吐槽',
        en: 'Public club passes felt crowded to guests',
      },
      delta: amenityEffects.publicPassRatingDelta,
    });
  }

  if (nextFacilityCondition < 30) {
    ratingBreakdown.push({
      label: '设施严重老化扣口碑（请及时维护或重装）',
      labelI18n: { zh: '设施严重老化扣口碑（请维护/重装）', en: 'Worn-out facilities hurt rating (maintain soon)' },
      delta: -0.08,
    });
  } else if (nextFacilityCondition < 50) {
    ratingBreakdown.push({
      label: '设施略显陈旧轻微扣分',
      labelI18n: { zh: '设施略显陈旧轻微扣分', en: 'Aging hardware slight rating drag' },
      delta: -0.04,
    });
  } else if (renoLv === 0 && state.ownedUpgrades.length === 0 && roomUpg.totalUpgradedRooms === 0) {
    ratingBreakdown.push({
      label: '老店基础硬件略折旧（建议升级设施）',
      labelI18n: { zh: '基础硬件轻微折旧（建议升级）', en: 'Baseline room wear (upgrades recommended)' },
      delta: -0.02,
    });
  }

  if (eventEffects.ratingDelta !== 0) {
    ratingBreakdown.push({
      label: '突发事件口碑变化',
      labelI18n: { zh: '突发事件口碑变化', en: 'Event reputation impact' },
      delta: eventEffects.ratingDelta,
    });
  }

  let rawRatingDelta = ratingBreakdown.reduce((acc, item) => acc + item.delta, 0);
  if (rawRatingDelta > 0 && safeRating >= 4.25) {
    rawRatingDelta = Math.round(rawRatingDelta * 0.4 * 100) / 100;
  } else if (rawRatingDelta > 0 && safeRating >= 3.95) {
    rawRatingDelta = Math.round(rawRatingDelta * 0.65 * 100) / 100;
  }
  const otaShare = roomsSold > 0 ? otaSold / roomsSold : 0;
  if (rawRatingDelta < 0 && otaShare >= 0.7 && eventEffects.ratingDelta <= 0) {
    const amplifiedExtra = Math.round(rawRatingDelta * 0.22 * 100) / 100;
    if (amplifiedExtra < 0) {
      ratingBreakdown.push({
        label: '高占比平台订单放大差评扩散',
        labelI18n: { zh: '高占比平台订单放大差评扩散', en: 'Heavy OTA share amplified review penalty' },
        delta: amplifiedExtra,
      });
      rawRatingDelta += amplifiedExtra;
    }
  }

  if (rawRatingDelta < 0 && Math.abs(endless.reputationPenaltyMultiplier - 1) > 0.001) {
    const endlessRepExtra =
      Math.round(rawRatingDelta * (endless.reputationPenaltyMultiplier - 1) * 100) / 100;
    if (endlessRepExtra !== 0) {
      ratingBreakdown.push({
        label: endlessRepExtra < 0 ? '季度词条放大差评打击' : '海外客群缓冲差评冲击',
        labelI18n: {
          zh: endlessRepExtra < 0 ? '季度词条放大差评打击' : '季度词条缓冲差评冲击',
          en:
            endlessRepExtra < 0
              ? 'Quarterly modifier amplified review drop'
              : 'Macro cycle softened negative review impact',
        },
        delta: endlessRepExtra,
      });
      rawRatingDelta += endlessRepExtra;
    }
  }

  // Public pass slightly increases bad review exposure on negative nights
  if (rawRatingDelta < 0 && amenityEffects.publicPassBadReviewMult > 1) {
    const publicPassExtra =
      Math.round(rawRatingDelta * (amenityEffects.publicPassBadReviewMult - 1) * 100) / 100;
    if (publicPassExtra < 0) {
      ratingBreakdown.push({
        label: '对外月卡客流杂沓放大差评情绪',
        labelI18n: {
          zh: '对外月卡客流杂沓放大差评情绪',
          en: 'Public club crowds worsened guest reviews',
        },
        delta: publicPassExtra,
      });
      rawRatingDelta += publicPassExtra;
    }
  }

  // Member high-expectation backlash: 1.5x negative rating drop when facility < 70% or service mishap
  const serviceMishap = leanMishap || groupNoiseMishap || eventEffects.ratingDelta < 0;
  if (
    rawRatingDelta < 0 &&
    shouldApplyMemberBacklash({
      memberSold,
      nextFacilityCondition,
      serviceMishap,
    })
  ) {
    const backlashExtra =
      Math.round(rawRatingDelta * (MEMBER_SYSTEM_CONFIG.memberBadReviewMultiplier - 1) * 100) / 100;
    if (backlashExtra < 0) {
      ratingBreakdown.push({
        label: '会员高期望值反噬（差评扣分 1.5x）',
        labelI18n: {
          zh: '会员高期望反噬（差评扣分 1.5x）',
          en: 'Member high-expectation backlash (1.5× drop)',
        },
        delta: backlashExtra,
      });
      rawRatingDelta += backlashExtra;
    }
  }

  // V2 Endless: facility condition < 65% doubles negative review drop
  if (
    state.isEndless &&
    nextFacilityCondition < ENDLESS_V2_BALANCE.agingBadReviewThreshold &&
    rawRatingDelta < 0
  ) {
    const agingDoubler = Math.round(rawRatingDelta * 100) / 100;
    if (agingDoubler < 0) {
      ratingBreakdown.push({
        label: '设施新旧跌破 65% 导致差评率翻倍',
        labelI18n: {
          zh: '设施跌破 65% 触发双倍差评惩罚',
          en: 'Facility <65% doubled negative rating drop',
        },
        delta: agingDoubler,
      });
      rawRatingDelta += agingDoubler;
    }
  }

  const nextRating = Math.max(
    1.0 + amenityEffects.ratingFloorBonus,
    roundRating(safeRating + rawRatingDelta),
  );
  const actualRatingDelta = Math.round((nextRating - safeRating) * 100) / 100;

  const nextOtaScore = roundRating(
    safeOtaScore + eventEffects.otaScoreDelta + actualRatingDelta * 0.45,
  );
  const nextOtaRelation = clamp(Math.round(safeOtaRel + eventEffects.otaRelationDelta), 0, 100);

  let memberPoolDelta = memberChannelUnlocked ? eventEffects.memberPoolDelta : 0;
  const convertibleSold = otaSold + walkinSold;
  const staffConvBonus = staffMode === 'premium' && roomsSold >= 14 ? 0.06 : 0;
  const poolSizeConvMult = getMemberNaturalConversionMultiplier(safeMemberPool);
  const appConvMult = getMemberAppConversionMult(state);
  if (memberChannelUnlocked && convertibleSold > 0 && (nextRating >= 3.5 || staffConvBonus > 0)) {
    const basePart =
      nextRating >= 3.5
        ? 0.09 +
          Math.max(0, nextRating - 3.5) * 0.06 +
          upg.memberConversionBonus +
          exp.memberConvBonus +
          fnbRes.memberConvBonus +
          buff.conversionRateBonus
        : 0;
    memberPoolDelta +=
      convertibleSold *
      (basePart + staffConvBonus) *
      persona.memberConversionMultiplier *
      endless.memberConversionMultiplier *
      poolSizeConvMult *
      amenityEffects.memberConvMult *
      appConvMult;
  }
  if (memberChannelUnlocked && nextRating < 2.9) {
    memberPoolDelta -= 1.5;
  }
  const nextMemberPool = memberChannelUnlocked
    ? Math.round(clamp(safeMemberPool + memberPoolDelta, 1, maxMemberPool) * 10) / 10
    : 0;
  const actualMemberDelta = Math.round((nextMemberPool - safeMemberPool) * 10) / 10;

  let coachingTip: string | undefined;
  let coachingTipI18n: { zh: string; en: string } | undefined;
  if (otaUpdate.breachPenalty > 0) {
    coachingTip = `违反【15天金牌房量协议】触发违约金 ¥${otaUpdate.breachPenalty.toLocaleString()}，OTA 权重已被砸至 30！`;
    coachingTipI18n = {
      zh: coachingTip,
      en: `OTA Gold Contract breached! Paid ¥${otaUpdate.breachPenalty.toLocaleString()} penalty & weight slashed to 30.`,
    };
  } else if (otaCommitmentPenalty > 0) {
    coachingTip = `未履行 OTA 房源保底对赌配额，已触发违约赔付 ¥${otaCommitmentPenalty.toLocaleString()}！`;
    coachingTipI18n = {
      zh: coachingTip,
      en: `OTA quota guarantee breached! Paid ¥${otaCommitmentPenalty.toLocaleString()} contract penalty.`,
    };
  } else if (memberSettlement.pointsFreeRooms > 0) {
    const threshold = MEMBER_SYSTEM_CONFIG.pointsRedemptionThresholdNights;
    coachingTip = `今晚累计会员间夜满 ${threshold} 触发「积分免房兑换」，免单 ${memberSettlement.pointsFreeRooms} 间会员房费（扣除礼遇与耗材）。`;
    coachingTipI18n = {
      zh: coachingTip,
      en: `${threshold}-night milestone triggered Points Redemption: ${memberSettlement.pointsFreeRooms} free member room(s) tonight.`,
    };
  } else if (memberTurnedAway >= 2 && otaSold >= 4) {
    const potentialSaved = Math.round(
      Math.min(memberTurnedAway, otaSold) * effectiveAdr * effectiveCommRate,
    );
    coachingTip = `今天有 ${memberTurnedAway} 位直订会员因满房没住上！下回适度留房可多省约 ¥${potentialSaved} 佣金。`;
    coachingTipI18n = {
      zh: coachingTip,
      en: `${memberTurnedAway} direct members were turned away! Reserve space next time to save ~¥${potentialSaved}.`,
    };
  } else if (nextFacilityCondition < (state.isEndless ? 65 : 42)) {
    coachingTip = `门店设施新旧度已降至 ${Math.round(nextFacilityCondition)}%，再往下会显著放大差评扣分，记得做工程维护或翻新！`;
    coachingTipI18n = {
      zh: coachingTip,
      en: `Facility condition dropped to ${Math.round(nextFacilityCondition)}%. Run maintenance or renovate before reviews suffer!`,
    };
  } else if (staffMode === 'lean' && occ >= leanOccThreshold) {
    coachingTip = `今日入住率达 ${Math.round(occ * 100)}%，精简班次保洁超负荷扣了口碑；旺季切回「标准」或「管家」更划算！`;
    coachingTipI18n = {
      zh: coachingTip,
      en: `High occupancy (${Math.round(occ * 100)}%) overloaded Lean housekeeping; switch to Standard or VIP on busy days!`,
    };
  }

  const audit: DailyAuditResult = {
    day: state.day,
    quarter: state.quarter ?? 1,
    inflationMultiplier: state.inflationMultiplier ?? 1,
    conditionId: daySchedule.conditionId,
    weather: daySchedule.weather ?? 'sunny',
    marketFairPrice,
    adr: effectiveAdr,
    otaQuota: effectiveOtaQuota,
    effectiveOtaCommissionRate: effectiveCommRate,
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
    walkinSold,
    walkinRevenue,
    clearanceSold,
    clearanceRevenue,
    roomsSold,
    occ,
    revenue,
    commission,
    commissionSavedByMembers,
    restaurantProfit,
    fnbRevenue: fnbRes.fnbRevenue,
    fnbCost: fnbRes.fnbCost,
    fnbSpoilageLoss: fnbRes.fnbSpoilageLoss,
    fnbNetProfit: fnbRes.fnbNetProfit,
    trevPAR,
    branchProfit,
    ancillaryProfit,
    amenityRevenue,
    spaRevenue: amenityEffects.spaRevenue,
    publicPassRevenue: amenityEffects.publicPassRevenue,
    grossRevenue,
    turnoverRent,
    ffeReserve,
    engineeringFee,
    memberAppItOpex,
    crmMaintenanceCost,
    memberPerkCost,
    memberPerkUnitCost,
    amenityOpex,
    pointsFreeRooms: memberSettlement.pointsFreeRooms,
    pointsRedemptionLostRevenue: memberSettlement.pointsRedemptionLostRevenue,
    renovationClosedRooms,
    otaWeightBefore: otaUpdate.weightBefore,
    otaWeightAfter: otaUpdate.weightAfter,
    otaWeightDelta: otaUpdate.weightDelta,
    otaExposureMult: otaExposure.exposureMult,
    otaGoldContractPenalty: otaUpdate.breachPenalty,
    starDecayPenalty,
    memberCashflowFrozen: endless.memberCashflowFrozen,
    otaCommitmentPenalty,
    vc,
    fc,
    operatingProfit,
    eventCashDelta: eventEffects.eventCashDelta,
    receivableCollectedAmount,
    deferredBillPaidAmount,
    loanRepaidAmount,
    netCashChange,
    endingCash: nextCash,
    revPAR,
    ratingBefore: state.rating,
    ratingAfter: nextRating,
    ratingDelta: actualRatingDelta,
    otaScoreAfter: nextOtaScore,
    facilityConditionBefore: facilityBefore,
    facilityConditionAfter: nextFacilityCondition,
    ratingBreakdown,
    memberPoolBefore: state.memberPool,
    memberPoolAfter: nextMemberPool,
    memberPoolDelta: actualMemberDelta,
    memberTurnedAway,
    coachingTip,
    coachingTipI18n,
    eventResolution,
  };

  return {
    audit,
    nextFairPrice,
    nextRating,
    nextOtaScore,
    nextOtaRelation,
    nextFacilityCondition,
    nextMemberPool,
    nextCash,
    nextMemberRoomNightsAcc: memberSettlement.nextMemberRoomNightsAcc,
    nextFnbPremadeRisk: fnbRes.nextPremadeRisk,
    nextFnbStarChefDaysActive: fnbRes.nextStarChefDaysActive,
    otaWeightUpdate: otaUpdate,
  };
}
