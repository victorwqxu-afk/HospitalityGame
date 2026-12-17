import {
  DEFAULT_FNB_STATE,
  FNB_CONFIG,
  type FnbChefTier,
  type FnbIngredientMode,
  type FnbPositioning,
  type FnbState,
} from '../data/fnbConfig';
import type { LocalizedText } from '../data/scenarios';
import type { DaySchedule, GameState } from './types';

export { DEFAULT_FNB_STATE };

export interface FnbRoomBonuses {
  fairPriceBonus: number;
  dailyRatingBonus: number;
  memberConvBonus: number;
  bundleDemandDelta: number;
}

export interface FnbDailyResult {
  fnbRevenue: number;
  fnbCost: number;
  fnbSpoilageLoss: number;
  fnbNetProfit: number;
  nextPremadeRisk: number;
  nextStarChefDaysActive: number;
  dailyRatingDelta: number;
  memberConvBonus: number;
}

export function getFnbDailyFixedLaborCost(fnbState?: FnbState): number {
  if (!fnbState?.built) return 0;
  return FNB_CONFIG.chefs[fnbState.chefTier].dailyLaborCost;
}

export function getFnbRoomBonuses(
  state: Pick<GameState, 'fnbState' | 'scenarioId'>,
  daySchedule: DaySchedule,
): FnbRoomBonuses {
  const fnb = state.fnbState ?? DEFAULT_FNB_STATE;
  if (!fnb.built) {
    return {
      fairPriceBonus: 0,
      dailyRatingBonus: 0,
      memberConvBonus: 0,
      bundleDemandDelta: 0,
    };
  }

  const pos = FNB_CONFIG.positioning[fnb.positioning];
  const ing = FNB_CONFIG.ingredients[fnb.ingredientMode];
  const isResortOrBoutique =
    state.scenarioId === 'coastal_resort' || state.scenarioId === 'viral_boutique';
  const posConv = isResortOrBoutique
    ? pos.resortBoutiqueMemberConvBonus
    : pos.memberConvBonus;

  const isOffPeakOrWeekday =
    !daySchedule.isWeekend &&
    !daySchedule.isPeakEvent &&
    daySchedule.conditionId !== 'weekend' &&
    daySchedule.conditionId !== 'expo' &&
    daySchedule.conditionId !== 'concert';

  return {
    fairPriceBonus:
      pos.roomFairPriceBonus +
      (fnb.hasGourmetAward ? FNB_CONFIG.chefs.star_chef.awardFairPriceBonus : 0),
    dailyRatingBonus: Math.round((pos.dailyRatingBonus + ing.dailyRatingDelta) * 1000) / 1000,
    memberConvBonus: posConv + ing.memberConvBonus,
    bundleDemandDelta: fnb.bundleWithRooms && isOffPeakOrWeekday ? FNB_CONFIG.bundle.offPeakDemandDelta : 0,
  };
}

