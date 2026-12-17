import { AMENITY_CONFIG, getStarRepositioningEffectiveCost } from '../data/amenities';
import { ENDLESS_V2_BALANCE } from '../data/endlessV2';
import { FNB_CONFIG } from '../data/fnbConfig';
import { ROOM_UPGRADE_LIST } from '../data/roomUpgrades';
import { RENOVATION_TIERS, ROOM_EXPANSION_TIERS } from './expansions';
import type { GameState } from './types';
import { UPGRADES } from './upgrades';

export const MAINTENANCE_BALANCE = {
  baseCostPerPoint: 120,
  capExCostCoeff: 0.0006,
  dailyFeeCoeff: 0.0005,
  defaultRestorePoints: 20,
  weights: {
    roomUpgrade: 1.0,
    expansion: 1.0,
    amenity: 1.3,
    heavyAsset: 0.8,
  },
} as const;

export interface MaintenanceAssetBreakdown {
  roomUpgradeCapEx: number;
  expansionCapEx: number;
  amenityCapEx: number;
  heavyAssetCapEx: number;
  rawTotalCapEx: number;
  weightedCapEx: number;
  hasHighUpkeepAmenities: boolean;
}

export function getMaintenanceAssetBreakdown(
  state: Pick<
    GameState,
    | 'upgradedRoomCounts'
    | 'renovationDowntimeQueue'
    | 'extraRooms'
    | 'renovationLevel'
    | 'ownedUpgrades'
    | 'fnbState'
    | 'amenities'
    | 'hasStarRepositioning'
    | 'hasAnnexAcquired'
    | 'starRepositioningPaidCapEx'
    | 'amenityPoolCapExPaid'
    | 'baseTotalRooms'
    | 'scenarioId'
  >,
): MaintenanceAssetBreakdown {
  // 1. Per-key room upgrades (completed + in-progress paid batches), weight 1.0
  let roomUpgradeCapEx = 0;
  for (const cfg of ROOM_UPGRADE_LIST) {
    const completed = Math.max(0, Math.round(state.upgradedRoomCounts?.[cfg.id] ?? 0));
    const inQueue = (state.renovationDowntimeQueue ?? [])
      .filter((item) => item.upgradeId === cfg.id && item.remainingDays > 0)
      .reduce((sum, item) => sum + Math.max(0, Math.round(item.rooms)), 0);
    roomUpgradeCapEx += (completed + inQueue) * cfg.costPerRoom;
  }

  // 2. Main hotel expansions (public refresh + extra wings + light public upgrades + F&B), weight 1.0
  // Note: chain branches & Member App IT OpEx are strictly excluded.
  let expansionCapEx = 0;
  const extraWingCount = Math.round((state.extraRooms ?? 0) / 5);
  for (let i = 0; i < extraWingCount && i < ROOM_EXPANSION_TIERS.length; i++) {
    expansionCapEx += ROOM_EXPANSION_TIERS[i].cost;
  }
  const renoLv = state.renovationLevel ?? 0;
  for (let i = 0; i < renoLv && i < RENOVATION_TIERS.length; i++) {
    expansionCapEx += RENOVATION_TIERS[i].cost;
  }
  for (const id of state.ownedUpgrades ?? []) {
    const cfg = UPGRADES[id];
    if (cfg) expansionCapEx += cfg.cost;
  }
  if (state.fnbState?.built || (state.fnbState?.constructionDaysLeft ?? 0) > 0) {
    expansionCapEx += FNB_CONFIG.buildCapEx;
  }

  // 3. Wellness amenities (Gym, SPA, Pool), weight 1.3
  let amenityCapEx = 0;
  const am = state.amenities;
  if (am?.hasGym) amenityCapEx += AMENITY_CONFIG.gym.capex;
  if (am?.hasSpa) amenityCapEx += AMENITY_CONFIG.spa.capex;
  if (am?.poolTier === 'outdoor') {
    amenityCapEx += AMENITY_CONFIG.poolOutdoor.capex;
  } else if (am?.poolTier === 'indoor_heated') {
    amenityCapEx +=
      state.amenityPoolCapExPaid && state.amenityPoolCapExPaid > 0
        ? state.amenityPoolCapExPaid
        : AMENITY_CONFIG.poolIndoor.capex;
  }

  // 4. Mother-hotel heavy assets (4-Star repositioning & annex building), weight 0.8
  let heavyAssetCapEx = 0;
  if (state.hasStarRepositioning) {
    heavyAssetCapEx +=
      state.starRepositioningPaidCapEx && state.starRepositioningPaidCapEx > 0
        ? state.starRepositioningPaidCapEx
        : getStarRepositioningEffectiveCost(state);
  }
  if (state.hasAnnexAcquired) {
    heavyAssetCapEx += ENDLESS_V2_BALANCE.annexTotalPrice;
  }

  const rawTotalCapEx = roomUpgradeCapEx + expansionCapEx + amenityCapEx + heavyAssetCapEx;
  const weightedCapEx = Math.round(
    roomUpgradeCapEx * MAINTENANCE_BALANCE.weights.roomUpgrade +
      expansionCapEx * MAINTENANCE_BALANCE.weights.expansion +
      amenityCapEx * MAINTENANCE_BALANCE.weights.amenity +
      heavyAssetCapEx * MAINTENANCE_BALANCE.weights.heavyAsset,
  );

  return {
    roomUpgradeCapEx,
    expansionCapEx,
    amenityCapEx,
    heavyAssetCapEx,
    rawTotalCapEx,
    weightedCapEx,
    hasHighUpkeepAmenities: Boolean(am?.hasSpa || (am?.poolTier && am.poolTier !== 'none')),
  };
}

