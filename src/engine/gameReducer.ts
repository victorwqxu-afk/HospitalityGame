import { generate30DaySchedule } from './calendar';
import {
  BRIDGE_LOAN_CASH_THRESHOLD,
  BRIDGE_LOAN_PRINCIPAL,
  BRIDGE_LOAN_REPAY,
  BRIDGE_LOAN_TERM_DAYS,
  FORECAST_RADAR_COOLDOWN_DAYS,
  FORECAST_RADAR_LOOKAHEAD_DAYS,
  getDifficultyConfig,
  INITIAL_FAIR_PRICE,
  INITIAL_MEMBER_POOL,
  INITIAL_RATING,
  MAX_DAYS,
  MIN_ADR,
  REVIVAL_CASH_AMOUNT,
  TOTAL_ROOMS,
} from './constants';
import {
  clamp,
  getBuffSummary,
  getEffectiveAdrCeiling,
  getMarketFairPrice,
  roundRating,
  simulateDaySettlement,
} from './economy';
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
  DailyDecision,
  ExpansionActionId,
  GameEvent,
  GameState,
  Difficulty,
  MarketingActionId,
  UpgradeId,
} from './types';
import { MARKETING_ACTIONS, UPGRADES } from './upgrades';

export type GameAction =
  | { type: 'START_NEW_GAME'; seed?: number; difficulty?: Difficulty }
  | { type: 'LOAD_SAVED_GAME'; state: GameState }
  | { type: 'UNLOCK_FORECAST_RADAR' }
  | { type: 'PROCEED_TO_DECISION' }
  | { type: 'UPDATE_DECISION'; patch: Partial<DailyDecision> }
  | { type: 'CONFIRM_DECISION' }
  | { type: 'RESOLVE_EVENT_CHOICE'; choiceId: string; usedAd: boolean }
  | { type: 'REVIVE_WITH_AD' }
  | { type: 'ACCEPT_BANKRUPTCY' }
  | { type: 'BUY_UPGRADE'; upgradeId: UpgradeId }
  | { type: 'RUN_EXPANSION'; expansionId: ExpansionActionId }
  | { type: 'RUN_MARKETING_ACTION'; actionId: MarketingActionId }
  | { type: 'TAKE_BRIDGE_LOAN' }
  | { type: 'ADVANCE_NEXT_DAY' }
  | { type: 'RESET_TO_TITLE' };

function computeDefaultDecisionForDay(state: GameState): DailyDecision {
  const schedule = state.schedule[state.day - 1];
  const buff = getBuffSummary(state.activeBuffs);
  const totalRooms = getTotalRooms(state);
  const availableRooms = Math.max(0, totalRooms - buff.unavailableRooms);
  const marketFair = getMarketFairPrice(state, schedule);
  const adrCeiling = getEffectiveAdrCeiling(state, schedule);
  const adr = clamp(Math.round(marketFair / 10) * 10, MIN_ADR, adrCeiling);

  const defaultAcceptGroup = false;
  const reservedForMembers =
    state.memberPool >= 10 &&
    (schedule.conditionId === 'concert' || schedule.conditionId === 'expo')
      ? Math.min(availableRooms, Math.round(state.memberPool * 0.85))
      : 0;
  const otaQuota = Math.max(0, availableRooms - reservedForMembers);

  return {
    adr,
    otaQuota,
    acceptGroup: defaultAcceptGroup,
    staffMode: 'standard',
  };
}