export function simulateFnbDaily(
  state: Pick<GameState, 'fnbState' | 'rating' | 'scenarioId'>,
  daySchedule: DaySchedule,
  roomsSold: number,
  totalRooms: number,
): FnbDailyResult {
  const fnb = state.fnbState ?? DEFAULT_FNB_STATE;
  if (!fnb.built) {
    return {
      fnbRevenue: 0,
      fnbCost: 0,
      fnbSpoilageLoss: 0,
      fnbNetProfit: 0,
      nextPremadeRisk: fnb.premadeRisk ?? 0,
      nextStarChefDaysActive: fnb.starChefDaysActive ?? 0,
      dailyRatingDelta: 0,
      memberConvBonus: 0,
    };
  }

  const pos = FNB_CONFIG.positioning[fnb.positioning];
  const ing = FNB_CONFIG.ingredients[fnb.ingredientMode];
  const chef = FNB_CONFIG.chefs[fnb.chefTier];

  const isOffPeakOrBadWeather =
    daySchedule.weather === 'rain' ||
    daySchedule.weather === 'extreme' ||
    daySchedule.conditionId === 'weekday_rain' ||
    daySchedule.conditionId === 'slump';

  const walkInWeatherMult =
    daySchedule.weather === 'extreme'
      ? 0.45
      : isOffPeakOrBadWeather
        ? 0.65
        : daySchedule.isPeakEvent || daySchedule.isWeekend
          ? 1.25
          : 1.0;

  const lowRatingMult =
    pos.lowRatingThreshold > 0 && state.rating < pos.lowRatingThreshold
      ? pos.lowRatingWalkInMult
      : 1.0;

  const baseWalkIn =
    pos.walkInBaseCovers *
    lowRatingMult *
    chef.walkInMult *
    (fnb.hasGourmetAward ? FNB_CONFIG.chefs.star_chef.awardWalkInMult : 1.0);

  const actualWalkInCovers = Math.round(baseWalkIn * walkInWeatherMult);
  const guestDiners = Math.round(Math.max(0, roomsSold) * pos.guestAttachRate);
  const actualCovers = guestDiners + actualWalkInCovers;

  const checkPrice = pos.avgCheck + (fnb.chefTier === 'star_chef' ? chef.checkBonus : 0);
  const fnbRevenue = Math.round(actualCovers * checkPrice);

  const effectiveFoodRate = Math.max(0.1, ing.foodCostRate + pos.foodCostRateDelta);
  const ingredientCost = Math.round(fnbRevenue * effectiveFoodRate);

  let fnbSpoilageLoss = 0;
  if (ing.wastePerPortion > 0) {
    const plannedGuestDiners = Math.round(Math.max(roomsSold, totalRooms * 0.68) * pos.guestAttachRate);
    const plannedWalkIns = Math.round(baseWalkIn * 1.05);
    const plannedCovers = plannedGuestDiners + plannedWalkIns;
    if (isOffPeakOrBadWeather || roomsSold < totalRooms * 0.58) {
      const leftover = Math.max(0, plannedCovers - actualCovers);
      fnbSpoilageLoss = leftover * ing.wastePerPortion;
    }
  }

  const bundleUnitCost =
    fnb.ingredientMode === 'fresh'
      ? FNB_CONFIG.bundle.freshIngredientCostPerRoom
      : FNB_CONFIG.bundle.premadeIngredientCostPerRoom;
  const bundleCost = fnb.bundleWithRooms ? Math.max(0, roomsSold) * bundleUnitCost : 0;

  const laborCost = chef.dailyLaborCost;
  const fnbCost = ingredientCost + fnbSpoilageLoss + bundleCost + laborCost;
  const fnbNetProfit = Math.round(fnbRevenue - fnbCost);

  const nextPremadeRisk =
    fnb.ingredientMode === 'premade'
      ? Math.min(100, (fnb.premadeRisk ?? 0) + ing.dailyRiskGain)
      : Math.max(0, (fnb.premadeRisk ?? 0) + ing.dailyRiskGain);

  const nextStarChefDaysActive =
    fnb.chefTier === 'star_chef' ? (fnb.starChefDaysActive ?? 0) + 1 : (fnb.starChefDaysActive ?? 0);

  const bonuses = getFnbRoomBonuses(state, daySchedule);

  return {
    fnbRevenue,
    fnbCost,
    fnbSpoilageLoss,
    fnbNetProfit,
    nextPremadeRisk,
    nextStarChefDaysActive,
    dailyRatingDelta: bonuses.dailyRatingBonus,
    memberConvBonus: bonuses.memberConvBonus,
  };
}

export function advanceFnbConstruction(fnbState: FnbState): {
  nextFnbState: FnbState;
  alerts: LocalizedText[];
} {
  if (fnbState.built || fnbState.constructionDaysLeft <= 0) {
    return { nextFnbState: fnbState, alerts: [] };
  }

  const remaining = fnbState.constructionDaysLeft - 1;
  if (remaining > 0) {
    return {
      nextFnbState: { ...fnbState, constructionDaysLeft: remaining },
      alerts: [],
    };
  }

  return {
    nextFnbState: { ...fnbState, built: true, constructionDaysLeft: 0 },
    alerts: [
      {
        zh: '🍽️ 【独立西餐厅正式开业】F&B 餐厅运营面板已解锁，可自由配置餐饮定位、食材策略、主厨班底与房餐联动！',
        en: '🍽️ [Bistro Grand Opening] Independent F&B Dining tab unlocked—configure positioning, sourcing, chef team & room bundles!',
      },
    ],
  };
}

export function updateFnbSettings(
  fnbState: FnbState,
  patch: Partial<{
    positioning: FnbPositioning;
    ingredientMode: FnbIngredientMode;
    chefTier: FnbChefTier;
    bundleWithRooms: boolean;
  }>,
): FnbState {
  if (!fnbState.built && fnbState.constructionDaysLeft <= 0) return fnbState;
  return {
    ...fnbState,
    ...patch,
  };
}
