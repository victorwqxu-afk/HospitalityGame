import {
  AMENITY_CONFIG,
  DEFAULT_AMENITIES,
  getStarRepositioningEffectiveCost,
  type AmenityBuildActionId,
  type AmenityToggleTarget,
} from '../data/amenities';
import {
  BRANCH_CONFIG,
  type BranchDirective,
  type BranchFinancingMode,
  type BranchManagerStyle,
} from '../data/branchConfig';
import { ENDLESS_TITLES, evaluateEndlessTitlesUnlock, getEndlessTitleModifiers } from '../data/endlessTitles';
import { ENDLESS_V2_BALANCE, getScaledIdleCashThreshold } from '../data/endlessV2';
import {
  DEFAULT_FNB_STATE,
  FNB_CONFIG,
  type FnbChefTier,
  type FnbIngredientMode,
  type FnbPositioning,
} from '../data/fnbConfig';
import { PERSONAS, type PersonaId } from '../data/personas';
import {
  ROOM_UPGRADES,
  advanceRenovationQueue,
  getRenovationClosedRooms,
  getRoomUpgradeProgress,
  type RoomUpgradeId,
} from '../data/roomUpgrades';
import { SCENARIOS, type LocalizedText, type ScenarioId } from '../data/scenarios';
import {
  AUTO_OPERATE_MAX_SILENT_DAYS,
  buildLockedStrategyFromState,
  canEnableAutoOperate,
  computeAutoDailyAllocation,
  evaluateAutoCircuitBreaker,
  shouldTriggerAutoEventNight,
} from './autoOperateSystem';
import { evaluateDailyBoardKpi, evaluateIdleCashAssessment } from './boardKpi';
import {
  createBranchFromTarget,
  resolveBranchDisposal,
  simulateBranchesDaily,
  startBranchExpansion,
  updateBranchSettings,
  type BranchDisposalOption,
} from './branchSystem';
import { generateQuarterSchedule } from './calendar';
import {
  BRIDGE_LOAN_CASH_THRESHOLD,
  BRIDGE_LOAN_PRINCIPAL,
  BRIDGE_LOAN_REPAY,
  BRIDGE_LOAN_TERM_DAYS,
  ENDLESS_BILL_INFLATION_RATE,
  ENDLESS_FC_INFLATION_RATE,
  ENDLESS_QUARTER_DEMAND_PRESSURE,
  FORECAST_RADAR_COOLDOWN_DAYS,
  FORECAST_RADAR_LOOKAHEAD_DAYS,
  INITIAL_FACILITY_CONDITION,
  MAX_DAYS,
  MIN_ADR,
  MIN_OTA_COMMISSION_RATE,
  REVIVAL_CASH_AMOUNT,
  getDifficultyConfig,
} from './constants';
import {
  EMPTY_RESOLVED_EFFECTS,
  clamp,
  getBuffSummary,
  getEffectiveAdrCeiling,
  getMarketFairPrice,
  isOtaLocked,
  roundRating,
  simulateDaySettlement,
  type ResolvedDayEffects,
} from './economy';
import { computeQuarterAudit } from './endlessAudit';
import {
  getEndlessMilestoneById,
  getPolicyCardById,
  pickNextMacroCycle,
  pickQuarterPolicyCards,
  resolveMilestoneChoice,
} from './endlessSystem';
import { pickDailyEvent, resolveEventChoice } from './events';
import {
  RENOVATION_TIERS,
  ROOM_EXPANSION_TIERS,
  getMaxMemberPool,
  getTotalRooms,
} from './expansions';
import { advanceFnbConstruction, updateFnbSettings } from './fnbSystem';
import { calculateRepairCost, getNextMaintenancePoints } from './maintenanceSystem';
import {
  DEFAULT_MEMBER_APP_STATE,
  advanceMemberAppDev,
  computeInitialPendingMembers,
  getMemberAppDevCost,
  getMemberAppDevDays,
} from './memberAppSystem';
import {
  MEMBER_SYSTEM_CONFIG,
  canRunMemberPromo,
  evaluateDormantMemberDecay,
} from './memberSystem';
import { OTA_WEIGHT_CONFIG, getOtaCpcCost, getOtaGoldContractSignFee } from './otaWeightSystem';
import { generateNightReviews } from './reviews';
import type {
  ActiveBuff,
  ActiveModifier,
  AutoSkipSummary,
  DailyDecision,
  DeferredCashItem,
  Difficulty,
  EndlessTitleId,
  EventResolution,
  ExpansionActionId,
  GameEvent,
  GameState,
  MarketingActionId,
  QuarterBriefing,
  UpgradeId,
} from './types';
import { MARKETING_ACTIONS, UPGRADES } from './upgrades';

export const DEFAULT_HOTEL_NAME = '栖梧公馆';

export function sanitizeHotelName(raw?: string): string {
  if (typeof raw !== 'string') return DEFAULT_HOTEL_NAME;
  const cleaned = raw
    .replace(/[「」\u0000-\u001F\u007F]/g, '')
    .trim();
  const sliced = Array.from(cleaned).slice(0, 12).join('').trim();
  return sliced || DEFAULT_HOTEL_NAME;
}

export interface StartGameOptions {
  scenarioId?: ScenarioId;
  personaId?: PersonaId;
  difficulty?: Difficulty;
  hotelName?: string;
}

export type GameAction =
  | {
      type: 'START_NEW_GAME';
      seed?: number;
      scenarioId?: ScenarioId;
      personaId?: PersonaId;
      difficulty?: Difficulty;
      hotelName?: string;
    }
  | { type: 'LOAD_SAVED_GAME'; state: GameState }
  | { type: 'UNLOCK_FORECAST_RADAR' }
  | { type: 'PROCEED_TO_DECISION' }
  | { type: 'UPDATE_DECISION'; patch: Partial<DailyDecision> }
  | { type: 'CONFIRM_DECISION' }
  | { type: 'RESOLVE_EVENT_CHOICE'; choiceId: string; usedAd: boolean }
  | { type: 'PROCEED_TO_AUDIT' }
  | { type: 'REVIVE_WITH_AD' }
  | { type: 'ACCEPT_BANKRUPTCY' }
  | { type: 'BUY_UPGRADE'; upgradeId: UpgradeId }
  | { type: 'START_ROOM_UPGRADE_BATCH'; upgradeId: RoomUpgradeId; batch: 5 | 10 | 'all' }
  | { type: 'BUILD_AMENITY'; amenityId: AmenityBuildActionId }
  | { type: 'TOGGLE_AMENITY_PUBLIC_PASS'; target: AmenityToggleTarget }
  | { type: 'BUILD_FNB_RESTAURANT' }
  | {
      type: 'SET_FNB_CONFIG';
      patch: Partial<{
        positioning: FnbPositioning;
        ingredientMode: FnbIngredientMode;
        chefTier: FnbChefTier;
        bundleWithRooms: boolean;
      }>;
    }
  | { type: 'OPEN_BRANCH'; targetId: string; financingMode: BranchFinancingMode }
  | { type: 'START_BRANCH_EXPANSION'; branchId: string }
  | {
      type: 'UPDATE_BRANCH_SETTINGS';
      branchId: string;
      patch: Partial<{ managerStyle: BranchManagerStyle; directive: BranchDirective }>;
    }
  | { type: 'RESOLVE_BRANCH_DISPOSAL'; branchId: string; option: BranchDisposalOption }
  | { type: 'START_MEMBER_APP_DEV'; targetTier: 'v1_lite' | 'v2_native' }
  | { type: 'BUY_OTA_CPC_BOOST' }
  | { type: 'SIGN_OTA_GOLD_CONTRACT' }
  | { type: 'RUN_EXPANSION'; expansionId: ExpansionActionId }
  | { type: 'BUY_STAR_REPOSITIONING' }
  | { type: 'ACQUIRE_ANNEX_BUILDING' }
  | { type: 'RUN_MARKETING_ACTION'; actionId: MarketingActionId }
  | { type: 'REPLY_GUEST_REVIEW'; reviewIndex: number }
  | { type: 'RUN_FACILITY_MAINTENANCE' }
  | { type: 'TAKE_BRIDGE_LOAN' }
  | { type: 'TOGGLE_AUTO_OPERATE'; enabled?: boolean }
  | { type: 'SET_AUTO_STOP_BIG_MARKET'; enabled: boolean }
  | { type: 'RUN_AUTO_OPERATE_STEP' }
  | { type: 'CONTINUE_AUTO_OPERATE' }
  | { type: 'PAUSE_AUTO_OPERATE' }
  | { type: 'DISMISS_AUTO_ALERT' }
  | { type: 'ADVANCE_NEXT_DAY' }
  | { type: 'ENTER_ENDLESS_MODE' }
  | { type: 'CONFIRM_QUARTER_AUDIT' }
  | { type: 'SELECT_QUARTER_POLICY_CARD'; cardId: string }
  | { type: 'RETIRE_ENDLESS' }
  | { type: 'DISMISS_QUARTER_BRIEFING' }
  | { type: 'RESET_TO_TITLE' };

function computeDefaultDecisionForDay(state: GameState): DailyDecision {
  const schedule = state.schedule[state.day - 1];
  const buff = getBuffSummary(state.activeBuffs, state.activeModifiers ?? []);
  const totalRooms = getTotalRooms(state);
  const renoClosed = getRenovationClosedRooms(
    state.renovationDowntimeQueue,
    state.day,
    totalRooms,
  );
  const availableRooms = Math.max(0, totalRooms - buff.unavailableRooms - renoClosed);
  const marketFair = getMarketFairPrice(state, schedule);
  const adrCeiling = getEffectiveAdrCeiling(state, schedule);
  const adr = clamp(Math.round(marketFair / 10) * 10, MIN_ADR, adrCeiling);

  const otaLocked = isOtaLocked(state);
  const memberAppUnlocked = (state.memberAppState?.tier ?? 'none') !== 'none';
  let otaQuota = 0;
  if (!otaLocked) {
    const reservedForMembers =
      memberAppUnlocked &&
      state.memberPool >= 15 &&
      (schedule.conditionId === 'concert' || schedule.conditionId === 'expo')
        ? Math.min(availableRooms, Math.round(state.memberPool * 0.2))
        : 0;
    otaQuota = Math.max(0, availableRooms - reservedForMembers);
    if (state.otaQuotaCommitment && state.day <= state.otaQuotaCommitment.endDay) {
      const committedMin = Math.min(
        availableRooms,
        Math.ceil(availableRooms * state.otaQuotaCommitment.minOtaRatio),
      );
      otaQuota = Math.max(otaQuota, committedMin);
    }
    if ((state.otaGoldContractDaysLeft ?? 0) > 0) {
      const contractMin = Math.min(
        availableRooms,
        Math.ceil(availableRooms * OTA_WEIGHT_CONFIG.goldContractMinQuotaRatio),
      );
      otaQuota = Math.max(otaQuota, contractMin);
    }
  }

  return {
    adr,
    otaQuota,
    acceptGroup: false,
    staffMode: 'standard',
  };
}

