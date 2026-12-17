import { AMENITY_CONFIG, getAmenityDailyEffects, getStarRepositioningEffectiveCost } from '../src/data/amenities';
import { BRANCH_CONFIG, BRANCH_TARGETS } from '../src/data/branchConfig';
import { ENDLESS_MILESTONE_EVENTS, MACRO_CYCLES, QUARTERLY_POLICY_CARDS } from '../src/data/endlessV1';
import {
  ENDLESS_V2_BALANCE,
  getScaledCrisisPenaltyMin,
  getScaledStarRepositioningBaseCost,
  getStarRepositioningDemandDecay,
} from '../src/data/endlessV2';
import { FNB_CONFIG, FNB_EVENTS } from '../src/data/fnbConfig';
import { PERSONA_LIST, type PersonaId } from '../src/data/personas';
import { ROOM_UPGRADES, getRenovationClosedRooms } from '../src/data/roomUpgrades';
import { SCENARIO_LIST, SCENARIOS, type ScenarioId } from '../src/data/scenarios';
import { MARKET_CONDITIONS, MAX_DAYS } from '../src/engine/constants';
import {
  AUTO_OPERATE_MAX_SILENT_DAYS,
  computeAutoDailyAllocation,
  evaluateAutoCircuitBreaker,
} from '../src/engine/autoOperateSystem';
import {
  createBranchFromTarget,
  getBranchExpansionQuote,
  simulateBranchesDaily,
} from '../src/engine/branchSystem';
import {
  getEffectiveAdrCeiling,
  getEffectiveBaseFairPrice,
  getMarketFairPrice,
  isOtaLocked,
  simulateDaySettlement,
} from '../src/engine/economy';
import {
  endlessMilestoneToGameEvent,
  getEndlessDailyModifiers,
  resolveMilestoneChoice,
} from '../src/engine/endlessSystem';
import { resolveEventChoice } from '../src/engine/events';
import { getTotalRooms } from '../src/engine/expansions';
import { getFnbRoomBonuses, simulateFnbDaily } from '../src/engine/fnbSystem';
import { createInitialGameState, gameReducer } from '../src/engine/gameReducer';
import { buildFinalReport } from '../src/engine/grading';
import {
  calculateDailyEngineeringFee,
  calculateRepairCost,
  getMaintenanceAssetBreakdown,
} from '../src/engine/maintenanceSystem';
import {
  MEMBER_APP_CONFIG,
  getMemberAppDailyItOpex,
  getMemberAppDevCost,
} from '../src/engine/memberAppSystem';
import { MEMBER_SYSTEM_CONFIG, canRunMemberPromo } from '../src/engine/memberSystem';
import {
  OTA_WEIGHT_CONFIG,
  getEffectiveOtaExposure,
  getOtaGoldBreachPenalty,
  getOtaGoldContractSignFee,
} from '../src/engine/otaWeightSystem';
import { generateNightReviews } from '../src/engine/reviews';
import { sanitizeSavedRun } from '../src/platform/mockAdapter';
import type {
  Difficulty,
  EventChoice,
  ExpansionActionId,
  GameState,
  RoomUpgradeId,
  StaffingMode,
  UpgradeId,
} from '../src/engine/types';

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    throw new Error(`[SIM ASSERTION FAILED] ${msg}`);
  }
}

function chooseSmartDecision(state: GameState) {
  const schedule = state.schedule[state.day - 1];
  const condition = MARKET_CONDITIONS[schedule.conditionId];
  const marketFair = getMarketFairPrice(state, schedule);
  const adrCeiling = getEffectiveAdrCeiling(state, schedule);
  const totalRooms = getTotalRooms(state);
  const availableRooms = Math.max(
    0,
    totalRooms - getRenovationClosedRooms(state.renovationDowntimeQueue, state.day, totalRooms),
  );
  const otaLocked = isOtaLocked(state);

  const minCommittedOta =
    state.otaQuotaCommitment && state.day <= state.otaQuotaCommitment.endDay && !otaLocked
      ? Math.min(totalRooms, Math.ceil(availableRooms * state.otaQuotaCommitment.minOtaRatio))
      : 0;
  const minGoldOta =
    (state.otaGoldContractDaysLeft ?? 0) > 0 && !otaLocked
      ? Math.min(totalRooms, Math.ceil(availableRooms * OTA_WEIGHT_CONFIG.goldContractMinQuotaRatio))
      : 0;
  const effectiveMinOta = Math.max(minCommittedOta, minGoldOta);

  const groupOptions = schedule.groupOffer ? [false, true] : [false];
  const staffOptions: StaffingMode[] = ['lean', 'standard', 'premium'];
  let bestScore = -Infinity;
  let bestDecision = state.currentDecision;

  for (const acceptGroup of groupOptions) {
    const groupRooms = acceptGroup && schedule.groupOffer ? schedule.groupOffer.rooms : 0;
    const rem = Math.max(0, availableRooms - groupRooms);
    const weightSafeFloor = Math.min(rem, Math.ceil(availableRooms * 0.36));
    const recoveryFloor =
      (state.otaWeight ?? 70) < 75 ? [Math.min(rem, Math.ceil(availableRooms * 0.52))] : [];

    for (const staffMode of staffOptions) {
      for (let mult = 0.88; mult <= Math.min(1.5, condition.gougeThreshold - 0.04); mult += 0.1) {
        const adr = Math.min(
          adrCeiling,
          Math.max(160, Math.round((marketFair * mult) / 10) * 10),
        );
        const candidateQuotas = otaLocked
          ? [0]
          : Array.from(
              new Set([
                rem,
                ...recoveryFloor,
                Math.max(
                  Math.min(rem, effectiveMinOta),
                  Math.min(rem, Math.max(weightSafeFloor, rem - Math.round(state.memberPool * 0.2))),
                ),
              ]),
            );

        for (const otaQuota of candidateQuotas) {
          const res = simulateDaySettlement(state, { adr, otaQuota, acceptGroup, staffMode });
          const commitPenalty =
            minCommittedOta > 0 && otaQuota < minCommittedOta
              ? state.otaQuotaCommitment!.penaltyCash
              : 0;
          const goldPenalty =
            minGoldOta > 0 && otaQuota < minGoldOta ? getOtaGoldBreachPenalty(state) : 0;
          const ratingWeight =
            state.rating < 4.15 ? 18000 : state.rating < 4.45 ? 6000 : 2500;
          const score =
            res.audit.operatingProfit +
            res.audit.ratingDelta * ratingWeight +
            res.audit.memberPoolDelta * 120 +
            res.audit.otaWeightDelta * 250 -
            commitPenalty -
            goldPenalty;
          if (score > bestScore) {
            bestScore = score;
            bestDecision = { adr, otaQuota, acceptGroup, staffMode };
          }
        }
      }
    }
  }

  return bestDecision;
}

function chooseEventAction(
  state: GameState,
  choices: EventChoice[],
): { choice: EventChoice; usedAd: boolean } {
  const deferChoice = choices.find((c) => c.id === 'defer_bill_3d');
  if (deferChoice && state.day === 10) {
    return { choice: deferChoice, usedAd: false };
  }

  // Smart choices for Endless Milestone Exams
  if (state.currentEvent?.isEndlessMilestone) {
    if (state.currentEvent.endlessMilestoneId === 'surprise_inspection') {
      const targetId = state.facilityCondition >= 75 ? 'insp_face_it' : 'insp_emergency_fix';
      const picked = choices.find((c) => c.id === targetId);
      if (picked) return { choice: picked, usedAd: false };
    }
    if (state.currentEvent.endlessMilestoneId === 'bank_stress_test') {
      const targetId = state.cash >= 16000 ? 'bank_pay_full' : 'bank_bridge_loan';
      const picked = choices.find((c) => c.id === targetId);
      if (picked) return { choice: picked, usedAd: false };
    }
    if (state.currentEvent.endlessMilestoneId === 'headhunter_poach') {
      const picked = choices.find((c) => c.id === 'poach_replace') ?? choices[0];
      return { choice: picked, usedAd: false };
    }
  }

  const adChoice = choices.find((c) => c.requiresAd);
  if (adChoice && state.cash < 12000) {
    return { choice: adChoice, usedAd: true };
  }

  const nonAd = choices.filter((c) => !c.requiresAd);
  const safe = nonAd.find(
    (c) =>
      c.id !== 'buy_fake_reviews' &&
      c.id !== 'pay_bill_partial' &&
      c.id !== 'squeeze_staff' &&
      c.id !== 'stall_inspection' &&
      c.id !== 'ota_sign_quota',
  );
  return { choice: safe ?? nonAd[0] ?? choices[0], usedAd: false };
}

function runSmartInvestments(state: GameState): GameState {
  let next = state;
  const scenario = SCENARIOS[next.scenarioId];
  const nextCycleDay = ((next.day - 1) % 30) + 1;
  const upcomingBillSoon =
    !next.isEndless &&
    (nextCycleDay === 8 || nextCycleDay === 9 || nextCycleDay === 18 || nextCycleDay === 19);
  const pendingDeferredDebit = (next.deferredCashQueue ?? [])
    .filter((d) => d.amount < 0 && d.dueDay <= next.day + 4)
    .reduce((sum, d) => sum + Math.abs(d.amount), 0);
  const mortgageReserve =
    next.annexDebtRemaining > 0 ? ENDLESS_V2_BALANCE.annexInstallmentAmount : 0;
  const minReserve = next.isEndless ? Math.round(65000 * (scenario.totalRooms / 30)) : 8000;
  const reserve = upcomingBillSoon
    ? Math.round(scenario.billDayAmount * next.billInflationMultiplier * 1.05) + mortgageReserve
    : minReserve + pendingDeferredDebit + mortgageReserve;

  if (next.facilityCondition < 65) {
    const maintained = gameReducer(next, { type: 'RUN_FACILITY_MAINTENANCE' });
    if (maintained !== next && maintained.cash >= reserve) {
      next = maintained;
    }
  }

  // Launch Lite Member App (V1) early for Tycoon, or once cushion builds; V2 in Endless
  if (next.memberAppState.tier === 'none' && !next.memberAppState.devInProgress) {
    const v1Cost = getMemberAppDevCost('v1_lite', 'none', next.personaId);
    if (
      (next.personaId === 'tycoon' && next.cash >= v1Cost) ||
      (next.day >= 4 && next.cash >= reserve + v1Cost + 6000)
    ) {
      next = gameReducer(next, { type: 'START_MEMBER_APP_DEV', targetTier: 'v1_lite' });
    }
  } else if (
    next.isEndless &&
    next.memberAppState.tier === 'v1_lite' &&
    !next.memberAppState.devInProgress &&
    next.memberPool >= 100
  ) {
    const v2Cost = getMemberAppDevCost('v2_native', 'v1_lite', next.personaId);
    if (next.cash >= reserve + v2Cost + 35000) {
      next = gameReducer(next, { type: 'START_MEMBER_APP_DEV', targetTier: 'v2_native' });
    }
  }

  const upgrades: UpgradeId[] = ['smart_laundry', 'lobby_coffee', 'vip_lounge'];
  for (const id of upgrades) {
    if (next.ownedUpgrades.includes(id)) continue;
    const cand = gameReducer(next, { type: 'BUY_UPGRADE', upgradeId: id });
    if (cand !== next && cand.cash >= reserve) {
      next = cand;
    }
  }

  if (next.day <= 22 || next.isEndless) {
    const expansions: ExpansionActionId[] = ['renovate_rooms', 'expand_rooms'];
    for (const expansionId of expansions) {
      const cand = gameReducer(next, { type: 'RUN_EXPANSION', expansionId });
      if (cand !== next && cand.cash >= reserve) {
        next = cand;
      }
    }

    const totalRooms = getTotalRooms(next);
    const roomBatchTargets: RoomUpgradeId[] = next.isEndless
      ? ['soft_decor', 'sleep_core', 'heavy_hardfit']
      : ['soft_decor', 'sleep_core'];
    for (const rid of roomBatchTargets) {
      const done = next.upgradedRoomCounts[rid] ?? 0;
      if (done >= totalRooms) continue;
      const cand = gameReducer(next, { type: 'START_ROOM_UPGRADE_BATCH', upgradeId: rid, batch: 5 });
      if (cand !== next && cand.cash >= reserve + 20000) {
        next = cand;
        break;
      }
    }
  }

  if (
    !next.amenities.hasGym &&
    next.cash >= reserve + AMENITY_CONFIG.gym.capex + 25000
  ) {
    next = gameReducer(next, { type: 'BUILD_AMENITY', amenityId: 'gym' });
  }

  if (
    next.isEndless &&
    !next.fnbState.built &&
    next.fnbState.constructionDaysLeft === 0 &&
    next.cash >= reserve + FNB_CONFIG.buildCapEx + 80000
  ) {
    next = gameReducer(next, { type: 'BUILD_FNB_RESTAURANT' });
  }

  if (
    next.memberAppState.tier !== 'none' &&
    (next.day <= 20 || next.isEndless) &&
    next.cash >= reserve + 1500
  ) {
    const mkt = gameReducer(next, { type: 'RUN_MARKETING_ACTION', actionId: 'member_coupon' });
    if (mkt !== next) next = mkt;
  }

  return next;
}

function pickBestPolicyCardForSim(options: string[], cash: number): string {
  if (cash < 18000 && options.includes('prepaid_cards')) return 'prepaid_cards';
  if (options.includes('luxury_butler')) return 'luxury_butler';
  if (options.includes('self_checkin_kiosk')) return 'self_checkin_kiosk';
  return options[0] ?? QUARTERLY_POLICY_CARDS[0].id;
}

