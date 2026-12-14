import { MARKET_CONDITIONS, MAX_DAYS } from '../src/engine/constants';
import {
  getEffectiveAdrCeiling,
  getMarketFairPrice,
  simulateDaySettlement,
} from '../src/engine/economy';
import { getTotalRooms } from '../src/engine/expansions';
import { createInitialGameState, gameReducer } from '../src/engine/gameReducer';
import { buildFinalReport } from '../src/engine/grading';
import type {
  EventChoice,
  ExpansionActionId,
  FinalGrade,
  GameState,
  StaffingMode,
  UpgradeId,
} from '../src/engine/types';

type Persona = 'passive' | 'casual' | 'optimal';

function pickChoiceForPersona(
  persona: Persona,
  state: GameState,
  choices: EventChoice[],
): { choice: EventChoice; usedAd: boolean } {
  const nonAd = choices.filter((c) => !c.requiresAd);
  const adChoice = choices.find((c) => c.requiresAd);

  if (persona === 'passive') {
    // Passive picks choice A naively and never watches rewarded ads
    return { choice: nonAd[0] ?? choices[0], usedAd: false };
  }

  if (persona === 'casual') {
    // Casual occasionally uses ad rescue when cash is tight, otherwise mixes choices
    if (adChoice && state.cash < 9000) {
      return { choice: adChoice, usedAd: true };
    }
    const idx = state.day % 3 === 0 && nonAd.length > 1 ? 1 : 0;
    return { choice: nonAd[idx] ?? choices[0], usedAd: false };
  }

  // Optimal persona uses ad rescue on crises to preserve cash & rating,
  // avoids risky fake-review/dumping traps, and invests in long-term upside
  if (adChoice) {
    return { choice: adChoice, usedAd: true };
  }
  const safePositive = nonAd.find(
    (c) =>
      c.id !== 'buy_fake_reviews' &&
      c.id !== 'follow_cut' &&
      c.id !== 'pay_partial' &&
      c.id !== 'squeeze_staff' &&
      c.id !== 'candle_night' &&
      c.id !== 'swallow_hike',
  );
  return { choice: safePositive ?? nonAd[0] ?? choices[0], usedAd: false };
}

function decideForPersona(persona: Persona, state: GameState): void {
  const schedule = state.schedule[state.day - 1];
  const condition = MARKET_CONDITIONS[schedule.conditionId];
  const marketFair = getMarketFairPrice(state, schedule);
  const adrCeiling = getEffectiveAdrCeiling(state, schedule);
  const totalRooms = getTotalRooms(state);

  if (persona === 'passive') {
    // Passive leaves ADR at ¥300, never caps OTA, never takes groups
    state.currentDecision = {
      adr: Math.min(adrCeiling, 300),
      otaQuota: totalRooms,
      acceptGroup: false,
      staffMode: 'standard',
    };
    return;
  }

  if (persona === 'casual') {
    // Casual reacts to market fair price, takes rain/slump groups, rarely caps OTA tightly
    const acceptGroup =
      Boolean(schedule.groupOffer) &&
      (schedule.conditionId === 'weekday_rain' || schedule.conditionId === 'slump');
    const targetAdr =
      schedule.conditionId === 'concert'
        ? Math.round((marketFair * 1.05) / 10) * 10
        : marketFair;

    const groupRooms = acceptGroup && schedule.groupOffer ? schedule.groupOffer.rooms : 0;
    const rem = Math.max(0, totalRooms - groupRooms);
    const otaQuota =
      state.memberPool >= 10 && schedule.conditionId === 'concert'
        ? Math.max(0, rem - Math.round(state.memberPool * 0.5))
        : rem;

    state.currentDecision = {
      adr: Math.min(adrCeiling, targetAdr),
      otaQuota,
      acceptGroup,
      staffMode: 'standard',
    };
    return;
  }

  // Optimal persona: dynamic yield search over candidate ADR + OTA quota + group flag + staffMode
  const groupOptions = schedule.groupOffer ? [false, true] : [false];
  const staffOptions: StaffingMode[] = ['lean', 'standard', 'premium'];
  let bestScore = -Infinity;
  let bestDecision = state.currentDecision;

  for (const acceptGroup of groupOptions) {
    const groupRooms = acceptGroup && schedule.groupOffer ? schedule.groupOffer.rooms : 0;
    const rem = Math.max(0, totalRooms - groupRooms);

    for (const staffMode of staffOptions) {
      for (let mult = 0.9; mult <= Math.min(1.55, condition.gougeThreshold - 0.05); mult += 0.08) {
        const adr = Math.min(
          adrCeiling,
          Math.max(180, Math.round((marketFair * mult) / 10) * 10),
        );
        const candidateQuotas = [rem, Math.max(0, rem - Math.round(state.memberPool))];

        for (const otaQuota of candidateQuotas) {
          const res = simulateDaySettlement(state, { adr, otaQuota, acceptGroup, staffMode });
          const strategicScore =
            res.audit.operatingProfit +
            res.audit.ratingDelta * 1200 +
            res.audit.memberPoolDelta * 140;
          if (strategicScore > bestScore) {
            bestScore = strategicScore;
            bestDecision = { adr, otaQuota, acceptGroup, staffMode };
          }
        }
      }
    }
  }

  state.currentDecision = bestDecision;
}