export function createInitialGameState(
  seed = Date.now() & 0x7fffffff,
  options?: Difficulty | StartGameOptions,
): GameState {
  const opts: StartGameOptions =
    typeof options === 'string' ? { difficulty: options } : options ?? {};

  const scenarioId: ScenarioId =
    opts.scenarioId && SCENARIOS[opts.scenarioId] ? opts.scenarioId : 'old_town';
  const personaId: PersonaId =
    opts.personaId && PERSONAS[opts.personaId] ? opts.personaId : 'auditor';
  const difficulty: Difficulty =
    opts.difficulty === 'hard' || opts.difficulty === 'hell' ? opts.difficulty : 'standard';

  const scenario = SCENARIOS[scenarioId];
  const persona = PERSONAS[personaId];
  const diff = getDifficultyConfig(difficulty);

  const normalizedSeed = seed === 0 ? 20261215 : seed;
  const { schedule, rngState } = generateQuarterSchedule(normalizedSeed, scenario, 1, 1);

  const startingCash = Math.max(1000, scenario.initialCash + diff.cashOffset + persona.cashDelta);
  const baseOtaCommissionRate = Math.max(
    persona.otaCommissionFloor ?? MIN_OTA_COMMISSION_RATE,
    Math.round((scenario.otaCommissionRate + persona.otaCommissionDelta) * 1000) / 1000,
  );
  const initialRating = roundRating(scenario.initialReputation + persona.reputationDelta);
  const pendingInitialMembers = computeInitialPendingMembers(
    scenario.initialMemberPool,
    personaId,
  );

  const initialAlerts: LocalizedText[] =
    personaId === 'tycoon'
      ? [
          {
            zh: '💡 小陈提醒：硬核地产开局前 30 天禁用 OTA，建议今日直接投入 ¥22,000 启动【基础会员小程序】研发（2 天上线），前 2 天先靠散客稳步过渡！',
            en: '💡 Xiao Chen Tip: OTAs are locked for 30 days under Real Estate Tycoon—start Lite Member App R&D today (¥22,000, 2d build) while walk-ins cover Days 1–2!',
          },
        ]
      : [];

  const baseState: GameState = {
    seed: normalizedSeed,
    scenarioId,
    personaId,
    difficulty,
    rngState,
    phase: 'morning',
    day: 1,
    quarter: 1,
    isEndless: false,
    inflationMultiplier: 1,
    billInflationMultiplier: 1,
    startingCash,
    baseTotalRooms: scenario.totalRooms,
    baseVcPerRoom: scenario.variableCostPerRoom,
    baseFcPerDay: scenario.dailyFixedCost,
    baseBillDayAmount: scenario.billDayAmount,
    baseOtaCommissionRate,
    hotelName: sanitizeHotelName(opts.hotelName),
    cash: startingCash,
    ownerValuation: 0,
    quarterlyNetProfit: 0,
    quarterlyCapExSpent: 0,
    starRepositioningPaidCapEx: 0,
    amenityPoolCapExPaid: 0,
    boardTrust: ENDLESS_V2_BALANCE.initialBoardTrust,
    maxBoardTrust: ENDLESS_V2_BALANCE.initialBoardTrust,
    consecutiveLossDays: 0,
    brandRedlineDays: 0,
    idleCashDays: 0,
    hasStarRepositioning: false,
    hasAnnexAcquired: false,
    annexDebtRemaining: 0,
    annexInstallmentsPaid: 0,
    annexPeakDebt: 0,
    rolling15dStats: { grossRevenue: 0, netProfit: 0, daysCounted: 0 },
    lastGopMargin: null,
    consecutiveHighGopChecks: 0,
    consecutiveHighMemberShareDays: 0,
    consecutiveTightropeDays: 0,
    consecutiveZeroOtaDays: 0,
    crisesSurvivedCount: 0,
    activeEndlessTitles: [],
    pendingQuarterAudit: null,
    boardFireReason: null,
    rating: initialRating,
    otaScore: scenario.initialOtaScore,
    otaRelation: 60,
    otaWeight:
      personaId === 'tycoon'
        ? OTA_WEIGHT_CONFIG.tycoonFrozenWeight
        : OTA_WEIGHT_CONFIG.initialWeight,
    lowOtaQuotaStreak: 0,
    highQuotaZeroOtaSalesStreak: 0,
    otaCpcBoostDaysLeft: 0,
    otaCpcCooldownDays: 0,
    otaGoldContractDaysLeft: 0,
    otaGoldContractCooldownDays: 0,
    facilityCondition: INITIAL_FACILITY_CONDITION,
    fairPrice: scenario.initialFairPrice,
    memberPool: 0,
    memberPromoCooldown: 0,
    memberPromoCountQuarter: 0,
    memberRoomNightsAcc: 0,
    daysSinceLastMemberPromo: 0,
    extraRooms: 0,
    renovationLevel: 0,
    restaurantLevel: 0,
    branchCount: 0,
    fnbState: { ...DEFAULT_FNB_STATE },
    branches: [],
    pendingBranchDisposalId: null,
    memberAppState: {
      tier: 'none',
      devInProgress: null,
      pendingInitialMembers,
    },
    memberAppJustLaunchedDay: 0,
    autoOperateEnabled: false,
    autoStopOnBigMarket: true,
    lockedStrategy: null,
    lastAutoSkipSummary: null,
    autoCircuitBreakerAlert: null,
    otaThrottleImmunityLeft: persona.otaThrottleImmunityCharges,
    schedule,
    ownedUpgrades: [],
    upgradedRoomCounts: {},
    renovationDowntimeQueue: [],
    amenities: { ...DEFAULT_AMENITIES },
    activeBuffs: [],
    activeModifiers: [],
    accountsReceivable: [],
    deferredBills: [],
    pendingQuarterBriefing: null,
    activeMacroCycleId: null,
    lastMacroCycleId: null,
    activePolicyCardId: null,
    policyCardOptions: [],
    memberCashflowFreezeDaysLeft: 0,
    usedMilestoneIdsThisQuarter: [],
    deferredCashQueue: [],
    otaQuotaCommitment: null,
    morningAlerts: initialAlerts,
    bridgeLoan: null,
    usedEventIds: [],
    currentDecision: {
      adr: scenario.initialFairPrice,
      otaQuota: persona.otaLockedUntilDay >= 1 ? 0 : scenario.totalRooms,
      acceptGroup: false,
      staffMode: 'standard',
    },
    currentEvent: null,
    lastEventResolution: null,
    lastAudit: null,
    history: [],
    marketingUsedToday: null,
    repliedReviewIndices: [],
    maintenanceUsedToday: false,
    forecastUnlockedUntilDay: 0,
    forecastRadarCooldownUntilDay: 0,
    revivalUsed: false,
    pendingBankruptcy: false,
    adsWatchedCount: 0,
    totalCommissionPaid: 0,
    totalCommissionSaved: 0,
  };

  return {
    ...baseState,
    currentDecision: computeDefaultDecisionForDay(baseState),
  };
}

export function createTitleState(): GameState {
  const state = createInitialGameState(20261215);
  return {
    ...state,
    phase: 'title',
  };
}

function mergeOrPushBuff(existing: ActiveBuff[], incoming: ActiveBuff): ActiveBuff[] {
  const filtered = existing.filter((b) => b.id !== incoming.id);
  return [...filtered, incoming];
}

function mergeOrPushModifier(
  existing: ActiveModifier[],
  incoming: ActiveModifier,
): ActiveModifier[] {
  const filtered = existing.filter((m) => m.id !== incoming.id);
  return [...filtered, incoming];
}

function buildQuarterBriefing(
  state: GameState,
  nextQuarter: number,
  nextDay: number,
  nextInflationMult: number,
  nextBillMult: number,
): QuarterBriefing {
  const persona = PERSONAS[state.personaId ?? 'auditor'];
  const prevDailyFc = Math.round(
    state.baseFcPerDay * persona.fcMultiplier * (state.inflationMultiplier ?? 1),
  );
  const newDailyFc = Math.round(state.baseFcPerDay * persona.fcMultiplier * nextInflationMult);
  const prevBillAmount = Math.round(
    state.baseBillDayAmount * (state.billInflationMultiplier ?? 1),
  );
  const newBillAmount = Math.round(state.baseBillDayAmount * nextBillMult);

  return {
    quarter: nextQuarter,
    day: nextDay,
    prevDailyFc,
    newDailyFc,
    prevBillAmount,
    newBillAmount,
    inflationMultiplier: nextInflationMult,
    billInflationMultiplier: nextBillMult,
    demandPressurePenalty: (nextQuarter - 1) * ENDLESS_QUARTER_DEMAND_PRESSURE,
  };
}

function prepareQuarterTransition(
  baseState: GameState,
  nextDay: number,
  nextQuarter: number,
  nextSchedule: GameState['schedule'],
  nextBuffs: ActiveBuff[],
  nextModifiers: ActiveModifier[],
  extraOverrides: Partial<GameState> = {},
): GameState {
  const nextInflation = Number(Math.pow(ENDLESS_FC_INFLATION_RATE, nextQuarter - 1).toFixed(4));
  const nextBillInflation = Number(
    Math.pow(ENDLESS_BILL_INFLATION_RATE, nextQuarter - 1).toFixed(4),
  );
  const briefing = buildQuarterBriefing(
    baseState,
    nextQuarter,
    nextDay,
    nextInflation,
    nextBillInflation,
  );
  const prevCycleId = baseState.activeMacroCycleId ?? baseState.lastMacroCycleId ?? null;
  const cyclePick = pickNextMacroCycle(baseState.rngState, prevCycleId);
  const cardsPick = pickQuarterPolicyCards(cyclePick.rngState, 3);

  const nextState: GameState = {
    ...baseState,
    ...extraOverrides,
    phase: 'quarter_start',
    isEndless: true,
    day: nextDay,
    quarter: nextQuarter,
    rngState: cardsPick.rngState,
    inflationMultiplier: nextInflation,
    billInflationMultiplier: nextBillInflation,
    schedule: nextSchedule,
    activeBuffs: nextBuffs,
    activeModifiers: nextModifiers,
    memberPromoCountQuarter: 0,
    pendingQuarterBriefing: briefing,
    lastMacroCycleId: prevCycleId,
    activeMacroCycleId: cyclePick.cycle.id,
    activePolicyCardId: null,
    policyCardOptions: cardsPick.cardIds,
    usedMilestoneIdsThisQuarter: [],
    usedEventIds: [],
    currentEvent: null,
    lastEventResolution: null,
    marketingUsedToday: null,
    repliedReviewIndices: [],
    maintenanceUsedToday: false,
  };

  return {
    ...nextState,
    currentDecision: computeDefaultDecisionForDay(nextState),
  };
}