function verifySpecificPersonaHooks() {
  // 1. Tycoon: Days 1-30 OTA sales & quota MUST be strictly 0 across all 4 scenarios (starts Lite App on D1)
  for (const sc of SCENARIO_LIST) {
    let s = createInitialGameState(4242, {
      scenarioId: sc.id,
      personaId: 'tycoon',
      difficulty: 'standard',
    });
    assert(s.cash === sc.initialCash + 30000, `${sc.id} tycoon cash mismatch`);
    s = gameReducer(s, { type: 'START_MEMBER_APP_DEV', targetTier: 'v1_lite' });
    for (let d = 1; d <= MAX_DAYS; d++) {
      s = gameReducer(s, { type: 'PROCEED_TO_DECISION' });
      const smart = chooseSmartDecision(s);
      s = gameReducer(s, {
        type: 'UPDATE_DECISION',
        patch: { ...smart, otaQuota: 15 },
      });
      assert(s.currentDecision.otaQuota === 0, `${sc.id} Day ${d} tycoon otaQuota must stay 0`);
      s = gameReducer(s, { type: 'CONFIRM_DECISION' });
      const picked = chooseEventAction(s, s.currentEvent!.choices);
      s = gameReducer(s, {
        type: 'RESOLVE_EVENT_CHOICE',
        choiceId: picked.choice.id,
        usedAd: picked.usedAd,
      });
      assert(s.phase === 'event_result', `Expected event_result phase on Day ${d}`);
      assert(s.lastAudit!.otaSold === 0, `${sc.id} Day ${d} tycoon otaSold must be 0`);
      assert(
        Number.isFinite(s.lastAudit!.operatingProfit) && Number.isFinite(s.cash),
        `${sc.id} Day ${d} NaN guard failed`,
      );
      s = gameReducer(s, { type: 'PROCEED_TO_AUDIT' });
      if (s.pendingBankruptcy) {
        s = gameReducer(s, { type: 'REVIVE_WITH_AD' });
        if (s.pendingBankruptcy) {
          s = gameReducer(s, { type: 'ACCEPT_BANKRUPTCY' });
          break;
        }
      }
      if (s.facilityCondition < 72) {
        s = gameReducer(s, { type: 'RUN_FACILITY_MAINTENANCE' });
      }
      if (s.memberAppState.tier === 'v1_lite' && s.cash > 8000) {
        s = gameReducer(s, { type: 'RUN_MARKETING_ACTION', actionId: 'member_coupon' });
      }
      s = gameReducer(s, { type: 'ADVANCE_NEXT_DAY' });
      if (s.phase === 'gameover') break;
    }
    assert(
      s.phase === 'victory',
      `${sc.id} tycoon failed to complete 30 days cleanly without softlock`,
    );
  }

  // 2. Auditor: Day 10 deferral triggers 0 cash on Day 10 & deducts exact bill on Day 13
  let aud = createInitialGameState(7070, {
    scenarioId: 'old_town',
    personaId: 'auditor',
    difficulty: 'standard',
  });
  assert(
    Math.abs(aud.rating - (SCENARIOS.old_town.initialReputation - 0.2)) < 0.001,
    'auditor rating -0.2',
  );
  aud = { ...aud, day: 10, phase: 'decision', cash: 30000 };
  aud = gameReducer(aud, { type: 'CONFIRM_DECISION' });
  const deferChoice = aud.currentEvent!.choices.find((c) => c.id === 'defer_bill_3d');
  assert(Boolean(deferChoice), 'auditor must see defer_bill_3d option on Day 10');
  aud = gameReducer(aud, {
    type: 'RESOLVE_EVENT_CHOICE',
    choiceId: 'defer_bill_3d',
    usedAd: false,
  });
  assert(aud.lastAudit!.eventCashDelta === 0, 'auditor deferral must charge ¥0 on Day 10');
  assert(
    aud.deferredBills.length === 1 &&
      aud.deferredBills[0].dueDay === 13 &&
      aud.deferredBills[0].amount === SCENARIOS.old_town.billDayAmount,
    'auditor deferredBill dueDay must be Day 13 with full amount',
  );
  aud = gameReducer(aud, { type: 'PROCEED_TO_AUDIT' });
  for (let d = 10; d < 13; d++) {
    aud = gameReducer(aud, { type: 'ADVANCE_NEXT_DAY' });
    aud = gameReducer(aud, { type: 'PROCEED_TO_DECISION' });
    aud = gameReducer(aud, { type: 'CONFIRM_DECISION' });
    const c = aud.currentEvent!.choices.find((ch) => !ch.requiresAd) ?? aud.currentEvent!.choices[0];
    aud = gameReducer(aud, { type: 'RESOLVE_EVENT_CHOICE', choiceId: c.id, usedAd: false });
    if (aud.day === 13) {
      assert(
        aud.lastAudit!.deferredBillPaidAmount === SCENARIOS.old_town.billDayAmount,
        `Day 13 must auto-deduct deferred bill ¥${SCENARIOS.old_town.billDayAmount}`,
      );
      assert(aud.deferredBills.length === 0, 'deferredBills must clear after payment on Day 13');
    }
    aud = gameReducer(aud, { type: 'PROCEED_TO_AUDIT' });
  }

  // 3. Ex-OTA BD: commission -5% (floor 10%) + auto immunity against OTA throttle
  const bd = createInitialGameState(8080, {
    scenarioId: 'old_town',
    personaId: 'ota_bd',
    difficulty: 'standard',
  });
  assert(Math.abs(bd.baseOtaCommissionRate - 0.13) < 0.001, 'old_town BD commission must be 13%');
  assert(bd.otaThrottleImmunityLeft === 1, 'BD starts with 1x throttle immunity');
  const throttleRes = resolveEventChoice(
    bd,
    bd.currentDecision,
    {
      id: 'rate_parity_audit',
      title: 'Rate Parity',
      category: 'competitor',
      story: 'test',
      choices: [],
    },
    {
      id: 'refuse_parity',
      label: 'B',
      tag: 'test',
      previewSummary: '',
      outcomeText: 'Hold direct rate.',
      effects: {
        newModifiers: [
          {
            id: 'rate_parity_throttle',
            label: { zh: '限流', en: 'Throttle' },
            description: { zh: '限流', en: 'Throttle' },
            remainingDays: 2,
            otaTrafficMult: 0.55,
          },
        ],
      },
    },
    false,
  );
  assert(throttleRes.consumedOtaImmunity === true, 'BD must auto-consume OTA throttle immunity');
  assert(
    throttleRes.resolution.immunityTriggered === true,
    'resolution.immunityTriggered must be true',
  );
  assert(throttleRes.newModifiers.length === 0, 'throttle modifier must be neutralized by immunity');

  // 4. Endless V1 Q2 transition -> quarter_audit -> quarter_start & influencer pending +50 members
  let endState = createInitialGameState(9090, {
    scenarioId: 'old_town',
    personaId: 'influencer',
    difficulty: 'standard',
  });
  assert(
    endState.memberPool === 0 &&
      endState.memberAppState.pendingInitialMembers === SCENARIOS.old_town.initialMemberPool + 50,
    'influencer must queue +50 initial fans in pendingInitialMembers until V1 App launches',
  );
  endState = { ...endState, phase: 'victory', day: 30, cash: 60000 };
  endState = gameReducer(endState, { type: 'ENTER_ENDLESS_MODE' });
  assert(endState.phase === 'quarter_audit', 'Day 31 transition must first enter quarter_audit');
  endState = gameReducer(endState, { type: 'CONFIRM_QUARTER_AUDIT' });
  assert(endState.isEndless === true, 'isEndless must be true on Day 31');
  assert(endState.day === 31 && endState.quarter === 2, 'Day 31 must start Q2');
  assert(endState.phase === 'quarter_start', 'Day 31 must enter quarter_start phase after audit');
  assert(endState.inflationMultiplier === 1.12, 'Q2 Endless V1 inflationMultiplier must be 1.12');
  assert(endState.billInflationMultiplier === 1.15, 'Q2 billInflationMultiplier must be 1.15');
  assert(Boolean(endState.activeMacroCycleId), 'Q2 must select a Macro Cycle');
  assert(
    new Set(endState.policyCardOptions).size === 3,
    'Q2 must offer 3 distinct Policy Card options',
  );
  const chosenCard = endState.policyCardOptions[0];
  endState = gameReducer(endState, { type: 'SELECT_QUARTER_POLICY_CARD', cardId: chosenCard });
  assert(endState.phase === 'morning', 'Selecting policy card must transition to morning');
  assert(endState.activePolicyCardId === chosenCard, 'Active policy card must be stored');
}

