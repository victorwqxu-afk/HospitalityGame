import type { GameState } from './types';

export const MEMBER_SYSTEM_CONFIG = {
  promoCooldownDays: 7,
  promoQuarterLimit: 3,
  tierMidThreshold: 100,
  tierMidCostMult: 1.8,
  tierHighThreshold: 300,
  tierHighCostMult: 3.0,
  tierHighNaturalConvMult: 0.5,
  memberPriceDiscountRate: 0.95,
  memberPerkCostPerRoom: 15,
  memberPerkCostPerRoomV2App: 10,
  pointsRedemptionThresholdNights: 100,
  pointsFreeRoomsRatio: 0.35,
  pointsFreeRoomsCap: 3,
  dormantDecayDays: 10,
  dormantDecayRatio: 0.1,
  highExpectationFacilityThreshold: 70,
  memberBadReviewMultiplier: 1.5,
} as const;

export type MemberPromoBlockReason =
  | 'already_today'
  | 'app_locked'
  | 'cooldown'
  | 'quarter_limit'
  | 'insufficient_cash';

export interface MemberPromoAvailability {
  allowed: boolean;
  reason?: MemberPromoBlockReason;
  cost: number;
  costMultiplier: number;
  cooldownLeft: number;
  quarterUsed: number;
  quarterLimit: number;
}

export function getMemberPromoCostMultiplier(memberPool: number): number {
  const safePool = Number.isFinite(memberPool) ? Math.max(0, memberPool) : 0;
  if (safePool > MEMBER_SYSTEM_CONFIG.tierHighThreshold) {
    return MEMBER_SYSTEM_CONFIG.tierHighCostMult;
  }
  if (safePool >= MEMBER_SYSTEM_CONFIG.tierMidThreshold) {
    return MEMBER_SYSTEM_CONFIG.tierMidCostMult;
  }
  return 1.0;
}

export function getMemberNaturalConversionMultiplier(memberPool: number): number {
  const safePool = Number.isFinite(memberPool) ? Math.max(0, memberPool) : 0;
  return safePool > MEMBER_SYSTEM_CONFIG.tierHighThreshold
    ? MEMBER_SYSTEM_CONFIG.tierHighNaturalConvMult
    : 1.0;
}

export function getEffectiveMarketingCost(baseCost: number, memberPool: number): number {
  return Math.round(baseCost * getMemberPromoCostMultiplier(memberPool));
}

export function canRunMemberPromo(
  state: Pick<
    GameState,
    | 'cash'
    | 'memberPool'
    | 'marketingUsedToday'
    | 'memberPromoCooldown'
    | 'memberPromoCountQuarter'
  > &
    Partial<Pick<GameState, 'memberAppState'>>,
  baseCost: number,
): MemberPromoAvailability {
  const costMultiplier = getMemberPromoCostMultiplier(state.memberPool);
  const cost = Math.round(baseCost * costMultiplier);
  const cooldownLeft = Math.max(0, Math.round(state.memberPromoCooldown ?? 0));
  const quarterUsed = Math.max(0, Math.round(state.memberPromoCountQuarter ?? 0));
  const quarterLimit = MEMBER_SYSTEM_CONFIG.promoQuarterLimit;

  if (state.memberAppState?.tier === 'none') {
    return {
      allowed: false,
      reason: 'app_locked',
      cost,
      costMultiplier,
      cooldownLeft,
      quarterUsed,
      quarterLimit,
    };
  }
  if (state.marketingUsedToday) {
    return {
      allowed: false,
      reason: 'already_today',
      cost,
      costMultiplier,
      cooldownLeft,
      quarterUsed,
      quarterLimit,
    };
  }
  if (cooldownLeft > 0) {
    return {
      allowed: false,
      reason: 'cooldown',
      cost,
      costMultiplier,
      cooldownLeft,
      quarterUsed,
      quarterLimit,
    };
  }
  if (quarterUsed >= quarterLimit) {
    return {
      allowed: false,
      reason: 'quarter_limit',
      cost,
      costMultiplier,
      cooldownLeft,
      quarterUsed,
      quarterLimit,
    };
  }
  if (state.cash < cost) {
    return {
      allowed: false,
      reason: 'insufficient_cash',
      cost,
      costMultiplier,
      cooldownLeft,
      quarterUsed,
      quarterLimit,
    };
  }

  return {
    allowed: true,
    cost,
    costMultiplier,
    cooldownLeft,
    quarterUsed,
    quarterLimit,
  };
}