function applyNightSettlement(
  state: GameState,
  decision: DailyDecision,
  dayEffects: ResolvedDayEffects,
  resolution: EventResolution | undefined,
  opts: {
    targetPhase: GameState['phase'];
    nextSchedule: GameState['schedule'];
    rngState: number;
    otaCommitmentPenalty: number;
    nextOtaQuotaCommitment: GameState['otaQuotaCommitment'];
    grantBuff?: ActiveBuff;
    nextDayBuff?: ActiveBuff;
    newModifiers: ActiveModifier[];
    newReceivable?: GameState['accountsReceivable'][number];
    newDeferredBill?: GameState['deferredBills'][number];
    newDeferredCash?: DeferredCashItem;
    consumedOtaImmunity: boolean;
    isLargeEndlessCrisis: boolean;
    grantFnbAward: boolean;
    resetFnbPremadeRisk: boolean;
    switchFnbToFresh: boolean;
    usedAd: boolean;
  },
): GameState {
  // Settle bridge loan, due receivables, and due deferred bills landing on state.day
  let loanRepaidAmount = 0;
  let nextLoan = state.bridgeLoan;
  if (state.bridgeLoan && state.day >= state.bridgeLoan.dueDay) {
    loanRepaidAmount = state.bridgeLoan.repayAmount;
    nextLoan = null;
  }

  let receivableCollectedAmount = 0;
  const remainingReceivables = (state.accountsReceivable ?? []).filter((item) => {
    if (item.dueDay <= state.day) {
      receivableCollectedAmount += item.amount;
      return false;
    }
    return true;
  });
  if (opts.newReceivable) {
    remainingReceivables.push(opts.newReceivable);
  }

  let deferredBillPaidAmount = 0;
  const remainingDeferredBills = (state.deferredBills ?? []).filter((bill) => {
    if (bill.dueDay <= state.day) {
      deferredBillPaidAmount += bill.amount;
      return false;
    }
    return true;
  });
  if (opts.newDeferredBill) {
    remainingDeferredBills.push(opts.newDeferredBill);
  }

  const nextDeferredCashQueue = [...(state.deferredCashQueue ?? [])];
  if (opts.newDeferredCash) {
    nextDeferredCashQueue.push(opts.newDeferredCash);
  }

  let nextModifiers = [...(state.activeModifiers ?? [])];
  for (const mod of opts.newModifiers) {
    nextModifiers = mergeOrPushModifier(nextModifiers, {
      ...mod,
      remainingDays: mod.remainingDays,
    });
  }

  // Chain branches daily simulation (settled to HQ every 5 days)
  const daySchedule = state.schedule[state.day - 1];
  const branchSim = simulateBranchesDaily(state, daySchedule, opts.rngState);

  const settled = simulateDaySettlement(
    {
      ...state,
      activeModifiers: nextModifiers,
    },
    decision,
    dayEffects,
    resolution,
    {
      loanRepaidAmount,
      receivableCollectedAmount,
      deferredBillPaidAmount,
      otaCommitmentPenalty: opts.otaCommitmentPenalty,
      branchSettlementCash: branchSim.branchSettlementCash,
    },
  );

  // Buffs granted post-settlement tick once in ADVANCE_NEXT_DAY before Day+1
  let nextActiveBuffs = [...state.activeBuffs];
  if (opts.grantBuff) {
    nextActiveBuffs = mergeOrPushBuff(nextActiveBuffs, {
      ...opts.grantBuff,
      remainingDays: opts.grantBuff.remainingDays + 1,
    });
  }
  if (opts.nextDayBuff) {
    nextActiveBuffs = mergeOrPushBuff(nextActiveBuffs, {
      ...opts.nextDayBuff,
      remainingDays: opts.nextDayBuff.remainingDays + 1,
    });
  }

  let nextFnbState = state.fnbState ?? { ...DEFAULT_FNB_STATE };
  if (nextFnbState.built) {
    nextFnbState = {
      ...nextFnbState,
      premadeRisk:
        opts.resetFnbPremadeRisk || opts.switchFnbToFresh ? 0 : settled.nextFnbPremadeRisk,
      starChefDaysActive: settled.nextFnbStarChefDaysActive,
      hasGourmetAward: opts.grantFnbAward ? true : nextFnbState.hasGourmetAward,
      ingredientMode: opts.switchFnbToFresh ? 'fresh' : nextFnbState.ingredientMode,
    };
  }

  let nextMemberAppState = state.memberAppState ?? { ...DEFAULT_MEMBER_APP_STATE };
  if (nextMemberAppState.tier === 'none' && dayEffects.memberPoolDelta > 0) {
    nextMemberAppState = {
      ...nextMemberAppState,
      pendingInitialMembers: Math.max(
        0,
        (nextMemberAppState.pendingInitialMembers ?? 0) + Math.round(dayEffects.memberPoolDelta),
      ),
    };
  }

  const nextQuarterlyNetProfit =
    (state.quarterlyNetProfit ?? 0) +
    settled.audit.operatingProfit +
    settled.audit.eventCashDelta;

  const nextCrisesSurvivedCount =
    state.isEndless && opts.isLargeEndlessCrisis && settled.nextCash >= 0
      ? (state.crisesSurvivedCount ?? 0) + 1
      : (state.crisesSurvivedCount ?? 0);

  const kpiUpdate = evaluateDailyBoardKpi(
    state,
    settled.audit,
    settled.nextRating,
    settled.nextFacilityCondition,
  );

  const titleEval = evaluateEndlessTitlesUnlock(
    {
      ...state,
      crisesSurvivedCount: nextCrisesSurvivedCount,
      consecutiveHighGopChecks: kpiUpdate.consecutiveHighGopChecks,
    },
    settled.audit,
  );

  let nextBoardTrust = kpiUpdate.boardTrust;
  let nextMaxBoardTrust = state.maxBoardTrust ?? ENDLESS_V2_BALANCE.initialBoardTrust;
  if (titleEval.newlyUnlocked.includes('iron_gop_master')) {
    nextMaxBoardTrust += 1;
    nextBoardTrust += 1;
  }

  const titleAlerts: LocalizedText[] = titleEval.newlyUnlocked.map((id: EndlessTitleId) => ({
    zh: `🏆 解锁无尽称号【${ENDLESS_TITLES[id].name.zh}】：${ENDLESS_TITLES[id].proTag.zh}`,
    en: `🏆 Endless Title Unlocked [${ENDLESS_TITLES[id].name.en}]: ${ENDLESS_TITLES[id].proTag.en}`,
  }));

  const nextGoldCooldown =
    settled.otaWeightUpdate.breachPenalty > 0
      ? OTA_WEIGHT_CONFIG.goldContractCooldownDays
      : (state.otaGoldContractCooldownDays ?? 0);

  return {
    ...state,
    phase: opts.targetPhase,
    rngState: branchSim.nextRngState,
    schedule: opts.nextSchedule,
    currentDecision: decision,
    cash: settled.nextCash,
    quarterlyNetProfit: nextQuarterlyNetProfit,
    crisesSurvivedCount: nextCrisesSurvivedCount,
    rolling15dStats: kpiUpdate.rolling15dStats,
    consecutiveLossDays: kpiUpdate.consecutiveLossDays,
    brandRedlineDays: kpiUpdate.brandRedlineDays,
    boardTrust: nextBoardTrust,
    maxBoardTrust: nextMaxBoardTrust,
    lastGopMargin: kpiUpdate.lastGopMargin,
    consecutiveHighGopChecks: kpiUpdate.consecutiveHighGopChecks,
    consecutiveHighMemberShareDays: titleEval.nextConsecutiveHighMemberShareDays,
    consecutiveTightropeDays: titleEval.nextConsecutiveTightropeDays,
    consecutiveZeroOtaDays: titleEval.nextConsecutiveZeroOtaDays,
    activeEndlessTitles: titleEval.nextActiveTitles,
    boardFireReason: kpiUpdate.firedReason,
    morningAlerts: [
      ...kpiUpdate.alerts,
      ...titleAlerts,
      ...settled.otaWeightUpdate.alerts,
      ...branchSim.alerts,
    ],
    rating: settled.nextRating,
    otaScore: settled.nextOtaScore,
    otaRelation: settled.nextOtaRelation,
    otaWeight: settled.otaWeightUpdate.weightAfter,
    lowOtaQuotaStreak: settled.otaWeightUpdate.nextLowOtaQuotaStreak,
    highQuotaZeroOtaSalesStreak: settled.otaWeightUpdate.nextHighQuotaZeroOtaSalesStreak,
    otaGoldContractDaysLeft: settled.otaWeightUpdate.nextGoldContractDaysLeft,
    otaGoldContractCooldownDays: nextGoldCooldown,
    facilityCondition: settled.nextFacilityCondition,
    fairPrice: settled.nextFairPrice,
    memberPool: settled.nextMemberPool,
    memberRoomNightsAcc: settled.nextMemberRoomNightsAcc,
    fnbState: nextFnbState,
    branches: branchSim.nextBranches,
    pendingBranchDisposalId: state.pendingBranchDisposalId ?? branchSim.disposalBranchId,
    memberAppState: nextMemberAppState,
    otaThrottleImmunityLeft: Math.max(
      0,
      (state.otaThrottleImmunityLeft ?? 0) - (opts.consumedOtaImmunity ? 1 : 0),
    ),
    bridgeLoan: nextLoan,
    accountsReceivable: remainingReceivables,
    deferredBills: remainingDeferredBills,
    deferredCashQueue: nextDeferredCashQueue,
    otaQuotaCommitment: opts.nextOtaQuotaCommitment,
    activeBuffs: nextActiveBuffs,
    activeModifiers: nextModifiers,
    lastEventResolution: resolution ?? null,
    lastAudit: settled.audit,
    history: [...state.history, settled.audit],
    pendingBankruptcy: false,
    adsWatchedCount: state.adsWatchedCount + (opts.usedAd ? 1 : 0),
    totalCommissionPaid: state.totalCommissionPaid + settled.audit.commission,
    totalCommissionSaved: state.totalCommissionSaved + settled.audit.commissionSavedByMembers,
  };
}