function verifyEndlessV1Boundaries() {
  // Boundary A: prepaid_cards -> instant +35,000 cash, Days 1..20 (D31..D50) memberRevenue = 0 & VC charged, Day 51 unfreezes!
  let prep = createInitialGameState(5001, {
    scenarioId: 'old_town',
    personaId: 'ota_bd',
    difficulty: 'standard',
  });
  prep = {
    ...prep,
    phase: 'quarter_start',
    isEndless: true,
    day: 31,
    quarter: 2,
    cash: 250000,
    rating: 4.7,
    facilityCondition: 92,
    renovationLevel: 2,
    restaurantLevel: 2,
    ownedUpgrades: ['lobby_coffee', 'smart_laundry', 'vip_lounge'],
    upgradedRoomCounts: { sleep_core: 30 },
    memberPool: 80,
    memberAppState: { tier: 'v1_lite', devInProgress: null, pendingInitialMembers: 0 },
    activeMacroCycleId: 'visa_free_boom',
    activePolicyCardId: null,
    policyCardOptions: ['prepaid_cards', 'wolf_culture', 'luxury_butler'],
    schedule: [...prep.schedule, ...prep.schedule.map((d, i) => ({ ...d, day: 31 + i, cycleDay: i + 1 }))],
  };
  prep = gameReducer(prep, { type: 'SELECT_QUARTER_POLICY_CARD', cardId: 'prepaid_cards' });
  assert(prep.cash === 285000, `prepaid_cards must grant instant +¥35,000 cash (got ${prep.cash})`);
  assert(
    prep.memberCashflowFreezeDaysLeft === 20,
    `prepaid_cards must set memberCashflowFreezeDaysLeft = 20 (got ${prep.memberCashflowFreezeDaysLeft})`,
  );

  for (let d = 31; d <= 51; d++) {
    assert(prep.day === d, `Expected simulation day ${d}, got ${prep.day} (phase=${prep.phase}, fire=${prep.boardFireReason}, cash=${prep.cash})`);
    prep = { ...prep, phase: 'decision', currentDecision: { adr: 380, otaQuota: 20, acceptGroup: false, staffMode: 'standard' } };
    prep = gameReducer(prep, { type: 'CONFIRM_DECISION' });
    const ch = prep.currentEvent!.choices.find((c) => !c.requiresAd) ?? prep.currentEvent!.choices[0];
    prep = gameReducer(prep, { type: 'RESOLVE_EVENT_CHOICE', choiceId: ch.id, usedAd: false });
    const a = prep.lastAudit!;
    if (d <= 50) {
      assert(a.memberCashflowFrozen === true, `Day ${d} must still be frozen`);
      assert(a.memberSold > 0, `Day ${d} must still attract members`);
      assert(a.memberRevenue === 0, `Day ${d} prepaid memberRevenue must strictly be ¥0 (got ¥${a.memberRevenue})`);
      assert(a.vc >= a.roomsSold * 20, `Day ${d} VC must still be charged for sold member rooms`);
    } else {
      const expectedMemberUnit = Math.round(a.adr * MEMBER_SYSTEM_CONFIG.memberPriceDiscountRate);
      assert(a.memberCashflowFrozen === false, 'Day 51 freeze must be expired');
      assert(
        a.memberSold > 0 &&
          a.memberRevenue === (a.memberSold - a.pointsFreeRooms) * expectedMemberUnit,
        `Day 51 memberRevenue must unfreeze to full cash (got ¥${a.memberRevenue}, sold=${a.memberSold}, free=${a.pointsFreeRooms}, unit=¥${expectedMemberUnit})`,
      );
      assert(
        a.memberPerkCost === a.memberSold * MEMBER_SYSTEM_CONFIG.memberPerkCostPerRoom,
        'Day 51 memberPerkCost mismatch',
      );
    }
    prep = gameReducer(prep, { type: 'PROCEED_TO_AUDIT' });
    if (prep.pendingBankruptcy) prep = gameReducer(prep, { type: 'REVIVE_WITH_AD' });
    if (prep.facilityCondition < 75) prep = gameReducer(prep, { type: 'RUN_FACILITY_MAINTENANCE' });
    if (d < 51) {
      prep = gameReducer(prep, { type: 'ADVANCE_NEXT_DAY' });
      if (d === 50) {
        assert(
          prep.morningAlerts.some((al) => al.zh.includes('储值卡冻结期结束')),
          'Day 51 morningAlerts must report prepaid card freeze completion',
        );
      }
    }
  }

  // Boundary B: vc_price_war Day 21 flip (Phase 1 = 0.72x demand, Phase 2 = 1.55x demand & elasticity -0.5)
  const baseWar = {
    ...createInitialGameState(5002, { scenarioId: 'old_town', personaId: 'ota_bd' }),
    isEndless: true,
    activeMacroCycleId: 'vc_price_war',
    activePolicyCardId: null,
  };
  const d10Mods = getEndlessDailyModifiers({ ...baseWar, day: 40 }, 390, 300); // cycleDay = 10
  const d21Mods = getEndlessDailyModifiers({ ...baseWar, day: 51 }, 390, 300); // cycleDay = 21
  assert(
    d10Mods.vcPriceWarPhase === 1 && Math.abs(d10Mods.demandMultiplier - 0.72) < 0.001,
    'vc_price_war Q-Day 10 must apply 0.72x Phase 1 demand',
  );
  assert(
    d21Mods.vcPriceWarPhase === 2 &&
      Math.abs(d21Mods.demandMultiplier - 1.55) < 0.001 &&
      Math.abs(d21Mods.priceElasticityDelta + 0.5) < 0.001,
    'vc_price_war Q-Day 21 must flip to 1.55x demand and -0.5 elasticity delta',
  );
  const warPhase1 = simulateDaySettlement({ ...baseWar, day: 10 }, { adr: 360, otaQuota: 30, acceptGroup: false });
  const warPhase2 = simulateDaySettlement({ ...baseWar, day: 21 }, { adr: 360, otaQuota: 30, acceptGroup: false });
  assert(
    warPhase2.audit.roomsSold > warPhase1.audit.roomsSold,
    `vc_price_war Day 21 surge (${warPhase2.audit.roomsSold} rooms) must exceed Day 10 (${warPhase1.audit.roomsSold} rooms)`,
  );

  // Boundary C: bank_bridge_loan (+18,000 immediate on Day 40, -21,500 auto-deducted 15 days later on Day 55 Morning!)
  const bankEvRaw = ENDLESS_MILESTONE_EVENTS.find((e) => e.id === 'bank_stress_test')!;
  const bankGameEv = endlessMilestoneToGameEvent(bankEvRaw);
  let loanRun = createInitialGameState(5003, { scenarioId: 'old_town', personaId: 'ota_bd' });
  loanRun = {
    ...loanRun,
    isEndless: true,
    phase: 'event',
    day: 40,
    quarter: 2,
    cash: 250000,
    rating: 4.7,
    facilityCondition: 92,
    renovationLevel: 2,
    restaurantLevel: 2,
    ownedUpgrades: ['lobby_coffee', 'smart_laundry', 'vip_lounge'],
    upgradedRoomCounts: { sleep_core: 30 },
    activeMacroCycleId: 'corp_winter',
    currentEvent: bankGameEv,
    schedule: [...loanRun.schedule, ...loanRun.schedule.map((d, i) => ({ ...d, day: 31 + i, cycleDay: i + 1 }))],
  };
  const loanRes = resolveMilestoneChoice(loanRun, bankEvRaw, 'bank_bridge_loan');
  assert(loanRes.dayEffects.eventCashDelta === 18000, 'bank_bridge_loan must grant +18,000 cash immediately');
  assert(
    loanRes.newDeferredCash?.amount === -21500 && loanRes.newDeferredCash?.dueDay === 55,
    'bank_bridge_loan must schedule -21,500 on Day 55 (40 + 15)',
  );
  loanRun = gameReducer(loanRun, { type: 'RESOLVE_EVENT_CHOICE', choiceId: 'bank_bridge_loan', usedAd: false });
  assert(loanRun.deferredCashQueue.length === 1 && loanRun.deferredCashQueue[0].dueDay === 55, 'deferredCashQueue must hold Day 55 repayment');
  loanRun = gameReducer(loanRun, { type: 'PROCEED_TO_AUDIT' });
  for (let d = 40; d < 55; d++) {
    const preAdvCash = loanRun.cash;
    loanRun = gameReducer(loanRun, { type: 'ADVANCE_NEXT_DAY' });
    if (loanRun.phase === 'quarter_audit') {
      loanRun = gameReducer(loanRun, { type: 'CONFIRM_QUARTER_AUDIT' });
    }
    if (loanRun.phase === 'quarter_start') {
      loanRun = gameReducer(loanRun, { type: 'SELECT_QUARTER_POLICY_CARD', cardId: loanRun.policyCardOptions[0] });
    }
    if (d + 1 < 55) {
      assert(loanRun.cash === preAdvCash, `Bridge loan must NOT deduct before Day 55 (checked D${d + 1}, got ${loanRun.cash} vs ${preAdvCash}, phase=${loanRun.phase}, fire=${loanRun.boardFireReason})`);
      assert(loanRun.deferredCashQueue.length === 1, 'Deferred item must stay queued until Day 55');
      loanRun = gameReducer(loanRun, { type: 'PROCEED_TO_DECISION' });
      loanRun = gameReducer(loanRun, { type: 'UPDATE_DECISION', patch: chooseSmartDecision(loanRun) });
      loanRun = gameReducer(loanRun, { type: 'CONFIRM_DECISION' });
      const ch = loanRun.currentEvent!.choices.find((c) => !c.requiresAd) ?? loanRun.currentEvent!.choices[0];
      loanRun = gameReducer(loanRun, { type: 'RESOLVE_EVENT_CHOICE', choiceId: ch.id, usedAd: false });
      loanRun = gameReducer(loanRun, { type: 'PROCEED_TO_AUDIT' });
      if (loanRun.facilityCondition < 76) loanRun = gameReducer(loanRun, { type: 'RUN_FACILITY_MAINTENANCE' });
    } else {
      assert(
        loanRun.cash === preAdvCash - 21500,
        `Day 55 Morning must auto-deduct exact ¥21,500 (expected ${preAdvCash - 21500}, got ${loanRun.cash})`,
      );
      assert(loanRun.deferredCashQueue.length === 0, 'deferredCashQueue must clear after Day 55 deduction');
      assert(loanRun.morningAlerts.length > 0, 'Day 55 must emit morning repayment alert');
    }
  }

  // Boundary D: otaQuotaCommitment breach deducts ¥8,000 penalty & clears commitment
  const otaEvRaw = ENDLESS_MILESTONE_EVENTS.find((e) => e.id === 'ota_renewal')!;
  let otaRun = createInitialGameState(5004, { scenarioId: 'old_town', personaId: 'ota_bd' });
  otaRun = {
    ...otaRun,
    isEndless: true,
    phase: 'event',
    day: 40,
    quarter: 2,
    cash: 50000,
    currentEvent: endlessMilestoneToGameEvent(otaEvRaw),
    schedule: [...otaRun.schedule, ...otaRun.schedule.map((d, i) => ({ ...d, day: 31 + i, cycleDay: i + 1 }))],
  };
  otaRun = gameReducer(otaRun, { type: 'RESOLVE_EVENT_CHOICE', choiceId: 'ota_sign_quota', usedAd: false });
  assert(
    otaRun.otaQuotaCommitment?.minOtaRatio === 0.6 && otaRun.otaQuotaCommitment?.endDay === 55,
    'ota_sign_quota must arm commitment through Day 55',
  );
  otaRun = gameReducer(otaRun, { type: 'PROCEED_TO_AUDIT' });
  otaRun = gameReducer(otaRun, { type: 'ADVANCE_NEXT_DAY' }); // Day 41
  otaRun = gameReducer(otaRun, { type: 'PROCEED_TO_DECISION' });
  otaRun = gameReducer(otaRun, { type: 'UPDATE_DECISION', patch: { otaQuota: 5 } }); // 5/30 < 60% breach!
  otaRun = gameReducer(otaRun, { type: 'CONFIRM_DECISION' });
  const breachChoice = otaRun.currentEvent!.choices.find((c) => !c.requiresAd) ?? otaRun.currentEvent!.choices[0];
  otaRun = gameReducer(otaRun, { type: 'RESOLVE_EVENT_CHOICE', choiceId: breachChoice.id, usedAd: false });
  assert(
    otaRun.lastAudit!.otaCommitmentPenalty === 8000,
    `Dropping OTA quota below 60% must charge ¥8,000 breach penalty (got ¥${otaRun.lastAudit!.otaCommitmentPenalty})`,
  );
  assert(otaRun.otaQuotaCommitment === null, 'Breach penalty clears active OTA commitment');
}

function verifyEndlessV1NinetyDays() {
  let state = createInitialGameState(202699, {
    scenarioId: 'cbd_flagship',
    personaId: 'ota_bd',
    difficulty: 'standard',
  });

  // Play Days 1-30 cleanly into Victory
  for (let d = 1; d <= MAX_DAYS; d++) {
    state = gameReducer(state, { type: 'PROCEED_TO_DECISION' });
    const decision = chooseSmartDecision(state);
    state = gameReducer(state, { type: 'UPDATE_DECISION', patch: decision });
    state = gameReducer(state, { type: 'CONFIRM_DECISION' });
    const picked = chooseEventAction(state, state.currentEvent!.choices);
    state = gameReducer(state, {
      type: 'RESOLVE_EVENT_CHOICE',
      choiceId: picked.choice.id,
      usedAd: picked.usedAd,
    });
    state = gameReducer(state, { type: 'PROCEED_TO_AUDIT' });
    if (state.pendingBankruptcy) state = gameReducer(state, { type: 'REVIVE_WITH_AD' });
    if (state.lastAudit && state.rating < 4.75) {
      const revQ1 = generateNightReviews(state, state.lastAudit);
      for (let r = 0; r < revQ1.length; r++) {
        state = gameReducer(state, { type: 'REPLY_GUEST_REVIEW', reviewIndex: r });
      }
    }
    if (state.facilityCondition < 76) {
      state = gameReducer(state, { type: 'RUN_FACILITY_MAINTENANCE' });
    }
    state = runSmartInvestments(state);
    state = gameReducer(state, { type: 'ADVANCE_NEXT_DAY' });
  }
  assert(state.phase === 'victory', 'Day 30 must finish in victory before entering Endless V1/V2');

  // Enter Endless Mode (Day 31 -> Day 91 spanning Q2, Q3, Q4 transitions!)
  state = gameReducer(state, { type: 'ENTER_ENDLESS_MODE' });

  const quarterMacroCycles: Record<number, string> = {};
  const quarterMilestones: Record<number, string[]> = {};

  for (let d = 31; d <= 91; d++) {
    if (state.phase === 'gameover') {
      throw new Error(
        `Unexpected gameover in 90d Endless baseline on Day ${d}: boardFire=${state.boardFireReason}, cash=${state.cash}`,
      );
    }

    if ((d - 1) % 30 === 0) {
      assert(state.phase === 'quarter_audit', `Day ${d} must enter quarter_audit before quarter_start`);
      state = gameReducer(state, { type: 'CONFIRM_QUARTER_AUDIT' });
      assert(state.phase === 'quarter_start', `Day ${d} must enter quarter_start after audit confirmation`);
      assert(
        Math.abs(state.inflationMultiplier - Number(Math.pow(1.12, state.quarter - 1).toFixed(4))) < 0.0001,
        `Day ${d} Q${state.quarter} FC inflation must compound at 1.12x (got ${state.inflationMultiplier})`,
      );
      assert(
        state.usedMilestoneIdsThisQuarter.length === 0,
        `Day ${d} must reset usedMilestoneIdsThisQuarter`,
      );
      const macroId = state.activeMacroCycleId!;
      assert(MACRO_CYCLES.some((c) => c.id === macroId), `Invalid macro cycle ${macroId}`);
      if (state.quarter > 2) {
        assert(
          macroId !== quarterMacroCycles[state.quarter - 1],
          `Q${state.quarter} macro cycle (${macroId}) repeated Q${state.quarter - 1}!`,
        );
      }
      quarterMacroCycles[state.quarter] = macroId;
      assert(state.policyCardOptions.length === 3, `Day ${d} must propose 3 policy cards`);
      const cardId = pickBestPolicyCardForSim(state.policyCardOptions, state.cash);
      state = gameReducer(state, { type: 'SELECT_QUARTER_POLICY_CARD', cardId });
      assert(state.phase === 'morning', `Day ${d} must transition to morning after picking policy`);
    }

    if (d === 91) break; // Verified Q2->Q3->Q4 seamless quarter transitions!

    if (state.pendingBankruptcy && !state.revivalUsed) {
      state = gameReducer(state, { type: 'REVIVE_WITH_AD' });
    }
    assert(
      !state.pendingBankruptcy,
      `90d simulation hit bankruptcy on loop d=${d} (actual state.day=${state.day}, cash=${state.cash})`,
    );
    assert(
      state.day === d,
      `90d simulation day desynced: loop d=${d}, state.day=${state.day}, phase=${state.phase}, cash=${state.cash}`,
    );

    state = gameReducer(state, { type: 'PROCEED_TO_DECISION' });
    const decision = chooseSmartDecision(state);
    state = gameReducer(state, { type: 'UPDATE_DECISION', patch: decision });
    state = gameReducer(state, { type: 'CONFIRM_DECISION' });

    const cycleDay = ((d - 1) % 30) + 1;
    if (cycleDay === 10 || cycleDay === 20) {
      assert(
        state.currentEvent?.isEndlessMilestone === true && state.currentEvent.milestoneId === undefined,
        `Endless Day ${d} (cycle D${cycleDay}) MUST trigger EndlessMilestoneEvent instead of old bill`,
      );
      const qList = (quarterMilestones[state.quarter] ??= []);
      const evId = state.currentEvent!.endlessMilestoneId!;
      assert(
        !qList.includes(evId),
        `Q${state.quarter} Day ${d} repeated milestone ${evId}`,
      );
      qList.push(evId);
    }

    const picked = chooseRationalEndlessAction(state, state.currentEvent!.choices);
    state = gameReducer(state, {
      type: 'RESOLVE_EVENT_CHOICE',
      choiceId: picked.choice.id,
      usedAd: picked.usedAd,
    });
    assert(
      Number.isFinite(state.lastAudit!.operatingProfit) && Number.isFinite(state.cash),
      `Day ${d} Endless audit produced NaN`,
    );

    state = gameReducer(state, { type: 'PROCEED_TO_AUDIT' });
    if (state.phase === 'gameover') {
      throw new Error(`Fired by board on Day ${d}: ${state.boardFireReason}`);
    }
    if (state.pendingBankruptcy && !state.revivalUsed) {
      state = gameReducer(state, { type: 'REVIVE_WITH_AD' });
    }
    if (state.lastAudit && state.rating < 4.75) {
      const revQ2 = generateNightReviews(state, state.lastAudit);
      for (let r = 0; r < revQ2.length; r++) {
        state = gameReducer(state, { type: 'REPLY_GUEST_REVIEW', reviewIndex: r });
      }
    }
    if (state.cash < 10000 && !state.bridgeLoan) {
      state = gameReducer(state, { type: 'TAKE_BRIDGE_LOAN' });
    }
    if (!state.hasStarRepositioning && state.cash >= getStarRepositioningEffectiveCost(state) + 25000) {
      state = gameReducer(state, { type: 'BUY_STAR_REPOSITIONING' });
    }
    if (state.facilityCondition < 76) {
      state = gameReducer(state, { type: 'RUN_FACILITY_MAINTENANCE' });
    }
    state = runSmartInvestments(state);
    state = gameReducer(state, { type: 'ADVANCE_NEXT_DAY' });
  }

  assert(
    Object.keys(quarterMacroCycles).length === 3,
    '90-day Endless run must cover Q2 (D31), Q3 (D61), Q4 (D91) transitions',
  );
  assert(
    quarterMilestones[2]?.length === 2 && quarterMilestones[3]?.length === 2,
    'Q2 and Q3 must each run 2 distinct D10/D20 Milestone Exams',
  );
  console.log(
    `✓ 90-day Endless V1+V2 verified (Q2:${quarterMacroCycles[2]} -> Q3:${quarterMacroCycles[3]} -> Q4:${quarterMacroCycles[4]}; Q2 Exams:[${quarterMilestones[2].join(', ')}], Q3 Exams:[${quarterMilestones[3].join(', ')}], OwnerVal=¥${state.ownerValuation.toLocaleString()})`,
  );
}