export function getNextMaintenancePoints(facilityCondition: number): number {
  const safeCond = Number.isFinite(facilityCondition) ? Math.max(0, Math.min(100, facilityCondition)) : 80;
  if (safeCond >= 100) return MAINTENANCE_BALANCE.defaultRestorePoints;
  const missing = 100 - safeCond;
  if (missing >= MAINTENANCE_BALANCE.defaultRestorePoints) {
    return MAINTENANCE_BALANCE.defaultRestorePoints;
  }
  return Math.max(1, Math.round(missing));
}

export function calculateRepairCost(
  state: Parameters<typeof getMaintenanceAssetBreakdown>[0],
  pointsToRestore: number = MAINTENANCE_BALANCE.defaultRestorePoints,
): number {
  const pts = Math.max(0, pointsToRestore);
  const { weightedCapEx } = getMaintenanceAssetBreakdown(state);
  const costPerPoint =
    MAINTENANCE_BALANCE.baseCostPerPoint + weightedCapEx * MAINTENANCE_BALANCE.capExCostCoeff;
  return Math.round(costPerPoint * pts);
}

export function getRepairCostBreakdown(
  state: Parameters<typeof getMaintenanceAssetBreakdown>[0],
  pointsToRestore: number = MAINTENANCE_BALANCE.defaultRestorePoints,
): {
  pointsToRestore: number;
  baseCost: number;
  assetSurcharge: number;
  totalCost: number;
  dailyFee: number;
  breakdown: MaintenanceAssetBreakdown;
} {
  const pts = Math.max(0, pointsToRestore);
  const breakdown = getMaintenanceAssetBreakdown(state);
  const baseCost = Math.round(MAINTENANCE_BALANCE.baseCostPerPoint * pts);
  const totalCost = calculateRepairCost(state, pts);
  const assetSurcharge = Math.max(0, totalCost - baseCost);
  const dailyFee = calculateDailyEngineeringFee(state);

  return {
    pointsToRestore: pts,
    baseCost,
    assetSurcharge,
    totalCost,
    dailyFee,
    breakdown,
  };
}

export function calculateDailyEngineeringFee(
  state: Parameters<typeof getMaintenanceAssetBreakdown>[0],
): number {
  const { weightedCapEx } = getMaintenanceAssetBreakdown(state);
  return Math.floor(weightedCapEx * MAINTENANCE_BALANCE.dailyFeeCoeff);
}

export function estimateMaintenanceIncrease(
  addedCapEx: number,
  weight: number,
  points: number = MAINTENANCE_BALANCE.defaultRestorePoints,
): number {
  if (!Number.isFinite(addedCapEx) || addedCapEx <= 0) return 0;
  return Math.round(addedCapEx * weight * MAINTENANCE_BALANCE.capExCostCoeff * points);
}
