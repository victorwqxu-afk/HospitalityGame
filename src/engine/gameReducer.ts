import { ENDLESS_TITLES, evaluateEndlessTitlesUnlock, getEndlessTitleModifiers } from '../data/endlessTitles';
import { ENDLESS_V2_BALANCE } from '../data/endlessV2';
import { PERSONAS, type PersonaId } from '../data/personas';
import { SCENARIOS, type LocalizedText, type ScenarioId } from '../data/scenarios';
import { evaluateDailyBoardKpi, evaluateIdleCashAssessment } from './boardKpi';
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
  MAINTENANCE_COST,
  MAINTENANCE_RESTORE,
  MAX_DAYS,
  MIN_ADR,
  MIN_OTA_COMMISSION_RATE,
  REVIVAL_CASH_AMOUNT,
  getDifficultyConfig,
} from './constants';
import {
  clamp,
  getBuffSummary,
  getEffectiveAdrCeiling,
  getMarketFairPrice,
  isOtaLocked,
  roundRating,
  simulateDaySettlement,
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
  BRANCH_TIERS,
  getMaxMemberPool,
  getTotalRooms,
  RENOVATION_TIERS,
  RESTAURANT_TIERS,
  ROOM_EXPANSION_TIERS,
} from './expansions';
import type {
  ActiveBuff,
  ActiveModifier,
  DailyDecision,
  DeferredCashItem,
  Difficulty,
  EndlessTitleId,
  ExpansionActionId,
  GameEvent,
  GameState,
  MarketingActionId,
  QuarterBriefing,
  UpgradeId,
} from './types';
import { MARKETING_ACTIONS, UPGRADES } from './upgrades';

export interface StartGameOptions {
  scenarioId?: ScenarioId;
  personaId?: PersonaId;
  difficulty?: Difficulty;
}

