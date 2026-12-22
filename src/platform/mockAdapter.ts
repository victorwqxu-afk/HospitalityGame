import { DEFAULT_AMENITIES, type AmenitiesState, type PoolTier } from '../data/amenities';
import {
  BRANCH_CONFIG,
  type BranchDirective,
  type BranchFinancingMode,
  type BranchInstance,
  type BranchManagerStyle,
} from '../data/branchConfig';
import { ENDLESS_TITLES } from '../data/endlessTitles';
import { ENDLESS_V2_BALANCE } from '../data/endlessV2';
import {
  DEFAULT_FNB_STATE,
  type FnbChefTier,
  type FnbIngredientMode,
  type FnbPositioning,
  type FnbState,
} from '../data/fnbConfig';
import { PERSONAS, type PersonaId } from '../data/personas';
import { type RenovationDowntimeItem, type RoomUpgradeId } from '../data/roomUpgrades';
import { SCENARIOS, type LocalizedText, type ScenarioId } from '../data/scenarios';
import { migrateLegacyBranches } from '../engine/branchSystem';
import {
  ENDLESS_FC_INFLATION_RATE,
  INITIAL_FACILITY_CONDITION,
  MAX_ADR,
} from '../engine/constants';
import { sanitizeHotelName } from '../engine/gameReducer';
import { DEFAULT_MEMBER_APP_STATE, computeInitialPendingMembers } from '../engine/memberAppSystem';
import { OTA_WEIGHT_CONFIG } from '../engine/otaWeightSystem';
import type {
  AdPlacement,
  AutoCircuitBreakerAlert,
  AutoSkipSummary,
  BoardFireReason,
  DeferredCashItem,
  EndlessTitleId,
  GameState,
  HallOfFameRecord,
  LockedStrategy,
  MemberAppState,
  MemberAppTier,
  OtaQuotaCommitment,
  QuarterAuditReport,
  Rolling15dStats,
  UpgradeId,
} from '../engine/types';
import type { MockAdRequester, PlatformBridge, RewardedAdResult } from './types';

export const RUN_STORAGE_KEY = 'revpar_tycoon_active_run_v6';
export const LEGACY_RUN_STORAGE_KEYS = [
  'revpar_tycoon_active_run_v5',
  'revpar_tycoon_active_run_v4',
  'revpar_tycoon_active_run_v3',
  'revpar_tycoon_active_run_v2',
] as const;
export const RECORDS_STORAGE_KEY = 'revpar_tycoon_hall_of_fame_v2';