// ---------- V2 Mandatory Acceptance Helpers ----------
function chooseRationalEndlessAction(
  state: GameState,
  choices: EventChoice[],
): { choice: EventChoice; usedAd: boolean } {
  const ev = state.currentEvent;
  if (!ev || ev.isEndlessMilestone) {
    return chooseEventAction(state, choices);
  }

  const estOp = simulateDaySettlement(state, state.currentDecision).audit.operatingProfit;
  const nonAd = choices.filter((c) => !c.requiresAd);
  const ratingUrgency = state.rating < 4.15 ? 300000 : state.rating < 4.4 ? 120000 : 50000;
  const ranked = nonAd
    .filter((c) => c.id !== 'buy_fake_reviews' && c.id !== 'stall_inspection' && c.id !== 'ota_sign_quota')
    .map((c) => {
      const r = resolveEventChoice(state, state.currentDecision, ev, c, false);
      const cashDelta = r.dayEffects.eventCashDelta;
      const postCash = state.cash + estOp + cashDelta;
      const bankruptPenalty = postCash < 1000 ? -2_000_000 + postCash * 10 : postCash < 15000 ? -60_000 : 0;
      const score =
        cashDelta +
        r.dayEffects.ratingDelta * ratingUrgency +
        r.dayEffects.facilityConditionDelta * 500 +
        bankruptPenalty;
      return { choice: c, score, postCash };
    })
    .sort((a, b) => b.score - a.score);

  if (ranked.length > 0 && ranked[0].postCash >= 1000) {
    return { choice: ranked[0].choice, usedAd: false };
  }
  const adOpt = choices.find((c) => c.requiresAd);
  if (adOpt) {
    return { choice: adOpt, usedAd: true };
  }
  if (ranked.length > 0) {
    return { choice: ranked[0].choice, usedAd: false };
  }
  return chooseEventAction(state, choices);
}

function advanceThroughEndlessDay(
  inputState: GameState,
  opts: {
    allowStarBuy?: boolean;
    allowAnnexBuy?: boolean;
    allowScaleUpgrades?: boolean;
    allowMaintenance?: boolean;
    allowBridgeLoan?: boolean;
    allowReviewReplies?: boolean;
    allowRevival?: boolean;
    reserveCash?: number;
  },
): GameState {
  let state = inputState;

  if (state.phase === 'quarter_audit') {
    state = gameReducer(state, { type: 'CONFIRM_QUARTER_AUDIT' });
  }
  if (state.phase === 'quarter_start') {
    const cardId = pickBestPolicyCardForSim(state.policyCardOptions, state.cash);
    state = gameReducer(state, { type: 'SELECT_QUARTER_POLICY_CARD', cardId });
  }
  if (state.pendingQuarterBriefing) {
    state = gameReducer(state, { type: 'DISMISS_QUARTER_BRIEFING' });
  }
  if (state.phase === 'gameover') return state;

  if (state.pendingBankruptcy && opts.allowRevival !== false && !state.revivalUsed) {
    state = gameReducer(state, { type: 'REVIVE_WITH_AD' });
  }
  if (state.pendingBankruptcy) {
    return gameReducer(state, { type: 'ACCEPT_BANKRUPTCY' });
  }

  state = gameReducer(state, { type: 'PROCEED_TO_DECISION' });
  if (
    !isOtaLocked(state) &&
    (state.otaGoldContractDaysLeft ?? 0) <= 0 &&
    (state.otaGoldContractCooldownDays ?? 0) <= 0 &&
    state.cash >= getOtaGoldContractSignFee(state) + 15000 &&
    (state.hasAnnexAcquired || (state.otaWeight ?? 70) < 75 || state.cash < 80000)
  ) {
    state = gameReducer(state, { type: 'SIGN_OTA_GOLD_CONTRACT' });
  }
  const decision = chooseSmartDecision(state);
  state = gameReducer(state, { type: 'UPDATE_DECISION', patch: decision });
  state = gameReducer(state, { type: 'CONFIRM_DECISION' });

  const picked = chooseRationalEndlessAction(state, state.currentEvent!.choices);
  state = gameReducer(state, {
    type: 'RESOLVE_EVENT_CHOICE',
    choiceId: picked.choice.id,
    usedAd: picked.usedAd,
  });

  state = gameReducer(state, { type: 'PROCEED_TO_AUDIT' });
  if (state.phase === 'gameover') return state;

  if (state.pendingBankruptcy && opts.allowRevival !== false && !state.revivalUsed) {
    state = gameReducer(state, { type: 'REVIVE_WITH_AD' });
  }
  if (state.pendingBankruptcy) {
    return gameReducer(state, { type: 'ACCEPT_BANKRUPTCY' });
  }

  if (opts.allowReviewReplies !== false && state.lastAudit && state.rating < 4.75) {
    const reviews = generateNightReviews(state, state.lastAudit);
    for (let r = 0; r < reviews.length; r++) {
      state = gameReducer(state, { type: 'REPLY_GUEST_REVIEW', reviewIndex: r });
    }
  }

  if (opts.allowBridgeLoan && state.cash < 10000 && !state.bridgeLoan) {
    state = gameReducer(state, { type: 'TAKE_BRIDGE_LOAN' });
  }
  if (opts.allowMaintenance && state.facilityCondition < 76) {
    state = gameReducer(state, { type: 'RUN_FACILITY_MAINTENANCE' });
  }

  const reserve = opts.reserveCash ?? 15000;
  const starCost = getStarRepositioningEffectiveCost(state);
  if (
    opts.allowStarBuy &&
    !state.hasStarRepositioning &&
    state.cash >= starCost + reserve
  ) {
    state = gameReducer(state, { type: 'BUY_STAR_REPOSITIONING' });
  }
  if (
    opts.allowAnnexBuy &&
    !state.hasAnnexAcquired &&
    (!opts.allowStarBuy || state.hasStarRepositioning || starCost > 500000 || state.day >= 50) &&
    state.cash >= ENDLESS_V2_BALANCE.annexDownPayment + (opts.allowStarBuy ? reserve : 0)
  ) {
    state = gameReducer(state, { type: 'ACQUIRE_ANNEX_BUILDING' });
  }
  if (
    opts.allowScaleUpgrades &&
    (!opts.allowStarBuy || state.hasStarRepositioning) &&
    (!opts.allowAnnexBuy || state.hasAnnexAcquired)
  ) {
    state = runSmartInvestments(state);
  }

  return gameReducer(state, { type: 'ADVANCE_NEXT_DAY' });
}

function playDays1To30Baseline(
  seed: number,
  scenarioId: ScenarioId = 'cbd_flagship',
  personaId: PersonaId = 'ota_bd',
): GameState {
  let state = createInitialGameState(seed, { scenarioId, personaId, difficulty: 'standard' });
  for (let d = 1; d <= MAX_DAYS; d++) {
    state = gameReducer(state, { type: 'PROCEED_TO_DECISION' });
    const decision = chooseSmartDecision(state);
    state = gameReducer(state, { type: 'UPDATE_DECISION', patch: decision });
    state = gameReducer(state, { type: 'CONFIRM_DECISION' });
    const picked = chooseEventAction(state, state.currentEvent!.choices);
    state = gameReducer(state, {
      type: 'RESOLVE_EVENT_CHOICE',
      choiceId: picked.choice.id,
      usedAd: picked.usedAd,
    });
    state = gameReducer(state, { type: 'PROCEED_TO_AUDIT' });
    if (state.pendingBankruptcy) state = gameReducer(state, { type: 'REVIVE_WITH_AD' });
    const reviews = state.lastAudit ? generateNightReviews(state, state.lastAudit) : [];
    for (let r = 0; r < reviews.length; r++) {
      state = gameReducer(state, { type: 'REPLY_GUEST_REVIEW', reviewIndex: r });
    }
    state = runSmartInvestments(state);
    state = gameReducer(state, { type: 'ADVANCE_NEXT_DAY' });
  }
  assert(state.phase === 'victory', `Baseline Q1 failed on seed ${seed}`);
  return state;
}