export interface MemberNightSettlementInput {
  memberSold: number;
  effectiveAdr: number;
  prevMemberRoomNightsAcc: number;
  memberCashflowFrozen: boolean;
  memberPerkCostPerRoom?: number;
}

export interface MemberNightSettlementResult {
  memberUnitPrice: number;
  pointsFreeRooms: number;
  paidMemberRooms: number;
  memberRevenue: number;
  pointsRedemptionLostRevenue: number;
  memberPerkCost: number;
  memberPerkUnitCost: number;
  nextMemberRoomNightsAcc: number;
}

export function calculateMemberNightSettlement({
  memberSold,
  effectiveAdr,
  prevMemberRoomNightsAcc,
  memberCashflowFrozen,
  memberPerkCostPerRoom = MEMBER_SYSTEM_CONFIG.memberPerkCostPerRoom,
}: MemberNightSettlementInput): MemberNightSettlementResult {
  const safeSold = Math.max(0, Math.round(memberSold));
  const safePrevAcc = Math.max(0, Math.round(prevMemberRoomNightsAcc));
  const memberUnitPrice = Math.round(effectiveAdr * MEMBER_SYSTEM_CONFIG.memberPriceDiscountRate);
  const totalAcc = safePrevAcc + safeSold;

  let pointsFreeRooms = 0;
  let nextMemberRoomNightsAcc = totalAcc;

  if (safeSold > 0 && totalAcc >= MEMBER_SYSTEM_CONFIG.pointsRedemptionThresholdNights) {
    const candidateFree = Math.min(
      MEMBER_SYSTEM_CONFIG.pointsFreeRoomsCap,
      Math.floor(safeSold * MEMBER_SYSTEM_CONFIG.pointsFreeRoomsRatio),
    );
    if (candidateFree >= 1) {
      pointsFreeRooms = candidateFree;
      nextMemberRoomNightsAcc = Math.max(
        0,
        totalAcc - MEMBER_SYSTEM_CONFIG.pointsRedemptionThresholdNights,
      );
    }
  }

  const paidMemberRooms = Math.max(0, safeSold - pointsFreeRooms);
  const memberRevenue = memberCashflowFrozen ? 0 : paidMemberRooms * memberUnitPrice;
  const pointsRedemptionLostRevenue = memberCashflowFrozen ? 0 : pointsFreeRooms * memberUnitPrice;
  const memberPerkCost = safeSold * memberPerkCostPerRoom;

  return {
    memberUnitPrice,
    pointsFreeRooms,
    paidMemberRooms,
    memberRevenue,
    pointsRedemptionLostRevenue,
    memberPerkCost,
    memberPerkUnitCost: memberPerkCostPerRoom,
    nextMemberRoomNightsAcc,
  };
}

export function evaluateDormantMemberDecay(
  memberPool: number,
  daysSinceLastMemberPromo: number,
  ranPromoToday: boolean,
  appLocked = false,
): {
  nextDaysSincePromo: number;
  decayedMembers: number;
  nextMemberPool: number;
} {
  const safePool = Number.isFinite(memberPool) ? Math.max(0, memberPool) : 0;
  if (appLocked || safePool <= 0) {
    return {
      nextDaysSincePromo: 0,
      decayedMembers: 0,
      nextMemberPool: safePool,
    };
  }
  if (ranPromoToday) {
    return {
      nextDaysSincePromo: 0,
      decayedMembers: 0,
      nextMemberPool: safePool,
    };
  }

  const nextDays = Math.max(0, Math.round(daysSinceLastMemberPromo)) + 1;
  if (nextDays < MEMBER_SYSTEM_CONFIG.dormantDecayDays) {
    return {
      nextDaysSincePromo: nextDays,
      decayedMembers: 0,
      nextMemberPool: safePool,
    };
  }

  const rawLoss =
    safePool > 1
      ? Math.max(0.5, Math.round(safePool * MEMBER_SYSTEM_CONFIG.dormantDecayRatio * 10) / 10)
      : 0;
  const nextMemberPool = Math.max(1, Math.round((safePool - rawLoss) * 10) / 10);
  const decayedMembers = Math.round((safePool - nextMemberPool) * 10) / 10;

  return {
    nextDaysSincePromo: 0,
    decayedMembers,
    nextMemberPool,
  };
}

export function shouldApplyMemberBacklash(params: {
  memberSold: number;
  nextFacilityCondition: number;
  serviceMishap: boolean;
}): boolean {
  const { memberSold, nextFacilityCondition, serviceMishap } = params;
  return (
    memberSold > 0 &&
    (nextFacilityCondition < MEMBER_SYSTEM_CONFIG.highExpectationFacilityThreshold || serviceMishap)
  );
}