export type GameAction =
  | {
      type: 'START_NEW_GAME';
      seed?: number;
      scenarioId?: ScenarioId;
      personaId?: PersonaId;
      difficulty?: Difficulty;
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
  | { type: 'RUN_EXPANSION'; expansionId: ExpansionActionId }
  | { type: 'BUY_STAR_REPOSITIONING' }
  | { type: 'ACQUIRE_ANNEX_BUILDING' }
  | { type: 'RUN_MARKETING_ACTION'; actionId: MarketingActionId }
  | { type: 'REPLY_GUEST_REVIEW'; reviewIndex: number }
  | { type: 'RUN_FACILITY_MAINTENANCE' }
  | { type: 'TAKE_BRIDGE_LOAN' }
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
  const availableRooms = Math.max(0, totalRooms - buff.unavailableRooms);
  const marketFair = getMarketFairPrice(state, schedule);
  const adrCeiling = getEffectiveAdrCeiling(state, schedule);
  const adr = clamp(Math.round(marketFair / 10) * 10, MIN_ADR, adrCeiling);

  const otaLocked = isOtaLocked(state);
  let otaQuota = 0;
  if (!otaLocked) {
    const reservedForMembers =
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
  const maxPool = Math.max(150, scenario.totalRooms * 6);
  const initialMembers = Math.min(
    maxPool,
    Math.max(1, scenario.initialMemberPool + persona.memberPoolDelta),
  );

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
    cash: startingCash,
    ownerValuation: 0,
    quarterlyNetProfit: 0,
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
    crisesSurvivedCount: 0,
    activeEndlessTitles: [],
    pendingQuarterAudit: null,
    boardFireReason: null,
    rating: initialRating,
    otaScore: scenario.initialOtaScore,
    otaRelation: 60,
    facilityCondition: INITIAL_FACILITY_CONDITION,
    fairPrice: scenario.initialFairPrice,
    memberPool: initialMembers,
    extraRooms: 0,
    renovationLevel: 0,
    restaurantLevel: 0,
    branchCount: 0,
    otaThrottleImmunityLeft: persona.otaThrottleImmunityCharges,
    schedule,
    ownedUpgrades: [],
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
    morningAlerts: [],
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
    pendingQuarterBriefing: briefing,
    lastMacroCycleId: prevCycleId,
    activeMacroCycleId: cyclePick.cycle.id,
    activePolicyCardId: null,
    policyCardOptions: cardsPick.cardIds,
    usedMilestoneIdsThisQuarter: [],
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

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'START_NEW_GAME': {
      return createInitialGameState(action.seed ?? (Date.now() & 0x7fffffff), {
        scenarioId: action.scenarioId,
        personaId: action.personaId,
        difficulty: action.difficulty,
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
      const availableRooms = Math.max(0, totalRooms - buff.unavailableRooms);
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
        const availBefore = Math.max(0, getTotalRooms(state) - preBuff.unavailableRooms);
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

      let resolved: Omit<ReturnType<typeof resolveEventChoice>, 'isLargeEndlessCrisis'>;
      let newDeferredCash: GameState['deferredCashQueue'][number] | undefined;
      let isLargeEndlessCrisis = false;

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
      if (resolved.newReceivable) {
        remainingReceivables.push(resolved.newReceivable);
      }

      let deferredBillPaidAmount = 0;
      const remainingDeferredBills = (state.deferredBills ?? []).filter((bill) => {
        if (bill.dueDay <= state.day) {
          deferredBillPaidAmount += bill.amount;
          return false;
        }
        return true;
      });
      if (resolved.newDeferredBill) {
        remainingDeferredBills.push(resolved.newDeferredBill);
      }

      const nextDeferredCashQueue = [...(state.deferredCashQueue ?? [])];
      if (newDeferredCash) {
        nextDeferredCashQueue.push(newDeferredCash);
      }

      let nextModifiers = [...(state.activeModifiers ?? [])];
      for (const mod of resolved.newModifiers) {
        nextModifiers = mergeOrPushModifier(nextModifiers, {
          ...mod,
          remainingDays: mod.remainingDays,
        });
      }

      const settled = simulateDaySettlement(
        {
          ...state,
          activeModifiers: nextModifiers,
        },
        state.currentDecision,
        resolved.dayEffects,
        resolved.resolution,
        {
          loanRepaidAmount,
          receivableCollectedAmount,
          deferredBillPaidAmount,
          otaCommitmentPenalty,
        },
      );

      // Buffs granted post-settlement tick once in ADVANCE_NEXT_DAY before Day+1
      let nextActiveBuffs = [...state.activeBuffs];
      if (resolved.grantBuff) {
        nextActiveBuffs = mergeOrPushBuff(nextActiveBuffs, {
          ...resolved.grantBuff,
          remainingDays: resolved.grantBuff.remainingDays + 1,
        });
      }
      if (resolved.nextDayBuff) {
        nextActiveBuffs = mergeOrPushBuff(nextActiveBuffs, {
          ...resolved.nextDayBuff,
          remainingDays: resolved.nextDayBuff.remainingDays + 1,
        });
      }

      const nextQuarterlyNetProfit =
        (state.quarterlyNetProfit ?? 0) +
        settled.audit.operatingProfit +
        settled.audit.eventCashDelta;

      const nextCrisesSurvivedCount =
        state.isEndless && isLargeEndlessCrisis && settled.nextCash >= 0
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

      return {
        ...state,
        phase: 'event_result',
        rngState: resolved.rngState,
        schedule: nextSchedule,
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
        activeEndlessTitles: titleEval.nextActiveTitles,
        boardFireReason: kpiUpdate.firedReason,
        morningAlerts: [...kpiUpdate.alerts, ...titleAlerts],
        rating: settled.nextRating,
        otaScore: settled.nextOtaScore,
        otaRelation: settled.nextOtaRelation,
        facilityCondition: settled.nextFacilityCondition,
        fairPrice: settled.nextFairPrice,
        memberPool: settled.nextMemberPool,
        otaThrottleImmunityLeft: Math.max(
          0,
          (state.otaThrottleImmunityLeft ?? 0) - (resolved.consumedOtaImmunity ? 1 : 0),
        ),
        bridgeLoan: nextLoan,
        accountsReceivable: remainingReceivables,
        deferredBills: remainingDeferredBills,
        deferredCashQueue: nextDeferredCashQueue,
        otaQuotaCommitment: nextOtaQuotaCommitment,
        activeBuffs: nextActiveBuffs,
        activeModifiers: nextModifiers,
        lastEventResolution: resolved.resolution,
        lastAudit: settled.audit,
        history: [...state.history, settled.audit],
        pendingBankruptcy: false,
        adsWatchedCount: state.adsWatchedCount + (action.usedAd ? 1 : 0),
        totalCommissionPaid: state.totalCommissionPaid + settled.audit.commission,
        totalCommissionSaved:
          state.totalCommissionSaved + settled.audit.commissionSavedByMembers,
      };
    }

    case 'PROCEED_TO_AUDIT': {
      if (state.phase !== 'event_result') return state;
      if (state.boardFireReason) {
        return {
          ...state,
          phase: 'gameover',
          pendingBankruptcy: false,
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
      };
    }

    case 'BUY_UPGRADE': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      if (state.ownedUpgrades.includes(action.upgradeId)) return state;
      const cfg = UPGRADES[action.upgradeId];
      if (!cfg || state.cash < cfg.cost) return state;

      const maxPool = getMaxMemberPool(state);
      const nextPool = cfg.memberPoolBonus
        ? Math.min(maxPool, Math.round((state.memberPool + cfg.memberPoolBonus) * 10) / 10)
        : state.memberPool;

      return {
        ...state,
        cash: state.cash - cfg.cost,
        memberPool: nextPool,
        ownedUpgrades: [...state.ownedUpgrades, action.upgradeId],
      };
    }

    case 'RUN_EXPANSION': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      const maxPool = getMaxMemberPool(state);

      if (action.expansionId === 'expand_rooms') {
        const level = Math.round((state.extraRooms ?? 0) / 5);
        const tier = ROOM_EXPANSION_TIERS[level];
        if (!tier || state.cash < tier.cost) return state;
        return {
          ...state,
          cash: state.cash - tier.cost,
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
          renovationLevel: level + 1,
          rating: roundRating(state.rating + tier.instantRating),
          facilityCondition: Math.min(100, Math.round((state.facilityCondition + 35) * 10) / 10),
        };
      }

      if (action.expansionId === 'upgrade_restaurant') {
        const level = state.restaurantLevel ?? 0;
        const tier = RESTAURANT_TIERS[level];
        if (!tier || state.cash < tier.cost) return state;
        const nextPool = tier.instantMembers
          ? Math.min(maxPool, Math.round((state.memberPool + tier.instantMembers) * 10) / 10)
          : state.memberPool;
        return {
          ...state,
          cash: state.cash - tier.cost,
          restaurantLevel: level + 1,
          memberPool: nextPool,
        };
      }

      const level = state.branchCount ?? 0;
      const tier = BRANCH_TIERS[level];
      if (!tier || state.cash < tier.cost || state.rating < tier.minRating) return state;
      const nextPool = Math.min(
        maxPool,
        Math.round((state.memberPool + tier.instantMembers) * 10) / 10,
      );
      return {
        ...state,
        cash: state.cash - tier.cost,
        branchCount: level + 1,
        memberPool: nextPool,
      };
    }

    case 'RUN_MARKETING_ACTION': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      if (state.marketingUsedToday) return state;
      const cfg = MARKETING_ACTIONS[action.actionId];
      if (!cfg || state.cash < cfg.cost) return state;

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
        cash: state.cash - cfg.cost,
        memberPool: nextPool,
        activeBuffs: nextBuffs,
        marketingUsedToday: action.actionId,
      };
    }

    case 'REPLY_GUEST_REVIEW': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      const replied = state.repliedReviewIndices ?? [];
      if (replied.includes(action.reviewIndex)) return state;
      const persona = PERSONAS[state.personaId ?? 'auditor'];
      const gain = Math.round(0.04 * persona.reviewReplyBonusMultiplier * 100) / 100;
      return {
        ...state,
        rating: roundRating(state.rating + gain),
        repliedReviewIndices: [...replied, action.reviewIndex],
      };
    }

    case 'RUN_FACILITY_MAINTENANCE': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      if (state.maintenanceUsedToday || state.cash < MAINTENANCE_COST || state.facilityCondition >= 100) {
        return state;
      }
      return {
        ...state,
        cash: state.cash - MAINTENANCE_COST,
        facilityCondition: Math.min(
          100,
          Math.round((state.facilityCondition + MAINTENANCE_RESTORE) * 10) / 10,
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
      const cost = ENDLESS_V2_BALANCE.starRepositioningCost;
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
      return {
        ...state,
        cash: nextCash,
        ownerValuation: nextOwnerValuation,
        hasStarRepositioning: true,
        facilityCondition: 100,
        activeEndlessTitles: titleEval.nextActiveTitles,
        morningAlerts: [...(state.morningAlerts ?? []), ...extraAlerts],
        idleCashDays:
          nextCash <= ENDLESS_V2_BALANCE.idleCashThreshold || state.hasAnnexAcquired
            ? 0
            : state.idleCashDays ?? 0,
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

      return {
        ...state,
        cash: nextCash,
        ownerValuation: nextOwnerValuation,
        hasAnnexAcquired: true,
        annexDebtRemaining: totalDebt,
        annexInstallmentsPaid: 0,
        annexPeakDebt: totalDebt,
        activeEndlessTitles: titleEval.nextActiveTitles,
        morningAlerts: [...(state.morningAlerts ?? []), ...extraAlerts],
        deferredCashQueue: [...(state.deferredCashQueue ?? []), ...scheduleItems],
        idleCashDays:
          nextCash <= ENDLESS_V2_BALANCE.idleCashThreshold || state.hasStarRepositioning
            ? 0
            : state.idleCashDays ?? 0,
      };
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
      const scenario = SCENARIOS[state.scenarioId ?? 'old_town'];
      const nextDay = auditReport.nextDay;
      const nextQuarter = auditReport.nextQuarter;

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
      const morningAlerts: LocalizedText[] = [];

      let settledDeferredCash = 0;
      let nextAnnexDebt = state.annexDebtRemaining ?? 0;
      let nextAnnexPaid = state.annexInstallmentsPaid ?? 0;
      let nextOwnerValuation = auditReport.ownerValuationAfter;
      const remainingDeferredCash = (state.deferredCashQueue ?? []).filter((item) => {
        if (item.dueDay <= nextDay) {
          settledDeferredCash += item.amount;
          if (item.kind === 'annex_mortgage') {
            nextAnnexPaid += 1;
            nextAnnexDebt = Math.max(0, nextAnnexDebt - Math.abs(item.amount));
            nextOwnerValuation += ENDLESS_V2_BALANCE.annexInstallmentValuationBonus;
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

      const nextCash = Math.round(auditReport.retainedCash + settledDeferredCash);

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

      const titleEval = evaluateEndlessTitlesUnlock({
        ...state,
        isEndless: true,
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

      return prepareQuarterTransition(
        state,
        nextDay,
        nextQuarter,
        nextSchedule,
        nextBuffs,
        nextModifiers,
        {
          cash: nextCash,
          ownerValuation: nextOwnerValuation,
          quarterlyNetProfit: 0,
          pendingQuarterAudit: null,
          annexDebtRemaining: nextAnnexDebt,
          annexInstallmentsPaid: nextAnnexPaid,
          activeEndlessTitles: titleEval.nextActiveTitles,
          memberCashflowFreezeDaysLeft: nextFreezeDays,
          deferredCashQueue: remainingDeferredCash,
          otaQuotaCommitment: nextOtaCommitment,
          morningAlerts,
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
      };
    }

    case 'ADVANCE_NEXT_DAY': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;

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

      const nextBuffs = state.activeBuffs
        .map((b) => ({ ...b, remainingDays: b.remainingDays - 1 }))
        .filter((b) => b.remainingDays > 0);
      const nextModifiers = (state.activeModifiers ?? [])
        .map((m) => ({ ...m, remainingDays: m.remainingDays - 1 }))
        .filter((m) => m.remainingDays > 0);

      const scenario = SCENARIOS[state.scenarioId ?? 'old_town'];
      let nextSchedule = state.schedule;
      if (nextDay > nextSchedule.length) {
        const startOfQuarter = (nextQuarter - 1) * 30 + 1;
        const added = generateQuarterSchedule(state.seed, scenario, startOfQuarter, nextQuarter);
        nextSchedule = [...nextSchedule, ...added.schedule];
      }

      // Daily countdown for prepaid member cashflow freeze
      const prevFreezeDays = state.memberCashflowFreezeDaysLeft ?? 0;
      const nextFreezeDays = Math.max(0, prevFreezeDays - 1);

      // Morning notifications & deferred cash settlements landing on nextDay
      const morningAlerts: LocalizedText[] = [...idleEval.alerts];
      let settledDeferredCash = 0;
      let nextAnnexDebt = state.annexDebtRemaining ?? 0;
      let nextAnnexPaid = state.annexInstallmentsPaid ?? 0;
      let nextOwnerValuation = idleEval.nextOwnerValuation;
      const remainingDeferredCash = (state.deferredCashQueue ?? []).filter((item) => {
        if (item.dueDay <= nextDay) {
          settledDeferredCash += item.amount;
          if (item.kind === 'annex_mortgage') {
            nextAnnexPaid += 1;
            nextAnnexDebt = Math.max(0, nextAnnexDebt - Math.abs(item.amount));
            nextOwnerValuation += ENDLESS_V2_BALANCE.annexInstallmentValuationBonus;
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
      const nextCash = Math.round(idleEval.nextCash + settledDeferredCash);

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

      const titleEval = evaluateEndlessTitlesUnlock({
        ...state,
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
        cash: nextCash,
        ownerValuation: nextOwnerValuation,
        boardTrust: idleEval.nextBoardTrust,
        idleCashDays: idleEval.nextIdleCashDays,
        annexDebtRemaining: nextAnnexDebt,
        annexInstallmentsPaid: nextAnnexPaid,
        activeEndlessTitles: titleEval.nextActiveTitles,
        inflationMultiplier: nextInflation,
        billInflationMultiplier: nextBillInflation,
        schedule: nextSchedule,
        activeBuffs: nextBuffs,
        activeModifiers: nextModifiers,
        pendingQuarterBriefing: pendingBriefing,
        memberCashflowFreezeDaysLeft: nextFreezeDays,
        deferredCashQueue: remainingDeferredCash,
        otaQuotaCommitment: nextOtaCommitment,
        morningAlerts,
        pendingBankruptcy: nextCash < 0,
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

    default:
      return state;
  }
}
