import { PERSONA_LIST, type PersonaId } from '../src/data/personas';
import { SCENARIO_LIST, SCENARIOS, type ScenarioId } from '../src/data/scenarios';
import { MARKET_CONDITIONS, MAX_DAYS } from '../src/engine/constants';
import {
  getEffectiveAdrCeiling,
  getMarketFairPrice,
  isOtaLocked,
  simulateDaySettlement,
} from '../src/engine/economy';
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
          : [rem, Math.max(0, rem - Math.round(state.memberPool * 0.2))];

        for (const otaQuota of candidateQuotas) {
          const res = simulateDaySettlement(state, { adr, otaQuota, acceptGroup, staffMode });
          const score =
            res.audit.operatingProfit +
            res.audit.ratingDelta * 1200 +
            res.audit.memberPoolDelta * 120;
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

function chooseEventAction(state: GameState, choices: EventChoice[]): { choice: EventChoice; usedAd: boolean } {
  // Auditor uses defer_bill_3d on bill days when available or cash is tight
  const deferChoice = choices.find((c) => c.id === 'defer_bill_3d');
  if (deferChoice && state.day === 10) {
    return { choice: deferChoice, usedAd: false };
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
      c.id !== 'stall_inspection',
  );
  return { choice: safe ?? nonAd[0] ?? choices[0], usedAd: false };
}

function runSmartInvestments(state: GameState): GameState {
  let next = state;
  const scenario = SCENARIOS[next.scenarioId];
  const nextCycleDay = ((next.day - 1) % 30) + 1;
  const upcomingBillSoon = nextCycleDay === 8 || nextCycleDay === 9 || nextCycleDay === 18 || nextCycleDay === 19;
  const reserve = upcomingBillSoon
    ? Math.round(scenario.billDayAmount * next.billInflationMultiplier * 1.05)
    : 5000;

  if (next.facilityCondition < 55) {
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

  if (next.day <= 20 && next.cash >= reserve + 1500) {
    const mkt = gameReducer(next, { type: 'RUN_MARKETING_ACTION', actionId: 'member_coupon' });
    if (mkt !== next) next = mkt;
  }

  return next;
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
      // Even if UI tries setting otaQuota=15, reducer must clamp to 0
      s = gameReducer(s, { type: 'UPDATE_DECISION', patch: { otaQuota: 15, adr: sc.initialFairPrice } });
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
    assert(s.phase === 'victory', `${sc.id} tycoon failed to complete 30 days cleanly without softlock`);
  }

  // 2. Auditor: Day 10 deferral triggers 0 cash on Day 10 & deducts exact bill on Day 13
  let aud = createInitialGameState(7070, {
    scenarioId: 'old_town',
    personaId: 'auditor',
    difficulty: 'standard',
  });
  assert(Math.abs(aud.rating - (SCENARIOS.old_town.initialReputation - 0.2)) < 0.001, 'auditor rating -0.2');
  aud = { ...aud, day: 10, phase: 'decision', cash: 30000 };
  aud = gameReducer(aud, { type: 'CONFIRM_DECISION' });
  const deferChoice = aud.currentEvent!.choices.find((c) => c.id === 'defer_bill_3d');
  assert(Boolean(deferChoice), 'auditor must see defer_bill_3d option on Day 10');
  aud = gameReducer(aud, { type: 'RESOLVE_EVENT_CHOICE', choiceId: 'defer_bill_3d', usedAd: false });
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
  assert(throttleRes.resolution.immunityTriggered === true, 'resolution.immunityTriggered must be true');
  assert(throttleRes.newModifiers.length === 0, 'throttle modifier must be neutralized by immunity');

  // 4. Endless Inflation Q2 check on Day 31 & Day 40 bill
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
  assert(endState.inflationMultiplier === 1.18, 'Q2 inflationMultiplier must be 1.18');
  assert(endState.billInflationMultiplier === 1.15, 'Q2 billInflationMultiplier must be 1.15');
  assert(endState.pendingQuarterBriefing?.quarter === 2, 'pendingQuarterBriefing must show Q2');
}

function runCombo(
  scenarioId: ScenarioId,
  personaId: PersonaId,
  difficulty: Difficulty,
  seed: number,
) {
  let state = createInitialGameState(seed, { scenarioId, personaId, difficulty });

  for (let d = 1; d <= 45; d++) {
    if (state.pendingQuarterBriefing) {
      state = gameReducer(state, { type: 'DISMISS_QUARTER_BRIEFING' });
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
        assert(state.day === 31 && state.quarter === 2, 'Day 31 Endless transition failed');
      }
    } else {
      state = gameReducer(state, { type: 'ADVANCE_NEXT_DAY' });
    }

    if (state.phase === 'gameover') break;
  }

  return buildFinalReport(state);
}

console.log('Running targeted persona & Endless inflation assertions...');
verifySpecificPersonaHooks();
console.log('✓ All persona & Q2 Endless hooks verified!\n');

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

console.log(`\nMatrix complete: ${totalPass}/48 runs reached Day 30+ cleanly with zero NaN or soft-locks.`);