export function createInitialGameState(
  seed = Date.now() & 0x7fffffff,
  difficulty: Difficulty = 'normal',
): GameState {
  const normalizedSeed = seed === 0 ? 20261214 : seed;
  const { schedule, rngState } = generate30DaySchedule(normalizedSeed);

  const baseState: GameState = {
    seed: normalizedSeed,
    rngState,
    phase: 'morning',
    day: 1,
    difficulty,
    cash: getDifficultyConfig(difficulty).startCash,
    rating: INITIAL_RATING,
    fairPrice: INITIAL_FAIR_PRICE,
    memberPool: INITIAL_MEMBER_POOL,
    extraRooms: 0,
    renovationLevel: 0,
    restaurantLevel: 0,
    branchCount: 0,
    schedule,
    ownedUpgrades: [],
    activeBuffs: [],
    bridgeLoan: null,
    usedEventIds: [],
    currentDecision: {
      adr: INITIAL_FAIR_PRICE,
      otaQuota: TOTAL_ROOMS,
      acceptGroup: false,
      staffMode: 'standard',
    },
    currentEvent: null,
    lastEventResolution: null,
    lastAudit: null,
    history: [],
    marketingUsedToday: null,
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
  const state = createInitialGameState(20261214);
  return {
    ...state,
    phase: 'title',
  };
}

function mergeOrPushBuff(existing: ActiveBuff[], incoming: ActiveBuff): ActiveBuff[] {
  const filtered = existing.filter((b) => b.id !== incoming.id);
  return [...filtered, incoming];
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'START_NEW_GAME': {
      return createInitialGameState(action.seed ?? (Date.now() & 0x7fffffff), action.difficulty ?? 'normal');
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
          MAX_DAYS,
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
      const buff = getBuffSummary(state.activeBuffs);
      const totalRooms = getTotalRooms(state);
      const availableRooms = Math.max(0, totalRooms - buff.unavailableRooms);
      const adrCeiling = getEffectiveAdrCeiling(state, schedule);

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
      merged.otaQuota = clamp(merged.otaQuota, 0, maxOta);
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
      const isMilestone = Boolean(event.milestoneId);

      return {
        ...state,
        phase: 'event',
        rngState: picked.rngState,
        currentEvent: event,
        lastEventResolution: null,
        usedEventIds: isMilestone
          ? state.usedEventIds
          : [...state.usedEventIds, event.id],
      };
    }

    case 'RESOLVE_EVENT_CHOICE': {
      if (state.phase !== 'event' || !state.currentEvent) return state;
      const choice = state.currentEvent.choices.find((c) => c.id === action.choiceId);
      if (!choice) return state;

      const resolved = resolveEventChoice(
        state,
        state.currentDecision,
        state.currentEvent,
        choice,
        action.usedAd,
      );

      let nextSchedule = state.schedule;
      if (resolved.setNextDayCondition && state.day < MAX_DAYS) {
        nextSchedule = state.schedule.map((item, idx) =>
          idx === state.day
            ? {
                ...item,
                conditionId: resolved.setNextDayCondition!,
                morningHeadline: '昨晚演唱会官宣加场！大批歌迷连夜抢房，今天房间格外抢手！',
              }
            : item,
        );
      }

      let loanRepaidAmount = 0;
      let nextLoan = state.bridgeLoan;
      if (state.bridgeLoan && state.day >= state.bridgeLoan.dueDay) {
        loanRepaidAmount = state.bridgeLoan.repayAmount;
        nextLoan = null;
      }

      const settled = simulateDaySettlement(
        state,
        state.currentDecision,
        resolved.dayEffects,
        resolved.resolution,
        loanRepaidAmount,
      );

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

      const pendingBankruptcy = settled.nextCash < 0;

      return {
        ...state,
        phase: 'audit',
        rngState: resolved.rngState,
        schedule: nextSchedule,
        cash: settled.nextCash,
        rating: settled.nextRating,
        fairPrice: settled.nextFairPrice,
        memberPool: settled.nextMemberPool,
        bridgeLoan: nextLoan,
        activeBuffs: nextActiveBuffs,
        lastEventResolution: resolved.resolution,
        lastAudit: settled.audit,
        history: [...state.history, settled.audit],
        pendingBankruptcy,
        adsWatchedCount: state.adsWatchedCount + (action.usedAd ? 1 : 0),
        totalCommissionPaid: state.totalCommissionPaid + settled.audit.commission,
        totalCommissionSaved:
          state.totalCommissionSaved + settled.audit.commissionSavedByMembers,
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
          label: '伴手礼留老客',
          description: '离店客人扫码关注成为回头客比例 +25%',
          remainingDays: 2,
          conversionRateBonus: 0.25,
        });
      } else if (action.actionId === 'member_coupon') {
        nextPool = Math.min(maxPool, Math.round((nextPool + 1.0) * 10) / 10);
        nextBuffs = mergeOrPushBuff(nextBuffs, {
          id: 'mkt_member_coupon',
          label: '老客专享优惠券',
          description: '明天回头客订房需求 +45%',
          remainingDays: 2,
          memberDemandMultMod: 0.45,
        });
      } else if (action.actionId === 'xhs_campaign') {
        nextPool = Math.min(maxPool, Math.round((nextPool + 1.5) * 10) / 10);
        nextBuffs = mergeOrPushBuff(nextBuffs, {
          id: 'mkt_xhs_campaign',
          label: '同城探店推广',
          description: '未来2天整体订房客流 +20%',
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

    case 'TAKE_BRIDGE_LOAN': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;
      if (state.bridgeLoan || state.cash >= BRIDGE_LOAN_CASH_THRESHOLD) return state;
      if (state.day > MAX_DAYS - BRIDGE_LOAN_TERM_DAYS) return state;

      return {
        ...state,
        cash: state.cash + BRIDGE_LOAN_PRINCIPAL,
        bridgeLoan: {
          principal: BRIDGE_LOAN_PRINCIPAL,
          repayAmount: BRIDGE_LOAN_REPAY,
          dueDay: state.day + BRIDGE_LOAN_TERM_DAYS,
        },
      };
    }

    case 'ADVANCE_NEXT_DAY': {
      if (state.phase !== 'audit' || state.pendingBankruptcy) return state;

      if (state.day >= MAX_DAYS) {
        return {
          ...state,
          phase: 'victory',
          currentEvent: null,
        };
      }

      const nextBuffs = state.activeBuffs
        .map((b) => ({ ...b, remainingDays: b.remainingDays - 1 }))
        .filter((b) => b.remainingDays > 0);

      const nextDay = state.day + 1;
      const preliminaryState: GameState = {
        ...state,
        phase: 'morning',
        day: nextDay,
        activeBuffs: nextBuffs,
        currentEvent: null,
        lastEventResolution: null,
        marketingUsedToday: null,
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