function verifyV2AcceptanceTests() {
  console.log('\n=== V2 Mandatory Acceptance Suite (Day 1–90 Rebalance) ===');

  // ---------- Acceptance Test 1: Q1 -> Q2 ¥1M Soft Reset ----------
  let t1 = createInitialGameState(91001, { scenarioId: 'old_town', personaId: 'ota_bd' });
  t1 = {
    ...t1,
    phase: 'victory',
    day: 30,
    cash: 1_000_000,
    quarterlyNetProfit: 950_000,
    ownerValuation: 0,
  };
  t1 = gameReducer(t1, { type: 'ENTER_ENDLESS_MODE' });
  assert(t1.phase === 'quarter_audit' && t1.pendingQuarterAudit !== null, 'Test 1 must enter quarter_audit');
  const audit1 = t1.pendingQuarterAudit!;
  t1 = gameReducer(t1, { type: 'CONFIRM_QUARTER_AUDIT' });
  assert(
    t1.cash >= 250_000 && t1.cash <= 400_000,
    `Test 1 retained Q2 cash expected [¥250,000, ¥400,000] (¥200k cushion -> ¥368,750), got ¥${t1.cash.toLocaleString()}`,
  );
  assert(
    t1.ownerValuation === audit1.distributionToOwner && t1.ownerValuation > 0,
    `Test 1 ownerValuation mismatch: ${t1.ownerValuation} vs ${audit1.distributionToOwner}`,
  );
  assert(!Number.isNaN(t1.cash) && !Number.isNaN(t1.ownerValuation), 'Test 1 NaN guard');
  console.log(
    `  [PASS] Acceptance 1 (¥1M Soft Reset): Tax=-¥${audit1.corporateTax.toLocaleString()}, Dividend=+¥${audit1.distributionToOwner.toLocaleString()} -> OwnerVal=¥${t1.ownerValuation.toLocaleString()}, Retained Q2 Cash=¥${t1.cash.toLocaleString()}`,
  );

  // ---------- Acceptance Test 2: Annex High-Leverage Cashflow Stress (20 seeds covering all 6 installments) ----------
  const runAnnexStressCohort = (
    scenarioId: ScenarioId,
    baseSeed: number,
    preHasStar = false,
  ) => {
    const seeds = 20;
    let survived = 0;
    let dippedBelow80k = 0;
    let minClosingCash = Infinity;
    const deathReasons: string[] = [];

    for (let i = 0; i < seeds; i++) {
      const seed = baseSeed + i * 137;
      let s = playDays1To30Baseline(seed, scenarioId, 'ota_bd');
      s = gameReducer(s, { type: 'ENTER_ENDLESS_MODE' });
      s = gameReducer(s, { type: 'CONFIRM_QUARTER_AUDIT' });
      const card = pickBestPolicyCardForSim(s.policyCardOptions, s.cash);
      s = gameReducer(s, { type: 'SELECT_QUARTER_POLICY_CARD', cardId: card });
      if (preHasStar) {
        s = { ...s, hasStarRepositioning: true, facilityCondition: 100 };
      }
      s = { ...s, cash: ENDLESS_V2_BALANCE.annexDownPayment + 5000, phase: 'audit' };
      s = gameReducer(s, { type: 'ACQUIRE_ANNEX_BUILDING' });
      s = gameReducer(s, { type: 'TAKE_BRIDGE_LOAN' });
      s = gameReducer(s, { type: 'ADVANCE_NEXT_DAY' });

      const stressDays =
        ENDLESS_V2_BALANCE.annexInstallmentCount * ENDLESS_V2_BALANCE.annexInstallmentIntervalDays;
      let runMinCash = s.cash;
      for (let step = 0; step < stressDays; step++) {
        if (s.phase === 'gameover') break;
        s = advanceThroughEndlessDay(s, {
          allowStarBuy: false,
          allowAnnexBuy: false,
          allowScaleUpgrades: false,
          allowMaintenance: true,
          allowBridgeLoan: true,
          allowRevival: false,
        });
        if (Number.isFinite(s.cash)) {
          runMinCash = Math.min(runMinCash, s.cash);
        }
        if (s.phase === 'gameover') break;
      }

      minClosingCash = Math.min(minClosingCash, runMinCash);
      if (runMinCash < 80_000) dippedBelow80k += 1;
      if (s.phase !== 'gameover') {
        survived += 1;
      } else {
        deathReasons.push(
          `s${i + 1}@D${s.day}(${s.boardFireReason ?? (s.cash < 0 ? 'bankrupt' : 'end')},min¥${runMinCash})`,
        );
      }
    }
    return { seeds, survived, survivalRate: survived / seeds, dippedBelow80k, minClosingCash, deathReasons };
  };

  const t2OldTown = runAnnexStressCohort('old_town', 62001, true);
  console.log(
    `  [DATA] Acceptance 2 (old_town post-Star Annex 72d Leverage x20): Survived=${t2OldTown.survived}/${t2OldTown.seeds} (${(t2OldTown.survivalRate * 100).toFixed(1)}%, target 50%-85%), Below¥80k=${t2OldTown.dippedBelow80k}/${t2OldTown.seeds} (minCash=¥${t2OldTown.minClosingCash.toLocaleString()})`,
  );
  if (t2OldTown.deathReasons.length > 0) {
    console.log(`         old_town Casualties: ${t2OldTown.deathReasons.join(', ')}`);
  }

  const t2Cbd = runAnnexStressCohort('cbd_flagship', 62001, false);
  console.log(
    `  [INFO] Acceptance 2 Supplemental (cbd_flagship direct Annex 72d x20): Survived=${t2Cbd.survived}/${t2Cbd.seeds} (${(t2Cbd.survivalRate * 100).toFixed(1)}%), Below¥80k=${t2Cbd.dippedBelow80k}/${t2Cbd.seeds} (minCash=¥${t2Cbd.minClosingCash.toLocaleString()})`,
  );

  // ---------- Acceptance Test 3: Expert GOP Margin vs Redline (Day 31–90: 10 seeds old_town + 10 seeds cbd_flagship = 80 checks) ----------
  const runGopCohort = (scenarioId: ScenarioId, baseSeed: number) => {
    const seeds = 10;
    const samples: number[] = [];
    let survived = 0;
    const deathReasons: string[] = [];

    for (let i = 0; i < seeds; i++) {
      const seed = baseSeed + i * 211;
      let s = playDays1To30Baseline(seed, scenarioId, 'ota_bd');
      s = gameReducer(s, { type: 'ENTER_ENDLESS_MODE' });

      for (let d = 31; d <= 90; d++) {
        s = advanceThroughEndlessDay(s, {
          allowStarBuy: true,
          allowAnnexBuy: false,
          allowScaleUpgrades: true,
          allowMaintenance: true,
          allowBridgeLoan: true,
          reserveCash: 25000,
        });
        if (s.phase === 'gameover') break;
        const cyc = ((d - 1) % 30) + 1;
        if ((cyc === 15 || cyc === 30) && s.lastGopMargin !== null) {
          samples.push(s.lastGopMargin);
        }
      }
      if (s.phase !== 'gameover') {
        survived += 1;
      } else {
        deathReasons.push(
          `s${i + 1}@D${s.day}(${s.boardFireReason ?? 'bankrupt'},cash=¥${s.cash},rep=${s.rating.toFixed(2)})`,
        );
      }
    }
    const avg = samples.length > 0 ? samples.reduce((a, b) => a + b, 0) / samples.length : 0;
    return { seeds, survived, samples, avg, deathReasons };
  };

  const t3OldTown = runGopCohort('old_town', 73001);
  const t3Cbd = runGopCohort('cbd_flagship', 73001);
  const allGopSamples = [...t3OldTown.samples, ...t3Cbd.samples];
  const avgGopMargin =
    allGopSamples.length > 0
      ? allGopSamples.reduce((a, b) => a + b, 0) / allGopSamples.length
      : 0;
  const gopMarginGap = avgGopMargin - ENDLESS_V2_BALANCE.gopMinMargin;
  console.log(
    `  [DATA] Acceptance 3 (Expert 15d GOP D31-D90 x20 = ${allGopSamples.length} checks): old_town=${(t3OldTown.avg * 100).toFixed(2)}% (${t3OldTown.survived}/10), cbd_flagship=${(t3Cbd.avg * 100).toFixed(2)}% (${t3Cbd.survived}/10), Combined AvgGOP=${(avgGopMargin * 100).toFixed(2)}% vs Min=${(ENDLESS_V2_BALANCE.gopMinMargin * 100).toFixed(1)}% (gap +${(gopMarginGap * 100).toFixed(2)}pp, need >= +5.0pp)`,
  );
  if (t3OldTown.deathReasons.length > 0 || t3Cbd.deathReasons.length > 0) {
    console.log(
      `         T3 Casualties: ${[...t3OldTown.deathReasons, ...t3Cbd.deathReasons].join(', ')}`,
    );
  }

  // ---------- Acceptance Test 4: Idle Hoarder vs Active Investor (Day 1–90) ----------
  const TEST4_SEED = 84001;
  let idleState = playDays1To30Baseline(TEST4_SEED, 'cbd_flagship', 'ota_bd');
  let activeState = { ...idleState };

  idleState = gameReducer(idleState, { type: 'ENTER_ENDLESS_MODE' });
  activeState = gameReducer(activeState, { type: 'ENTER_ENDLESS_MODE' });

  let idleMaxDecay = 0;
  let idleSwept = false;
  let idleBoardAlertOrFire = false;
  let activeFailInfo = '';

  for (let d = 31; d <= 90; d++) {
    if (idleState.phase !== 'gameover') {
      idleState = advanceThroughEndlessDay(idleState, {
        allowStarBuy: false,
        allowAnnexBuy: false,
        allowScaleUpgrades: false,
        allowMaintenance: true,
        allowBridgeLoan: false,
      });
      idleMaxDecay = Math.max(idleMaxDecay, getStarRepositioningDemandDecay(idleState));
      if (
        idleState.morningAlerts.some(
          (a) => a.zh.includes('资金调拨') || a.zh.includes('GOP 警告') || a.zh.includes('摘牌'),
        )
      ) {
        idleSwept = idleSwept || idleState.morningAlerts.some((a) => a.zh.includes('资金调拨'));
        idleBoardAlertOrFire = true;
      }
      if (idleState.boardFireReason) idleBoardAlertOrFire = true;
    }

    if (activeState.phase !== 'gameover') {
      const prevCash = activeState.cash;
      activeState = advanceThroughEndlessDay(activeState, {
        allowStarBuy: true,
        allowAnnexBuy: true,
        allowScaleUpgrades: true,
        allowMaintenance: true,
        allowBridgeLoan: true,
        reserveCash: 25000,
      });
      if (activeState.phase === 'gameover' && !activeFailInfo) {
        activeFailInfo = `died@D${activeState.day} prevCash=${prevCash} endCash=${activeState.cash} fire=${activeState.boardFireReason} rep=${activeState.rating} cond=${activeState.facilityCondition}`;
      }
    }
  }

  if (idleState.phase === 'quarter_audit') {
    idleState = gameReducer(idleState, { type: 'CONFIRM_QUARTER_AUDIT' });
  }
  if (activeState.phase === 'quarter_audit') {
    activeState = gameReducer(activeState, { type: 'CONFIRM_QUARTER_AUDIT' });
  }

  console.log(
    `  [DATA] Acceptance 4 (Idle vs Active D31-D90): Idle[D${idleState.day}, fired=${idleState.boardFireReason ?? 'none'}, maxStarDecay=${Math.round(idleMaxDecay * 100)}%, swept=${idleSwept}, OwnerVal=¥${idleState.ownerValuation.toLocaleString()}] vs Active[D${activeState.day}, star=${activeState.hasStarRepositioning}, annex=${activeState.hasAnnexAcquired}, fired=${activeState.boardFireReason ?? 'none'}, OwnerVal=¥${activeState.ownerValuation.toLocaleString()}] ${activeFailInfo}`,
  );

  // Enforce Hard Assertions on Tests 2, 3, 4
  assert(
    t2OldTown.survivalRate >= 0.5 && t2OldTown.survivalRate <= 0.85,
    `Acceptance 2 failed: old_town survival ${(t2OldTown.survivalRate * 100).toFixed(1)}% outside [50%, 85%]`,
  );
  assert(
    t2OldTown.dippedBelow80k >= 1,
    `Acceptance 2 failed: old_town never dipped below ¥80,000 closing cash (min=¥${t2OldTown.minClosingCash})`,
  );
  assert(
    t2Cbd.survivalRate >= 0.5 && t2Cbd.survivalRate <= 0.85,
    `Acceptance 2 failed: cbd_flagship survival ${(t2Cbd.survivalRate * 100).toFixed(1)}% outside [50%, 85%]`,
  );
  assert(
    t2Cbd.dippedBelow80k >= 1,
    `Acceptance 2 failed: cbd_flagship never dipped below ¥80,000 closing cash (min=¥${t2Cbd.minClosingCash})`,
  );
  assert(
    gopMarginGap >= 0.05,
    `Acceptance 3 failed: Avg 15d GOP ${(avgGopMargin * 100).toFixed(2)}% not >= min ${(ENDLESS_V2_BALANCE.gopMinMargin * 100).toFixed(1)}% + 5pp`,
  );
  assert(
    idleBoardAlertOrFire || idleMaxDecay > 0 || idleSwept,
    'Acceptance 4 failed: Idle strategy never triggered decay/sweep/board penalty',
  );
  assert(
    idleState.ownerValuation < activeState.ownerValuation,
    `Acceptance 4 failed: Idle ownerValuation (${idleState.ownerValuation}) not below Active (${activeState.ownerValuation})`,
  );
  console.log('✓ ALL 4 Mandatory V2 Acceptance Tests PASSED!');
  return avgGopMargin;
}

function runCombo(
  scenarioId: ScenarioId,
  personaId: PersonaId,
  difficulty: Difficulty,
  seed: number,
) {
  let state = createInitialGameState(seed, { scenarioId, personaId, difficulty });

  for (let d = 1; d <= 45; d++) {
    if (state.phase === 'quarter_audit') {
      state = gameReducer(state, { type: 'CONFIRM_QUARTER_AUDIT' });
    }
    if (state.phase === 'quarter_start') {
      const pick = pickBestPolicyCardForSim(state.policyCardOptions, state.cash);
      state = gameReducer(state, { type: 'SELECT_QUARTER_POLICY_CARD', cardId: pick });
    }
    if (state.pendingQuarterBriefing) {
      state = gameReducer(state, { type: 'DISMISS_QUARTER_BRIEFING' });
    }
    if (state.pendingBankruptcy) {
      if (!state.revivalUsed) state = gameReducer(state, { type: 'REVIVE_WITH_AD' });
      if (state.pendingBankruptcy) {
        state = gameReducer(state, { type: 'ACCEPT_BANKRUPTCY' });
        break;
      }
    }

    state = gameReducer(state, { type: 'PROCEED_TO_DECISION' });
    const decision = chooseSmartDecision(state);
    state = gameReducer(state, { type: 'UPDATE_DECISION', patch: decision });

    if (d <= 30 && personaId === 'tycoon') {
      assert(state.currentDecision.otaQuota === 0, `Tycoon quota leaked on Day ${d}`);
    }

    state = gameReducer(state, { type: 'CONFIRM_DECISION' });
    const picked = chooseEventAction(state, state.currentEvent!.choices);
    state = gameReducer(state, {
      type: 'RESOLVE_EVENT_CHOICE',
      choiceId: picked.choice.id,
      usedAd: picked.usedAd,
    });
    assert(state.phase === 'event_result', 'Phase must be event_result');

    if (d <= 30 && personaId === 'tycoon') {
      assert(state.lastAudit!.otaSold === 0, `Tycoon sold OTA on Day ${d} in ${scenarioId}`);
    }
    assert(
      Number.isFinite(state.lastAudit!.operatingProfit) &&
        Number.isFinite(state.lastAudit!.revPAR) &&
        Number.isFinite(state.cash),
      `NaN detected in ${scenarioId}/${personaId} on Day ${d}`,
    );

    state = gameReducer(state, { type: 'PROCEED_TO_AUDIT' });
    if (state.phase === 'gameover') break;
    if (state.pendingBankruptcy) {
      if (!state.revivalUsed) {
        state = gameReducer(state, { type: 'REVIVE_WITH_AD' });
      }
      if (state.pendingBankruptcy) {
        state = gameReducer(state, { type: 'ACCEPT_BANKRUPTCY' });
        break;
      }
    }

    state = runSmartInvestments(state);

    if (d === 30) {
      state = gameReducer(state, { type: 'ADVANCE_NEXT_DAY' });
      if (state.phase === 'victory') {
        state = gameReducer(state, { type: 'ENTER_ENDLESS_MODE' });
        assert(state.phase === 'quarter_audit', 'Day 31 transition must enter quarter_audit');
        state = gameReducer(state, { type: 'CONFIRM_QUARTER_AUDIT' });
        assert(
          state.day === 31 && state.quarter === 2 && state.phase === 'quarter_start',
          'Day 31 Endless V1+V2 transition failed',
        );
      }
    } else {
      state = gameReducer(state, { type: 'ADVANCE_NEXT_DAY' });
    }

    if (state.phase === 'gameover') break;
  }

  return buildFinalReport(state);
}