export function saveLocalRun(state: GameState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (state.phase === 'title' || state.phase === 'gameover' || state.phase === 'victory') {
      return;
    }
    window.localStorage.setItem(RUN_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function sanitizeBranchList(raw: unknown): BranchInstance[] {
  if (!Array.isArray(raw)) return [];
  const result: BranchInstance[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Partial<BranchInstance>;
    if (typeof b.id !== 'string' || typeof b.targetId !== 'string') continue;
    const financingMode: BranchFinancingMode =
      b.financingMode === 'bank_loan' || b.financingMode === 'joint_venture'
        ? b.financingMode
        : 'full_cash';
    const managerStyle: BranchManagerStyle =
      b.managerStyle === 'aggressive' || b.managerStyle === 'cost_cutter'
        ? b.managerStyle
        : 'conservative';
    const directive: BranchDirective =
      b.directive === 'boost_rating' || b.directive === 'grab_share'
        ? b.directive
        : 'protect_cash';
    const maxRooms =
      typeof b.maxRooms === 'number' && Number.isFinite(b.maxRooms)
        ? Math.max(25, Math.round(b.maxRooms))
        : BRANCH_CONFIG.maxRooms;
    const currentRooms =
      typeof b.currentRooms === 'number' && Number.isFinite(b.currentRooms)
        ? Math.max(10, Math.min(maxRooms, Math.round(b.currentRooms)))
        : BRANCH_CONFIG.defaultInitialRooms;
    result.push({
      id: b.id,
      targetId: b.targetId,
      name:
        b.name && typeof b.name.zh === 'string' && typeof b.name.en === 'string'
          ? b.name
          : { zh: '连锁分店', en: 'Chain Branch' },
      financingMode,
      equityRatio:
        typeof b.equityRatio === 'number' && Number.isFinite(b.equityRatio)
          ? Math.max(0.1, Math.min(1, b.equityRatio))
          : financingMode === 'joint_venture'
            ? BRANCH_CONFIG.jvEquityRatio
            : 1.0,
      currentRooms,
      maxRooms,
      expansionLevel:
        typeof b.expansionLevel === 'number' && Number.isFinite(b.expansionLevel)
          ? Math.max(0, Math.round(b.expansionLevel))
          : 0,
      expansionInProgress:
        b.expansionInProgress &&
        typeof b.expansionInProgress.addedRooms === 'number' &&
        typeof b.expansionInProgress.daysLeft === 'number' &&
        b.expansionInProgress.daysLeft > 0
          ? {
              addedRooms: Math.max(1, Math.round(b.expansionInProgress.addedRooms)),
              daysLeft: Math.max(1, Math.round(b.expansionInProgress.daysLeft)),
            }
          : null,
      totalInvestedCapEx:
        typeof b.totalInvestedCapEx === 'number' && Number.isFinite(b.totalInvestedCapEx)
          ? Math.max(0, Math.round(b.totalInvestedCapEx))
          : 0,
      baseFairRate:
        typeof b.baseFairRate === 'number' && Number.isFinite(b.baseFairRate)
          ? Math.max(150, Math.round(b.baseFairRate))
          : 300,
      initialBaseDailyFC:
        typeof b.initialBaseDailyFC === 'number' && Number.isFinite(b.initialBaseDailyFC)
          ? Math.max(500, Math.round(b.initialBaseDailyFC))
          : 3000,
      baseDailyFC:
        typeof b.baseDailyFC === 'number' && Number.isFinite(b.baseDailyFC)
          ? Math.max(500, Math.round(b.baseDailyFC))
          : 3000,
      baseVcPerRoom:
        typeof b.baseVcPerRoom === 'number' && Number.isFinite(b.baseVcPerRoom)
          ? Math.max(10, Math.round(b.baseVcPerRoom))
          : 40,
      rating:
        typeof b.rating === 'number' && Number.isFinite(b.rating)
          ? Math.max(1.5, Math.min(5.0, b.rating))
          : 4.0,
      rampUpDaysLeft:
        typeof b.rampUpDaysLeft === 'number' && Number.isFinite(b.rampUpDaysLeft)
          ? Math.max(0, Math.round(b.rampUpDaysLeft))
          : 0,
      daysOpen:
        typeof b.daysOpen === 'number' && Number.isFinite(b.daysOpen)
          ? Math.max(0, Math.round(b.daysOpen))
          : 0,
      managerStyle,
      directive,
      remainingLoanDebt:
        typeof b.remainingLoanDebt === 'number' && Number.isFinite(b.remainingLoanDebt)
          ? Math.max(0, Math.round(b.remainingLoanDebt))
          : 0,
      consecutiveLossDays:
        typeof b.consecutiveLossDays === 'number' && Number.isFinite(b.consecutiveLossDays)
          ? Math.max(0, Math.round(b.consecutiveLossDays))
          : 0,
      cumulativeNetProfit:
        typeof b.cumulativeNetProfit === 'number' && Number.isFinite(b.cumulativeNetProfit)
          ? Math.round(b.cumulativeNetProfit)
          : 0,
      pendingCashSettlement:
        typeof b.pendingCashSettlement === 'number' && Number.isFinite(b.pendingCashSettlement)
          ? Math.round(b.pendingCashSettlement)
          : 0,
      last5dProfitSummary:
        typeof b.last5dProfitSummary === 'number' && Number.isFinite(b.last5dProfitSummary)
          ? Math.round(b.last5dProfitSummary)
          : 0,
      activeBlackSwan: b.activeBlackSwan ?? null,
    });
  }
  return result.slice(0, BRANCH_CONFIG.maxBranches);
}

export function sanitizeSavedRun(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<GameState>;

  if (
    !Number.isInteger(parsed.day) ||
    (parsed.day as number) < 1 ||
    !Array.isArray(parsed.schedule) ||
    parsed.schedule.length < 30 ||
    (parsed.day as number) > parsed.schedule.length
  ) {
    return null;
  }

  if (
    !Number.isFinite(parsed.cash) ||
    !Number.isFinite(parsed.rating) ||
    !Number.isFinite(parsed.fairPrice) ||
    !Number.isFinite(parsed.memberPool)
  ) {
    return null;
  }

  const scenarioId: ScenarioId =
    parsed.scenarioId && parsed.scenarioId in SCENARIOS
      ? (parsed.scenarioId as ScenarioId)
      : 'old_town';
  const scenario = SCENARIOS[scenarioId];

  const personaId: PersonaId =
    parsed.personaId && parsed.personaId in PERSONAS
      ? (parsed.personaId as PersonaId)
      : 'auditor';

  const baseTotalRooms =
    typeof parsed.baseTotalRooms === 'number' && Number.isFinite(parsed.baseTotalRooms)
      ? parsed.baseTotalRooms
      : scenario.totalRooms;

  const extraRooms =
    typeof parsed.extraRooms === 'number' && Number.isFinite(parsed.extraRooms)
      ? Math.max(0, Math.min(15, Math.round(parsed.extraRooms)))
      : 0;
  const renovationLevel =
    typeof parsed.renovationLevel === 'number' && Number.isFinite(parsed.renovationLevel)
      ? Math.max(0, Math.min(3, Math.round(parsed.renovationLevel)))
      : 0;
  const legacyRestaurantLevel =
    typeof parsed.restaurantLevel === 'number' && Number.isFinite(parsed.restaurantLevel)
      ? Math.max(0, Math.min(2, Math.round(parsed.restaurantLevel)))
      : 0;
  const legacyBranchCount =
    typeof parsed.branchCount === 'number' && Number.isFinite(parsed.branchCount)
      ? Math.max(0, Math.min(2, Math.round(parsed.branchCount)))
      : 0;

  // Migrate legacy removed upgrades cleanly ('direct_miniapp', 'mattress', 'soundproofing')
  const rawOwnedUpgrades = Array.isArray(parsed.ownedUpgrades)
    ? (parsed.ownedUpgrades as unknown[]).filter((x): x is string => typeof x === 'string')
    : [];
  const hasLegacyMiniApp = rawOwnedUpgrades.includes('direct_miniapp');
  const hasLegacyMattress = rawOwnedUpgrades.includes('mattress');
  const hasLegacySoundproofing = rawOwnedUpgrades.includes('soundproofing');
  const ownedUpgrades: UpgradeId[] = rawOwnedUpgrades.filter(
    (id): id is UpgradeId =>
      id === 'smart_laundry' || id === 'lobby_coffee' || id === 'vip_lounge',
  );

  // Migrate F&B state
  const rawFnb = parsed.fnbState;
  const fnbState: FnbState =
    rawFnb && typeof rawFnb === 'object'
      ? {
          built: Boolean(rawFnb.built),
          constructionDaysLeft:
            typeof rawFnb.constructionDaysLeft === 'number' &&
            Number.isFinite(rawFnb.constructionDaysLeft)
              ? Math.max(0, Math.round(rawFnb.constructionDaysLeft))
              : 0,
          positioning: (rawFnb.positioning === 'bistro' || rawFnb.positioning === 'tea_lounge'
            ? rawFnb.positioning
            : 'buffet_breakfast') as FnbPositioning,
          ingredientMode: (rawFnb.ingredientMode === 'premade'
            ? 'premade'
            : 'fresh') as FnbIngredientMode,
          chefTier: (rawFnb.chefTier === 'star_chef'
            ? 'star_chef'
            : 'standard_chef') as FnbChefTier,
          bundleWithRooms: Boolean(rawFnb.bundleWithRooms),
          premadeRisk:
            typeof rawFnb.premadeRisk === 'number' && Number.isFinite(rawFnb.premadeRisk)
              ? Math.max(0, Math.min(100, Math.round(rawFnb.premadeRisk)))
              : 0,
          starChefDaysActive:
            typeof rawFnb.starChefDaysActive === 'number' &&
            Number.isFinite(rawFnb.starChefDaysActive)
              ? Math.max(0, Math.round(rawFnb.starChefDaysActive))
              : 0,
          hasGourmetAward: Boolean(rawFnb.hasGourmetAward),
        }
      : legacyRestaurantLevel >= 1
        ? {
            ...DEFAULT_FNB_STATE,
            built: true,
            positioning: legacyRestaurantLevel >= 2 ? 'bistro' : 'buffet_breakfast',
          }
        : { ...DEFAULT_FNB_STATE };

  // Migrate Branches
  const sanitizedExistingBranches = sanitizeBranchList(parsed.branches);
  const branches: BranchInstance[] =
    sanitizedExistingBranches.length > 0
      ? sanitizedExistingBranches
      : legacyBranchCount > 0
        ? migrateLegacyBranches(legacyBranchCount)
        : [];

  // Migrate Member App tier
  const rawApp = parsed.memberAppState;
  let memberAppState: MemberAppState;
  if (rawApp && typeof rawApp === 'object') {
    const tier: MemberAppTier =
      rawApp.tier === 'v1_lite' || rawApp.tier === 'v2_native' ? rawApp.tier : 'none';
    const rawDev = rawApp.devInProgress;
    memberAppState = {
      tier,
      devInProgress:
        rawDev &&
        (rawDev.targetTier === 'v1_lite' || rawDev.targetTier === 'v2_native') &&
        typeof rawDev.daysLeft === 'number' &&
        Number.isFinite(rawDev.daysLeft) &&
        rawDev.daysLeft > 0
          ? {
              targetTier: rawDev.targetTier,
              daysLeft: Math.round(rawDev.daysLeft),
            }
          : null,
      pendingInitialMembers:
        typeof rawApp.pendingInitialMembers === 'number' &&
        Number.isFinite(rawApp.pendingInitialMembers)
          ? Math.max(0, Math.round(rawApp.pendingInitialMembers))
          : 0,
    };
  } else if (hasLegacyMiniApp || (parsed.memberPool as number) > 0 || (parsed.day as number) > 3) {
    memberAppState = {
      tier: 'v1_lite',
      devInProgress: null,
      pendingInitialMembers: 0,
    };
  } else {
    memberAppState = {
      ...DEFAULT_MEMBER_APP_STATE,
      tier: 'none',
      pendingInitialMembers: computeInitialPendingMembers(scenario.initialMemberPool, personaId),
    };
  }

  const policyCardOptions = Array.isArray(parsed.policyCardOptions)
    ? parsed.policyCardOptions.filter((id): id is string => typeof id === 'string')
    : [];

  const hasAnnexAcquired = Boolean(parsed.hasAnnexAcquired);
  const hasStarRepositioning = Boolean(parsed.hasStarRepositioning);
  const activeEndlessTitles: EndlessTitleId[] = Array.isArray(parsed.activeEndlessTitles)
    ? Array.from(
        new Set(
          parsed.activeEndlessTitles.filter(
            (id): id is EndlessTitleId => typeof id === 'string' && id in ENDLESS_TITLES,
          ),
        ),
      )
    : [];

  const rawAudit = parsed.pendingQuarterAudit;
  const pendingQuarterAudit: QuarterAuditReport | null =
    rawAudit &&
    typeof rawAudit === 'object' &&
    typeof rawAudit.completedQuarter === 'number' &&
    Number.isFinite(rawAudit.completedQuarter) &&
    typeof rawAudit.nextQuarter === 'number' &&
    Number.isFinite(rawAudit.nextQuarter) &&
    typeof rawAudit.nextDay === 'number' &&
    Number.isFinite(rawAudit.nextDay) &&
    typeof rawAudit.retainedCash === 'number' &&
    Number.isFinite(rawAudit.retainedCash) &&
    typeof rawAudit.ownerValuationAfter === 'number' &&
    Number.isFinite(rawAudit.ownerValuationAfter)
      ? rawAudit
      : null;

  let phase = parsed.phase ?? 'morning';
  if (phase === 'quarter_audit' && !pendingQuarterAudit) {
    phase = 'morning';
  } else if (phase === 'quarter_start' && policyCardOptions.length === 0) {
    phase = 'morning';
  } else if (phase === 'event' && !parsed.currentEvent) {
    phase = 'decision';
  } else if ((phase === 'audit' || phase === 'event_result') && !parsed.lastAudit) {
    phase = 'morning';
  }

  const maxRooms =
    baseTotalRooms + extraRooms + (hasAnnexAcquired ? ENDLESS_V2_BALANCE.annexAddedRooms : 0);
  const rawDecision = parsed.currentDecision;
  const adr =
    rawDecision && typeof rawDecision.adr === 'number' && Number.isFinite(rawDecision.adr)
      ? Math.max(120, Math.min(MAX_ADR, Math.round(rawDecision.adr)))
      : scenario.initialFairPrice;
  const otaLocked =
    (PERSONAS[personaId].otaLockedUntilDay > 0 &&
      (parsed.day as number) <= PERSONAS[personaId].otaLockedUntilDay) ||
    activeEndlessTitles.includes('ota_terminator');
  const otaQuota = otaLocked
    ? 0
    : rawDecision &&
        typeof rawDecision.otaQuota === 'number' &&
        Number.isFinite(rawDecision.otaQuota)
      ? Math.max(0, Math.min(maxRooms, Math.round(rawDecision.otaQuota)))
      : maxRooms;
  const acceptGroup = Boolean(rawDecision?.acceptGroup);
  const staffMode =
    rawDecision?.staffMode === 'lean' ||
    rawDecision?.staffMode === 'standard' ||
    rawDecision?.staffMode === 'premium'
      ? rawDecision.staffMode
      : 'standard';

  const difficulty =
    parsed.difficulty === 'hard' || parsed.difficulty === 'hell' ? parsed.difficulty : 'standard';

  const quarter =
    typeof parsed.quarter === 'number' && Number.isInteger(parsed.quarter) && parsed.quarter >= 1
      ? parsed.quarter
      : Math.floor(((parsed.day as number) - 1) / 30) + 1;

  const deferredCashQueue: DeferredCashItem[] = Array.isArray(parsed.deferredCashQueue)
    ? parsed.deferredCashQueue
        .filter(
          (item): item is DeferredCashItem =>
            Boolean(
              item &&
                typeof item.amount === 'number' &&
                Number.isFinite(item.amount) &&
                typeof item.dueDay === 'number' &&
                Number.isFinite(item.dueDay),
            ),
        )
        .map((item) => ({
          ...item,
          kind:
            item.kind === 'annex_mortgage' ||
            item.kind === 'bridge_loan' ||
            item.kind === 'branch_loan' ||
            item.kind === 'other'
              ? item.kind
              : undefined,
          branchId: typeof item.branchId === 'string' ? item.branchId : undefined,
        }))
    : [];

  const rawCommitment = parsed.otaQuotaCommitment;
  const otaQuotaCommitment: OtaQuotaCommitment | null =
    rawCommitment &&
    typeof rawCommitment.minOtaRatio === 'number' &&
    Number.isFinite(rawCommitment.minOtaRatio) &&
    typeof rawCommitment.endDay === 'number' &&
    Number.isFinite(rawCommitment.endDay) &&
    typeof rawCommitment.penaltyCash === 'number' &&
    Number.isFinite(rawCommitment.penaltyCash)
      ? {
          minOtaRatio: rawCommitment.minOtaRatio,
          endDay: rawCommitment.endDay,
          penaltyCash: rawCommitment.penaltyCash,
        }
      : null;

  const morningAlerts: LocalizedText[] = Array.isArray(parsed.morningAlerts)
    ? parsed.morningAlerts.filter(
        (msg): msg is LocalizedText =>
          Boolean(msg && typeof msg.zh === 'string' && typeof msg.en === 'string'),
      )
    : [];

  const rawRolling = parsed.rolling15dStats;
  const rolling15dStats: Rolling15dStats =
    rawRolling &&
    typeof rawRolling === 'object' &&
    Number.isFinite(rawRolling.grossRevenue) &&
    Number.isFinite(rawRolling.netProfit) &&
    Number.isFinite(rawRolling.daysCounted)
      ? {
          grossRevenue: rawRolling.grossRevenue,
          netProfit: rawRolling.netProfit,
          daysCounted: Math.max(0, Math.round(rawRolling.daysCounted)),
        }
      : { grossRevenue: 0, netProfit: 0, daysCounted: 0 };

  const rawFireReason = parsed.boardFireReason;
  const boardFireReason: BoardFireReason | null =
    rawFireReason === 'gop_trust_zero' ||
    rawFireReason === 'consecutive_loss' ||
    rawFireReason === 'brand_delisted' ||
    rawFireReason === 'idle_cash_trust_zero'
      ? rawFireReason
      : null;

  const upgradedRoomCounts: Partial<Record<RoomUpgradeId, number>> = {};
  const rawCounts = parsed.upgradedRoomCounts;
  if (rawCounts && typeof rawCounts === 'object') {
    for (const id of ['soft_decor', 'sleep_core', 'heavy_hardfit'] as const) {
      const val = (rawCounts as Record<string, unknown>)[id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        upgradedRoomCounts[id] = Math.max(0, Math.min(maxRooms, Math.round(val)));
      }
    }
  }
  if (hasLegacyMattress) {
    upgradedRoomCounts.sleep_core = Math.max(upgradedRoomCounts.sleep_core ?? 0, baseTotalRooms);
  }
  if (hasLegacySoundproofing) {
    upgradedRoomCounts.heavy_hardfit = Math.max(upgradedRoomCounts.heavy_hardfit ?? 0, baseTotalRooms);
  }

  const rawLocked = parsed.lockedStrategy;
  const lockedStrategy: LockedStrategy | null =
    rawLocked &&
    typeof rawLocked === 'object' &&
    typeof rawLocked.roomPrice === 'number' &&
    Number.isFinite(rawLocked.roomPrice) &&
    typeof rawLocked.otaShareRatio === 'number' &&
    Number.isFinite(rawLocked.otaShareRatio)
      ? {
          roomPrice: Math.max(120, Math.min(MAX_ADR, Math.round(rawLocked.roomPrice))),
          otaShareRatio: Math.max(0, Math.min(1, rawLocked.otaShareRatio)),
          staffMode:
            rawLocked.staffMode === 'lean' || rawLocked.staffMode === 'premium'
              ? rawLocked.staffMode
              : 'standard',
        }
      : null;

  const rawSummary = parsed.lastAutoSkipSummary;
  const lastAutoSkipSummary: AutoSkipSummary | null =
    rawSummary &&
    typeof rawSummary === 'object' &&
    typeof rawSummary.daysSkipped === 'number' &&
    Number.isFinite(rawSummary.daysSkipped) &&
    rawSummary.daysSkipped > 0
      ? rawSummary
      : null;

  const rawBreaker = parsed.autoCircuitBreakerAlert;
  const autoCircuitBreakerAlert: AutoCircuitBreakerAlert | null =
    rawBreaker &&
    typeof rawBreaker === 'object' &&
    typeof rawBreaker.reason === 'string' &&
    typeof rawBreaker.day === 'number' &&
    rawBreaker.message
      ? rawBreaker
      : null;

  const pendingBranchDisposalId =
    typeof parsed.pendingBranchDisposalId === 'string' &&
    branches.some((b) => b.id === parsed.pendingBranchDisposalId)
      ? parsed.pendingBranchDisposalId
      : null;

  return {
    ...(parsed as GameState),
    scenarioId,
    personaId,
    difficulty,
    phase,
    hotelName: sanitizeHotelName(typeof parsed.hotelName === 'string' ? parsed.hotelName : undefined),
    quarter,
    isEndless: Boolean(parsed.isEndless || (parsed.day as number) > 30),
    inflationMultiplier:
      typeof parsed.inflationMultiplier === 'number' && Number.isFinite(parsed.inflationMultiplier)
        ? parsed.inflationMultiplier
        : Math.pow(ENDLESS_FC_INFLATION_RATE, quarter - 1),
    billInflationMultiplier:
      typeof parsed.billInflationMultiplier === 'number' &&
      Number.isFinite(parsed.billInflationMultiplier)
        ? parsed.billInflationMultiplier
        : Math.pow(1.15, quarter - 1),
    startingCash:
      typeof parsed.startingCash === 'number' && Number.isFinite(parsed.startingCash)
        ? parsed.startingCash
        : scenario.initialCash,
    baseTotalRooms,
    baseVcPerRoom:
      typeof parsed.baseVcPerRoom === 'number' && Number.isFinite(parsed.baseVcPerRoom)
        ? parsed.baseVcPerRoom
        : scenario.variableCostPerRoom,
    baseFcPerDay:
      typeof parsed.baseFcPerDay === 'number' && Number.isFinite(parsed.baseFcPerDay)
        ? parsed.baseFcPerDay
        : scenario.dailyFixedCost,
    baseBillDayAmount:
      typeof parsed.baseBillDayAmount === 'number' && Number.isFinite(parsed.baseBillDayAmount)
        ? parsed.baseBillDayAmount
        : scenario.billDayAmount,
    baseOtaCommissionRate:
      typeof parsed.baseOtaCommissionRate === 'number' &&
      Number.isFinite(parsed.baseOtaCommissionRate)
        ? parsed.baseOtaCommissionRate
        : scenario.otaCommissionRate,
    otaScore:
      typeof parsed.otaScore === 'number' && Number.isFinite(parsed.otaScore)
        ? Math.max(1, Math.min(5, parsed.otaScore))
        : scenario.initialOtaScore,
    otaRelation:
      typeof parsed.otaRelation === 'number' && Number.isFinite(parsed.otaRelation)
        ? Math.max(0, Math.min(100, parsed.otaRelation))
        : 60,
    facilityCondition:
      typeof parsed.facilityCondition === 'number' && Number.isFinite(parsed.facilityCondition)
        ? Math.max(0, Math.min(100, parsed.facilityCondition))
        : INITIAL_FACILITY_CONDITION,
    otaThrottleImmunityLeft:
      typeof parsed.otaThrottleImmunityLeft === 'number' &&
      Number.isFinite(parsed.otaThrottleImmunityLeft)
        ? Math.max(0, Math.round(parsed.otaThrottleImmunityLeft))
        : 0,
    rating: Math.max(1.0, Math.min(5.0, parsed.rating as number)),
    otaWeight:
      typeof parsed.otaWeight === 'number' && Number.isFinite(parsed.otaWeight)
        ? Math.max(0, Math.min(100, Math.round(parsed.otaWeight)))
        : personaId === 'tycoon' && (parsed.day as number) <= 30
          ? OTA_WEIGHT_CONFIG.tycoonFrozenWeight
          : OTA_WEIGHT_CONFIG.initialWeight,
    lowOtaQuotaStreak:
      typeof parsed.lowOtaQuotaStreak === 'number' && Number.isFinite(parsed.lowOtaQuotaStreak)
        ? Math.max(0, Math.round(parsed.lowOtaQuotaStreak))
        : 0,
    highQuotaZeroOtaSalesStreak:
      typeof parsed.highQuotaZeroOtaSalesStreak === 'number' &&
      Number.isFinite(parsed.highQuotaZeroOtaSalesStreak)
        ? Math.max(0, Math.round(parsed.highQuotaZeroOtaSalesStreak))
        : 0,
    otaCpcBoostDaysLeft:
      typeof parsed.otaCpcBoostDaysLeft === 'number' &&
      Number.isFinite(parsed.otaCpcBoostDaysLeft)
        ? Math.max(0, Math.round(parsed.otaCpcBoostDaysLeft))
        : 0,
    otaCpcCooldownDays:
      typeof parsed.otaCpcCooldownDays === 'number' &&
      Number.isFinite(parsed.otaCpcCooldownDays)
        ? Math.max(0, Math.round(parsed.otaCpcCooldownDays))
        : 0,
    otaGoldContractDaysLeft:
      typeof parsed.otaGoldContractDaysLeft === 'number' &&
      Number.isFinite(parsed.otaGoldContractDaysLeft)
        ? Math.max(0, Math.round(parsed.otaGoldContractDaysLeft))
        : 0,
    otaGoldContractCooldownDays:
      typeof parsed.otaGoldContractCooldownDays === 'number' &&
      Number.isFinite(parsed.otaGoldContractCooldownDays)
        ? Math.max(0, Math.round(parsed.otaGoldContractCooldownDays))
        : 0,
    fairPrice: Math.max(180, parsed.fairPrice as number),
    memberPool:
      memberAppState.tier === 'none' ? 0 : Math.max(1, parsed.memberPool as number),
    memberPromoCooldown:
      typeof parsed.memberPromoCooldown === 'number' &&
      Number.isFinite(parsed.memberPromoCooldown)
        ? Math.max(0, Math.round(parsed.memberPromoCooldown))
        : 0,
    memberPromoCountQuarter:
      typeof parsed.memberPromoCountQuarter === 'number' &&
      Number.isFinite(parsed.memberPromoCountQuarter)
        ? Math.max(0, Math.round(parsed.memberPromoCountQuarter))
        : 0,
    memberRoomNightsAcc:
      typeof parsed.memberRoomNightsAcc === 'number' &&
      Number.isFinite(parsed.memberRoomNightsAcc)
        ? Math.max(0, Math.round(parsed.memberRoomNightsAcc))
        : 0,
    daysSinceLastMemberPromo:
      typeof parsed.daysSinceLastMemberPromo === 'number' &&
      Number.isFinite(parsed.daysSinceLastMemberPromo)
        ? Math.max(0, Math.round(parsed.daysSinceLastMemberPromo))
        : 0,
    extraRooms,
    renovationLevel,
    restaurantLevel: 0,
    branchCount: 0,
    fnbState,
    branches,
    pendingBranchDisposalId,
    memberAppState,
    memberAppJustLaunchedDay:
      typeof parsed.memberAppJustLaunchedDay === 'number' &&
      Number.isFinite(parsed.memberAppJustLaunchedDay)
        ? Math.max(0, Math.round(parsed.memberAppJustLaunchedDay))
        : 0,
    autoOperateEnabled: Boolean(parsed.autoOperateEnabled),
    autoStopOnBigMarket:
      parsed.autoStopOnBigMarket === undefined ? true : Boolean(parsed.autoStopOnBigMarket),
    lockedStrategy,
    lastAutoSkipSummary,
    autoCircuitBreakerAlert,
    ownedUpgrades,
    upgradedRoomCounts,
    renovationDowntimeQueue: Array.isArray(parsed.renovationDowntimeQueue)
      ? parsed.renovationDowntimeQueue.filter(
          (item): item is RenovationDowntimeItem =>
            Boolean(
              item &&
                typeof item.id === 'string' &&
                (item.upgradeId === 'soft_decor' ||
                  item.upgradeId === 'sleep_core' ||
                  item.upgradeId === 'heavy_hardfit') &&
                typeof item.rooms === 'number' &&
                Number.isFinite(item.rooms) &&
                item.rooms > 0 &&
                typeof item.remainingDays === 'number' &&
                Number.isFinite(item.remainingDays) &&
                item.remainingDays > 0 &&
                typeof item.activeFromDay === 'number' &&
                Number.isFinite(item.activeFromDay),
            ),
        )
      : [],
    amenities: ((): AmenitiesState => {
      const rawAm = parsed.amenities;
      if (!rawAm || typeof rawAm !== 'object') return { ...DEFAULT_AMENITIES };
      const poolTier: PoolTier =
        rawAm.poolTier === 'outdoor' || rawAm.poolTier === 'indoor_heated'
          ? rawAm.poolTier
          : 'none';
      const hasGym = Boolean(rawAm.hasGym);
      return {
        hasGym,
        hasSpa: Boolean(rawAm.hasSpa),
        poolTier,
        gymPublicPass: hasGym && Boolean(rawAm.gymPublicPass),
        poolPublicPass: poolTier !== 'none' && Boolean(rawAm.poolPublicPass),
      };
    })(),
    activeBuffs: Array.isArray(parsed.activeBuffs) ? parsed.activeBuffs : [],
    activeModifiers: Array.isArray(parsed.activeModifiers) ? parsed.activeModifiers : [],
    accountsReceivable: Array.isArray(parsed.accountsReceivable) ? parsed.accountsReceivable : [],
    deferredBills: Array.isArray(parsed.deferredBills) ? parsed.deferredBills : [],
    pendingQuarterBriefing: parsed.pendingQuarterBriefing ?? null,
    activeMacroCycleId:
      typeof parsed.activeMacroCycleId === 'string' ? parsed.activeMacroCycleId : null,
    lastMacroCycleId:
      typeof parsed.lastMacroCycleId === 'string' ? parsed.lastMacroCycleId : null,
    activePolicyCardId:
      typeof parsed.activePolicyCardId === 'string' ? parsed.activePolicyCardId : null,
    policyCardOptions,
    memberCashflowFreezeDaysLeft:
      typeof parsed.memberCashflowFreezeDaysLeft === 'number' &&
      Number.isFinite(parsed.memberCashflowFreezeDaysLeft)
        ? Math.max(0, Math.round(parsed.memberCashflowFreezeDaysLeft))
        : 0,
    usedMilestoneIdsThisQuarter: Array.isArray(parsed.usedMilestoneIdsThisQuarter)
      ? parsed.usedMilestoneIdsThisQuarter.filter((id): id is string => typeof id === 'string')
      : [],
    deferredCashQueue,
    otaQuotaCommitment,
    morningAlerts,
    ownerValuation:
      typeof parsed.ownerValuation === 'number' && Number.isFinite(parsed.ownerValuation)
        ? Math.max(0, Math.round(parsed.ownerValuation))
        : 0,
    quarterlyNetProfit:
      typeof parsed.quarterlyNetProfit === 'number' && Number.isFinite(parsed.quarterlyNetProfit)
        ? Math.round(parsed.quarterlyNetProfit)
        : 0,
    quarterlyCapExSpent:
      typeof parsed.quarterlyCapExSpent === 'number' && Number.isFinite(parsed.quarterlyCapExSpent)
        ? Math.max(0, Math.round(parsed.quarterlyCapExSpent))
        : 0,
    starRepositioningPaidCapEx:
      typeof parsed.starRepositioningPaidCapEx === 'number' &&
      Number.isFinite(parsed.starRepositioningPaidCapEx)
        ? Math.max(0, Math.round(parsed.starRepositioningPaidCapEx))
        : 0,
    amenityPoolCapExPaid:
      typeof parsed.amenityPoolCapExPaid === 'number' &&
      Number.isFinite(parsed.amenityPoolCapExPaid)
        ? Math.max(0, Math.round(parsed.amenityPoolCapExPaid))
        : 0,
    boardTrust:
      typeof parsed.boardTrust === 'number' && Number.isFinite(parsed.boardTrust)
        ? Math.max(0, Math.round(parsed.boardTrust))
        : ENDLESS_V2_BALANCE.initialBoardTrust,
    maxBoardTrust:
      typeof parsed.maxBoardTrust === 'number' && Number.isFinite(parsed.maxBoardTrust)
        ? Math.max(
            ENDLESS_V2_BALANCE.initialBoardTrust,
            Math.round(parsed.maxBoardTrust),
          )
        : ENDLESS_V2_BALANCE.initialBoardTrust,
    consecutiveLossDays:
      typeof parsed.consecutiveLossDays === 'number' &&
      Number.isFinite(parsed.consecutiveLossDays)
        ? Math.max(0, Math.round(parsed.consecutiveLossDays))
        : 0,
    brandRedlineDays:
      typeof parsed.brandRedlineDays === 'number' && Number.isFinite(parsed.brandRedlineDays)
        ? Math.max(0, Math.round(parsed.brandRedlineDays))
        : 0,
    idleCashDays:
      typeof parsed.idleCashDays === 'number' && Number.isFinite(parsed.idleCashDays)
        ? Math.max(0, Math.round(parsed.idleCashDays))
        : 0,
    hasStarRepositioning,
    hasAnnexAcquired,
    annexDebtRemaining:
      typeof parsed.annexDebtRemaining === 'number' &&
      Number.isFinite(parsed.annexDebtRemaining)
        ? Math.max(0, Math.round(parsed.annexDebtRemaining))
        : 0,
    annexInstallmentsPaid:
      typeof parsed.annexInstallmentsPaid === 'number' &&
      Number.isFinite(parsed.annexInstallmentsPaid)
        ? Math.max(0, Math.round(parsed.annexInstallmentsPaid))
        : 0,
    annexPeakDebt:
      typeof parsed.annexPeakDebt === 'number' && Number.isFinite(parsed.annexPeakDebt)
        ? Math.max(0, Math.round(parsed.annexPeakDebt))
        : 0,
    rolling15dStats,
    lastGopMargin:
      typeof parsed.lastGopMargin === 'number' && Number.isFinite(parsed.lastGopMargin)
        ? parsed.lastGopMargin
        : null,
    consecutiveHighGopChecks:
      typeof parsed.consecutiveHighGopChecks === 'number' &&
      Number.isFinite(parsed.consecutiveHighGopChecks)
        ? Math.max(0, Math.round(parsed.consecutiveHighGopChecks))
        : 0,
    consecutiveHighMemberShareDays:
      typeof parsed.consecutiveHighMemberShareDays === 'number' &&
      Number.isFinite(parsed.consecutiveHighMemberShareDays)
        ? Math.max(0, Math.round(parsed.consecutiveHighMemberShareDays))
        : 0,
    consecutiveTightropeDays:
      typeof parsed.consecutiveTightropeDays === 'number' &&
      Number.isFinite(parsed.consecutiveTightropeDays)
        ? Math.max(0, Math.round(parsed.consecutiveTightropeDays))
        : 0,
    consecutiveZeroOtaDays:
      typeof parsed.consecutiveZeroOtaDays === 'number' &&
      Number.isFinite(parsed.consecutiveZeroOtaDays)
        ? Math.max(0, Math.round(parsed.consecutiveZeroOtaDays))
        : 0,
    crisesSurvivedCount:
      typeof parsed.crisesSurvivedCount === 'number' &&
      Number.isFinite(parsed.crisesSurvivedCount)
        ? Math.max(0, Math.round(parsed.crisesSurvivedCount))
        : 0,
    activeEndlessTitles,
    pendingQuarterAudit,
    boardFireReason,
    usedEventIds: Array.isArray(parsed.usedEventIds) ? parsed.usedEventIds : [],
    history: Array.isArray(parsed.history) ? parsed.history : [],
    repliedReviewIndices: Array.isArray(parsed.repliedReviewIndices)
      ? parsed.repliedReviewIndices
      : [],
    maintenanceUsedToday: Boolean(parsed.maintenanceUsedToday),
    totalCommissionPaid:
      typeof parsed.totalCommissionPaid === 'number' && Number.isFinite(parsed.totalCommissionPaid)
        ? parsed.totalCommissionPaid
        : 0,
    totalCommissionSaved:
      typeof parsed.totalCommissionSaved === 'number' &&
      Number.isFinite(parsed.totalCommissionSaved)
        ? parsed.totalCommissionSaved
        : 0,
    currentDecision: {
      adr,
      otaQuota,
      acceptGroup,
      staffMode,
    },
  };
}

export function loadLocalRun(): GameState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(RUN_STORAGE_KEY);
    if (raw) {
      return sanitizeSavedRun(JSON.parse(raw));
    }
    for (const legacyKey of LEGACY_RUN_STORAGE_KEYS) {
      const legacyRaw = window.localStorage.getItem(legacyKey);
      if (legacyRaw) {
        return sanitizeSavedRun(JSON.parse(legacyRaw));
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function clearLocalRun(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(RUN_STORAGE_KEY);
    for (const legacyKey of LEGACY_RUN_STORAGE_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }
  } catch {
    // Ignore
  }
}

export function loadLocalRecords(): HallOfFameRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HallOfFameRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalRecord(record: HallOfFameRecord): HallOfFameRecord[] {
  const existing = loadLocalRecords().filter((r) => r.id !== record.id);
  const next = [record, ...existing]
    .sort((a, b) => b.daysSurvived - a.daysSurvived || b.score - a.score)
    .slice(0, 6);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore
  }
  return next;
}

export function createMockWebAdapter(requestMockAd?: MockAdRequester): PlatformBridge {
  return {
    env: 'web',

    async ensureLogin() {
      return { loggedIn: true, reusedSession: true };
    },

    async showRewardedAd(placement: AdPlacement): Promise<RewardedAdResult> {
      if (requestMockAd) {
        return requestMockAd(placement);
      }
      return { rewarded: true };
    },

    saveRun: saveLocalRun,
    loadRun: loadLocalRun,
    clearRun: clearLocalRun,
    saveBestRecord: saveLocalRecord,
    loadBestRecords: loadLocalRecords,

    canOpenLeaderboard: () => false,
    canOpenAchievements: () => false,
    canUseCloudSave: () => false,
    async loadCloudSnapshot() {
      return null;
    },
    async saveCloudSnapshot() {
      return false;
    },
    unlockAchievement: () => false,
    openAchievements: () => false,

    async submitLeaderboardScore(): Promise<boolean> {
      return false;
    },

    async openLeaderboard(): Promise<boolean> {
      return false;
    },

    async requestReview(): Promise<boolean> {
      return false;
    },

    getCapsuleSafeInsets() {
      return { topPx: 0, rightPx: 0 };
    },
  };
}
