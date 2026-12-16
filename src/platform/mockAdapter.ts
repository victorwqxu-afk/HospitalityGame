import { DEFAULT_AMENITIES, type AmenitiesState, type PoolTier } from '../data/amenities';
import { ENDLESS_TITLES } from '../data/endlessTitles';
import { ENDLESS_V2_BALANCE } from '../data/endlessV2';
import { PERSONAS, type PersonaId } from '../data/personas';
import { type RenovationDowntimeItem, type RoomUpgradeId } from '../data/roomUpgrades';
import { SCENARIOS, type LocalizedText, type ScenarioId } from '../data/scenarios';
import { ENDLESS_FC_INFLATION_RATE, INITIAL_FACILITY_CONDITION } from '../engine/constants';
import { OTA_WEIGHT_CONFIG } from '../engine/otaWeightSystem';
import type {
  AdPlacement,
  BoardFireReason,
  DeferredCashItem,
  EndlessTitleId,
  GameState,
  HallOfFameRecord,
  OtaQuotaCommitment,
  QuarterAuditReport,
  Rolling15dStats,
} from '../engine/types';
import type { MockAdRequester, PlatformBridge, RewardedAdResult } from './types';

export const RUN_STORAGE_KEY = 'revpar_tycoon_active_run_v5';
export const LEGACY_RUN_STORAGE_KEYS = [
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
  const restaurantLevel =
    typeof parsed.restaurantLevel === 'number' && Number.isFinite(parsed.restaurantLevel)
      ? Math.max(0, Math.min(2, Math.round(parsed.restaurantLevel)))
      : 0;
  const branchCount =
    typeof parsed.branchCount === 'number' && Number.isFinite(parsed.branchCount)
      ? Math.max(0, Math.min(2, Math.round(parsed.branchCount)))
      : 0;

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
      ? Math.max(120, Math.min(1400, Math.round(rawDecision.adr)))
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
            item.kind === 'annex_mortgage' || item.kind === 'bridge_loan' || item.kind === 'other'
              ? item.kind
              : undefined,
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

  return {
    ...(parsed as GameState),
    scenarioId,
    personaId,
    difficulty,
    phase,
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
    fairPrice: Math.max(180, parsed.fairPrice as number),
    memberPool: Math.max(1, parsed.memberPool as number),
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
    restaurantLevel,
    branchCount,
    ownedUpgrades: Array.isArray(parsed.ownedUpgrades) ? parsed.ownedUpgrades : [],
    upgradedRoomCounts: (() => {
      const rawCounts = parsed.upgradedRoomCounts;
      const out: Partial<Record<RoomUpgradeId, number>> = {};
      if (rawCounts && typeof rawCounts === 'object') {
        for (const id of ['soft_decor', 'sleep_core', 'heavy_hardfit'] as const) {
          const val = (rawCounts as Record<string, unknown>)[id];
          if (typeof val === 'number' && Number.isFinite(val)) {
            out[id] = Math.max(0, Math.min(maxRooms, Math.round(val)));
          }
        }
      }
      return out;
    })(),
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