function verifyPhase1AcceptanceSuite() {
  console.log('\n=== Phase 1 Mandatory Acceptance Suite (Modules 1–4) ===');

  // 1. 5 days at 0% OTA (incl. weekend) -> otaWeight < 35 & 0.20x exposure
  let s1 = createInitialGameState(9601, { scenarioId: 'old_town', personaId: 'auditor' });
  const forcedSchedule = s1.schedule.map((d, idx) =>
    idx === 2
      ? { ...d, isWeekend: true, conditionId: 'weekend' as const }
      : { ...d, isWeekend: false, conditionId: 'weekday_normal' as const },
  );
  s1 = { ...s1, schedule: forcedSchedule, cash: 500000 };
  for (let d = 1; d <= 5; d++) {
    s1 = gameReducer(s1, { type: 'PROCEED_TO_DECISION' });
    s1 = gameReducer(s1, { type: 'UPDATE_DECISION', patch: { otaQuota: 0, adr: 300, acceptGroup: false } });
    s1 = gameReducer(s1, { type: 'CONFIRM_DECISION' });
    const ch = s1.currentEvent!.choices.find((c) => !c.requiresAd) ?? s1.currentEvent!.choices[0];
    s1 = gameReducer(s1, { type: 'RESOLVE_EVENT_CHOICE', choiceId: ch.id, usedAd: false });
    s1 = gameReducer(s1, { type: 'PROCEED_TO_AUDIT' });
    if (d < 5) s1 = gameReducer(s1, { type: 'ADVANCE_NEXT_DAY' });
  }
  const exp1 = getEffectiveOtaExposure(s1);
  assert(
    s1.otaWeight < 35 && exp1.exposureMult === 0.2,
    `Phase 1 Check 1 failed: expected otaWeight < 35 & 0.20x, got weight=${s1.otaWeight}, mult=${exp1.exposureMult}`,
  );
  console.log(
    `  [PASS] Phase 1 Check 1 (5d 0% OTA incl. Weekend): otaWeight=70 -> ${s1.otaWeight} (${exp1.tier.label.zh}, exposure=${exp1.exposureMult.toFixed(2)}x)`,
  );

  // 2. Member Promo Cooldown (7d), Quarter Limit (3x), and 100-night Points Free-Room Redemption
  let s2 = createInitialGameState(9602, { scenarioId: 'old_town', personaId: 'auditor' });
  s2 = {
    ...s2,
    phase: 'audit',
    cash: 300000,
    memberPool: 40,
    memberRoomNightsAcc: 96,
    memberAppState: { tier: 'v1_lite', devInProgress: null, pendingInitialMembers: 0 },
  };
  s2 = gameReducer(s2, { type: 'RUN_MARKETING_ACTION', actionId: 'member_coupon' });
  assert(s2.memberPromoCooldown === MEMBER_SYSTEM_CONFIG.promoCooldownDays, 'Check 2 cooldown must set 7d');
  assert(
    canRunMemberPromo({ ...s2, marketingUsedToday: null }, 600).reason === 'cooldown',
    'Check 2 cooldown must strictly block immediate promo',
  );
  for (let i = 0; i < 6; i++) {
    s2 = gameReducer(s2, { type: 'ADVANCE_NEXT_DAY' });
    s2 = gameReducer(s2, { type: 'PROCEED_TO_DECISION' });
    s2 = gameReducer(s2, { type: 'CONFIRM_DECISION' });
    s2 = gameReducer(s2, { type: 'RESOLVE_EVENT_CHOICE', choiceId: s2.currentEvent!.choices[0].id, usedAd: false });
    s2 = gameReducer(s2, { type: 'PROCEED_TO_AUDIT' });
  }
  assert(
    canRunMemberPromo({ ...s2, marketingUsedToday: null }, 600).reason === 'cooldown',
    'Check 2 cooldown must still block after 6 days',
  );
  s2 = gameReducer(s2, { type: 'ADVANCE_NEXT_DAY' });
  s2 = gameReducer(s2, { type: 'PROCEED_TO_DECISION' });
  s2 = gameReducer(s2, { type: 'CONFIRM_DECISION' });
  s2 = gameReducer(s2, { type: 'RESOLVE_EVENT_CHOICE', choiceId: s2.currentEvent!.choices[0].id, usedAd: false });
  s2 = gameReducer(s2, { type: 'PROCEED_TO_AUDIT' });
  assert(
    canRunMemberPromo(s2, 600).allowed === true,
    'Check 2 promo should unlock cleanly on Day 8 (7d cooldown elapsed)',
  );
  assert(
    canRunMemberPromo({ ...s2, memberPromoCountQuarter: 3, memberPromoCooldown: 0 }, 600).reason === 'quarter_limit',
    'Check 2 quarter cap (3/quarter) must strictly block 4th promo',
  );
  const pointsSettle = simulateDaySettlement(
    { ...s2, memberPool: 80, memberRoomNightsAcc: 97, facilityCondition: 90 },
    { adr: 300, otaQuota: 10, acceptGroup: false },
  );
  assert(
    pointsSettle.audit.pointsFreeRooms >= 1 &&
      pointsSettle.audit.pointsRedemptionLostRevenue > 0 &&
      pointsSettle.audit.memberRevenue ===
        (pointsSettle.audit.memberSold - pointsSettle.audit.pointsFreeRooms) *
          Math.round(300 * MEMBER_SYSTEM_CONFIG.memberPriceDiscountRate),
    'Check 2 failed: 100-night Points Redemption did not settle free rooms at ¥0',
  );
  console.log(
    `  [PASS] Phase 1 Check 2 (Member Cooldown/Cap & Points Redemption): 7d CD & 3/Qtr enforced; PointsRedeemed=${pointsSettle.audit.pointsFreeRooms}R (¥0 rev, -¥${pointsSettle.audit.pointsRedemptionLostRevenue} value, Perk=¥${pointsSettle.audit.memberPerkCost})`,
  );

  // 3. Batch 10 sleep_core: -¥42,000, -10 available rooms next day, +10/30*95 fair price on reopen
  let s3 = createInitialGameState(9603, { scenarioId: 'old_town', personaId: 'auditor' });
  s3 = { ...s3, phase: 'audit', day: 5, cash: 500000 };
  const totalRooms3 = getTotalRooms(s3);
  const baseFair3 = getEffectiveBaseFairPrice(s3);
  s3 = gameReducer(s3, { type: 'START_ROOM_UPGRADE_BATCH', upgradeId: 'sleep_core', batch: 10 });
  assert(
    s3.cash === 500000 - 10 * ROOM_UPGRADES.sleep_core.costPerRoom,
    `Check 3 expected -¥42,000 deduction, got cash=${s3.cash}`,
  );
  s3 = gameReducer(s3, { type: 'ADVANCE_NEXT_DAY' });
  const closedDay6 = getRenovationClosedRooms(s3.renovationDowntimeQueue, s3.day, totalRooms3);
  assert(closedDay6 === 10, `Check 3 expected 10 rooms closed on Day 6, got ${closedDay6}`);
  s3 = gameReducer(s3, { type: 'PROCEED_TO_DECISION' });
  s3 = gameReducer(s3, { type: 'CONFIRM_DECISION' });
  s3 = gameReducer(s3, { type: 'RESOLVE_EVENT_CHOICE', choiceId: s3.currentEvent!.choices[0].id, usedAd: false });
  s3 = gameReducer(s3, { type: 'PROCEED_TO_AUDIT' });
  s3 = gameReducer(s3, { type: 'ADVANCE_NEXT_DAY' });
  const fairAfter3 = getEffectiveBaseFairPrice(s3);
  const expectedFair3 = Math.round(baseFair3 + (ROOM_UPGRADES.sleep_core.fairPriceBonusPerRoom * 10) / totalRooms3);
  assert(
    s3.upgradedRoomCounts.sleep_core === 10 &&
      getRenovationClosedRooms(s3.renovationDowntimeQueue, s3.day, totalRooms3) === 0 &&
      fairAfter3 === expectedFair3,
    `Check 3 reopen fair rate mismatch: ${fairAfter3} vs ${expectedFair3}`,
  );
  console.log(
    `  [PASS] Phase 1 Check 3 (10R Core Sleep Upgrade): Paid ¥42,000, D6 Closed=${closedDay6}R, D7 Reopened=${s3.upgradedRoomCounts.sleep_core}/${totalRooms3}R, FairRate ¥${baseFair3} -> ¥${fairAfter3}`,
  );

  // 4. Wellness Amenities: SPA counter-cyclical rain 25%->50%, Outdoor Pool rain OpEx & Public Pass trade-off
  let s4 = createInitialGameState(9604, { scenarioId: 'old_town', personaId: 'ota_bd' });
  s4 = { ...s4, phase: 'audit', cash: 2_000_000 };
  s4 = gameReducer(s4, { type: 'BUILD_AMENITY', amenityId: 'spa' });
  s4 = gameReducer(s4, { type: 'BUILD_AMENITY', amenityId: 'pool_outdoor' });
  const sunnyDay = { ...s4.schedule[0], weather: 'sunny' as const, isWeekend: false, conditionId: 'weekday_normal' as const };
  const stormDay = { ...s4.schedule[0], weather: 'extreme' as const, conditionId: 'weekday_rain' as const };
  const fxSun = getAmenityDailyEffects(s4, sunnyDay, 25);
  const fxStorm = getAmenityDailyEffects(s4, stormDay, 25);
  assert(
    fxStorm.spaRevenue > fxSun.spaRevenue &&
      fxStorm.isSpaCounterCyclical &&
      fxStorm.dailyOpex === AMENITY_CONFIG.spa.dailyOpex + AMENITY_CONFIG.poolOutdoor.dailyOpex,
    'Check 4 failed: Storm SPA revenue / Outdoor Pool OpEx invariant violated',
  );
  s4 = gameReducer(s4, { type: 'TOGGLE_AMENITY_PUBLIC_PASS', target: 'pool_public_pass' });
  const fxPass = getAmenityDailyEffects(s4, stormDay, 25);
  assert(
    fxPass.publicPassRevenue === AMENITY_CONFIG.poolOutdoor.publicPassRevenue &&
      fxPass.publicPassRatingDelta === AMENITY_CONFIG.poolOutdoor.publicPassRatingDelta,
    'Check 4 failed: Pool Public Pass toggle trade-off mismatch',
  );
  console.log(
    `  [PASS] Phase 1 Check 4 (Wellness & Public Pass): SPA Sunny=¥${fxSun.spaRevenue} (${Math.round(AMENITY_CONFIG.spa.normalConversion * 100)}%) -> Storm=¥${fxStorm.spaRevenue} (${Math.round(AMENITY_CONFIG.spa.counterCyclicalConversion * 100)}%); Pool OpEx=¥${AMENITY_CONFIG.poolOutdoor.dailyOpex}/d; Public Pass=+¥${fxPass.publicPassRevenue}/d & ${fxPass.publicPassRatingDelta}★/d`,
  );
}

