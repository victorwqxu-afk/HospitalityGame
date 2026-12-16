import { describe, expect, it } from 'vitest';
import { getEndlessTitleModifiers } from '../../data/endlessTitles';
import { ENDLESS_MILESTONE_EVENTS } from '../../data/endlessV1';
import {
  applySoftCap,
  ENDLESS_V2_BALANCE,
  getStarRepositioningDemandDecay,
} from '../../data/endlessV2';
import { PERSONAS } from '../../data/personas';
import { SCENARIOS } from '../../data/scenarios';
import { useGameStore } from '../../store/useGameStore';
import { useMetaStore } from '../../store/useMetaStore';
import { sanitizeSavedRun } from '../../platform/mockAdapter';
import { evaluateAchievements } from '../achievements';
import { evaluateDailyBoardKpi, evaluateIdleCashAssessment } from '../boardKpi';
import {
  BRIDGE_LOAN_PRINCIPAL,
  BRIDGE_LOAN_REPAY,
  MAINTENANCE_COST,
  MAINTENANCE_RESTORE,
  MAX_DAYS,
  REVIVAL_CASH_AMOUNT,
} from '../constants';
import {
  calculateBaseDemand,
  calculatePriceElasticity,
  estimateDecisionPreview,
  getEffectiveBaseFairPrice,
  isOtaLocked,
  simulateDaySettlement,
} from '../economy';
import { computeQuarterAudit } from '../endlessAudit';
import {
  endlessMilestoneToGameEvent,
  getEndlessDailyModifiers,
  resolveMilestoneChoice,
} from '../endlessSystem';
import { DAILY_EVENTS, pickDailyEvent } from '../events';
import { getHotelAssetValuation, getNextExpansionOffer, getTotalRooms } from '../expansions';
import { createInitialGameState, gameReducer } from '../gameReducer';
import { buildFinalReport } from '../grading';
import { generateNightReviews } from '../reviews';