function advanceDayOvernightEffects(
  state: GameState,
  baseCash: number,
  initialOwnerValuation: number,
  initialMorningAlerts: LocalizedText[],
  nextDay: number,
  nextQuarter: number,
  isQuarterAuditConfirm: boolean,
): {
  nextSchedule: GameState['schedule'];
  nextBuffs: ActiveBuff[];
  nextModifiers: ActiveModifier[];
  nextCash: number;
  nextOwnerValuation: number;
  nextAnnexDebt: number;
  nextAnnexPaid: number;
  nextBranches: GameState['branches'];
  remainingDeferredCash: DeferredCashItem[];
  nextFreezeDays: number;
  nextOtaCommitment: GameState['otaQuotaCommitment'];
  nextFnbState: GameState['fnbState'];
  nextAppState: GameState['memberAppState'];
  nextAppJustLaunchedDay: number;
  nextMemberPool: number;
  nextDaysSincePromo: number;
  nextMemberPromoCooldown: number;
  nextMemberPromoCountQuarter: number;
  nextOtaCpcBoostDaysLeft: number;
  nextOtaCpcCooldownDays: number;
  nextOtaGoldContractDaysLeft: number;
  nextOtaGoldContractCooldownDays: number;
  nextUpgradedRoomCounts: GameState['upgradedRoomCounts'];
  nextRenovationQueue: GameState['renovationDowntimeQueue'];
  nextActiveEndlessTitles: EndlessTitleId[];
  morningAlerts: LocalizedText[];
} {
  const scenario = SCENARIOS[state.scenarioId ?? 'old_town'];
  const nextBuffs = state.activeBuffs
    .map((b) => ({ ...b, remainingDays: b.remainingDays - 1 }))
    .filter((b) => b.remainingDays > 0);
  const nextModifiers = (state.activeModifiers ?? [])
    .map((m) => ({ ...m, remainingDays: m.remainingDays - 1 }))
    .filter((m) => m.remainingDays > 0);

  let nextSchedule = [...state.schedule];
  if (nextDay > nextSchedule.length) {
    const startOfQuarter = (nextQuarter - 1) * 30 + 1;
    const added = generateQuarterSchedule(state.seed, scenario, startOfQuarter, nextQuarter);
    nextSchedule = [...nextSchedule, ...added.schedule];
  }

  const prevFreezeDays = state.memberCashflowFreezeDaysLeft ?? 0;
  const nextFreezeDays = Math.max(0, prevFreezeDays - 1);

  const morningAlerts: LocalizedText[] = [...initialMorningAlerts];
  let settledDeferredCash = 0;
  let nextAnnexDebt = state.annexDebtRemaining ?? 0;
  let nextAnnexPaid = state.annexInstallmentsPaid ?? 0;
  let nextOwnerValuation = initialOwnerValuation;
  let nextBranches = [...(state.branches ?? [])];

  const remainingDeferredCash = (state.deferredCashQueue ?? []).filter((item) => {
    if (item.dueDay <= nextDay) {
      settledDeferredCash += item.amount;
      if (item.kind === 'annex_mortgage') {
        nextAnnexPaid += 1;
        nextAnnexDebt = Math.max(0, nextAnnexDebt - Math.abs(item.amount));
        nextOwnerValuation += ENDLESS_V2_BALANCE.annexInstallmentValuationBonus;
      } else if (item.kind === 'branch_loan' && item.branchId) {
        nextBranches = nextBranches.map((b) =>
          b.id === item.branchId
            ? {
                ...b,
                remainingLoanDebt: Math.max(0, b.remainingLoanDebt - Math.abs(item.amount)),
              }
            : b,
        );
      }
      const absFmt = Math.abs(item.amount).toLocaleString();
      morningAlerts.push({
        zh: `${item.amount >= 0 ? '💰 到期回款入账' : '🏦 到期款项自动扣款'}（${item.labelI18n?.zh ?? item.label ?? `D${nextDay}`}）：${item.amount >= 0 ? '+' : '-'}¥${absFmt}`,
        en: `${item.amount >= 0 ? '💰 Scheduled Credit' : '🏦 Scheduled Debit'} (${item.labelI18n?.en ?? item.label ?? `D${nextDay}`}): ${item.amount >= 0 ? '+' : '-'}¥${absFmt}`,
      });
      return false;
    }
    return true;
  });

  const nextCash = Math.round(baseCash + settledDeferredCash);

  if (prevFreezeDays > 0 && nextFreezeDays === 0) {
    morningAlerts.push({
      zh: '💳 会员储值卡冻结期结束：今日起自有会员住店恢复正常现金入账！',
      en: '💳 Prepaid Card freeze ended: direct member stays yield full cash again today!',
    });
  }

  let nextOtaCommitment = state.otaQuotaCommitment ?? null;
  if (nextOtaCommitment && nextDay > nextOtaCommitment.endDay) {
    nextOtaCommitment = null;
    morningAlerts.push({
      zh: '🤝 OTA 季度房源保底对赌期顺利履约结束，今日起恢复全部控房自由！',
      en: '🤝 OTA quota guarantee period completed cleanly—full room allocation freedom restored!',
    });
  }

  const renoAdvance = advanceRenovationQueue(
    state.renovationDowntimeQueue,
    state.upgradedRoomCounts,
    nextDay,
    getTotalRooms(state),
  );
  morningAlerts.push(...renoAdvance.alerts);

  const fnbAdvance = advanceFnbConstruction(state.fnbState ?? DEFAULT_FNB_STATE);
  morningAlerts.push(...fnbAdvance.alerts);

  const appAdvance = advanceMemberAppDev(state, nextDay);
  morningAlerts.push(...appAdvance.alerts);
  const nextAppJustLaunchedDay =
    appAdvance.launchedDay > 0 ? appAdvance.launchedDay : state.memberAppJustLaunchedDay ?? 0;

  if (
    nextDay === 2 &&
    appAdvance.nextAppState.tier === 'none' &&
    !appAdvance.nextAppState.devInProgress
  ) {
    morningAlerts.push({
      zh: '💡 小陈引导：攒够 ¥22,000 后记得在「营销获客」或渠道配额栏研发【基础会员小程序】，解锁直订会员摆脱高额 OTA 抽佣！',
      en: '💡 Xiao Chen Tip: Save ¥22,000 to develop the Lite Member App in Marketing or Channel Dock—unlock direct members and cut OTA commissions!',
    });
  }

  const dormantEval = evaluateDormantMemberDecay(
    appAdvance.nextMemberPool,
    state.daysSinceLastMemberPromo ?? 0,
    Boolean(state.marketingUsedToday),
    appAdvance.nextAppState.tier === 'none',
  );
  if (dormantEval.decayedMembers > 0) {
    morningAlerts.push({
      zh: `📉 连续 10 天未投入会员促销维护，沉睡会员自然流失 ${dormantEval.decayedMembers} 人。`,
      en: `📉 10 days without member promo caused ${dormantEval.decayedMembers} dormant members to churn.`,
    });
  }

  const nextMemberPromoCooldown = Math.max(0, (state.memberPromoCooldown ?? 0) - 1);
  const nextMemberPromoCountQuarter = isQuarterAuditConfirm
    ? 0
    : nextQuarter > (state.quarter ?? 1)
      ? 0
      : state.memberPromoCountQuarter ?? 0;
  const nextOtaCpcBoostDaysLeft = Math.max(0, (state.otaCpcBoostDaysLeft ?? 0) - 1);
  const nextOtaCpcCooldownDays = Math.max(0, (state.otaCpcCooldownDays ?? 0) - 1);

  const prevGoldDays = state.otaGoldContractDaysLeft ?? 0;
  const nextOtaGoldContractDaysLeft = Math.max(0, prevGoldDays - 1);
  const breachedYesterday = (state.lastAudit?.otaGoldContractPenalty ?? 0) > 0;
  let nextOtaGoldContractCooldownDays = state.otaGoldContractCooldownDays ?? 0;
  if (prevGoldDays > 0 && nextOtaGoldContractDaysLeft === 0) {
    nextOtaGoldContractCooldownDays = OTA_WEIGHT_CONFIG.goldContractCooldownDays;
    morningAlerts.push({
      zh: `🤝 15 天 OTA 金牌房量协议期满，进入 ${OTA_WEIGHT_CONFIG.goldContractCooldownDays} 天冷却期，期间不可立刻续签。`,
      en: `🤝 15-day OTA Gold Contract expired; ${OTA_WEIGHT_CONFIG.goldContractCooldownDays}-day renewal cooldown active.`,
    });
  } else if (!breachedYesterday) {
    nextOtaGoldContractCooldownDays = Math.max(0, nextOtaGoldContractCooldownDays - 1);
  }

  const titleEval = evaluateEndlessTitlesUnlock({
    ...state,
    isEndless: isQuarterAuditConfirm ? true : state.isEndless,
    memberAppState: appAdvance.nextAppState,
    memberPool: dormantEval.nextMemberPool,
    ownerValuation: nextOwnerValuation,
    annexDebtRemaining: nextAnnexDebt,
    annexInstallmentsPaid: nextAnnexPaid,
  });
  for (const id of titleEval.newlyUnlocked) {
    morningAlerts.push({
      zh: `🏆 解锁无尽称号【${ENDLESS_TITLES[id].name.zh}】：${ENDLESS_TITLES[id].proTag.zh}`,
      en: `🏆 Endless Title Unlocked [${ENDLESS_TITLES[id].name.en}]: ${ENDLESS_TITLES[id].proTag.en}`,
    });
  }

  return {
    nextSchedule,
    nextBuffs,
    nextModifiers,
    nextCash,
    nextOwnerValuation,
    nextAnnexDebt,
    nextAnnexPaid,
    nextBranches,
    remainingDeferredCash,
    nextFreezeDays,
    nextOtaCommitment,
    nextFnbState: fnbAdvance.nextFnbState,
    nextAppState: appAdvance.nextAppState,
    nextAppJustLaunchedDay,
    nextMemberPool: dormantEval.nextMemberPool,
    nextDaysSincePromo: dormantEval.nextDaysSincePromo,
    nextMemberPromoCooldown,
    nextMemberPromoCountQuarter,
    nextOtaCpcBoostDaysLeft,
    nextOtaCpcCooldownDays,
    nextOtaGoldContractDaysLeft,
    nextOtaGoldContractCooldownDays,
    nextUpgradedRoomCounts: renoAdvance.nextCounts,
    nextRenovationQueue: renoAdvance.nextQueue,
    nextActiveEndlessTitles: titleEval.nextActiveTitles,
    morningAlerts,
  };
}

function advanceOneMorningDay(state: GameState): GameState {
  if (!state.isEndless && state.day >= MAX_DAYS) {
    return {
      ...state,
      phase: 'victory',
      currentEvent: null,
    };
  }

  const idleEval = evaluateIdleCashAssessment(state);
  if (idleEval.firedReason) {
    return {
      ...state,
      cash: idleEval.nextCash,
      ownerValuation: idleEval.nextOwnerValuation,
      boardTrust: idleEval.nextBoardTrust,
      idleCashDays: idleEval.nextIdleCashDays,
      boardFireReason: idleEval.firedReason,
      morningAlerts: idleEval.alerts,
      phase: 'gameover',
      pendingBankruptcy: false,
      autoOperateEnabled: false,
    };
  }

  const nextDay = state.day + 1;
  const nextQuarter = Math.floor((nextDay - 1) / 30) + 1;

  const isEndlessQuarterBoundary = state.isEndless && (nextDay - 1) % 30 === 0;
  if (isEndlessQuarterBoundary) {
    const postIdleState: GameState = {
      ...state,
      cash: idleEval.nextCash,
      ownerValuation: idleEval.nextOwnerValuation,
      boardTrust: idleEval.nextBoardTrust,
      idleCashDays: idleEval.nextIdleCashDays,
    };
    const auditReport = computeQuarterAudit(
      postIdleState,
      state.quarter,
      nextQuarter,
      nextDay,
    );
    return {
      ...postIdleState,
      phase: 'quarter_audit',
      pendingQuarterAudit: auditReport,
      morningAlerts: idleEval.alerts,
      pendingBankruptcy: false,
    };
  }

  const overnight = advanceDayOvernightEffects(
    state,
    idleEval.nextCash,
    idleEval.nextOwnerValuation,
    idleEval.alerts,
    nextDay,
    nextQuarter,
    false,
  );

  let nextInflation = state.inflationMultiplier ?? 1;
  let nextBillInflation = state.billInflationMultiplier ?? 1;
  let pendingBriefing = state.pendingQuarterBriefing;

  if (nextQuarter > (state.quarter ?? 1)) {
    nextInflation = Number(Math.pow(ENDLESS_FC_INFLATION_RATE, nextQuarter - 1).toFixed(4));
    nextBillInflation = Number(Math.pow(ENDLESS_BILL_INFLATION_RATE, nextQuarter - 1).toFixed(4));
    pendingBriefing = buildQuarterBriefing(
      state,
      nextQuarter,
      nextDay,
      nextInflation,
      nextBillInflation,
    );
  }

  const preliminaryState: GameState = {
    ...state,
    phase: 'morning',
    day: nextDay,
    quarter: nextQuarter,
    cash: overnight.nextCash,
    ownerValuation: overnight.nextOwnerValuation,
    boardTrust: idleEval.nextBoardTrust,
    idleCashDays: idleEval.nextIdleCashDays,
    annexDebtRemaining: overnight.nextAnnexDebt,
    annexInstallmentsPaid: overnight.nextAnnexPaid,
    branches: overnight.nextBranches,
    fnbState: overnight.nextFnbState,
    memberAppState: overnight.nextAppState,
    memberAppJustLaunchedDay: overnight.nextAppJustLaunchedDay,
    activeEndlessTitles: overnight.nextActiveEndlessTitles,
    inflationMultiplier: nextInflation,
    billInflationMultiplier: nextBillInflation,
    schedule: overnight.nextSchedule,
    activeBuffs: overnight.nextBuffs,
    activeModifiers: overnight.nextModifiers,
    pendingQuarterBriefing: pendingBriefing,
    memberCashflowFreezeDaysLeft: overnight.nextFreezeDays,
    deferredCashQueue: overnight.remainingDeferredCash,
    otaQuotaCommitment: overnight.nextOtaCommitment,
    memberPool: overnight.nextMemberPool,
    daysSinceLastMemberPromo: overnight.nextDaysSincePromo,
    memberPromoCooldown: overnight.nextMemberPromoCooldown,
    memberPromoCountQuarter: overnight.nextMemberPromoCountQuarter,
    otaCpcBoostDaysLeft: overnight.nextOtaCpcBoostDaysLeft,
    otaCpcCooldownDays: overnight.nextOtaCpcCooldownDays,
    otaGoldContractDaysLeft: overnight.nextOtaGoldContractDaysLeft,
    otaGoldContractCooldownDays: overnight.nextOtaGoldContractCooldownDays,
    upgradedRoomCounts: overnight.nextUpgradedRoomCounts,
    renovationDowntimeQueue: overnight.nextRenovationQueue,
    morningAlerts: overnight.morningAlerts,
    pendingBankruptcy: overnight.nextCash < 0,
    currentEvent: null,
    lastEventResolution: null,
    marketingUsedToday: null,
    repliedReviewIndices: [],
    maintenanceUsedToday: false,
  };

  return {
    ...preliminaryState,
    currentDecision: computeDefaultDecisionForDay(preliminaryState),
  };
}