function verifyPhase2AcceptanceSuite() {
  console.log('\n=== Phase 2 Integration & Rebalance Acceptance Suite (8 Checks) ===');

  // Check 1: P0 Rebalance checks
  const memberUnit350 = Math.round(350 * MEMBER_SYSTEM_CONFIG.memberPriceDiscountRate);
  const memberEffectiveCostRate =
    (350 - memberUnit350 + MEMBER_SYSTEM_CONFIG.memberPerkCostPerRoom) / 350;
  assert(
    memberEffectiveCostRate < 0.18,
    `Check 1 failed: Member cost rate ${(memberEffectiveCostRate * 100).toFixed(2)}% >= 18% OTA`,
  );

  let goldState = createInitialGameState(9801, { scenarioId: 'old_town', personaId: 'ota_bd' });
  goldState = { ...goldState, cash: 60000, phase: 'decision', inflationMultiplier: 1.12 };
  const signFee = getOtaGoldContractSignFee(goldState);
  assert(signFee === Math.round(6000 * 1.12), `Check 1 signFee mismatch: ${signFee}`);
  goldState = gameReducer(goldState, { type: 'SIGN_OTA_GOLD_CONTRACT' });
  assert(goldState.cash === 60000 - signFee, 'Check 1 Gold Contract cash deduction failed');
  goldState = { ...goldState, otaGoldContractDaysLeft: 1, phase: 'audit' };
  goldState = gameReducer(goldState, { type: 'ADVANCE_NEXT_DAY' });
  assert(
    goldState.otaGoldContractCooldownDays === OTA_WEIGHT_CONFIG.goldContractCooldownDays,
    'Check 1 Gold Contract 15d cooldown failed',
  );
  const blockedGold = gameReducer({ ...goldState, phase: 'decision' }, { type: 'SIGN_OTA_GOLD_CONTRACT' });
  assert(blockedGold.otaGoldContractDaysLeft === 0, 'Check 1 Cooldown must block immediate Gold Contract');

  const annexTotalRepay =
    ENDLESS_V2_BALANCE.annexInstallmentCount * ENDLESS_V2_BALANCE.annexInstallmentAmount;
  assert(
    annexTotalRepay === 468000 && annexTotalRepay > ENDLESS_V2_BALANCE.annexMortgagePrincipal,
    'Check 1 Annex mortgage must carry positive interest (468k > 420k)',
  );

  const q2RoomOnly = simulateDaySettlement(
    {
      ...createInitialGameState(9802, { scenarioId: 'old_town', personaId: 'ota_bd' }),
      isEndless: true,
      day: 35,
      quarter: 2,
      amenities: { hasGym: false, hasSpa: true, poolTier: 'none', gymPublicPass: false, poolPublicPass: false },
    },
    { adr: 320, otaQuota: 30, acceptGroup: false },
  );
  assert(
    q2RoomOnly.audit.amenityRevenue > 0 &&
      q2RoomOnly.audit.turnoverRent ===
        Math.round(q2RoomOnly.audit.revenue * ENDLESS_V2_BALANCE.turnoverRentRate),
    'Check 1 turnoverRent must tax room revenue only',
  );

  // Positive 30-room benchmark ROI on rebalanced amenities
  const fullGymNet = AMENITY_CONFIG.gym.fairPriceBonus * 30 - AMENITY_CONFIG.gym.dailyOpex;
  const fullSpaNet =
    Math.round(30 * AMENITY_CONFIG.spa.normalConversion * AMENITY_CONFIG.spa.spendPerGuest) -
    AMENITY_CONFIG.spa.dailyOpex;
  const fullPoolNet =
    AMENITY_CONFIG.poolOutdoor.fairPriceBonus * 30 - AMENITY_CONFIG.poolOutdoor.dailyOpex;
  assert(fullGymNet > 0 && fullSpaNet > 0 && fullPoolNet > 0, 'Check 1 Amenity 30R benchmark must be positive');

  // Review tone differentiation (+0.01 good vs +0.03 bad/neutral)
  const revBase = createInitialGameState(9803, { scenarioId: 'old_town', personaId: 'auditor' });
  const goodAudit = simulateDaySettlement(
    { ...revBase, facilityCondition: 95, rating: 4.6 },
    { adr: 280, otaQuota: 15, acceptGroup: false, staffMode: 'premium' },
  ).audit;
  const badAudit = simulateDaySettlement(
    { ...revBase, facilityCondition: 55, rating: 3.6 },
    { adr: 430, otaQuota: 15, acceptGroup: false, staffMode: 'lean' },
  ).audit;
  let goodProbe: GameState | null = null;
  let goodIdx = -1;
  let badProbe: GameState | null = null;
  let badIdx = -1;
  for (let probeDay = 1; probeDay <= 15 && (goodIdx < 0 || badIdx < 0); probeDay++) {
    const seedVal = 700 + probeDay * 131;
    if (goodIdx < 0) {
      const gCand = { ...revBase, day: probeDay, rngState: seedVal, lastAudit: goodAudit, facilityCondition: 95, rating: 4.0, phase: 'audit' as const };
      const gList = generateNightReviews(gCand, goodAudit);
      const gi = gList.findIndex((r) => r.tone === 'good');
      if (gi >= 0) {
        goodIdx = gi;
        goodProbe = gCand;
      }
    }
    if (badIdx < 0) {
      const bCand = { ...revBase, day: probeDay, rngState: seedVal, lastAudit: badAudit, facilityCondition: 55, rating: 4.0, phase: 'audit' as const };
      const bList = generateNightReviews(bCand, badAudit);
      const bi = bList.findIndex((r) => r.tone !== 'good');
      if (bi >= 0) {
        badIdx = bi;
        badProbe = bCand;
      }
    }
  }
  assert(goodProbe !== null && badProbe !== null, 'Check 1 could not locate both good and neutral/bad reviews');
  const afterGood = gameReducer(goodProbe!, { type: 'REPLY_GUEST_REVIEW', reviewIndex: goodIdx });
  const afterBad = gameReducer(badProbe!, { type: 'REPLY_GUEST_REVIEW', reviewIndex: badIdx });
  assert(
    Math.abs(afterGood.rating - 4.01) < 0.001 && Math.abs(afterBad.rating - 4.03) < 0.001,
    `Check 1 review reply gain mismatch: good=${afterGood.rating - 4.0}, bad=${afterBad.rating - 4.0}`,
  );

  // Scenario scaling (old_town 30R -> 1.0x vs viral_boutique 20R -> 0.67x)
  const otScaleCost = getScaledStarRepositioningBaseCost({ scenarioId: 'old_town', baseTotalRooms: 30 });
  const vbScaleCost = getScaledStarRepositioningBaseCost({ scenarioId: 'viral_boutique', baseTotalRooms: 20 });
  const vbMinFine = getScaledCrisisPenaltyMin({ scenarioId: 'viral_boutique', baseTotalRooms: 20 });
  assert(
    otScaleCost === 450000 && vbScaleCost === 300000 && vbMinFine === 33300,
    `Check 1 scenarioScale mismatch: ot=${otScaleCost}, vb=${vbScaleCost}, vbFine=${vbMinFine}`,
  );
  console.log(
    `  [PASS] Phase 2 Check 1 (P0 Rebalance): MemberCost=${(memberEffectiveCostRate * 100).toFixed(1)}% (<18%), GoldFee=¥${signFee}/65%/15dCD, Annex=¥${annexTotalRepay.toLocaleString()} (>420k), Reply=+0.01★/+0.03★, Scale(20R)=¥${vbScaleCost.toLocaleString()}/¥${vbMinFine.toLocaleString()}`,
  );

  // Check 2: Lossless Legacy Save Migration (v5 -> v6)
  const v5Raw = {
    ...createInitialGameState(9804, { scenarioId: 'old_town', personaId: 'auditor' }),
    day: 12,
    branchCount: 2,
    restaurantLevel: 1,
    ownedUpgrades: ['direct_miniapp', 'mattress', 'soundproofing', 'smart_laundry'],
  } as Record<string, unknown>;
  delete v5Raw.branches;
  delete v5Raw.fnbState;
  delete v5Raw.memberAppState;
  const v6Migrated = sanitizeSavedRun(v5Raw)!;
  assert(
    v6Migrated.branches.length === 2 &&
      v6Migrated.branches[0].currentRooms === BRANCH_CONFIG.legacyMigratedRooms &&
      v6Migrated.branchCount === 0 &&
      v6Migrated.fnbState.built === true &&
      v6Migrated.memberAppState.tier === 'v1_lite' &&
      v6Migrated.upgradedRoomCounts.sleep_core === 30 &&
      v6Migrated.upgradedRoomCounts.heavy_hardfit === 30,
    'Check 2 failed: v5 -> v6 lossless save migration assertions failed',
  );
  console.log(
    `  [PASS] Phase 2 Check 2 (Lossless Migration): Migrated 2 mature ${BRANCH_CONFIG.legacyMigratedRooms}R branches, built F&B, V1 Member App & 30/30 sleep+hardfit upgrades cleanly`,
  );

  // Check 3: Member App R&D Pre-requisite Lifecycle
  let appRun = createInitialGameState(9805, { scenarioId: 'old_town', personaId: 'influencer' });
  const lockedSettle = simulateDaySettlement(appRun, { adr: 300, otaQuota: 10, acceptGroup: false });
  assert(
    lockedSettle.audit.memberSold === 0 &&
      canRunMemberPromo(appRun, 600).reason === 'app_locked',
    'Check 3 failed: tier=none must lock member quota & promos',
  );
  const infV1Cost = getMemberAppDevCost('v1_lite', 'none', 'influencer');
  assert(infV1Cost === 11000, `Check 3 influencer V1 cost expected ¥11,000, got ${infV1Cost}`);
  appRun = gameReducer({ ...appRun, phase: 'audit' }, { type: 'START_MEMBER_APP_DEV', targetTier: 'v1_lite' });
  for (let i = 0; i < MEMBER_APP_CONFIG.v1_lite.devDays; i++) {
    appRun = { ...appRun, phase: 'audit' };
    appRun = gameReducer(appRun, { type: 'ADVANCE_NEXT_DAY' });
  }
  assert(
    appRun.memberAppState.tier === 'v1_lite' &&
      appRun.memberPool === SCENARIOS.old_town.initialMemberPool + 50 &&
      getMemberAppDailyItOpex(appRun) === 180,
    'Check 3 V1 launch failed',
  );
  appRun = { ...appRun, cash: 500000, phase: 'audit' };
  const v2UpgradeCost = getMemberAppDevCost('v2_native', 'v1_lite', 'influencer');
  assert(v2UpgradeCost === 125000, `Check 3 V2 upgrade cost mismatch: ${v2UpgradeCost}`);
  appRun = gameReducer(appRun, { type: 'START_MEMBER_APP_DEV', targetTier: 'v2_native' });
  for (let i = 0; i < MEMBER_APP_CONFIG.v2_native.devDays; i++) {
    appRun = { ...appRun, phase: 'audit' };
    appRun = gameReducer(appRun, { type: 'ADVANCE_NEXT_DAY' });
  }
  assert(
    appRun.memberAppState.tier === 'v2_native' && getMemberAppDailyItOpex(appRun) === 550,
    'Check 3 V2 launch failed',
  );
  const matureBranch = createBranchFromTarget(BRANCH_TARGETS[0].id, 'full_cash', 10, [])!.branch;
  matureBranch.rampUpDaysLeft = 0;
  const brWithoutV2 = simulateBranchesDaily(
    { day: 11, isEndless: false, inflationMultiplier: 1, branches: [matureBranch], memberAppState: { tier: 'v1_lite', devInProgress: null, pendingInitialMembers: 0 } },
    appRun.schedule[10],
    1234,
  );
  const brWithV2 = simulateBranchesDaily(
    { day: 11, isEndless: false, inflationMultiplier: 1, branches: [matureBranch], memberAppState: appRun.memberAppState },
    appRun.schedule[10],
    1234,
  );
  assert(
    brWithV2.branchDailyNetPnL >= brWithoutV2.branchDailyNetPnL,
    'Check 3 V2 mature branch +8% traffic did not take effect',
  );
  // Tycoon D1–10 zero-OTA survival with D1 V1 start
  let tyc = createInitialGameState(9806, { scenarioId: 'old_town', personaId: 'tycoon' });
  tyc = gameReducer(tyc, { type: 'START_MEMBER_APP_DEV', targetTier: 'v1_lite' });
  for (let d = 1; d <= 10; d++) {
    tyc = gameReducer(tyc, { type: 'PROCEED_TO_DECISION' });
    tyc = gameReducer(tyc, { type: 'UPDATE_DECISION', patch: chooseSmartDecision(tyc) });
    tyc = gameReducer(tyc, { type: 'CONFIRM_DECISION' });
    const p = chooseEventAction(tyc, tyc.currentEvent!.choices);
    tyc = gameReducer(tyc, { type: 'RESOLVE_EVENT_CHOICE', choiceId: p.choice.id, usedAd: p.usedAd });
    tyc = gameReducer(tyc, { type: 'PROCEED_TO_AUDIT' });
    if (d < 10) tyc = gameReducer(tyc, { type: 'ADVANCE_NEXT_DAY' });
  }
  assert(tyc.cash > 0 && tyc.memberAppState.tier === 'v1_lite', 'Check 3 Tycoon D1-10 failed');
  console.log(
    `  [PASS] Phase 2 Check 3 (Member App Gate): none locked -> Influencer V1 ¥${infV1Cost} (2d, ¥180/d, 120 cap) -> V2 ¥${v2UpgradeCost} (5d, ¥550/d, ¥10 perk, +8% branch traffic); Tycoon D10 cash=¥${tyc.cash.toLocaleString()}`,
  );

  // Check 4: Branch +10R Escalation Expansion, Ramp-Up Bleed & Fire-Sale Disposal
  let br = createInitialGameState(9807, { scenarioId: 'old_town', personaId: 'auditor' });
  br = { ...br, cash: 1_500_000, phase: 'audit' };
  br = gameReducer(br, { type: 'OPEN_BRANCH', targetId: BRANCH_TARGETS[0].id, financingMode: 'joint_venture' });
  const jv0 = br.branches[0];
  const q1Exp = getBranchExpansionQuote(jv0);
  assert(q1Exp.playerCost === 76500, `Check 4 JV +10R cost expected ¥76,500, got ¥${q1Exp.playerCost}`);
  br = gameReducer(br, { type: 'START_BRANCH_EXPANSION', branchId: jv0.id });
  const buildDragDay = simulateBranchesDaily(br, br.schedule[br.day], 111);
  assert(buildDragDay.nextBranches[0].expansionInProgress?.daysLeft === BRANCH_CONFIG.expandBuildDays - 1, 'Check 4 build tick failed');
  for (let i = 0; i < BRANCH_CONFIG.expandBuildDays; i++) {
    br = gameReducer(br, { type: 'ADVANCE_NEXT_DAY' });
    br = gameReducer(br, { type: 'PROCEED_TO_DECISION' });
    br = gameReducer(br, { type: 'CONFIRM_DECISION' });
    const evPick = chooseEventAction(br, br.currentEvent!.choices);
    br = gameReducer(br, {
      type: 'RESOLVE_EVENT_CHOICE',
      choiceId: evPick.choice.id,
      usedAd: evPick.usedAd,
    });
    br = gameReducer(br, { type: 'PROCEED_TO_AUDIT' });
  }
  const jvExpanded = br.branches[0];
  const q2Exp = getBranchExpansionQuote(jvExpanded);
  assert(
    jvExpanded.currentRooms === 40 && jvExpanded.baseDailyFC > jv0.baseDailyFC && q2Exp.playerCost === 91800,
    `Check 4 post-expansion checks failed: rooms=${jvExpanded.currentRooms}, q2=${q2Exp.playerCost}`,
  );
  // Bank loan branch bleed -> 10d consecutive loss disposal -> fire_sale salvage offsetting loan queue
  let bleedRun = createInitialGameState(9808, { scenarioId: 'old_town', personaId: 'auditor' });
  bleedRun = { ...bleedRun, cash: 1_000_000, phase: 'audit' };
  bleedRun = gameReducer(bleedRun, { type: 'OPEN_BRANCH', targetId: 'ancient_town', financingMode: 'bank_loan' });
  const bleedBrId = bleedRun.branches[0].id;
  for (let i = 0; i < 12; i++) {
    bleedRun = { ...bleedRun, phase: 'decision' };
    bleedRun = gameReducer(bleedRun, { type: 'CONFIRM_DECISION' });
    bleedRun = gameReducer(bleedRun, { type: 'RESOLVE_EVENT_CHOICE', choiceId: bleedRun.currentEvent!.choices[0].id, usedAd: false });
    bleedRun = gameReducer(bleedRun, { type: 'PROCEED_TO_AUDIT' });
    if (bleedRun.pendingBranchDisposalId === bleedBrId) break;
    bleedRun = gameReducer(bleedRun, { type: 'ADVANCE_NEXT_DAY' });
  }
  assert(bleedRun.pendingBranchDisposalId === bleedBrId, 'Check 4 bank-loan branch ramp-up bleed failed to trigger disposal modal');
  const brBeforeSale = bleedRun.branches[0];
  const cashBeforeSale = bleedRun.cash;
  const expectedNetSalvage = Math.round(brBeforeSale.totalInvestedCapEx * BRANCH_CONFIG.fireSaleSalvageRatio) - brBeforeSale.remainingLoanDebt;
  bleedRun = gameReducer(bleedRun, { type: 'RESOLVE_BRANCH_DISPOSAL', branchId: bleedBrId, option: 'fire_sale' });
  assert(
    bleedRun.branches.length === 0 &&
      bleedRun.cash === cashBeforeSale + expectedNetSalvage &&
      bleedRun.deferredCashQueue.filter((q) => q.branchId === bleedBrId).length === 0,
    'Check 4 fire_sale salvage & loan clearance failed',
  );
  console.log(
    `  [PASS] Phase 2 Check 4 (Branch Expansion & Disposal): JV 51% +10R=¥76,500 -> ¥91,800 (30->40R, FC=${jvExpanded.baseDailyFC}/d); Bank-Loan Bleed Cum=${brBeforeSale.cumulativeNetProfit} -> FireSale net ¥${expectedNetSalvage.toLocaleString()} & debt cleared`,
  );

  // Check 5: F&B Spoilage, Premade Scandal, Room Bundle & TRevPAR
  let fnb = createInitialGameState(9809, { scenarioId: 'old_town', personaId: 'ota_bd' });
  fnb = { ...fnb, cash: 500000, phase: 'audit' };
  fnb = gameReducer(fnb, { type: 'BUILD_FNB_RESTAURANT' });
  for (let i = 0; i < FNB_CONFIG.buildDays; i++) {
    fnb = { ...fnb, phase: 'audit' };
    fnb = gameReducer(fnb, { type: 'ADVANCE_NEXT_DAY' });
  }
  assert(fnb.fnbState.built, 'Check 5 F&B failed to finish 3d construction');
  const rainSched = { ...fnb.schedule[0], weather: 'extreme' as const, conditionId: 'weekday_rain' as const };
  const fnbFreshRain = simulateFnbDaily(
    { ...fnb, fnbState: { ...fnb.fnbState, positioning: 'bistro', ingredientMode: 'fresh' } },
    rainSched,
    3,
    30,
  );
  assert(fnbFreshRain.fnbSpoilageLoss > 0, 'Check 5 Fresh off-peak must suffer spoilage loss');
  assert(FNB_EVENTS.some((e) => e.id === 'fnb_premade_scandal'), 'Check 5 missing premade scandal event');
  fnb = gameReducer(
    { ...fnb, phase: 'audit' },
    { type: 'SET_FNB_CONFIG', patch: { bundleWithRooms: true, positioning: 'buffet_breakfast' } },
  );
  const fnbBonus = getFnbRoomBonuses(fnb, { ...fnb.schedule[0], isWeekend: false, isPeakEvent: false, conditionId: 'weekday_normal' });
  assert(Math.abs(fnbBonus.bundleDemandDelta - 0.18) < 0.001, 'Check 5 Room bundle +18% demand delta missing');
  const settleFnb = simulateDaySettlement(fnb, { adr: 320, otaQuota: 20, acceptGroup: false });
  const expectedTrevpar = Math.round(
    (settleFnb.audit.revenue + settleFnb.audit.fnbRevenue + settleFnb.audit.amenityRevenue) /
      getTotalRooms(fnb),
  );
  assert(
    Number.isFinite(settleFnb.audit.trevPAR) && settleFnb.audit.trevPAR === expectedTrevpar,
    `Check 5 TRevPAR mismatch: ${settleFnb.audit.trevPAR} vs ${expectedTrevpar}`,
  );
  console.log(
    `  [PASS] Phase 2 Check 5 (F&B & TRevPAR): ¥120k/3d built, RainSpoilage=-¥${fnbFreshRain.fnbSpoilageLoss}, BundleDemand=+18%, TRevPAR=¥${settleFnb.audit.trevPAR}/room`,
  );

  // Check 6: POMEC Dynamic Engineering Maintenance Exact Values (¥2,400 -> ¥11,160 / ¥365)
  let pom = createInitialGameState(9810, { scenarioId: 'old_town', personaId: 'ota_bd' });
  assert(calculateRepairCost(pom, 20) === 2400 && calculateDailyEngineeringFee(pom) === 0, 'Check 6 baseline ¥2,400 / ¥0 mismatch');
  pom = { ...pom, cash: 3_000_000, isEndless: true, day: 35, quarter: 2, phase: 'audit' };
  pom = gameReducer(pom, { type: 'START_ROOM_UPGRADE_BATCH', upgradeId: 'sleep_core', batch: 10 }); // 42,000 * 1.0
  pom = gameReducer(pom, { type: 'BUILD_FNB_RESTAURANT' }); // 120,000 * 1.0
  pom = gameReducer(pom, { type: 'BUILD_AMENITY', amenityId: 'pool_outdoor' }); // 160,000 * 1.3 = 208,000
  pom = gameReducer(pom, { type: 'BUY_STAR_REPOSITIONING' }); // 450,000 * 0.8 = 360,000
  const pomBrk = getMaintenanceAssetBreakdown(pom);
  const pomRepair = calculateRepairCost(pom, 20);
  const pomDaily = calculateDailyEngineeringFee(pom);
  assert(
    pomBrk.weightedCapEx === 730000 && pomRepair === 11160 && pomDaily === 365,
    `Check 6 POMEC exact math failed: weighted=${pomBrk.weightedCapEx}, repair=${pomRepair}, daily=${pomDaily}`,
  );
  pom = gameReducer(pom, { type: 'OPEN_BRANCH', targetId: BRANCH_TARGETS[0].id, financingMode: 'full_cash' });
  pom = gameReducer(pom, { type: 'START_MEMBER_APP_DEV', targetTier: 'v1_lite' });
  assert(
    getMaintenanceAssetBreakdown(pom).weightedCapEx === 730000 && calculateRepairCost(pom, 20) === 11160,
    'Check 6 Branches & Member App must not increase HQ POMEC',
  );
  console.log(
    `  [PASS] Phase 2 Check 6 (POMEC Dynamic Upkeep): ¥0 CapEx -> ¥2,400/¥0d; Weighted=¥${pomBrk.weightedCapEx.toLocaleString()} -> Repair=¥${pomRepair.toLocaleString()} & POMEC=¥${pomDaily}/d (Branches & App excluded)`,
  );

  // Check 7: Auto-Operate Allocation, 15d Skip Consistency & 5 Circuit Breakers
  const d2Auto = createInitialGameState(9811, { scenarioId: 'old_town', personaId: 'ota_bd' });
  assert(
    gameReducer(d2Auto, { type: 'TOGGLE_AUTO_OPERATE', enabled: true }).autoOperateEnabled === false,
    'Check 7 Auto-Operate must be disabled on Days 1-3',
  );
  let autoRun = playDays1To30Baseline(9812, 'old_town', 'ota_bd');
  autoRun = {
    ...autoRun,
    phase: 'morning',
    day: 5,
    autoStopOnBigMarket: false,
    history: autoRun.history.slice(0, 4),
    schedule: autoRun.schedule.map((d, i) => ({
      ...d,
      day: i + 1,
      weather: 'sunny' as const,
      conditionId: 'weekday_normal' as const,
    })),
  };
  // Verify 10R renovation closure prevents oversell in Auto-Operate allocation
  let autoClosed = gameReducer({ ...autoRun, phase: 'audit' }, { type: 'START_ROOM_UPGRADE_BATCH', upgradeId: 'sleep_core', batch: 10 });
  autoClosed = gameReducer(autoClosed, { type: 'ADVANCE_NEXT_DAY' });
  const allocClosed = computeAutoDailyAllocation(autoClosed, { roomPrice: 320, otaShareRatio: 0.7, staffMode: 'standard' });
  assert(
    allocClosed.availableRooms === getTotalRooms(autoClosed) - 10 &&
      allocClosed.otaRooms + allocClosed.memberRooms <= allocClosed.availableRooms,
    'Check 7 Auto-Operate oversold renovation closed rooms',
  );

  // Run 15-day Auto-Operate session (Day 4 -> Day 18) and verify milestone stops & silent skip totals
  let skipTest: GameState = {
    ...createInitialGameState(9813, { scenarioId: 'cbd_flagship', personaId: 'ota_bd' }),
    day: 4,
    phase: 'morning',
    cash: 250000,
    rating: 4.8,
    facilityCondition: 95,
    autoStopOnBigMarket: false,
    memberAppState: { tier: 'v1_lite', devInProgress: null, pendingInitialMembers: 0 },
  };
  skipTest = gameReducer(skipTest, { type: 'TOGGLE_AUTO_OPERATE', enabled: true });
  skipTest = gameReducer(skipTest, { type: 'RUN_AUTO_OPERATE_STEP' });
  let stoppedOnMilestone = false;
  let totalSilentDays = 0;
  let verifiedOpSumTotal = 0;

  for (let guard = 0; guard < 20 && skipTest.day <= 18; guard++) {
    if (skipTest.lastAutoSkipSummary) {
      const sum = skipTest.lastAutoSkipSummary;
      assert(
        sum.daysSkipped <= AUTO_OPERATE_MAX_SILENT_DAYS,
        `Check 7 exceeded max silent days (${sum.daysSkipped} > ${AUTO_OPERATE_MAX_SILENT_DAYS})`,
      );
      const matchingHist = skipTest.history.filter(
        (h) => h.day >= sum.startDay && h.day <= sum.endDay,
      );
      const exactOpSum = matchingHist.reduce((acc, h) => acc + h.operatingProfit, 0);
      assert(
        matchingHist.length === sum.daysSkipped && exactOpSum === sum.totalOperatingProfit,
        `Check 7 Skip summary mismatch: summaryOp=${sum.totalOperatingProfit} vs histOp=${exactOpSum}`,
      );
      totalSilentDays += sum.daysSkipped;
      verifiedOpSumTotal += exactOpSum;
    }

    if (skipTest.phase === 'event' && skipTest.currentEvent) {
      if (skipTest.day === 10 && skipTest.currentEvent.milestoneId) {
        stoppedOnMilestone = true;
      }
      const pickedEv = chooseEventAction(skipTest, skipTest.currentEvent.choices);
      skipTest = gameReducer(skipTest, {
        type: 'RESOLVE_EVENT_CHOICE',
        choiceId: pickedEv.choice.id,
        usedAd: pickedEv.usedAd,
      });
      skipTest = gameReducer(skipTest, { type: 'CONTINUE_AUTO_OPERATE' });
    } else if (skipTest.phase === 'morning') {
      if (!skipTest.autoOperateEnabled) {
        skipTest = gameReducer(skipTest, { type: 'TOGGLE_AUTO_OPERATE', enabled: true });
      }
      skipTest = gameReducer(skipTest, { type: 'RUN_AUTO_OPERATE_STEP' });
    } else {
      break;
    }
  }
  assert(
    stoppedOnMilestone && totalSilentDays >= 1,
    `Check 7 failed: stoppedOnMilestone=${stoppedOnMilestone}, totalSilentDays=${totalSilentDays}`,
  );

  // Verify all required circuit breakers
  const cbBase = {
    ...createInitialGameState(9814, { scenarioId: 'old_town', personaId: 'ota_bd' }),
    rating: 4.6,
    facilityCondition: 95,
  };
  assert(evaluateAutoCircuitBreaker({ ...cbBase, day: 6, cash: 500 }).reason === 'low_cash_buffer', 'Breaker 1 failed');
  assert(evaluateAutoCircuitBreaker({ ...cbBase, day: 6, cash: 100000, consecutiveLossDays: 3 }).reason === 'consecutive_loss_3d', 'Breaker 2 failed');
  assert(evaluateAutoCircuitBreaker({ ...cbBase, day: 6, cash: 100000, facilityCondition: 58 }).reason === 'low_facility', 'Breaker 3 failed');
  const peakSched = cbBase.schedule.map((s, idx) => (idx === 5 ? { ...s, weather: 'extreme' as const, conditionId: 'expo' as const } : s));
  assert(evaluateAutoCircuitBreaker({ ...cbBase, day: 6, cash: 100000, schedule: peakSched, autoStopOnBigMarket: true }).reason === 'big_market_day', 'Breaker 4 failed');
  assert(evaluateAutoCircuitBreaker({ ...cbBase, day: 6, cash: 100000, memberAppJustLaunchedDay: 6 }).reason === 'member_app_launched', 'Breaker 5 failed');
  assert(evaluateAutoCircuitBreaker({ ...cbBase, day: 6, cash: 100000, rating: 3.9 }).reason === 'low_rating', 'Breaker low_rating failed');
  console.log(
    `  [PASS] Phase 2 Check 7 (Auto-Operate & Circuit Breakers): D<=3 blocked, ClosedRooms avail=${allocClosed.availableRooms}R (no oversell), 15d loop skipped=${totalSilentDays}d (D10 milestone stopped, OpSum=¥${verifiedOpSumTotal.toLocaleString()}), 5 breakers verified`,
  );
}