describe('RevPAR Tycoon Scenarios, Personas, Economy & Endless Mode', () => {
  it('injects all scenario parameters and applies scenario priceElasticity & reputationSensitivity formulas', () => {
    const ot = createInitialGameState(12345, { scenarioId: 'old_town', personaId: 'ota_bd' });
    expect(getTotalRooms(ot)).toBe(SCENARIOS.old_town.totalRooms);
    expect(ot.cash).toBe(SCENARIOS.old_town.initialCash);
    expect(ot.baseFcPerDay).toBe(SCENARIOS.old_town.dailyFixedCost);

    const vb = createInitialGameState(12345, { scenarioId: 'viral_boutique', personaId: 'influencer' });
    expect(getTotalRooms(vb)).toBe(SCENARIOS.viral_boutique.totalRooms);
    expect(vb.fairPrice).toBe(SCENARIOS.viral_boutique.initialFairPrice);
    expect(vb.memberPool).toBe(SCENARIOS.viral_boutique.initialMemberPool + 50);

    // Price elasticity math: exp(-k * (ADR - P_fair) / P_fair)
    expect(calculatePriceElasticity(360, 300, 2.5)).toBeCloseTo(Math.exp(-2.5 * 0.2), 6);
    expect(calculatePriceElasticity(520, 520, 2.8)).toBeCloseTo(1.0, 6);

    // Reputation sensitivity amplifies (rating - 4.0) swings
    const normalLow = calculateBaseDemand(3.2, 1.0, 1);
    const sensitiveLow = calculateBaseDemand(3.2, 1.8, 1);
    expect(sensitiveLow).toBeLessThan(normalLow);

    // Settlement exact accounting consistency
    const { audit } = simulateDaySettlement(ot, {
      adr: 300,
      otaQuota: 30,
      acceptGroup: false,
      staffMode: 'standard',
    });
    expect(audit.roomsSold).toBe(audit.groupSold + audit.otaSold + audit.memberSold + audit.walkinSold);
    expect(audit.revenue).toBe(
      audit.groupRevenue + audit.otaRevenue + audit.memberRevenue + audit.walkinRevenue,
    );
    expect(audit.commission).toBe(Math.round(audit.otaRevenue * audit.effectiveOtaCommissionRate));
    expect(audit.operatingProfit).toBe(
      Math.round(
        audit.revenue -
          audit.commission +
          audit.restaurantProfit +
          audit.branchProfit -
          audit.vc -
          audit.fc,
      ),
    );
  });

  it('tracks activeModifiers (tempClosedRooms & tempFcDelta) and accountsReceivable maturity', () => {
    let s = createInitialGameState(2026, {
      scenarioId: 'coastal_resort',
      personaId: 'auditor',
    });
    const baseRooms = getTotalRooms(s);
    const { audit: baselineAudit } = simulateDaySettlement(s, {
      adr: 420,
      otaQuota: baseRooms,
      acceptGroup: false,
    });

    // Inject activeModifiers mimicking cr_typhoon_wing (-12 rooms, -1400 FC for 2 days)
    s = {
      ...s,
      phase: 'audit',
      activeModifiers: [
        {
          id: 'test_closed',
          label: { zh: '封停海景翼楼', en: 'Closed Wing' },
          description: { zh: '少卖12间', en: '-12 rooms' },
          remainingDays: 2,
          tempClosedRooms: 12,
        },
        {
          id: 'test_fc',
          label: { zh: '节能减费', en: 'Utility Savings' },
          description: { zh: '日租 -1400', en: '-1400 FC' },
          remainingDays: 2,
          tempFcDelta: -1400,
        },
      ],
    };

    const preview = estimateDecisionPreview(s, s.currentDecision);
    expect(preview.availableRooms).toBe(baseRooms - 12);

    const { audit: modAudit } = simulateDaySettlement(s, {
      adr: 420,
      otaQuota: baseRooms,
      acceptGroup: false,
    });
    expect(modAudit.availableRooms).toBe(baseRooms - 12);
    expect(modAudit.fc).toBe(baselineAudit.fc - 1400);

    // Advance 2 days so modifiers expire cleanly
    s = gameReducer(s, { type: 'ADVANCE_NEXT_DAY' });
    expect(s.activeModifiers).toHaveLength(2);
    s = { ...s, phase: 'audit' };
    s = gameReducer(s, { type: 'ADVANCE_NEXT_DAY' });
    expect(s.activeModifiers).toHaveLength(0);

    // Resolving cr_typhoon_wing (-12 rooms, -1400 FC for 2d) applies immediately on trigger day audit
    const typhoonEv = {
      id: 'cr_typhoon_wing',
      title: 'Typhoon Wing',
      category: 'opportunity' as const,
      story: 'Storm hits',
      isScenarioExclusive: true,
      choices: [
        {
          id: 'cr_close_wing_save',
          label: 'Shut Wing',
          tag: 'Scenario',
          previewSummary: '',
          riskHint: { zh: '封房减租', en: 'Close wing' },
          outcomeText: 'Closed wing.',
          effects: {
            newModifiers: [
              {
                id: 'cr_close_wing_save_closed',
                label: { zh: '封房', en: 'Closed' },
                description: { zh: '封12间', en: '-12 rooms' },
                remainingDays: 2,
                tempClosedRooms: 12,
              },
              {
                id: 'cr_close_wing_save_fc',
                label: { zh: '省电', en: 'Saved FC' },
                description: { zh: '-1400', en: '-1400 FC' },
                remainingDays: 2,
                tempFcDelta: -1400,
              },
            ],
          },
        },
      ],
    };
    let evRun: ReturnType<typeof createInitialGameState> = {
      ...createInitialGameState(2029, { scenarioId: 'coastal_resort', personaId: 'auditor' }),
      day: 6,
      phase: 'event',
      currentEvent: typhoonEv,
    };
    evRun = gameReducer(evRun, {
      type: 'RESOLVE_EVENT_CHOICE',
      choiceId: 'cr_close_wing_save',
      usedAd: false,
    });
    expect(evRun.lastAudit!.availableRooms).toBe(baseRooms - 12);
    expect(evRun.lastAudit!.fc).toBe(baselineAudit.fc - 1400);
    evRun = gameReducer(evRun, { type: 'PROCEED_TO_AUDIT' });
    evRun = gameReducer(evRun, { type: 'ADVANCE_NEXT_DAY' }); // Day 7 (remainingDays = 1)
    expect(evRun.activeModifiers).toHaveLength(2);
    evRun = { ...evRun, phase: 'audit' };
    evRun = gameReducer(evRun, { type: 'ADVANCE_NEXT_DAY' }); // Day 8 (expired!)
    expect(evRun.activeModifiers).toHaveLength(0);
  });

  it('enforces all 4 persona builds: auditor deferral, ota_bd immunity/fee, influencer bonuses/decay, tycoon OTA lock', () => {
    // 1. Auditor: -10% FC, -0.2 initial rep, Day 10 interest-free 3-day deferral
    let aud = createInitialGameState(555, { scenarioId: 'old_town', personaId: 'auditor' });
    expect(aud.rating).toBeCloseTo(SCENARIOS.old_town.initialReputation - 0.2, 2);
    const audSettle = simulateDaySettlement(aud, { adr: 300, otaQuota: 30, acceptGroup: false });
    expect(audSettle.audit.fc).toBe(Math.round(SCENARIOS.old_town.dailyFixedCost * 0.9));

    aud = { ...aud, day: 10, phase: 'decision', cash: 30000 };
    aud = gameReducer(aud, { type: 'CONFIRM_DECISION' });
    expect(aud.currentEvent?.milestoneId).toBe('bill_day_10');
    expect(aud.currentEvent?.choices.some((c) => c.id === 'defer_bill_3d')).toBe(true);
    aud = gameReducer(aud, { type: 'RESOLVE_EVENT_CHOICE', choiceId: 'defer_bill_3d', usedAd: false });
    expect(aud.lastEventResolution?.deferredBillDueDay).toBe(13);
    expect(aud.deferredBills[0].amount).toBe(SCENARIOS.old_town.billDayAmount);

    // 2. Ex-OTA Senior BD: -5% OTA commission (floor 10%), 0.5x member growth, 1x throttle shield
    const bd = createInitialGameState(556, { scenarioId: 'old_town', personaId: 'ota_bd' });
    expect(bd.baseOtaCommissionRate).toBeCloseTo(0.13, 3);
    expect(bd.otaThrottleImmunityLeft).toBe(1);
    const vbBd = createInitialGameState(556, { scenarioId: 'viral_boutique', personaId: 'ota_bd' });
    // 0.16 - 0.05 = 0.11 (>= 0.10 floor)
    expect(vbBd.baseOtaCommissionRate).toBeCloseTo(0.11, 3);

    // 3. Viral Vlogger: +50 members, +30% decay, +25% review reply rating gain
    let inf = createInitialGameState(557, { scenarioId: 'old_town', personaId: 'influencer' });
    expect(inf.memberPool).toBe(SCENARIOS.old_town.initialMemberPool + 50);
    const std = createInitialGameState(557, { scenarioId: 'old_town', personaId: 'ota_bd' });
    const infDecay = simulateDaySettlement(inf, { adr: 300, otaQuota: 0, acceptGroup: false });
    const stdDecay = simulateDaySettlement(std, { adr: 300, otaQuota: 0, acceptGroup: false });
    expect(infDecay.audit.facilityConditionAfter).toBeLessThan(stdDecay.audit.facilityConditionAfter);

    const infRatingBefore = inf.rating;
    inf = gameReducer({ ...inf, phase: 'audit' }, { type: 'REPLY_GUEST_REVIEW', reviewIndex: 0 });
    expect(inf.rating).toBeCloseTo(infRatingBefore + 0.05, 2);

    // 4. Real Estate Veteran: +30,000 cash, OTA disabled Days 1–30
    let tyc = createInitialGameState(558, { scenarioId: 'old_town', personaId: 'tycoon' });
    expect(tyc.cash).toBe(SCENARIOS.old_town.initialCash + 30000);
    expect(tyc.currentDecision.otaQuota).toBe(0);
    tyc = gameReducer({ ...tyc, phase: 'decision' }, { type: 'UPDATE_DECISION', patch: { otaQuota: 25 } });
    expect(tyc.currentDecision.otaQuota).toBe(0);
    const tycAudit = simulateDaySettlement(tyc, { adr: 300, otaQuota: 25, acceptGroup: false });
    expect(tycAudit.audit.otaSold).toBe(0);
    expect(tycAudit.audit.walkinSold + tycAudit.audit.memberSold).toBeGreaterThan(0);
  });

  it('includes scenario exclusive events when day >= minDay and exposes riskHint', () => {
    const earlyState = createInitialGameState(101, { scenarioId: 'old_town', personaId: 'auditor' });
    const lateState = { ...earlyState, day: 15, usedEventIds: DAILY_EVENTS.map((e) => e.id) };
    const picked = pickDailyEvent(lateState);
    expect(picked.event.isScenarioExclusive).toBe(true);
    expect(picked.event.choices[0].riskHint).toBeDefined();
  });

  it('transitions from Day 30 Victory into Endless V1 quarter_start (1.12x inflation, non-repeating macro cycle, 3 policy cards)', () => {
    let s = createInitialGameState(3030, { scenarioId: 'old_town', personaId: 'ota_bd' });
    s = { ...s, phase: 'victory', day: 30, cash: 55000 };

    s = gameReducer(s, { type: 'ENTER_ENDLESS_MODE' });
    expect(s.phase).toBe('quarter_audit');
    expect(s.pendingQuarterAudit?.completedQuarter).toBe(1);
    s = gameReducer(s, { type: 'CONFIRM_QUARTER_AUDIT' });
    expect(s.isEndless).toBe(true);
    expect(s.day).toBe(31);
    expect(s.quarter).toBe(2);
    expect(s.phase).toBe('quarter_start');
    expect(s.inflationMultiplier).toBe(1.12);
    expect(s.billInflationMultiplier).toBe(1.15);
    expect(s.activeMacroCycleId).toBeTruthy();
    expect(new Set(s.policyCardOptions)).toHaveLength(3);
    expect(s.schedule.length).toBeGreaterThanOrEqual(60);

    const q2MacroId = s.activeMacroCycleId!;
    const pickedCard = s.policyCardOptions.includes('luxury_butler')
      ? 'luxury_butler'
      : s.policyCardOptions[0];
    s = gameReducer(s, { type: 'SELECT_QUARTER_POLICY_CARD', cardId: pickedCard });
    expect(s.phase).toBe('morning');
    expect(s.activePolicyCardId).toBe(pickedCard);
    expect(s.policyCardOptions).toHaveLength(0);

    // Base demand incurs Q2 competition penalty (-0.04)
    expect(calculateBaseDemand(4.0, 1.0, 2)).toBeCloseTo(0.61, 6);

    // Clear macro/card to isolate pure 1.12x FC inflation check
    const cleanQ2 = { ...s, activeMacroCycleId: null, activePolicyCardId: null };
    const q2Settle = simulateDaySettlement(cleanQ2, { adr: 320, otaQuota: 30, acceptGroup: false });
    expect(q2Settle.audit.fc).toBe(Math.round(SCENARIOS.old_town.dailyFixedCost * 1.12));

    // Jump to Day 60 audit -> advance to Day 61 -> enters quarter_audit -> confirms to quarter_start
    s = { ...s, day: 60, phase: 'audit', pendingQuarterBriefing: null };
    s = gameReducer(s, { type: 'ADVANCE_NEXT_DAY' });
    expect(s.phase).toBe('quarter_audit');
    s = gameReducer(s, { type: 'CONFIRM_QUARTER_AUDIT' });
    expect(s.day).toBe(61);
    expect(s.quarter).toBe(3);
    expect(s.phase).toBe('quarter_start');
    expect(s.inflationMultiplier).toBeCloseTo(1.12 * 1.12, 3);
    expect(s.activeMacroCycleId).not.toBe(q2MacroId);
    expect(s.usedMilestoneIdsThisQuarter).toHaveLength(0);
  });

  it('implements Endless V1 macro cycles, policy cards, midnight clearance, and milestone condition/deferred checks', () => {
    const base = createInitialGameState(7171, { scenarioId: 'old_town', personaId: 'ota_bd' });
    const endlessBase = { ...base, isEndless: true, day: 35, quarter: 2, cash: 50000 };

    // 1. Visa-free boom gates +40% direct demand on facilityCondition >= 70
    const vfPass = getEndlessDailyModifiers({
      ...endlessBase,
      activeMacroCycleId: 'visa_free_boom',
      facilityCondition: 75,
    });
    const vfFail = getEndlessDailyModifiers({
      ...endlessBase,
      activeMacroCycleId: 'visa_free_boom',
      facilityCondition: 65,
    });
    expect(vfPass.visaFreeBonusActive).toBe(true);
    expect(vfPass.directDemandMultiplier).toBeCloseTo(1.4, 3);
    expect(vfFail.visaFreeBonusActive).toBe(false);
    expect(vfFail.directDemandMultiplier).toBe(1);

    // 2. Antitrust OTA caps commission at 10% even with ota_all_in (+4%)
    const cappedSettle = simulateDaySettlement(
      {
        ...endlessBase,
        activeMacroCycleId: 'antitrust_ota',
        activePolicyCardId: 'ota_all_in',
      },
      { adr: 300, otaQuota: 30, acceptGroup: false },
    );
    expect(cappedSettle.audit.effectiveOtaCommissionRate).toBeCloseTo(0.1, 4);

    // 3. Corp winter low-price bonus triggers <= 85% fair price
    const cwLow = getEndlessDailyModifiers(
      { ...endlessBase, activeMacroCycleId: 'corp_winter' },
      250,
      300,
    );
    expect(cwLow.lowPriceBonusApplied).toBe(true);
    expect(cwLow.baseDemandDelta).toBeCloseTo(0.15, 3); // -0.1 + 0.25

    // 4. Midnight clearance clears half of unsold rooms + Wolf culture adds ancillary profit
    const clearSettle = simulateDaySettlement(
      {
        ...endlessBase,
        activePolicyCardId: 'midnight_clearance',
      },
      { adr: 500, otaQuota: 0, acceptGroup: false },
    );
    expect(clearSettle.audit.clearanceSold).toBeGreaterThan(0);
    expect(clearSettle.audit.clearanceRevenue).toBeGreaterThan(0);

    const wolfSettle = simulateDaySettlement(
      {
        ...endlessBase,
        activePolicyCardId: 'wolf_culture',
      },
      { adr: 300, otaQuota: 30, acceptGroup: false },
    );
    expect(wolfSettle.audit.ancillaryProfit).toBe(wolfSettle.audit.roomsSold * 40);

    // 5. Surprise Inspection conditionCheck (V2 scales crisis fine dynamically: max(50k, 25% cash))
    const inspRaw = ENDLESS_MILESTONE_EVENTS.find((e) => e.id === 'surprise_inspection')!;
    const inspPass = resolveMilestoneChoice({ ...endlessBase, facilityCondition: 80 }, inspRaw, 'insp_face_it');
    const inspFail = resolveMilestoneChoice({ ...endlessBase, facilityCondition: 60 }, inspRaw, 'insp_face_it');
    expect(inspPass.dayEffects.ratingDelta).toBeCloseTo(0.35, 3);
    expect(inspPass.newModifiers).toHaveLength(0);
    expect(inspFail.dayEffects.eventCashDelta).toBe(-50000);
    expect(inspFail.newModifiers[0]?.tempClosedRooms).toBe(8);

    // 6. Legacy v2 endless save migrates cleanly into Endless V1 via sanitizeSavedRun
    const v2Mock = {
      ...base,
      day: 36,
      quarter: 2,
      isEndless: true,
      schedule: [...base.schedule, ...base.schedule],
    } as Record<string, unknown>;
    delete v2Mock.activeMacroCycleId;
    delete v2Mock.policyCardOptions;
    delete v2Mock.deferredCashQueue;
    const migrated = sanitizeSavedRun(v2Mock);
    expect(migrated).not.toBeNull();
    expect(migrated!.activeMacroCycleId).toBeNull();
    expect(migrated!.policyCardOptions).toEqual([]);
    expect(migrated!.deferredCashQueue).toEqual([]);
    expect(endlessMilestoneToGameEvent(inspRaw).isEndlessMilestone).toBe(true);
  });

  it('supports expansions, maintenance, event_result flow, bankruptcy revival, and bridge loans', () => {
    let s = createInitialGameState(7777, { scenarioId: 'old_town', personaId: 'auditor' });
    s = { ...s, cash: 80000, rating: 4.5, facilityCondition: 60 };

    // Maintenance restores facility condition
    s = { ...s, phase: 'audit' };
    s = gameReducer(s, { type: 'RUN_FACILITY_MAINTENANCE' });
    expect(s.cash).toBe(80000 - MAINTENANCE_COST);
    expect(s.facilityCondition).toBe(60 + MAINTENANCE_RESTORE);

    // Expansion upgrades
    const roomOffer = getNextExpansionOffer(s, 'expand_rooms');
    s = gameReducer(s, { type: 'RUN_EXPANSION', expansionId: 'expand_rooms' });
    expect(getTotalRooms(s)).toBe(SCENARIOS.old_town.totalRooms + 5);
    expect(s.cash).toBe(80000 - MAINTENANCE_COST - roomOffer.cost);
    s = gameReducer(s, { type: 'RUN_EXPANSION', expansionId: 'open_branch' });
    expect(s.branchCount).toBe(1);
    expect(getHotelAssetValuation(s)).toBeGreaterThan(0);

    // Bridge loan issue + auto repay
    s = { ...s, day: 5, cash: 4000, bridgeLoan: null, phase: 'audit' };
    s = gameReducer(s, { type: 'TAKE_BRIDGE_LOAN' });
    expect(s.cash).toBe(4000 + BRIDGE_LOAN_PRINCIPAL);
    s = { ...s, day: 10, phase: 'decision' };
    s = gameReducer(s, { type: 'CONFIRM_DECISION' });
    const payFull = s.currentEvent!.choices[0];
    s = gameReducer(s, { type: 'RESOLVE_EVENT_CHOICE', choiceId: payFull.id, usedAd: false });
    expect(s.phase).toBe('event_result');
    expect(s.lastAudit?.loanRepaidAmount).toBe(BRIDGE_LOAN_REPAY);
    s = gameReducer(s, { type: 'PROCEED_TO_AUDIT' });
    expect(s.phase).toBe('audit');

    // Bankruptcy + 1-time revival
    s = { ...s, pendingBankruptcy: true, revivalUsed: false, cash: -1200 };
    s = gameReducer(s, { type: 'REVIVE_WITH_AD' });
    expect(s.revivalUsed).toBe(true);
    expect(s.cash).toBe(-1200 + REVIVAL_CASH_AMOUNT);
    expect(s.pendingBankruptcy).toBe(false);
  });

  it('keeps useMetaStore persisted state intact when useGameStore resets or starts a new run', () => {
    useMetaStore.getState().resetMetaForTests();
    const s = createInitialGameState(9191, { scenarioId: 'old_town', personaId: 'ota_bd' });
    const mockVictory = { ...s, phase: 'victory' as const, cash: 120000, history: Array.from({ length: 30 }, () => simulateDaySettlement(s, s.currentDecision).audit).map((a, idx) => ({ ...a, day: idx + 1 })) };
    const report = buildFinalReport(mockVictory);

    useMetaStore.getState().recordRunOutcome(report, mockVictory, ['客满爆棚']);
    expect(useMetaStore.getState().unlockedScenarioIds).toContain('cbd_flagship');
    expect(useMetaStore.getState().unlockedTitles).toContain('客满爆棚');

    // Resetting game store must NEVER wipe meta store unlocks
    useGameStore.getState().startNewGame({ scenarioId: 'cbd_flagship', personaId: 'tycoon', difficulty: 'hard' });
    useGameStore.getState().resetToTitle();
    expect(useMetaStore.getState().unlockedScenarioIds).toContain('cbd_flagship');
    expect(useMetaStore.getState().unlockedTitles).toContain('客满爆棚');

    // Endless >30 day save sanitization + broken save recovery
    const endlessSave = { ...mockVictory, day: 35, isEndless: true, quarter: 2, schedule: [...s.schedule, ...s.schedule] };
    expect(sanitizeSavedRun(endlessSave)?.day).toBe(35);
    expect(sanitizeSavedRun(null)).toBeNull();
    expect(evaluateAchievements(endlessSave)).toHaveLength(8);
    expect(generateNightReviews(endlessSave, endlessSave.history[0])).toHaveLength(2);
    expect(PERSONAS.auditor.fcMultiplier).toBe(0.9);
  });

  it('completes a full 30-day state-machine run to victory cleanly', () => {
    let s = createInitialGameState(8888, { scenarioId: 'old_town', personaId: 'tycoon', difficulty: 'standard' });
    for (let d = 1; d <= MAX_DAYS; d++) {
      s = gameReducer(s, { type: 'PROCEED_TO_DECISION' });
      s = gameReducer(s, { type: 'CONFIRM_DECISION' });
      const ch = s.currentEvent!.choices.find((c) => !c.requiresAd) ?? s.currentEvent!.choices[0];
      s = gameReducer(s, { type: 'RESOLVE_EVENT_CHOICE', choiceId: ch.id, usedAd: false });
      expect(s.phase).toBe('event_result');
      s = gameReducer(s, { type: 'PROCEED_TO_AUDIT' });
      expect(s.phase).toBe('audit');
      s = gameReducer(s, { type: 'ADVANCE_NEXT_DAY' });
    }
    expect(s.phase).toBe('victory');
    expect(s.history).toHaveLength(MAX_DAYS);
  });

  it('enforces Endless V2 soft caps, quarter audit dividend sweep, and proportional costs', () => {
    // 1. Soft cap math
    expect(applySoftCap(2.0, 2.2, 0.35)).toBe(2.0);
    expect(applySoftCap(3.2, 2.2, 0.35)).toBeCloseTo(2.55, 6);

    const base = createInitialGameState(4101, { scenarioId: 'old_town', personaId: 'ota_bd' });
    const highFair = {
      ...base,
      ownedUpgrades: ['mattress', 'smart_laundry', 'vip_lounge', 'direct_miniapp', 'lobby_coffee'] as typeof base.ownedUpgrades,
      renovationLevel: 3,
      hasStarRepositioning: true,
    };
    const rawTotalBonus = 60 + 135 + 180; // upgrades(20+15+25) + reno3(35+45+55) + star(180) = 375 -> 240 + 135 * 0.55 = 314.25 -> 300 + 314.25 = 614
    expect(rawTotalBonus).toBe(375);
    expect(getEffectiveBaseFairPrice(highFair)).toBe(614);

    // 2. Compute Quarter Audit exact distribution (¥1M cash, ¥950k profit)
    const qAudit = computeQuarterAudit(
      { cash: 1000000, quarterlyNetProfit: 950000, ownerValuation: 0 },
      1,
      2,
      31,
    );
    expect(qAudit.corporateTax).toBe(237500);
    expect(qAudit.cashAfterTax).toBe(762500);
    expect(qAudit.distributionToOwner).toBe(428750);
    expect(qAudit.retainedCash).toBe(333750);
    expect(qAudit.ownerValuationAfter).toBe(428750);

    // 3. Proportional costs: Q1 = 0, Q2 Endless > 0 including >100 member CRM maintenance
    const q1Settle = simulateDaySettlement(
      { ...base, memberPool: 150 },
      { adr: 300, otaQuota: 30, acceptGroup: false },
    );
    expect(q1Settle.audit.turnoverRent).toBe(0);
    expect(q1Settle.audit.ffeReserve).toBe(0);
    expect(q1Settle.audit.crmMaintenanceCost).toBe(0);

    const q2Settle = simulateDaySettlement(
      { ...base, isEndless: true, day: 35, quarter: 2, memberPool: 150 },
      { adr: 300, otaQuota: 30, acceptGroup: false },
    );
    expect(q2Settle.audit.turnoverRent).toBe(
      Math.round(q2Settle.audit.grossRevenue * ENDLESS_V2_BALANCE.turnoverRentRate),
    );
    expect(q2Settle.audit.ffeReserve).toBe(
      Math.round(q2Settle.audit.grossRevenue * ENDLESS_V2_BALANCE.ffeReserveRate),
    );
    expect(q2Settle.audit.crmMaintenanceCost).toBe(50 * ENDLESS_V2_BALANCE.crmCostPerExtraMember);
  });

  it('triggers Board KPI redlines, Heavy Assets, OTA Terminator title, and migrates v3 saves safely', () => {
    const base = createInitialGameState(5202, { scenarioId: 'old_town', personaId: 'ota_bd' });

    // 1. 15-day GOP warning deducts trust -> zero trust fires CEO
    const lowGopCheck = evaluateDailyBoardKpi(
      {
        isEndless: true,
        day: 45,
        boardTrust: 1,
        consecutiveLossDays: 0,
        brandRedlineDays: 0,
        rolling15dStats: { grossRevenue: 100000, netProfit: -5000, daysCounted: 14 },
        lastGopMargin: null,
        consecutiveHighGopChecks: 0,
      },
      { grossRevenue: 10000, operatingProfit: -1000 },
      4.5,
      80,
    );
    expect(lowGopCheck.boardTrust).toBe(0);
    expect(lowGopCheck.firedReason).toBe('gop_trust_zero');

    // 2. Consecutive 5-day loss fires immediately
    const lossFire = evaluateDailyBoardKpi(
      {
        isEndless: true,
        day: 39,
        boardTrust: 2,
        consecutiveLossDays: 4,
        brandRedlineDays: 0,
        rolling15dStats: { grossRevenue: 20000, netProfit: -2000, daysCounted: 8 },
        lastGopMargin: null,
        consecutiveHighGopChecks: 0,
      },
      { grossRevenue: 4000, operatingProfit: -500 },
      4.4,
      85,
    );
    expect(lossFire.firedReason).toBe('consecutive_loss');

    // 3. Brand redline (<4.0 rating or <50% condition for 3 consecutive days)
    const brandFire = evaluateDailyBoardKpi(
      {
        isEndless: true,
        day: 37,
        boardTrust: 2,
        consecutiveLossDays: 0,
        brandRedlineDays: 2,
        rolling15dStats: { grossRevenue: 40000, netProfit: 10000, daysCounted: 6 },
        lastGopMargin: null,
        consecutiveHighGopChecks: 0,
      },
      { grossRevenue: 8000, operatingProfit: 3000 },
      3.9,
      80,
    );
    expect(brandFire.firedReason).toBe('brand_delisted');

    // 4. 7-day Idle Cash (>500k) sweeps 40% & credits 50% to ownerValuation, -1 trust
    const idleSweep = evaluateIdleCashAssessment({
      isEndless: true,
      cash: 600000,
      ownerValuation: 100000,
      boardTrust: 2,
      idleCashDays: 6,
      hasStarRepositioning: false,
      hasAnnexAcquired: false,
    });
    expect(idleSweep.sweptAmount).toBe(240000);
    expect(idleSweep.nextCash).toBe(360000);
    expect(idleSweep.nextOwnerValuation).toBe(220000);
    expect(idleSweep.nextBoardTrust).toBe(1);

    // 5. Star demand decay stops on purchase; Annex adds +20 rooms & queues 5 installments
    expect(getStarRepositioningDemandDecay({ isEndless: true, day: 31, hasStarRepositioning: false })).toBe(0);
    expect(getStarRepositioningDemandDecay({ isEndless: true, day: 51, hasStarRepositioning: false })).toBeCloseTo(0.3, 4);
    expect(getStarRepositioningDemandDecay({ isEndless: true, day: 71, hasStarRepositioning: false })).toBeCloseTo(0.45, 4);

    let heavyState: typeof base = {
      ...base,
      isEndless: true,
      phase: 'audit',
      day: 32,
      cash: 900000,
      facilityCondition: 60,
    };
    heavyState = gameReducer(heavyState, { type: 'BUY_STAR_REPOSITIONING' });
    expect(heavyState.hasStarRepositioning).toBe(true);
    expect(heavyState.facilityCondition).toBe(100);
    expect(heavyState.ownerValuation).toBe(ENDLESS_V2_BALANCE.starRepositioningValuationBonus);
    expect(getStarRepositioningDemandDecay(heavyState)).toBe(0);

    heavyState = gameReducer(heavyState, { type: 'ACQUIRE_ANNEX_BUILDING' });
    expect(heavyState.hasAnnexAcquired).toBe(true);
    expect(heavyState.ownerValuation).toBe(
      ENDLESS_V2_BALANCE.starRepositioningValuationBonus +
        ENDLESS_V2_BALANCE.annexDownPaymentValuationBonus,
    );
    expect(getTotalRooms(heavyState)).toBe(SCENARIOS.old_town.totalRooms + 20);
    expect(heavyState.deferredCashQueue.filter((i) => i.kind === 'annex_mortgage')).toHaveLength(5);

    // 6. OTA Terminator title locks OTA & boosts member demand / fair rate / CRM
    const termState = {
      ...base,
      isEndless: true,
      day: 45,
      activeEndlessTitles: ['ota_terminator'] as typeof base.activeEndlessTitles,
    };
    expect(isOtaLocked(termState)).toBe(true);
    expect(getEndlessTitleModifiers(termState).crmCostMultiplier).toBeCloseTo(1.3, 4);
    expect(getEffectiveBaseFairPrice(termState)).toBe(Math.round(base.fairPrice * 1.12));

    // 7. V3 save migration defaults cleanly
    const v3Mock = {
      ...base,
      day: 34,
      quarter: 2,
      isEndless: true,
      schedule: [...base.schedule, ...base.schedule],
    } as Record<string, unknown>;
    delete v3Mock.ownerValuation;
    delete v3Mock.boardTrust;
    delete v3Mock.rolling15dStats;
    delete v3Mock.activeEndlessTitles;
    const migrated = sanitizeSavedRun(v3Mock);
    expect(migrated).not.toBeNull();
    expect(migrated!.ownerValuation).toBe(0);
    expect(migrated!.boardTrust).toBe(ENDLESS_V2_BALANCE.initialBoardTrust);
    expect(migrated!.activeEndlessTitles).toEqual([]);
  });
});