function executeAutoOperateLoop(initialState: GameState): GameState {
  let cur = initialState;

  if (cur.phase === 'event_result') {
    if (cur.boardFireReason) {
      return {
        ...cur,
        phase: 'gameover',
        pendingBankruptcy: false,
        autoOperateEnabled: false,
      };
    }
    if (cur.cash < 0) {
      return {
        ...cur,
        phase: 'audit',
        pendingBankruptcy: true,
        autoOperateEnabled: false,
      };
    }
    if (cur.pendingBranchDisposalId) {
      return {
        ...cur,
        phase: 'audit',
        autoOperateEnabled: false,
      };
    }
    cur = { ...cur, phase: 'audit', pendingBankruptcy: false };
  }

  if (cur.phase === 'audit') {
    if (cur.pendingBankruptcy || cur.pendingBranchDisposalId) {
      return cur;
    }
    cur = advanceOneMorningDay(cur);
    if (cur.phase !== 'morning') {
      return cur;
    }
  }

  if (cur.phase !== 'morning' && cur.phase !== 'decision') {
    return cur;
  }

  const strategy = cur.lockedStrategy ?? buildLockedStrategyFromState(cur);
  cur = { ...cur, lockedStrategy: strategy, autoCircuitBreakerAlert: null };

  const skipSummary: AutoSkipSummary = {
    daysSkipped: 0,
    startDay: cur.day,
    endDay: cur.day,
    totalNetCashChange: 0,
    totalOperatingProfit: 0,
    ratingDelta: 0,
    facilityDelta: 0,
    memberDelta: 0,
    alerts: [],
  };

  for (let step = 0; step <= AUTO_OPERATE_MAX_SILENT_DAYS; step++) {
    const breaker = evaluateAutoCircuitBreaker(cur);
    if (breaker.triggered && breaker.reason && breaker.message) {
      const alloc = computeAutoDailyAllocation(cur, strategy);
      return {
        ...cur,
        phase: 'morning',
        currentDecision: alloc.decision,
        autoOperateEnabled: false,
        memberAppJustLaunchedDay:
          breaker.reason === 'member_app_launched' ? 0 : cur.memberAppJustLaunchedDay,
        lastAutoSkipSummary: skipSummary.daysSkipped > 0 ? skipSummary : null,
        autoCircuitBreakerAlert: {
          reason: breaker.reason,
          day: cur.day,
          message: breaker.message,
        },
        morningAlerts: [breaker.message, ...(cur.morningAlerts ?? [])],
      };
    }

    const alloc = computeAutoDailyAllocation(cur, strategy);
    const eventCheck = shouldTriggerAutoEventNight(cur, cur.rngState, skipSummary.daysSkipped);
    cur = {
      ...cur,
      rngState: eventCheck.rngState,
      currentDecision: alloc.decision,
    };

    if (eventCheck.shouldStopForEvent) {
      const picked = pickDailyEvent(cur);
      const event: GameEvent = picked.event;
      const isRegularMilestone = Boolean(event.milestoneId);
      const isEndlessMilestone = Boolean(event.isEndlessMilestone);
      const milestoneKey = event.endlessMilestoneId ?? event.id;
      const nextUsedMilestones = isEndlessMilestone
        ? (cur.usedMilestoneIdsThisQuarter ?? []).includes(milestoneKey)
          ? (cur.usedMilestoneIdsThisQuarter ?? [])
          : [...(cur.usedMilestoneIdsThisQuarter ?? []), milestoneKey]
        : (cur.usedMilestoneIdsThisQuarter ?? []);

      return {
        ...cur,
        phase: 'event',
        rngState: picked.rngState,
        currentEvent: event,
        lastEventResolution: null,
        lastAutoSkipSummary: skipSummary.daysSkipped > 0 ? skipSummary : null,
        autoCircuitBreakerAlert: null,
        usedMilestoneIdsThisQuarter: nextUsedMilestones,
        usedEventIds:
          isRegularMilestone || isEndlessMilestone
            ? cur.usedEventIds
            : [...cur.usedEventIds, event.id],
      };
    }

    // Quiet night: settle without blocking event modal
    let otaCommitmentPenalty = 0;
    let nextOtaQuotaCommitment = cur.otaQuotaCommitment ?? null;
    const activeCommit = cur.otaQuotaCommitment;
    if (activeCommit && cur.day <= activeCommit.endDay && !isOtaLocked(cur)) {
      if (
        alloc.availableRooms > 0 &&
        alloc.decision.otaQuota / alloc.availableRooms + 1e-9 < activeCommit.minOtaRatio
      ) {
        otaCommitmentPenalty = activeCommit.penaltyCash;
        nextOtaQuotaCommitment = null;
      }
    }

    const settledState = applyNightSettlement(
      cur,
      alloc.decision,
      EMPTY_RESOLVED_EFFECTS,
      undefined,
      {
        targetPhase: 'audit',
        nextSchedule: cur.schedule,
        rngState: cur.rngState,
        otaCommitmentPenalty,
        nextOtaQuotaCommitment,
        newModifiers: [],
        consumedOtaImmunity: false,
        isLargeEndlessCrisis: false,
        grantFnbAward: false,
        resetFnbPremadeRisk: false,
        switchFnbToFresh: false,
        usedAd: false,
      },
    );

    const audit = settledState.lastAudit!;
    skipSummary.daysSkipped += 1;
    skipSummary.endDay = settledState.day;
    skipSummary.totalNetCashChange += audit.netCashChange;
    skipSummary.totalOperatingProfit += audit.operatingProfit;
    skipSummary.ratingDelta = Math.round((skipSummary.ratingDelta + audit.ratingDelta) * 100) / 100;
    skipSummary.facilityDelta =
      Math.round(
        (skipSummary.facilityDelta + (audit.facilityConditionAfter - audit.facilityConditionBefore)) *
          10,
      ) / 10;
    skipSummary.memberDelta =
      Math.round((skipSummary.memberDelta + audit.memberPoolDelta) * 10) / 10;
    for (const al of settledState.morningAlerts ?? []) {
      skipSummary.alerts.push(al);
    }

    if (settledState.boardFireReason) {
      return {
        ...settledState,
        phase: 'gameover',
        pendingBankruptcy: false,
        autoOperateEnabled: false,
        lastAutoSkipSummary: skipSummary,
      };
    }
    if (settledState.cash < 0) {
      return {
        ...settledState,
        phase: 'audit',
        pendingBankruptcy: true,
        autoOperateEnabled: false,
        lastAutoSkipSummary: skipSummary,
      };
    }
    if (settledState.pendingBranchDisposalId) {
      return {
        ...settledState,
        phase: 'audit',
        autoOperateEnabled: false,
        lastAutoSkipSummary: skipSummary,
      };
    }

    const nextMorning = advanceOneMorningDay(settledState);
    if (nextMorning.phase !== 'morning') {
      return {
        ...nextMorning,
        lastAutoSkipSummary: skipSummary,
      };
    }
    cur = nextMorning;
  }

  return {
    ...cur,
    lastAutoSkipSummary: skipSummary.daysSkipped > 0 ? skipSummary : null,
  };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'START_NEW_GAME': {
      return createInitialGameState(action.seed ?? (Date.now() & 0x7fffffff), {
        scenarioId: action.scenarioId,
        personaId: action.personaId,
        difficulty: action.difficulty,
        hotelName: action.hotelName,
      });
    }

    case 'LOAD_SAVED_GAME': {
      return action.state;
    }

    case 'RESET_TO_TITLE': {
      return createTitleState();
    }

    case 'UNLOCK_FORECAST_RADAR': {
      if (state.phase !== 'morning' && state.phase !== 'decision') return state;
      if (state.day < state.forecastRadarCooldownUntilDay) return state;
      return {
        ...state,
        forecastUnlockedUntilDay: Math.min(
          state.schedule.length,
          state.day + FORECAST_RADAR_LOOKAHEAD_DAYS,
        ),
        forecastRadarCooldownUntilDay: state.day + FORECAST_RADAR_COOLDOWN_DAYS,
        adsWatchedCount: state.adsWatchedCount + 1,
      };
    }

    case 'PROCEED_TO_DECISION': {
      if (state.phase !== 'morning') return state;
      return {
        ...state,
        phase: 'decision',
        currentDecision: computeDefaultDecisionForDay(state),
      };
    }

    case 'UPDATE_DECISION': {
      if (state.phase !== 'morning' && state.phase !== 'decision') return state;
      const schedule = state.schedule[state.day - 1];
      const buff = getBuffSummary(state.activeBuffs, state.activeModifiers ?? []);
      const totalRooms = getTotalRooms(state);
      const renoClosed = getRenovationClosedRooms(
        state.renovationDowntimeQueue,
        state.day,
        totalRooms,
      );
      const availableRooms = Math.max(0, totalRooms - buff.unavailableRooms - renoClosed);
      const adrCeiling = getEffectiveAdrCeiling(state, schedule);
      const otaLocked = isOtaLocked(state);

      const merged: DailyDecision = {
        ...state.currentDecision,
        ...action.patch,
      };

      if (!schedule.groupOffer) {
        merged.acceptGroup = false;
      }

      const groupRooms =
        merged.acceptGroup && schedule.groupOffer
          ? Math.min(availableRooms, schedule.groupOffer.rooms)
          : 0;
      const maxOta = Math.max(0, availableRooms - groupRooms);

      merged.adr = clamp(merged.adr, MIN_ADR, adrCeiling);
      merged.otaQuota = otaLocked ? 0 : clamp(merged.otaQuota, 0, maxOta);
      if (
        merged.staffMode !== 'lean' &&
        merged.staffMode !== 'standard' &&
        merged.staffMode !== 'premium'
      ) {
        merged.staffMode = 'standard';
      }

      return {
        ...state,
        currentDecision: merged,
      };
    }

    case 'CONFIRM_DECISION': {
      if (state.phase !== 'morning' && state.phase !== 'decision') return state;
      const picked = pickDailyEvent(state);
      const event: GameEvent = picked.event;
      const isRegularMilestone = Boolean(event.milestoneId);
      const isEndlessMilestone = Boolean(event.isEndlessMilestone);
      const milestoneKey = event.endlessMilestoneId ?? event.id;
      const nextUsedMilestones = isEndlessMilestone
        ? (state.usedMilestoneIdsThisQuarter ?? []).includes(milestoneKey)
          ? (state.usedMilestoneIdsThisQuarter ?? [])
          : [...(state.usedMilestoneIdsThisQuarter ?? []), milestoneKey]
        : (state.usedMilestoneIdsThisQuarter ?? []);

      return {
        ...state,
        phase: 'event',
        rngState: picked.rngState,
        currentEvent: event,
        lastEventResolution: null,
        morningAlerts: [],
        usedMilestoneIdsThisQuarter: nextUsedMilestones,
        usedEventIds:
          isRegularMilestone || isEndlessMilestone
            ? state.usedEventIds
            : [...state.usedEventIds, event.id],
      };
    }

    case 'RESOLVE_EVENT_CHOICE': {
      if (state.phase !== 'event' || !state.currentEvent) return state;
      const choice = state.currentEvent.choices.find((c) => c.id === action.choiceId);
      if (!choice) return state;

      // Enforce active OTA quota commitment (prior to applying today's milestone outcome)
      let otaCommitmentPenalty = 0;
      let nextOtaQuotaCommitment = state.otaQuotaCommitment ?? null;
      const activeCommit = state.otaQuotaCommitment;
      if (activeCommit && state.day <= activeCommit.endDay && !isOtaLocked(state)) {
        const preBuff = getBuffSummary(state.activeBuffs, state.activeModifiers ?? []);
        const totalBefore = getTotalRooms(state);
        const renoClosedBefore = getRenovationClosedRooms(
          state.renovationDowntimeQueue,
          state.day,
          totalBefore,
        );
        const availBefore = Math.max(
          0,
          totalBefore - preBuff.unavailableRooms - renoClosedBefore,
        );
        if (
          availBefore > 0 &&
          state.currentDecision.otaQuota / availBefore + 1e-9 < activeCommit.minOtaRatio
        ) {
          otaCommitmentPenalty = activeCommit.penaltyCash;
          nextOtaQuotaCommitment = null;
        }
      }

      const isEndlessMilestone = Boolean(
        state.currentEvent.isEndlessMilestone && state.currentEvent.endlessMilestoneId,
      );
      const endlessMilestoneRaw = isEndlessMilestone
        ? getEndlessMilestoneById(state.currentEvent.endlessMilestoneId)
        : null;

      let resolved: Omit<
        ReturnType<typeof resolveEventChoice>,
        'isLargeEndlessCrisis' | 'grantFnbAward' | 'resetFnbPremadeRisk' | 'switchFnbToFresh'
      >;
      let newDeferredCash: DeferredCashItem | undefined;
      let isLargeEndlessCrisis = false;
      let grantFnbAward = false;
      let resetFnbPremadeRisk = false;
      let switchFnbToFresh = false;

      if (endlessMilestoneRaw) {
        const mRes = resolveMilestoneChoice(state, endlessMilestoneRaw, action.choiceId);
        newDeferredCash = mRes.newDeferredCash;
        isLargeEndlessCrisis = mRes.isLargeEndlessCrisis;
        if (mRes.newOtaQuotaCommitment) {
          nextOtaQuotaCommitment = mRes.newOtaQuotaCommitment;
        }
        resolved = {
          resolution: mRes.resolution,
          dayEffects: mRes.dayEffects,
          newModifiers: mRes.newModifiers,
          consumedOtaImmunity: false,
          rngState: mRes.rngState,
        };
      } else {
        const evRes = resolveEventChoice(
          state,
          state.currentDecision,
          state.currentEvent,
          choice,
          action.usedAd,
        );
        isLargeEndlessCrisis = evRes.isLargeEndlessCrisis;
        grantFnbAward = evRes.grantFnbAward;
        resetFnbPremadeRisk = evRes.resetFnbPremadeRisk;
        switchFnbToFresh = evRes.switchFnbToFresh;
        resolved = evRes;
      }

      let nextSchedule = state.schedule;
      if (resolved.setNextDayCondition && state.day < state.schedule.length) {
        nextSchedule = state.schedule.map((item, idx) =>
          idx === state.day
            ? {
                ...item,
                conditionId: resolved.setNextDayCondition!,
                morningHeadline: '昨晚演唱会官宣加场！大批歌迷连夜抢房，今天房间格外抢手！',
                morningHeadlineI18n: {
                  zh: '昨晚演唱会官宣加场！大批歌迷连夜抢房，今天房间格外抢手！',
                  en: 'Surprise concert encore announced! Fans are sweeping every room tonight!',
                },
              }
            : item,
        );
      }

      return applyNightSettlement(
        state,
        state.currentDecision,
        resolved.dayEffects,
        resolved.resolution,
        {
          targetPhase: 'event_result',
          nextSchedule,
          rngState: resolved.rngState,
          otaCommitmentPenalty,
          nextOtaQuotaCommitment,
          grantBuff: resolved.grantBuff,
          nextDayBuff: resolved.nextDayBuff,
          newModifiers: resolved.newModifiers,
          newReceivable: resolved.newReceivable,
          newDeferredBill: resolved.newDeferredBill,
          newDeferredCash,
          consumedOtaImmunity: resolved.consumedOtaImmunity,
          isLargeEndlessCrisis,
          grantFnbAward,
          resetFnbPremadeRisk,
          switchFnbToFresh,
          usedAd: action.usedAd,
        },
      );
    }

    case 'PROCEED_TO_AUDIT': {
      if (state.phase !== 'event_result') return state;
      if (state.boardFireReason) {
        return {
          ...state,
          phase: 'gameover',
          pendingBankruptcy: false,
          autoOperateEnabled: false,
        };
      }
      return {
        ...state,
        phase: 'audit',
        pendingBankruptcy: state.cash < 0,
      };
    }

    case 'REVIVE_WITH_AD': {
      if (!state.pendingBankruptcy || state.revivalUsed) return state;
      return {
        ...state,
        cash: state.cash + REVIVAL_CASH_AMOUNT,
        pendingBankruptcy: false,
        revivalUsed: true,
        adsWatchedCount: state.adsWatchedCount + 1,
      };
    }

    case 'ACCEPT_BANKRUPTCY': {
      if (!state.pendingBankruptcy) return state;
      return {
        ...state,
        phase: 'gameover',
        pendingBankruptcy: false,
        autoOperateEnabled: false,
      };
    }

    case 'BUY_UPGRADE': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      if (state.ownedUpgrades.includes(action.upgradeId)) return state;
      const cfg = UPGRADES[action.upgradeId];
      if (!cfg || state.cash < cfg.cost) return state;

      return {
        ...state,
        cash: state.cash - cfg.cost,
        quarterlyCapExSpent: (state.quarterlyCapExSpent ?? 0) + cfg.cost,
        ownedUpgrades: [...state.ownedUpgrades, action.upgradeId],
      };
    }

    case 'RUN_EXPANSION': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;

      if (action.expansionId === 'expand_rooms') {
        const level = Math.round((state.extraRooms ?? 0) / 5);
        const tier = ROOM_EXPANSION_TIERS[level];
        if (!tier || state.cash < tier.cost) return state;
        return {
          ...state,
          cash: state.cash - tier.cost,
          quarterlyCapExSpent: (state.quarterlyCapExSpent ?? 0) + tier.cost,
          extraRooms: (state.extraRooms ?? 0) + tier.addRooms,
        };
      }

      if (action.expansionId === 'renovate_rooms') {
        const level = state.renovationLevel ?? 0;
        const tier = RENOVATION_TIERS[level];
        if (!tier || state.cash < tier.cost) return state;
        return {
          ...state,
          cash: state.cash - tier.cost,
          quarterlyCapExSpent: (state.quarterlyCapExSpent ?? 0) + tier.cost,
          renovationLevel: level + 1,
          rating: roundRating(state.rating + tier.instantRating),
          facilityCondition: Math.min(100, Math.round((state.facilityCondition + 35) * 10) / 10),
        };
      }

      return state;
    }

    case 'BUILD_FNB_RESTAURANT': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      const cur = state.fnbState ?? DEFAULT_FNB_STATE;
      if (cur.built || cur.constructionDaysLeft > 0) return state;
      const cost = FNB_CONFIG.buildCapEx;
      if (state.cash < cost) return state;

      return {
        ...state,
        cash: Math.round(state.cash - cost),
        quarterlyCapExSpent: (state.quarterlyCapExSpent ?? 0) + cost,
        fnbState: {
          ...cur,
          built: false,
          constructionDaysLeft: FNB_CONFIG.buildDays,
        },
      };
    }

    case 'SET_FNB_CONFIG': {
      if (
        (state.phase !== 'audit' && state.phase !== 'morning' && state.phase !== 'decision') ||
        state.pendingBankruptcy
      ) {
        return state;
      }
      const cur = state.fnbState ?? DEFAULT_FNB_STATE;
      if (!cur.built) return state;
      return {
        ...state,
        fnbState: updateFnbSettings(cur, action.patch),
      };
    }

    case 'OPEN_BRANCH': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      const existing = state.branches ?? [];
      const created = createBranchFromTarget(
        action.targetId,
        action.financingMode,
        state.day,
        existing,
      );
      if (!created || state.cash < created.upfrontCost) return state;

      return {
        ...state,
        cash: Math.round(state.cash - created.upfrontCost),
        branches: [...existing, created.branch],
        deferredCashQueue: [...(state.deferredCashQueue ?? []), ...created.loanScheduleItems],
      };
    }

    case 'START_BRANCH_EXPANSION': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      const existing = state.branches ?? [];
      const target = existing.find((b) => b.id === action.branchId);
      if (!target) return state;
      const expanded = startBranchExpansion(target);
      if (!expanded || state.cash < expanded.cost) return state;

      return {
        ...state,
        cash: Math.round(state.cash - expanded.cost),
        branches: existing.map((b) => (b.id === action.branchId ? expanded.nextBranch : b)),
      };
    }

    case 'UPDATE_BRANCH_SETTINGS': {
      if (
        (state.phase !== 'audit' && state.phase !== 'morning' && state.phase !== 'decision') ||
        state.pendingBankruptcy
      ) {
        return state;
      }
      const existing = state.branches ?? [];
      if (!existing.some((b) => b.id === action.branchId)) return state;
      return {
        ...state,
        branches: existing.map((b) =>
          b.id === action.branchId ? updateBranchSettings(b, action.patch) : b,
        ),
      };
    }

    case 'RESOLVE_BRANCH_DISPOSAL': {
      if (
        state.pendingBankruptcy ||
        state.phase === 'gameover' ||
        state.phase === 'victory' ||
        state.phase === 'title'
      ) {
        return state;
      }
      const res = resolveBranchDisposal(state, action.branchId, action.option);
      if (!res) return state;
      const nextDisposal = res.nextBranches.find(
        (b) =>
          b.consecutiveLossDays >= BRANCH_CONFIG.disposalConsecutiveLossDays ||
          b.cumulativeNetProfit <= BRANCH_CONFIG.disposalCumulativeLossThreshold,
      );
      return {
        ...state,
        cash: res.nextCash,
        branches: res.nextBranches,
        deferredCashQueue: res.nextDeferredCashQueue,
        pendingBranchDisposalId: nextDisposal ? nextDisposal.id : null,
        pendingBankruptcy: res.nextCash < 0,
        morningAlerts: [...(state.morningAlerts ?? []), res.alert],
      };
    }

    case 'START_MEMBER_APP_DEV': {
      if (
        (state.phase !== 'audit' && state.phase !== 'morning' && state.phase !== 'decision') ||
        state.pendingBankruptcy
      ) {
        return state;
      }
      const cur = state.memberAppState ?? DEFAULT_MEMBER_APP_STATE;
      if (cur.devInProgress) return state;
      if (action.targetTier === 'v1_lite' && cur.tier !== 'none') return state;
      if (action.targetTier === 'v2_native' && cur.tier === 'v2_native') return state;

      const cost = getMemberAppDevCost(action.targetTier, cur.tier, state.personaId ?? 'auditor');
      if (state.cash < cost) return state;
      const devDays = getMemberAppDevDays(action.targetTier);

      return {
        ...state,
        cash: Math.round(state.cash - cost),
        quarterlyCapExSpent: (state.quarterlyCapExSpent ?? 0) + cost,
        memberAppState: {
          ...cur,
          devInProgress: {
            targetTier: action.targetTier,
            daysLeft: devDays,
          },
        },
      };
    }

    case 'RUN_MARKETING_ACTION': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      const cfg = MARKETING_ACTIONS[action.actionId];
      if (!cfg) return state;
      const promoCheck = canRunMemberPromo(state, cfg.cost);
      if (!promoCheck.allowed) return state;

      const maxPool = getMaxMemberPool(state);
      let nextPool = state.memberPool;
      let nextBuffs = [...state.activeBuffs];

      if (action.actionId === 'frontdesk_gift') {
        nextBuffs = mergeOrPushBuff(nextBuffs, {
          id: 'mkt_frontdesk_gift',
          label: '伴手礼留会员',
          labelI18n: { zh: '伴手礼留会员', en: 'Welcome Gift Conversion' },
          description: '离店客人注册直订会员比例大幅提升',
          descriptionI18n: {
            zh: '离店客人注册直订会员比例 +25%',
            en: '+25% member signup rate tomorrow',
          },
          remainingDays: 2,
          conversionRateBonus: 0.25,
        });
      } else if (action.actionId === 'member_coupon') {
        nextPool = Math.min(maxPool, Math.round((nextPool + 4) * 10) / 10);
        nextBuffs = mergeOrPushBuff(nextBuffs, {
          id: 'mkt_member_coupon',
          label: '会员专享券',
          labelI18n: { zh: '会员专享券', en: 'Member Vouchers' },
          description: '明日会员直订需求 +45%',
          descriptionI18n: { zh: '明日会员直订需求 +45%', en: '+45% direct member demand tomorrow' },
          remainingDays: 2,
          memberDemandMultMod: 0.45,
        });
      } else if (action.actionId === 'xhs_campaign') {
        nextPool = Math.min(maxPool, Math.round((nextPool + 6) * 10) / 10);
        nextBuffs = mergeOrPushBuff(nextBuffs, {
          id: 'mkt_xhs_campaign',
          label: '同城种草推广',
          labelI18n: { zh: '同城种草推广', en: 'Social Discovery Push' },
          description: '未来 2 天全店订房客流 +20%',
          descriptionI18n: { zh: '未来 2 天整体订房客流 +20%', en: '+20% hotel demand for 2 days' },
          remainingDays: 3,
          demandMultMod: 0.2,
        });
      }

      return {
        ...state,
        cash: state.cash - promoCheck.cost,
        memberPool: nextPool,
        activeBuffs: nextBuffs,
        marketingUsedToday: action.actionId,
        memberPromoCooldown: MEMBER_SYSTEM_CONFIG.promoCooldownDays,
        memberPromoCountQuarter: (state.memberPromoCountQuarter ?? 0) + 1,
        daysSinceLastMemberPromo: 0,
      };
    }

    case 'START_ROOM_UPGRADE_BATCH': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      const cfg = ROOM_UPGRADES[action.upgradeId];
      if (!cfg) return state;
      const totalRooms = getTotalRooms(state);
      const prog = getRoomUpgradeProgress(state, action.upgradeId, totalRooms);
      const batchCount =
        action.batch === 'all' ? prog.remaining : Math.min(action.batch, prog.remaining);
      if (batchCount <= 0) return state;
      const cost = batchCount * cfg.costPerRoom;
      if (state.cash < cost) return state;

      const nextCash = Math.round(state.cash - cost);
      const nextCapEx = (state.quarterlyCapExSpent ?? 0) + cost;
      if (cfg.downtimeDays <= 0) {
        const nextCounts = {
          ...(state.upgradedRoomCounts ?? {}),
          [action.upgradeId]: prog.completed + batchCount,
        };
        return {
          ...state,
          cash: nextCash,
          quarterlyCapExSpent: nextCapEx,
          upgradedRoomCounts: nextCounts,
        };
      }

      const nextQueue = [
        ...(state.renovationDowntimeQueue ?? []),
        {
          id: `ren_d${state.day}_${action.upgradeId}_${(state.renovationDowntimeQueue ?? []).length + 1}`,
          upgradeId: action.upgradeId,
          rooms: batchCount,
          remainingDays: cfg.downtimeDays,
          activeFromDay: state.day + 1,
        },
      ];
      return {
        ...state,
        cash: nextCash,
        quarterlyCapExSpent: nextCapEx,
        renovationDowntimeQueue: nextQueue,
      };
    }

    case 'BUILD_AMENITY': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      const am = { ...(state.amenities ?? DEFAULT_AMENITIES) };
      let cost = 0;
      let nextPoolPaid = state.amenityPoolCapExPaid ?? 0;

      if (action.amenityId === 'gym') {
        if (am.hasGym) return state;
        cost = AMENITY_CONFIG.gym.capex;
        if (state.cash < cost) return state;
        am.hasGym = true;
      } else if (action.amenityId === 'spa') {
        if (am.hasSpa) return state;
        cost = AMENITY_CONFIG.spa.capex;
        if (state.cash < cost) return state;
        am.hasSpa = true;
      } else if (action.amenityId === 'pool_outdoor') {
        if (am.poolTier !== 'none') return state;
        cost = AMENITY_CONFIG.poolOutdoor.capex;
        if (state.cash < cost) return state;
        am.poolTier = 'outdoor';
        nextPoolPaid = cost;
      } else if (action.amenityId === 'pool_indoor') {
        if (am.poolTier === 'indoor_heated') return state;
        cost =
          am.poolTier === 'outdoor'
            ? AMENITY_CONFIG.poolIndoor.upgradeFromOutdoorCapex
            : AMENITY_CONFIG.poolIndoor.capex;
        if (state.cash < cost) return state;
        am.poolTier = 'indoor_heated';
        nextPoolPaid =
          (state.amenityPoolCapExPaid ?? 0) > 0
            ? (state.amenityPoolCapExPaid ?? 0) + cost
            : cost;
      } else {
        return state;
      }

      return {
        ...state,
        cash: Math.round(state.cash - cost),
        quarterlyCapExSpent: (state.quarterlyCapExSpent ?? 0) + cost,
        amenityPoolCapExPaid: nextPoolPaid,
        amenities: am,
      };
    }

    case 'TOGGLE_AMENITY_PUBLIC_PASS': {
      if (
        (state.phase !== 'audit' && state.phase !== 'morning' && state.phase !== 'decision') ||
        state.pendingBankruptcy
      ) {
        return state;
      }
      const am = { ...(state.amenities ?? DEFAULT_AMENITIES) };
      if (action.target === 'gym_public_pass') {
        if (!am.hasGym) return state;
        am.gymPublicPass = !am.gymPublicPass;
      } else if (action.target === 'pool_public_pass') {
        if (am.poolTier === 'none') return state;
        am.poolPublicPass = !am.poolPublicPass;
      } else {
        return state;
      }
      return {
        ...state,
        amenities: am,
      };
    }

    case 'BUY_OTA_CPC_BOOST': {
      if (
        (state.phase !== 'audit' && state.phase !== 'morning' && state.phase !== 'decision') ||
        state.pendingBankruptcy ||
        isOtaLocked(state) ||
        (state.otaCpcCooldownDays ?? 0) > 0
      ) {
        return state;
      }
      const cost = getOtaCpcCost(state);
      if (state.cash < cost) return state;
      const auditPad = state.phase === 'audit' ? 1 : 0;
      const nextWeight = clamp(
        (state.otaWeight ?? OTA_WEIGHT_CONFIG.initialWeight) +
          OTA_WEIGHT_CONFIG.cpcInstantWeightGain,
        0,
        100,
      );
      return {
        ...state,
        cash: Math.round(state.cash - cost),
        otaCpcBoostDaysLeft: OTA_WEIGHT_CONFIG.cpcDurationDays + auditPad,
        otaCpcCooldownDays: OTA_WEIGHT_CONFIG.cpcCooldownDays + auditPad,
        otaWeight: nextWeight,
      };
    }

    case 'SIGN_OTA_GOLD_CONTRACT': {
      if (
        (state.phase !== 'audit' && state.phase !== 'morning' && state.phase !== 'decision') ||
        state.pendingBankruptcy ||
        isOtaLocked(state) ||
        (state.otaGoldContractDaysLeft ?? 0) > 0 ||
        (state.otaGoldContractCooldownDays ?? 0) > 0
      ) {
        return state;
      }
      const signFee = getOtaGoldContractSignFee(state);
      if (state.cash < signFee) return state;

      const auditPad = state.phase === 'audit' ? 1 : 0;
      const nextWeight = Math.max(
        OTA_WEIGHT_CONFIG.goldContractWeightFloor,
        state.otaWeight ?? OTA_WEIGHT_CONFIG.initialWeight,
      );
      let nextDecision = state.currentDecision;
      if (state.phase === 'morning' || state.phase === 'decision') {
        const schedule = state.schedule[state.day - 1];
        const buff = getBuffSummary(state.activeBuffs, state.activeModifiers ?? []);
        const totalRooms = getTotalRooms(state);
        const renoClosed = getRenovationClosedRooms(
          state.renovationDowntimeQueue,
          state.day,
          totalRooms,
        );
        const availableRooms = Math.max(0, totalRooms - buff.unavailableRooms - renoClosed);
        const groupRooms =
          nextDecision.acceptGroup && schedule?.groupOffer
            ? Math.min(availableRooms, schedule.groupOffer.rooms)
            : 0;
        const maxOta = Math.max(0, availableRooms - groupRooms);
        const minContractQuota = Math.min(
          maxOta,
          Math.ceil(availableRooms * OTA_WEIGHT_CONFIG.goldContractMinQuotaRatio),
        );
        nextDecision = {
          ...nextDecision,
          otaQuota: Math.max(nextDecision.otaQuota, minContractQuota),
        };
      }
      return {
        ...state,
        cash: Math.round(state.cash - signFee),
        otaGoldContractDaysLeft: OTA_WEIGHT_CONFIG.goldContractDays + auditPad,
        otaWeight: nextWeight,
        currentDecision: nextDecision,
      };
    }

    case 'REPLY_GUEST_REVIEW': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      const replied = state.repliedReviewIndices ?? [];
      if (replied.includes(action.reviewIndex)) return state;
      const reviews = state.lastAudit ? generateNightReviews(state, state.lastAudit) : [];
      const tone = reviews[action.reviewIndex]?.tone ?? 'neutral';
      const baseGain = tone === 'good' ? 0.01 : 0.03;
      const persona = PERSONAS[state.personaId ?? 'auditor'];
      const gain = Math.round(baseGain * persona.reviewReplyBonusMultiplier * 100) / 100;
      return {
        ...state,
        rating: roundRating(state.rating + gain),
        repliedReviewIndices: [...replied, action.reviewIndex],
      };
    }

    case 'RUN_FACILITY_MAINTENANCE': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      if (state.maintenanceUsedToday || state.facilityCondition >= 100) return state;
      const points = getNextMaintenancePoints(state.facilityCondition);
      const cost = calculateRepairCost(state, points);
      if (state.cash < cost) return state;
      return {
        ...state,
        cash: Math.round(state.cash - cost),
        facilityCondition: Math.min(
          100,
          Math.round((state.facilityCondition + points) * 10) / 10,
        ),
        maintenanceUsedToday: true,
      };
    }

    case 'TAKE_BRIDGE_LOAN': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      if (state.bridgeLoan || state.cash >= BRIDGE_LOAN_CASH_THRESHOLD) return state;
      if (!state.isEndless && state.day > MAX_DAYS - BRIDGE_LOAN_TERM_DAYS) return state;

      const titleMods = getEndlessTitleModifiers(state);
      const baseInterest = BRIDGE_LOAN_REPAY - BRIDGE_LOAN_PRINCIPAL;
      const repayAmount =
        BRIDGE_LOAN_PRINCIPAL +
        Math.round(baseInterest * titleMods.bridgeLoanInterestMultiplier);

      return {
        ...state,
        cash: state.cash + BRIDGE_LOAN_PRINCIPAL,
        bridgeLoan: {
          principal: BRIDGE_LOAN_PRINCIPAL,
          repayAmount,
          dueDay: state.day + BRIDGE_LOAN_TERM_DAYS,
        },
      };
    }

    case 'BUY_STAR_REPOSITIONING': {
      if (state.phase !== 'audit' || state.pendingBankruptcy || !state.isEndless) return state;
      if (state.hasStarRepositioning) return state;
      const cost = getStarRepositioningEffectiveCost(state);
      if (state.cash < cost) return state;
      const nextCash = Math.round(state.cash - cost);
      const nextOwnerValuation =
        (state.ownerValuation ?? 0) + ENDLESS_V2_BALANCE.starRepositioningValuationBonus;
      const titleEval = evaluateEndlessTitlesUnlock({
        ...state,
        ownerValuation: nextOwnerValuation,
      });
      const extraAlerts: LocalizedText[] = titleEval.newlyUnlocked.map((id: EndlessTitleId) => ({
        zh: `🏆 解锁无尽称号【${ENDLESS_TITLES[id].name.zh}】：${ENDLESS_TITLES[id].proTag.zh}`,
        en: `🏆 Endless Title Unlocked [${ENDLESS_TITLES[id].name.en}]: ${ENDLESS_TITLES[id].proTag.en}`,
      }));
      const idleThreshold = getScaledIdleCashThreshold(state);
      return {
        ...state,
        cash: nextCash,
        quarterlyCapExSpent: (state.quarterlyCapExSpent ?? 0) + cost,
        starRepositioningPaidCapEx: cost,
        ownerValuation: nextOwnerValuation,
        hasStarRepositioning: true,
        facilityCondition: 100,
        activeEndlessTitles: titleEval.nextActiveTitles,
        morningAlerts: [...(state.morningAlerts ?? []), ...extraAlerts],
        idleCashDays:
          nextCash <= idleThreshold || state.hasAnnexAcquired ? 0 : state.idleCashDays ?? 0,
      };
    }

    case 'ACQUIRE_ANNEX_BUILDING': {
      if (state.phase !== 'audit' || state.pendingBankruptcy || !state.isEndless) return state;
      if (state.hasAnnexAcquired) return state;
      const downPayment = ENDLESS_V2_BALANCE.annexDownPayment;
      if (state.cash < downPayment) return state;

      const count = ENDLESS_V2_BALANCE.annexInstallmentCount;
      const installmentAmt = ENDLESS_V2_BALANCE.annexInstallmentAmount;
      const interval = ENDLESS_V2_BALANCE.annexInstallmentIntervalDays;
      const totalDebt = count * installmentAmt;

      const scheduleItems: DeferredCashItem[] = [];
      for (let i = 1; i <= count; i++) {
        scheduleItems.push({
          amount: -installmentAmt,
          dueDay: state.day + i * interval,
          kind: 'annex_mortgage',
          label: `副楼按揭第 ${i}/${count} 期`,
          labelI18n: {
            zh: `副楼按揭分期 (${i}/${count})`,
            en: `Annex Mortgage (${i}/${count})`,
          },
        });
      }

      const nextCash = Math.round(state.cash - downPayment);
      const nextOwnerValuation =
        (state.ownerValuation ?? 0) + ENDLESS_V2_BALANCE.annexDownPaymentValuationBonus;
      const titleEval = evaluateEndlessTitlesUnlock({
        ...state,
        ownerValuation: nextOwnerValuation,
        hasAnnexAcquired: true,
        annexPeakDebt: totalDebt,
        annexDebtRemaining: totalDebt,
        annexInstallmentsPaid: 0,
      });
      const extraAlerts: LocalizedText[] = titleEval.newlyUnlocked.map((id: EndlessTitleId) => ({
        zh: `🏆 解锁无尽称号【${ENDLESS_TITLES[id].name.zh}】：${ENDLESS_TITLES[id].proTag.zh}`,
        en: `🏆 Endless Title Unlocked [${ENDLESS_TITLES[id].name.en}]: ${ENDLESS_TITLES[id].proTag.en}`,
      }));
      const idleThreshold = getScaledIdleCashThreshold(state);

      return {
        ...state,
        cash: nextCash,
        quarterlyCapExSpent: (state.quarterlyCapExSpent ?? 0) + downPayment,
        ownerValuation: nextOwnerValuation,
        hasAnnexAcquired: true,
        annexDebtRemaining: totalDebt,
        annexInstallmentsPaid: 0,
        annexPeakDebt: totalDebt,
        activeEndlessTitles: titleEval.nextActiveTitles,
        morningAlerts: [...(state.morningAlerts ?? []), ...extraAlerts],
        deferredCashQueue: [...(state.deferredCashQueue ?? []), ...scheduleItems],
        idleCashDays:
          nextCash <= idleThreshold || state.hasStarRepositioning ? 0 : state.idleCashDays ?? 0,
      };
    }

    case 'TOGGLE_AUTO_OPERATE': {
      if (state.pendingBankruptcy) return state;
      const wantEnable =
        action.enabled !== undefined ? action.enabled : !state.autoOperateEnabled;
      if (!wantEnable) {
        return {
          ...state,
          autoOperateEnabled: false,
          lastAutoSkipSummary: null,
        };
      }
      if (!canEnableAutoOperate(state)) return state;
      if (state.phase !== 'morning' && state.phase !== 'decision' && state.phase !== 'audit') {
        return state;
      }
      return {
        ...state,
        autoOperateEnabled: true,
        lockedStrategy: buildLockedStrategyFromState(state),
        autoCircuitBreakerAlert: null,
      };
    }

    case 'SET_AUTO_STOP_BIG_MARKET': {
      return {
        ...state,
        autoStopOnBigMarket: action.enabled,
      };
    }

    case 'DISMISS_AUTO_ALERT': {
      return {
        ...state,
        autoCircuitBreakerAlert: null,
      };
    }

    case 'PAUSE_AUTO_OPERATE': {
      if (state.phase === 'event_result') {
        if (state.boardFireReason) {
          return {
            ...state,
            phase: 'gameover',
            pendingBankruptcy: false,
            autoOperateEnabled: false,
            lastAutoSkipSummary: null,
          };
        }
        return {
          ...state,
          phase: 'audit',
          pendingBankruptcy: state.cash < 0,
          autoOperateEnabled: false,
          lastAutoSkipSummary: null,
        };
      }
      return {
        ...state,
        autoOperateEnabled: false,
        lastAutoSkipSummary: null,
      };
    }

    case 'RUN_AUTO_OPERATE_STEP': {
      if (!canEnableAutoOperate(state) || state.pendingBankruptcy) return state;
      const enabledState: GameState = state.autoOperateEnabled
        ? state
        : {
            ...state,
            autoOperateEnabled: true,
            lockedStrategy: state.lockedStrategy ?? buildLockedStrategyFromState(state),
          };
      return executeAutoOperateLoop(enabledState);
    }

    case 'CONTINUE_AUTO_OPERATE': {
      if (!canEnableAutoOperate(state) || state.pendingBankruptcy) return state;
      const enabledState: GameState = state.autoOperateEnabled
        ? state
        : {
            ...state,
            autoOperateEnabled: true,
            lockedStrategy: state.lockedStrategy ?? buildLockedStrategyFromState(state),
          };
      return executeAutoOperateLoop(enabledState);
    }

    case 'ENTER_ENDLESS_MODE': {
      if (state.phase !== 'victory' || state.isEndless || state.cash < 0) return state;
      const auditReport = computeQuarterAudit(state, 1, 2, MAX_DAYS + 1);
      return {
        ...state,
        phase: 'quarter_audit',
        pendingQuarterAudit: auditReport,
        morningAlerts: [],
      };
    }

    case 'CONFIRM_QUARTER_AUDIT': {
      if (state.phase !== 'quarter_audit' || !state.pendingQuarterAudit) return state;
      const auditReport = state.pendingQuarterAudit;
      const nextDay = auditReport.nextDay;
      const nextQuarter = auditReport.nextQuarter;

      const overnight = advanceDayOvernightEffects(
        state,
        auditReport.retainedCash,
        auditReport.ownerValuationAfter,
        [],
        nextDay,
        nextQuarter,
        true,
      );

      return prepareQuarterTransition(
        state,
        nextDay,
        nextQuarter,
        overnight.nextSchedule,
        overnight.nextBuffs,
        overnight.nextModifiers,
        {
          cash: overnight.nextCash,
          ownerValuation: overnight.nextOwnerValuation,
          quarterlyNetProfit: 0,
          quarterlyCapExSpent: 0,
          pendingQuarterAudit: null,
          annexDebtRemaining: overnight.nextAnnexDebt,
          annexInstallmentsPaid: overnight.nextAnnexPaid,
          branches: overnight.nextBranches,
          fnbState: overnight.nextFnbState,
          memberAppState: overnight.nextAppState,
          memberAppJustLaunchedDay: overnight.nextAppJustLaunchedDay,
          activeEndlessTitles: overnight.nextActiveEndlessTitles,
          memberCashflowFreezeDaysLeft: overnight.nextFreezeDays,
          deferredCashQueue: overnight.remainingDeferredCash,
          otaQuotaCommitment: overnight.nextOtaCommitment,
          memberPool: overnight.nextMemberPool,
          daysSinceLastMemberPromo: overnight.nextDaysSincePromo,
          memberPromoCooldown: overnight.nextMemberPromoCooldown,
          memberPromoCountQuarter: 0,
          otaCpcBoostDaysLeft: overnight.nextOtaCpcBoostDaysLeft,
          otaCpcCooldownDays: overnight.nextOtaCpcCooldownDays,
          otaGoldContractDaysLeft: overnight.nextOtaGoldContractDaysLeft,
          otaGoldContractCooldownDays: overnight.nextOtaGoldContractCooldownDays,
          upgradedRoomCounts: overnight.nextUpgradedRoomCounts,
          renovationDowntimeQueue: overnight.nextRenovationQueue,
          morningAlerts: overnight.morningAlerts,
          pendingBankruptcy: false,
        },
      );
    }

    case 'SELECT_QUARTER_POLICY_CARD': {
      if (state.phase !== 'quarter_start') return state;
      if (!(state.policyCardOptions ?? []).includes(action.cardId)) return state;
      const card = getPolicyCardById(action.cardId);
      if (!card) return state;

      const instantCash = card.effects.instantCash ?? 0;
      const freezeDays = card.effects.memberCashflowFreezeDays ?? 0;
      const nextCash = Math.round(state.cash + instantCash);

      const nextState: GameState = {
        ...state,
        phase: 'morning',
        cash: nextCash,
        activePolicyCardId: card.id,
        policyCardOptions: [],
        memberCashflowFreezeDaysLeft: (state.memberCashflowFreezeDaysLeft ?? 0) + freezeDays,
        pendingQuarterBriefing: null,
        pendingBankruptcy: nextCash < 0,
      };

      return {
        ...nextState,
        currentDecision: computeDefaultDecisionForDay(nextState),
      };
    }

    case 'DISMISS_QUARTER_BRIEFING': {
      if (!state.pendingQuarterBriefing) return state;
      return {
        ...state,
        pendingQuarterBriefing: null,
      };
    }

    case 'RETIRE_ENDLESS': {
      if (!state.isEndless) return state;
      return {
        ...state,
        phase: 'victory',
        pendingQuarterAudit: null,
        pendingQuarterBriefing: null,
        pendingBankruptcy: false,
        autoOperateEnabled: false,
      };
    }

    case 'ADVANCE_NEXT_DAY': {
      if (
        state.phase !== 'audit' ||
        state.pendingBankruptcy ||
        Boolean(state.pendingBranchDisposalId)
      ) {
        return state;
      }
      return advanceOneMorningDay(state);
    }

    default:
      return state;
  }
}