console.log('Running targeted persona & Endless V1/V2 assertions...');
verifySpecificPersonaHooks();
verifyEndlessV1Boundaries();
verifyEndlessV1NinetyDays();
const v2SummaryGop = verifyV2AcceptanceTests();
verifyPhase1AcceptanceSuite();
verifyPhase2AcceptanceSuite();
console.log('✓ All persona, Endless V1/V2, Phase 1 & Phase 2 checks 1–7 verified!\n');

console.log('Check 8: Running 4 Scenarios x 4 Personas (16 combos x 3 seeds = 48 runs, Days 1–45)...');
let totalPass = 0;
let nanOrSoftlockErrors = 0;
for (const sc of SCENARIO_LIST) {
  for (const p of PERSONA_LIST) {
    const reports = [1, 2, 3].map((runIdx) =>
      runCombo(sc.id, p.id, 'standard', 20260 + runIdx * 997 + SCENARIO_LIST.indexOf(sc) * 31),
    );
    const cleared30 = reports.filter((r) => r.daysSurvived >= 30).length;
    const hasBad = reports.some((r) => !Number.isFinite(r.endingCash) || !Number.isFinite(r.avgRevPAR));
    if (hasBad) nanOrSoftlockErrors += 1;
    const avgDays = (reports.reduce((s, r) => s + r.daysSurvived, 0) / reports.length).toFixed(1);
    const avgCash = Math.round(reports.reduce((s, r) => s + r.endingCash, 0) / reports.length);
    const avgRevpar = Math.round(reports.reduce((s, r) => s + r.avgRevPAR, 0) / reports.length);
    totalPass += cleared30;
    console.log(
      `  ${sc.id.padEnd(15)} | ${p.id.padEnd(10)} | D30 Clear: ${cleared30}/3 | AvgDays: ${avgDays} | Cash: ¥${avgCash.toLocaleString().padStart(8)} | AvgRevPAR: ¥${avgRevpar}`,
    );
  }
}
assert(nanOrSoftlockErrors === 0, `Matrix detected ${nanOrSoftlockErrors} NaN/softlock errors!`);

console.log(
  `\n[PASS] Phase 2 Check 8 (4x4 Matrix & 90d GOP): ${totalPass}/48 runs reached Day 30+ with 0 NaN/softlocks; 90d Avg 15d GOP=${(v2SummaryGop * 100).toFixed(2)}% (target >= ${((ENDLESS_V2_BALANCE.gopMinMargin + 0.05) * 100).toFixed(1)}%).`,
);