function investForPersona(persona: Persona, state: GameState): GameState {
  if (persona === 'passive') return state;

  let next = state;
  const reserveCash =
    persona === 'optimal' && next.day >= 11 && next.day <= 15
      ? 9200 // Optimal anticipates Day 15 ¥8,000 rent
      : persona === 'casual'
        ? 2500 // Casual buys when comfortable without forecasting rent
        : 4500;

  if (persona === 'casual') {
    const order: UpgradeId[] = ['mattress', 'smart_laundry'];
    for (const id of order) {
      if (next.ownedUpgrades.includes(id)) continue;
      const candidate = gameReducer(next, { type: 'BUY_UPGRADE', upgradeId: id });
      if (candidate !== next && candidate.cash >= reserveCash) {
        next = candidate;
        break;
      }
    }
    return next;
  }

  // Optimal persona buys priority upgrades while respecting Day 15 rent reserve
  const priorityOrder: UpgradeId[] = [
    'smart_laundry',
    'lobby_coffee',
    'direct_miniapp',
    'mattress',
    'vip_lounge',
    'soundproofing',
  ];
  for (const id of priorityOrder) {
    if (next.ownedUpgrades.includes(id)) continue;
    const candidate = gameReducer(next, { type: 'BUY_UPGRADE', upgradeId: id });
    if (candidate !== next && candidate.cash >= reserveCash) {
      next = candidate;
    }
  }

  // Optimal persona invests in profitable scale expansions before late-game
  if (next.day <= 23) {
    const expansionOrder: ExpansionActionId[] = [
      'upgrade_restaurant',
      'renovate_rooms',
      'expand_rooms',
      'open_branch',
    ];
    for (const expansionId of expansionOrder) {
      const candidate = gameReducer(next, { type: 'RUN_EXPANSION', expansionId });
      if (candidate !== next && candidate.cash >= reserveCash) {
        next = candidate;
      }
    }
  }

  // Optimal persona nurtures member pool before peak windows
  if (next.day <= 22 && next.cash >= reserveCash + 1200) {
    const actionId =
      next.memberPool < 10
        ? 'frontdesk_gift'
        : next.day === 24 || next.day === 25
          ? 'member_coupon'
          : 'frontdesk_gift';
    const candidate = gameReducer(next, { type: 'RUN_MARKETING_ACTION', actionId });
    if (candidate !== next && candidate.cash >= reserveCash) {
      next = candidate;
    }
  }

  return next;
}

function runSingleSimulation(persona: Persona, seed: number) {
  let state = createInitialGameState(seed, ((globalThis as { process?: { env?: Record<string, string> } }).process?.env?.DIFF as 'easy' | 'normal' | 'hard' | undefined) ?? 'normal');

  for (let d = 1; d <= MAX_DAYS; d++) {
    state = gameReducer(state, { type: 'PROCEED_TO_DECISION' });
    decideForPersona(persona, state);
    state = gameReducer(state, { type: 'UPDATE_DECISION', patch: state.currentDecision });
    state = gameReducer(state, { type: 'CONFIRM_DECISION' });

    const event = state.currentEvent!;
    const picked = pickChoiceForPersona(persona, state, event.choices);
    state = gameReducer(state, {
      type: 'RESOLVE_EVENT_CHOICE',
      choiceId: picked.choice.id,
      usedAd: picked.usedAd,
    });

    if (state.pendingBankruptcy) {
      if (persona !== 'optimal' || state.revivalUsed) {
        state = gameReducer(state, { type: 'ACCEPT_BANKRUPTCY' });
        break;
      } else {
        state = gameReducer(state, { type: 'REVIVE_WITH_AD' });
      }
    }

    state = investForPersona(persona, state);
    state = gameReducer(state, { type: 'ADVANCE_NEXT_DAY' });
    if (state.phase === 'gameover' || state.phase === 'victory') break;
  }

  return buildFinalReport(state);
}

function summarize(persona: Persona, runs: number) {
  const reports = [];
  for (let i = 1; i <= runs; i++) {
    reports.push(runSingleSimulation(persona, 10000 + i * 7919));
  }

  const wins = reports.filter((r) => r.isVictory);
  const grades: Record<FinalGrade, number> = {
    S: 0,
    A: 0,
    B: 0,
    C: 0,
    D: 0,
    BANKRUPT: 0,
  };
  for (const r of reports) grades[r.grade]++;

  const avgCash = Math.round(reports.reduce((s, r) => s + r.endingCash, 0) / runs);
  const avgRevPAR = Math.round(reports.reduce((s, r) => s + r.avgRevPAR, 0) / runs);
  const avgDays = (reports.reduce((s, r) => s + r.daysSurvived, 0) / runs).toFixed(1);
  const winRate = ((wins.length / runs) * 100).toFixed(1);

  console.log(`\n=== Persona: ${persona.toUpperCase()} (${runs} runs) ===`);
  console.log(
    `Win Rate: ${winRate}% | Avg Days: ${avgDays}/30 | Avg Ending Cash: ¥${avgCash.toLocaleString()} | Avg RevPAR: ¥${avgRevPAR}`,
  );
  console.log(`Grades:`, grades);
}

const RUNS = 500;
summarize('passive', RUNS);
summarize('casual', RUNS);
summarize('optimal', RUNS);
