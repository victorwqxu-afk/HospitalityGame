import { ENDLESS_MILESTONE_EVENTS, MACRO_CYCLES, QUARTERLY_POLICY_CARDS } from '../src/data/endlessV1';
import { PERSONA_LIST, type PersonaId } from '../src/data/personas';
import { SCENARIO_LIST, SCENARIOS, type ScenarioId } from '../src/data/scenarios';
import { MARKET_CONDITIONS, MAX_DAYS } from '../src/engine/constants';
import {
  getEffectiveAdrCeiling,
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
import { createInitialGameState, gameReducer } from '../src/engine/gameReducer';
import { buildFinalReport } from '../src/engine/grading';
import type {
  Difficulty,
  EventChoice,
  ExpansionActionId,
  GameState,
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
  const otaLocked = isOtaLocked(state);

  const minCommittedOta =
    state.otaQuotaCommitment && state.day <= state.otaQuotaCommitment.endDay && !otaLocked
      ? Math.min(totalRooms, Math.ceil(totalRooms * state.otaQuotaCommitment.minOtaRatio))
      : 0;

  const groupOptions = schedule.groupOffer ? [false, true] : [false];
  const staffOptions: StaffingMode[] = ['lean', 'standard', 'premium'];
  let bestScore = -Infinity;
  let bestDecision = state.currentDecision;

  for (const acceptGroup of groupOptions) {
    const groupRooms = acceptGroup && schedule.groupOffer ? schedule.groupOffer.rooms : 0;
    const rem = Math.max(0, totalRooms - groupRooms);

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
                Math.max(Math.min(rem, minCommittedOta), rem - Math.round(state.memberPool * 0.2)),
              ]),
            );

        for (const otaQuota of candidateQuotas) {
          const res = simulateDaySettlement(state, { adr, otaQuota, acceptGroup, staffMode });
          const penaltyRisk =
            minCommittedOta > 0 && otaQuota < minCommittedOta
              ? state.otaQuotaCommitment!.penaltyCash
              : 0;
          const score =
            res.audit.operatingProfit +
            res.audit.ratingDelta * 1200 +
            res.audit.memberPoolDelta * 120 -
            penaltyRisk;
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
  const reserve = upcomingBillSoon
    ? Math.round(scenario.billDayAmount * next.billInflationMultiplier * 1.05)
    : 5000 + pendingDeferredDebit;

  if (next.facilityCondition < 62) {
    const maintained = gameReducer(next, { type: 'RUN_FACILITY_MAINTENANCE' });
    if (maintained !== next && maintained.cash >= reserve) {
      next = maintained;
    }
  }

  const upgrades: UpgradeId[] = [
    'smart_laundry',
    'lobby_coffee',
    'direct_miniapp',
    'mattress',
    'vip_lounge',
  ];
  for (const id of upgrades) {
    if (next.ownedUpgrades.includes(id)) continue;
    const cand = gameReducer(next, { type: 'BUY_UPGRADE', upgradeId: id });
    if (cand !== next && cand.cash >= reserve) {
      next = cand;
    }
  }

  if (next.day <= 22 || next.isEndless) {
    const expansions: ExpansionActionId[] = [
      'renovate_rooms',
      'upgrade_restaurant',
      'expand_rooms',
      'open_branch',
    ];
    for (const expansionId of expansions) {
      const cand = gameReducer(next, { type: 'RUN_EXPANSION', expansionId });
      if (cand !== next && cand.cash >= reserve) {
        next = cand;
      }
    }
  }

  if ((next.day <= 20 || next.isEndless) && next.cash >= reserve + 1500) {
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
  // 1. Tycoon: Days 1-30 OTA sales & quota MUST be strictly 0 across all 4 scenarios
  for (const sc of SCENARIO_LIST) {
    let s = createInitialGameState(4242, {
      scenarioId: sc.id,
      personaId: 'tycoon',
      difficulty: 'standard',
    });
    assert(s.cash === sc.initialCash + 30000, `${sc.id} tycoon cash mismatch`);
    for (let d = 1; d <= MAX_DAYS; d++) {
      s = gameReducer(s, { type: 'PROCEED_TO_DECISION' });
      s = gameReducer(s, {
        type: 'UPDATE_DECISION',
        patch: { otaQuota: 15, adr: sc.initialFairPrice },
      });
      assert(s.currentDecision.otaQuota === 0, `${sc.id} Day ${d} tycoon otaQuota must stay 0`);
      s = gameReducer(s, { type: 'CONFIRM_DECISION' });
      const ch = s.currentEvent!.choices.find((c) => !c.requiresAd) ?? s.currentEvent!.choices[0];
      s = gameReducer(s, { type: 'RESOLVE_EVENT_CHOICE', choiceId: ch.id, usedAd: false });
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

  // 4. Endless V1 Q2 transition -> quarter_start modal & 1.12x inflation
  let endState = createInitialGameState(9090, {
    scenarioId: 'old_town',
    personaId: 'influencer',
    difficulty: 'standard',
  });
  assert(endState.memberPool === SCENARIOS.old_town.initialMemberPool + 50, 'influencer +50 members');
  endState = { ...endState, phase: 'victory', day: 30, cash: 60000 };
  endState = gameReducer(endState, { type: 'ENTER_ENDLESS_MODE' });
  assert(endState.isEndless === true, 'isEndless must be true on Day 31');
  assert(endState.day === 31 && endState.quarter === 2, 'Day 31 must start Q2');
  assert(endState.phase === 'quarter_start', 'Day 31 must enter quarter_start phase');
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
    cash: 85000,
    memberPool: 80,
    activeMacroCycleId: 'visa_free_boom',
    activePolicyCardId: null,
    policyCardOptions: ['prepaid_cards', 'wolf_culture', 'luxury_butler'],
    schedule: [...prep.schedule, ...prep.schedule.map((d, i) => ({ ...d, day: 31 + i, cycleDay: i + 1 }))],
  };
  prep = gameReducer(prep, { type: 'SELECT_QUARTER_POLICY_CARD', cardId: 'prepaid_cards' });
  assert(prep.cash === 120000, `prepaid_cards must grant instant +¥35,000 cash (got ${prep.cash})`);
  assert(
    prep.memberCashflowFreezeDaysLeft === 20,
    `prepaid_cards must set memberCashflowFreezeDaysLeft = 20 (got ${prep.memberCashflowFreezeDaysLeft})`,
  );

  for (let d = 31; d <= 51; d++) {
    assert(prep.day === d, `Expected simulation day ${d}, got ${prep.day}`);
    prep = { ...prep, phase: 'decision', currentDecision: { adr: 300, otaQuota: 0, acceptGroup: false, staffMode: 'standard' } };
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
      assert(a.memberCashflowFrozen === false, 'Day 51 freeze must be expired');
      assert(a.memberSold > 0 && a.memberRevenue === a.memberSold * a.adr, 'Day 51 memberRevenue must unfreeze to full cash');
    }
    prep = gameReducer(prep, { type: 'PROCEED_TO_AUDIT' });
    if (prep.pendingBankruptcy) prep = gameReducer(prep, { type: 'REVIVE_WITH_AD' });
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
    cash: 40000,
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
    if (loanRun.phase === 'quarter_start') {
      loanRun = gameReducer(loanRun, { type: 'SELECT_QUARTER_POLICY_CARD', cardId: loanRun.policyCardOptions[0] });
    }
    if (d + 1 < 55) {
      assert(loanRun.cash === preAdvCash, `Bridge loan must NOT deduct before Day 55 (checked D${d + 1})`);
      assert(loanRun.deferredCashQueue.length === 1, 'Deferred item must stay queued until Day 55');
      loanRun = gameReducer(loanRun, { type: 'PROCEED_TO_DECISION' });
      loanRun = gameReducer(loanRun, { type: 'CONFIRM_DECISION' });
      const ch = loanRun.currentEvent!.choices.find((c) => !c.requiresAd) ?? loanRun.currentEvent!.choices[0];
      loanRun = gameReducer(loanRun, { type: 'RESOLVE_EVENT_CHOICE', choiceId: ch.id, usedAd: false });
      loanRun = gameReducer(loanRun, { type: 'PROCEED_TO_AUDIT' });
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
    scenarioId: 'old_town',
    personaId: 'auditor',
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
    state = runSmartInvestments(state);
    state = gameReducer(state, { type: 'ADVANCE_NEXT_DAY' });
  }
  assert(state.phase === 'victory', 'Day 30 must finish in victory before entering Endless V1');

  // Enter Endless V1 (Day 31 -> Day 91 spanning Q2, Q3, Q4 transitions!)
  state = gameReducer(state, { type: 'ENTER_ENDLESS_MODE' });

  const quarterMacroCycles: Record<number, string> = {};
  const quarterMilestones: Record<number, string[]> = {};

  for (let d = 31; d <= 91; d++) {
    if ((d - 1) % 30 === 0) {
      assert(state.phase === 'quarter_start', `Day ${d} must enter quarter_start phase`);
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

    const picked = chooseEventAction(state, state.currentEvent!.choices);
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
    if (state.pendingBankruptcy && !state.revivalUsed) {
      state = gameReducer(state, { type: 'REVIVE_WITH_AD' });
    }
    if (state.pendingBankruptcy) {
      // Keep solvency buffer if bad RNG stress happens in Endless sim assertion
      state = { ...state, cash: Math.max(state.cash, 15000), pendingBankruptcy: false };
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
    `✓ 90-day Endless V1 verified (Q2:${quarterMacroCycles[2]} -> Q3:${quarterMacroCycles[3]} -> Q4:${quarterMacroCycles[4]}; Q2 Exams:[${quarterMilestones[2].join(', ')}], Q3 Exams:[${quarterMilestones[3].join(', ')}])`,
  );
}

function runCombo(
  scenarioId: ScenarioId,
  personaId: PersonaId,
  difficulty: Difficulty,
  seed: number,
) {
  let state = createInitialGameState(seed, { scenarioId, personaId, difficulty });

  for (let d = 1; d <= 45; d++) {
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
        assert(
          state.day === 31 && state.quarter === 2 && state.phase === 'quarter_start',
          'Day 31 Endless V1 transition failed',
        );
      }
    } else {
      state = gameReducer(state, { type: 'ADVANCE_NEXT_DAY' });
    }

    if (state.phase === 'gameover') break;
  }

  return buildFinalReport(state);
}

console.log('Running targeted persona & Endless V1 assertions...');
verifySpecificPersonaHooks();
verifyEndlessV1Boundaries();
verifyEndlessV1NinetyDays();
console.log('✓ All persona & Endless V1 boundaries verified!\n');

console.log('Running 4 Scenarios x 4 Personas (16 combos, Days 1–45)...');
let totalPass = 0;
for (const sc of SCENARIO_LIST) {
  for (const p of PERSONA_LIST) {
    const reports = [1, 2, 3].map((runIdx) =>
      runCombo(sc.id, p.id, 'standard', 20260 + runIdx * 997 + SCENARIO_LIST.indexOf(sc) * 31),
    );
    const cleared30 = reports.filter((r) => r.daysSurvived >= 30).length;
    const avgDays = (reports.reduce((s, r) => s + r.daysSurvived, 0) / reports.length).toFixed(1);
    const avgCash = Math.round(reports.reduce((s, r) => s + r.endingCash, 0) / reports.length);
    const avgRevpar = Math.round(reports.reduce((s, r) => s + r.avgRevPAR, 0) / reports.length);
    totalPass += cleared30;
    console.log(
      `  ${sc.id.padEnd(15)} | ${p.id.padEnd(10)} | D30 Clear: ${cleared30}/3 | AvgDays: ${avgDays} | Cash: ¥${avgCash.toLocaleString().padStart(8)} | AvgRevPAR: ¥${avgRevpar}`,
    );
  }
}

console.log(
  `\nMatrix complete: ${totalPass}/48 runs reached Day 30+ cleanly with zero NaN or soft-locks.`,
);
