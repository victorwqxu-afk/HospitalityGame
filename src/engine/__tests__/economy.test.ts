import { describe, expect, it } from 'vitest';
import {
  AMENITY_CONFIG,
  AMENITY_EVENTS,
  DEFAULT_AMENITIES,
  getAmenityDailyEffects,
  getStarRepositioningEffectiveCost,
} from '../../data/amenities';
import { BRANCH_CONFIG, BRANCH_TARGETS } from '../../data/branchConfig';
import { getEndlessTitleModifiers } from '../../data/endlessTitles';
import { ENDLESS_MILESTONE_EVENTS } from '../../data/endlessV1';
import {
  applySoftCap,
  ENDLESS_V2_BALANCE,
  getStarRepositioningDemandDecay,
} from '../../data/endlessV2';
import { DEFAULT_FNB_STATE, FNB_CONFIG, FNB_EVENTS } from '../../data/fnbConfig';
import { PERSONAS } from '../../data/personas';
import { ROOM_UPGRADES, getRenovationClosedRooms, getRoomUpgradeBonuses } from '../../data/roomUpgrades';
import { SCENARIOS } from '../../data/scenarios';
import { sanitizeSavedRun } from '../../platform/mockAdapter';
import { useGameStore } from '../../store/useGameStore';
import { useMetaStore } from '../../store/useMetaStore';
import { evaluateAchievements } from '../achievements';
import {
  AUTO_OPERATE_MAX_SILENT_DAYS,
  computeAutoDailyAllocation,
  evaluateAutoCircuitBreaker,
} from '../autoOperateSystem';
import { evaluateDailyBoardKpi, evaluateIdleCashAssessment } from '../boardKpi';
import { createBranchFromTarget, getBranchExpansionQuote } from '../branchSystem';
import {
  BRIDGE_LOAN_PRINCIPAL,
  BRIDGE_LOAN_REPAY,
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
import { getExpansionBonuses, getHotelAssetValuation, getNextExpansionOffer, getTotalRooms } from '../expansions';
import { simulateFnbDaily } from '../fnbSystem';
import { createInitialGameState, gameReducer } from '../gameReducer';
import { buildFinalReport } from '../grading';
import {
  MAINTENANCE_BALANCE,
  calculateDailyEngineeringFee,
  calculateRepairCost,
  getMaintenanceAssetBreakdown,
} from '../maintenanceSystem';
import { MEMBER_APP_CONFIG, getMemberAppDailyItOpex, getMemberAppDevCost } from '../memberAppSystem';
import {
  MEMBER_SYSTEM_CONFIG,
  calculateMemberNightSettlement,
  canRunMemberPromo,
  evaluateDormantMemberDecay,
} from '../memberSystem';
import {
  OTA_WEIGHT_CONFIG,
  evaluateDailyOtaWeightUpdate,
  getEffectiveOtaExposure,
  getOtaCpcCost,
  getOtaGoldContractSignFee,
  getOtaQuotaWarningState,
} from '../otaWeightSystem';
import { generateNightReviews } from '../reviews';
import type { GameState } from '../types';

describe('RevPAR Tycoon Scenarios, Personas, Economy & Endless Mode', () => {
  it('injects all scenario parameters and applies scenario priceElasticity & reputationSensitivity formulas', () => {
    const ot = createInitialGameState(12345, { scenarioId: 'old_town', personaId: 'ota_bd' });
    expect(getTotalRooms(ot)).toBe(SCENARIOS.old_town.totalRooms);
    expect(ot.cash).toBe(SCENARIOS.old_town.initialCash);
    expect(ot.baseFcPerDay).toBe(SCENARIOS.old_town.dailyFixedCost);

    const vb = createInitialGameState(12345, { scenarioId: 'viral_boutique', personaId: 'influencer' });
    expect(getTotalRooms(vb)).toBe(SCENARIOS.viral_boutique.totalRooms);
    expect(vb.fairPrice).toBe(SCENARIOS.viral_boutique.initialFairPrice);
    expect(vb.memberPool).toBe(0);
    expect(vb.memberAppState.tier).toBe('none');
    expect(vb.memberAppState.pendingInitialMembers).toBe(
      SCENARIOS.viral_boutique.initialMemberPool + 50,
    );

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
    expect(audit.memberPerkCost).toBe(audit.memberSold * MEMBER_SYSTEM_CONFIG.memberPerkCostPerRoom);
    expect(audit.operatingProfit).toBe(
      Math.round(
        audit.revenue -
          audit.commission +
          audit.restaurantProfit +
          audit.branchProfit +
          audit.amenityRevenue -
          audit.vc -
          audit.fc -
          audit.memberPerkCost -
          audit.amenityOpex,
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

    // 3. Viral Vlogger: +50 pending members (activated upon Lite App), +30% decay, +25% review reply rating gain
    let inf = createInitialGameState(557, { scenarioId: 'old_town', personaId: 'influencer' });
    expect(inf.memberPool).toBe(0);
    expect(inf.memberAppState.pendingInitialMembers).toBe(SCENARIOS.old_town.initialMemberPool + 50);
    const std = createInitialGameState(557, { scenarioId: 'old_town', personaId: 'ota_bd' });
    const infDecay = simulateDaySettlement(inf, { adr: 300, otaQuota: 0, acceptGroup: false });
    const stdDecay = simulateDaySettlement(std, { adr: 300, otaQuota: 0, acceptGroup: false });
    expect(infDecay.audit.facilityConditionAfter).toBeLessThan(stdDecay.audit.facilityConditionAfter);

    const infRatingBefore = inf.rating;
    inf = gameReducer({ ...inf, phase: 'audit' }, { type: 'REPLY_GUEST_REVIEW', reviewIndex: 0 });
    expect(inf.rating).toBeGreaterThan(infRatingBefore);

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

    // Maintenance restores facility condition with POMEC dynamic pricing (¥2,400 at ¥0 CapEx)
    s = { ...s, phase: 'audit' };
    const baseRepairCost = calculateRepairCost(s, MAINTENANCE_RESTORE);
    expect(baseRepairCost).toBe(2400);
    s = gameReducer(s, { type: 'RUN_FACILITY_MAINTENANCE' });
    expect(s.cash).toBe(80000 - baseRepairCost);
    expect(s.facilityCondition).toBe(60 + MAINTENANCE_RESTORE);

    // Expansion upgrades & heavy-asset chain branch opening
    const roomOffer = getNextExpansionOffer(s, 'expand_rooms');
    s = gameReducer(s, { type: 'RUN_EXPANSION', expansionId: 'expand_rooms' });
    expect(getTotalRooms(s)).toBe(SCENARIOS.old_town.totalRooms + 5);
    expect(s.cash).toBe(80000 - baseRepairCost - roomOffer.cost);
    s = { ...s, cash: 600000 };
    s = gameReducer(s, {
      type: 'OPEN_BRANCH',
      targetId: 'university_town',
      financingMode: 'full_cash',
    });
    expect(s.branches).toHaveLength(1);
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
    let s = createInitialGameState(8888, { scenarioId: 'old_town', personaId: 'ota_bd', difficulty: 'standard' });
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
    const highNonStar = {
      ...base,
      ownedUpgrades: ['smart_laundry', 'vip_lounge', 'lobby_coffee'] as typeof base.ownedUpgrades,
      renovationLevel: 3,
      upgradedRoomCounts: { soft_decor: 30, sleep_core: 30, heavy_hardfit: 30 },
      amenities: { ...DEFAULT_AMENITIES, hasGym: true, poolTier: 'indoor_heated' as const },
      hasStarRepositioning: false,
    };
    const rawNonStarBonus =
      getRoomUpgradeBonuses(highNonStar, getTotalRooms(highNonStar)).fairPriceBonus +
      getExpansionBonuses(highNonStar).fairPriceBonus +
      AMENITY_CONFIG.gym.fairPriceBonus +
      AMENITY_CONFIG.poolIndoor.fairPriceBonus;
    expect(rawNonStarBonus).toBeGreaterThan(ENDLESS_V2_BALANCE.fairPriceBonusSoftCap);
    const fairBeforeStar = getEffectiveBaseFairPrice(highNonStar);
    const fairAfterStar = getEffectiveBaseFairPrice({ ...highNonStar, hasStarRepositioning: true });
    expect(fairBeforeStar).toBeLessThan(base.fairPrice + rawNonStarBonus + 60);
    // Star Repositioning (+¥180) is exempt from the 400 non-star soft cap
    expect(fairAfterStar - fairBeforeStar).toBe(ENDLESS_V2_BALANCE.starRepositioningFairPriceBonus);

    // 2. Compute Quarter Audit exact distribution (¥1M cash, ¥950k profit, ¥200k cushion, + CapEx 50% tax shield)
    const qAudit = computeQuarterAudit(
      {
        cash: 1000000,
        quarterlyNetProfit: 950000,
        quarterlyCapExSpent: 0,
        ownerValuation: 0,
        baseTotalRooms: 30,
        scenarioId: 'old_town',
      },
      1,
      2,
      31,
    );
    expect(qAudit.corporateTax).toBe(237500);
    expect(qAudit.cashAfterTax).toBe(762500);
    expect(qAudit.distributionToOwner).toBe(393750);
    expect(qAudit.retainedCash).toBe(368750);
    expect(qAudit.ownerValuationAfter).toBe(393750);

    const qAuditWithCapex = computeQuarterAudit(
      {
        cash: 1000000,
        quarterlyNetProfit: 950000,
        quarterlyCapExSpent: 400000,
        ownerValuation: 0,
        baseTotalRooms: 30,
        scenarioId: 'old_town',
      },
      1,
      2,
      31,
    );
    expect(qAuditWithCapex.corporateTax).toBe(187500); // 25% of (950k - 50% * 400k)

    // 3. Proportional costs: Q1 = 0, Q2 Endless charges turnoverRent/ffeReserve ONLY on room revenue (not SPA)
    const q1Settle = simulateDaySettlement(
      {
        ...base,
        memberPool: 150,
        memberAppState: { tier: 'v1_lite', devInProgress: null, pendingInitialMembers: 0 },
      },
      { adr: 300, otaQuota: 30, acceptGroup: false },
    );
    expect(q1Settle.audit.turnoverRent).toBe(0);
    expect(q1Settle.audit.ffeReserve).toBe(0);
    expect(q1Settle.audit.crmMaintenanceCost).toBe(0);

    const q2Settle = simulateDaySettlement(
      {
        ...base,
        isEndless: true,
        day: 35,
        quarter: 2,
        memberPool: 150,
        memberAppState: { tier: 'v1_lite', devInProgress: null, pendingInitialMembers: 0 },
        amenities: { ...DEFAULT_AMENITIES, hasSpa: true },
      },
      { adr: 300, otaQuota: 30, acceptGroup: false },
    );
    expect(q2Settle.audit.amenityRevenue).toBeGreaterThan(0);
    expect(q2Settle.audit.turnoverRent).toBe(
      Math.round(q2Settle.audit.revenue * ENDLESS_V2_BALANCE.turnoverRentRate),
    );
    expect(q2Settle.audit.ffeReserve).toBe(
      Math.round(q2Settle.audit.revenue * ENDLESS_V2_BALANCE.ffeReserveRate),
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
    expect(heavyState.deferredCashQueue.filter((i) => i.kind === 'annex_mortgage')).toHaveLength(
      ENDLESS_V2_BALANCE.annexInstallmentCount,
    );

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

    // 7. Legacy v3 save migration defaults cleanly and unlocks Lite App when day > 3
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
    delete v3Mock.memberAppState;
    const migrated = sanitizeSavedRun(v3Mock);
    expect(migrated).not.toBeNull();
    expect(migrated!.ownerValuation).toBe(0);
    expect(migrated!.boardTrust).toBe(ENDLESS_V2_BALANCE.initialBoardTrust);
    expect(migrated!.activeEndlessTitles).toEqual([]);
    expect(migrated!.memberAppState.tier).toBe('v1_lite');
  });

  it('Phase 1 Module 1: enforces member promo cooldown, quarter cap, tiered CAC, 95% pricing, perks, 100-night redemption, dormant churn & backlash', () => {
    let s = createInitialGameState(8101, { scenarioId: 'old_town', personaId: 'auditor' });
    s = {
      ...s,
      phase: 'audit',
      cash: 200000,
      memberPool: 20,
      memberAppState: { tier: 'v1_lite', devInProgress: null, pendingInitialMembers: 0 },
    };

    // <100 members -> 1.0x promo cost (600)
    const promoCheckLow = canRunMemberPromo(s, 600);
    expect(promoCheckLow.allowed).toBe(true);
    expect(promoCheckLow.costMultiplier).toBe(1.0);
    expect(promoCheckLow.cost).toBe(600);

    s = gameReducer(s, { type: 'RUN_MARKETING_ACTION', actionId: 'member_coupon' });
    expect(s.cash).toBe(199200);
    expect(s.memberPromoCooldown).toBe(7);
    expect(s.memberPromoCountQuarter).toBe(1);

    // Cooldown strictly blocks even on next day
    s = { ...s, marketingUsedToday: null };
    const blockedCd = canRunMemberPromo(s, 600);
    expect(blockedCd.allowed).toBe(false);
    expect(blockedCd.reason).toBe('cooldown');

    // Tiered CAC scaling & 3/quarter cap
    expect(canRunMemberPromo({ ...s, memberPromoCooldown: 0, memberPool: 150 }, 600).cost).toBe(1080);
    expect(canRunMemberPromo({ ...s, memberPromoCooldown: 0, memberPool: 320 }, 600).cost).toBe(1800);
    const capBlocked = canRunMemberPromo(
      { ...s, memberPromoCooldown: 0, memberPromoCountQuarter: 3 },
      600,
    );
    expect(capBlocked.allowed).toBe(false);
    expect(capBlocked.reason).toBe('quarter_limit');

    // >300 memberPool halves natural conversion vs <=300
    const belowCapSettle = simulateDaySettlement(
      { ...s, memberPool: 80, memberPromoCooldown: 0 },
      { adr: 300, otaQuota: 15, acceptGroup: false },
    );
    const aboveCapSettle = simulateDaySettlement(
      { ...s, memberPool: 320, memberPromoCooldown: 0 },
      { adr: 300, otaQuota: 15, acceptGroup: false },
    );
    expect(belowCapSettle.audit.memberSold).toBeGreaterThan(0);
    expect(aboveCapSettle.nextMemberPool - 320).toBeLessThanOrEqual(
      belowCapSettle.nextMemberPool - 80,
    );

    // 95% member discount + ¥15 perks (¥10 on V2) + 100-night Points Free-Room Redemption (cap 3)
    const redeemRes = calculateMemberNightSettlement({
      memberSold: 10,
      effectiveAdr: 300,
      prevMemberRoomNightsAcc: 95,
      memberCashflowFrozen: false,
    });
    expect(redeemRes.memberUnitPrice).toBe(285);
    expect(redeemRes.pointsFreeRooms).toBe(3); // Math.min(3, Math.floor(10 * 0.35))
    expect(redeemRes.paidMemberRooms).toBe(7);
    expect(redeemRes.memberRevenue).toBe(7 * 285);
    expect(redeemRes.pointsRedemptionLostRevenue).toBe(3 * 285);
    expect(redeemRes.memberPerkCost).toBe(150);
    expect(redeemRes.nextMemberRoomNightsAcc).toBe(5);

    // 10-day dormant decay (10% pool churn)
    const decayEval = evaluateDormantMemberDecay(100, 9, false);
    expect(decayEval.decayedMembers).toBe(10);
    expect(decayEval.nextMemberPool).toBe(90);
    expect(decayEval.nextDaysSincePromo).toBe(0);

    // <70% facility condition amplifies member negative rating drop by 1.5x
    const healthyRep = simulateDaySettlement(
      { ...s, memberPool: 40, rating: 4.5, facilityCondition: 88 },
      { adr: 450, otaQuota: 15, acceptGroup: false, staffMode: 'lean' },
    );
    const poorRep = simulateDaySettlement(
      { ...s, memberPool: 40, rating: 4.5, facilityCondition: 55 },
      { adr: 450, otaQuota: 15, acceptGroup: false, staffMode: 'lean' },
    );
    expect(poorRep.audit.ratingDelta).toBeLessThan(healthyRep.audit.ratingDelta);
  });

  it('Phase 1 Module 2: tracks OTA weight tiers, weekend/peak 2x drop, zero-sales check, recovery, CPC boost, 15d contract & personas', () => {
    const s = createInitialGameState(8202, { scenarioId: 'old_town', personaId: 'auditor' });
    expect(s.otaWeight).toBe(70);
    expect(getEffectiveOtaExposure(s).exposureMult).toBe(1.0);
    expect(getEffectiveOtaExposure({ ...s, otaWeight: 85 }).exposureMult).toBe(1.3);
    expect(getEffectiveOtaExposure({ ...s, otaWeight: 45 }).exposureMult).toBe(0.6);
    expect(getEffectiveOtaExposure({ ...s, otaWeight: 30 }).exposureMult).toBe(0.2);

    // Weekend 0% quota doubles drop (-24 instead of -12) & triggers manager alert
    const weekendSchedule = { ...s.schedule[0], isWeekend: true, conditionId: 'weekend' as const };
    const wkndDrop = evaluateDailyOtaWeightUpdate(s, {
      daySchedule: weekendSchedule,
      availableRooms: 30,
      effectiveOtaQuota: 0,
      otaSold: 0,
    });
    expect(wkndDrop.weightDelta).toBe(-24);
    expect(wkndDrop.alerts.length).toBeGreaterThan(0);

    // Warning preview levels (<35% amber, peak <30% red)
    const normalSchedule = {
      ...s.schedule[0],
      isWeekend: false,
      isPeakEvent: false,
      conditionId: 'weekday_normal' as const,
    };
    expect(getOtaQuotaWarningState(s, normalSchedule, 9, 30).level).toBe('low');
    expect(getOtaQuotaWarningState(s, weekendSchedule, 8, 30).level).toBe('peak_danger');

    // Fake quota zero sales for 3 days -> -3 weight
    const fakeRes = evaluateDailyOtaWeightUpdate(
      { ...s, highQuotaZeroOtaSalesStreak: 2 },
      { daySchedule: normalSchedule, availableRooms: 30, effectiveOtaQuota: 15, otaSold: 0 },
    );
    expect(fakeRes.weightDelta).toBe(-3);

    // ota_bd reduces drops by 0.75x and boosts gains by 1.5x
    const bdDrop = evaluateDailyOtaWeightUpdate(
      { ...s, personaId: 'ota_bd' },
      { daySchedule: weekendSchedule, availableRooms: 30, effectiveOtaQuota: 0, otaSold: 0 },
    );
    expect(bdDrop.weightDelta).toBe(-18);

    const bdGain = evaluateDailyOtaWeightUpdate(
      { ...s, personaId: 'ota_bd', otaWeight: 60 },
      { daySchedule: weekendSchedule, availableRooms: 30, effectiveOtaQuota: 20, otaSold: 10 },
    );
    expect(bdGain.weightDelta).toBe(9); // Math.round(6 * 1.5)

    // Tycoon stays frozen at 50 during Days 1-30 and unfreezes on Day 31+
    const tycoonDay1 = createInitialGameState(8202, { scenarioId: 'old_town', personaId: 'tycoon' });
    expect(getEffectiveOtaExposure(tycoonDay1).frozenByTycoon).toBe(true);
    expect(getEffectiveOtaExposure(tycoonDay1).effectiveWeight).toBe(50);
    expect(getEffectiveOtaExposure({ ...tycoonDay1, day: 31 }).frozenByTycoon).toBe(false);

    // CPC Boost (>=1.10x floor 3d + +8 weight + 7d CD) & 15d Gold Contract (sign fee, 65% floor, 15d CD)
    let act: typeof s = { ...s, phase: 'decision', cash: 50000, otaWeight: 40, inflationMultiplier: 1.12 };
    expect(getOtaCpcCost(act)).toBe(Math.round(OTA_WEIGHT_CONFIG.cpcBaseCost * 1.12));
    act = gameReducer(act, { type: 'BUY_OTA_CPC_BOOST' });
    expect(act.otaWeight).toBe(48);
    expect(act.otaCpcBoostDaysLeft).toBe(3);
    expect(getEffectiveOtaExposure(act).exposureMult).toBeCloseTo(1.1, 3);

    const cashBeforeGold = act.cash;
    const signFee = getOtaGoldContractSignFee(act);
    expect(signFee).toBe(Math.round(OTA_WEIGHT_CONFIG.goldContractSignFeeBase * 1.12));
    act = gameReducer(act, { type: 'SIGN_OTA_GOLD_CONTRACT' });
    expect(act.cash).toBe(cashBeforeGold - signFee);
    expect(act.otaGoldContractDaysLeft).toBe(15);
    expect(getEffectiveOtaExposure(act).effectiveWeight).toBe(85);
    expect(getEffectiveOtaExposure(act).commissionDelta).toBeCloseTo(-0.02, 4);
  });

  it('Phase 1 Module 3: calculates per-key room renovation batches, closure queues, and weighted fair rate / VC bonuses', () => {
    let s = createInitialGameState(8303, { scenarioId: 'old_town', personaId: 'auditor' });
    s = { ...s, phase: 'audit', day: 5, cash: 500000 };
    const totalRooms = getTotalRooms(s); // 30
    const baseFair = getEffectiveBaseFairPrice(s);

    // Soft decor: 0d closure -> immediate 5/30 weighted fair lift
    s = gameReducer(s, { type: 'START_ROOM_UPGRADE_BATCH', upgradeId: 'soft_decor', batch: 5 });
    expect(s.cash).toBe(500000 - 5 * ROOM_UPGRADES.soft_decor.costPerRoom);
    expect(s.upgradedRoomCounts.soft_decor).toBe(5);
    expect(getRenovationClosedRooms(s.renovationDowntimeQueue, s.day + 1, totalRooms)).toBe(0);
    expect(getEffectiveBaseFairPrice(s)).toBe(Math.round(baseFair + (25 * 5) / 30));

    // Sleep core: 10 rooms = -¥42,000, closes 10 rooms on Day 6, reopens on Day 7 with +95*(10/30) fair rate
    const preSleepCash = s.cash;
    const preSleepFair = getEffectiveBaseFairPrice(s);
    s = gameReducer(s, { type: 'START_ROOM_UPGRADE_BATCH', upgradeId: 'sleep_core', batch: 10 });
    expect(s.cash).toBe(preSleepCash - 42000);
    s = gameReducer(s, { type: 'ADVANCE_NEXT_DAY' });
    expect(s.day).toBe(6);
    expect(getRenovationClosedRooms(s.renovationDowntimeQueue, s.day, totalRooms)).toBe(10);
    expect(estimateDecisionPreview(s, s.currentDecision).availableRooms).toBe(totalRooms - 10);

    // Finish Day 6 -> advance to Day 7 when rooms reopen
    s = gameReducer(s, { type: 'PROCEED_TO_DECISION' });
    s = gameReducer(s, { type: 'CONFIRM_DECISION' });
    s = gameReducer(s, { type: 'RESOLVE_EVENT_CHOICE', choiceId: s.currentEvent!.choices[0].id, usedAd: false });
    s = gameReducer(s, { type: 'PROCEED_TO_AUDIT' });
    s = gameReducer(s, { type: 'ADVANCE_NEXT_DAY' });
    expect(s.day).toBe(7);
    expect(s.upgradedRoomCounts.sleep_core).toBe(10);
    expect(getRenovationClosedRooms(s.renovationDowntimeQueue, s.day, totalRooms)).toBe(0);
    expect(getEffectiveBaseFairPrice(s)).toBe(Math.round(preSleepFair + (95 * 10) / 30));

    // Heavy hardfit: 15/30 rooms => -17.5% VC ratio & soundproofing immunity
    const halfHard = getRoomUpgradeBonuses(
      { upgradedRoomCounts: { heavy_hardfit: 15 } },
      30,
    );
    expect(halfHard.vcMultiplier).toBeCloseTo(0.825, 4);
    expect(halfHard.immuneNoise).toBe(true);
  });

  it('Phase 1 Module 4: models gym, counter-cyclical SPA, pool tiers, public monthly pass trade-off & events', () => {
    let s = createInitialGameState(8404, { scenarioId: 'old_town', personaId: 'ota_bd' });
    s = { ...s, phase: 'audit', isEndless: true, cash: 2_000_000 };

    // Build Gym, lowers Star Repositioning cost by ¥50k and Board brand threshold to 3.8★
    s = gameReducer(s, { type: 'BUILD_AMENITY', amenityId: 'gym' });
    expect(s.amenities.hasGym).toBe(true);
    expect(getStarRepositioningEffectiveCost(s)).toBe(ENDLESS_V2_BALANCE.starRepositioningCost - 50000);
    const gymKpi = evaluateDailyBoardKpi(
      s,
      { grossRevenue: 10000, operatingProfit: 50000 },
      3.85,
      90,
    );
    expect(gymKpi.brandRedlineDays).toBe(0);

    // Build SPA & verify rainy counter-cyclical conversion vs sunny normal conversion
    s = gameReducer(s, { type: 'BUILD_AMENITY', amenityId: 'spa' });
    const sunnyWeekday = {
      ...s.schedule[0],
      weather: 'sunny' as const,
      isWeekend: false,
      conditionId: 'weekday_normal' as const,
    };
    const rainyWeekday = {
      ...s.schedule[0],
      weather: 'rain' as const,
      isWeekend: false,
      conditionId: 'weekday_rain' as const,
    };
    const sunEffects = getAmenityDailyEffects(s, sunnyWeekday, 20);
    const rainEffects = getAmenityDailyEffects(s, rainyWeekday, 20);
    expect(sunEffects.spaRevenue).toBe(
      Math.round(20 * AMENITY_CONFIG.spa.normalConversion * AMENITY_CONFIG.spa.spendPerGuest),
    );
    expect(rainEffects.isSpaCounterCyclical).toBe(true);
    expect(rainEffects.spaRevenue).toBe(
      Math.round(
        20 * AMENITY_CONFIG.spa.counterCyclicalConversion * AMENITY_CONFIG.spa.spendPerGuest,
      ),
    );

    // Build Outdoor Pool, rain = 0 pool demand bonus but daily OpEx still charged; upgrade to Indoor Heated
    s = gameReducer(s, { type: 'BUILD_AMENITY', amenityId: 'pool_outdoor' });
    expect(s.amenities.poolTier).toBe('outdoor');
    const outRain = getAmenityDailyEffects(s, rainyWeekday, 20);
    expect(outRain.demandDelta).toBeCloseTo(AMENITY_CONFIG.gym.weekdayDemandBonus, 4);
    expect(outRain.dailyOpex).toBe(
      AMENITY_CONFIG.gym.dailyOpex +
        AMENITY_CONFIG.spa.dailyOpex +
        AMENITY_CONFIG.poolOutdoor.dailyOpex,
    );

    // Public Monthly Pass toggles
    s = gameReducer(s, { type: 'TOGGLE_AMENITY_PUBLIC_PASS', target: 'gym_public_pass' });
    s = gameReducer(s, { type: 'TOGGLE_AMENITY_PUBLIC_PASS', target: 'pool_public_pass' });
    const passFx = getAmenityDailyEffects(s, sunnyWeekday, 20);
    expect(passFx.publicPassRevenue).toBe(
      AMENITY_CONFIG.gym.publicPassRevenue + AMENITY_CONFIG.poolOutdoor.publicPassRevenue,
    );
    expect(passFx.publicPassRatingDelta).toBeCloseTo(
      AMENITY_CONFIG.gym.publicPassRatingDelta + AMENITY_CONFIG.poolOutdoor.publicPassRatingDelta,
      4,
    );

    const preIndCash = s.cash;
    s = gameReducer(s, { type: 'BUILD_AMENITY', amenityId: 'pool_indoor' });
    expect(s.amenities.poolTier).toBe('indoor_heated');
    expect(s.cash).toBe(preIndCash - AMENITY_CONFIG.poolIndoor.upgradeFromOutdoorCapex);

    // Amenity events obey semi-transparent riskHint & become eligible
    expect(AMENITY_EVENTS).toHaveLength(3);
    for (const ev of AMENITY_EVENTS) {
      for (const c of ev.choices) {
        expect(c.riskHint?.zh ?? '').not.toMatch(/[+-]¥?\d/);
      }
    }
    const pickedPool = Array.from(
      { length: 24 },
      (_, idx) => pickDailyEvent({ ...s, day: s.day + idx, rngState: 12345 + idx * 7919 }).event.id,
    );
    expect(pickedPool.some((id) => AMENITY_EVENTS.some((ev) => ev.id === id))).toBe(true);
  });

  it('Phase 1 Module 5: safely migrates v4 saves lacking Phase 1 fields into v6 defaults', () => {
    const base = createInitialGameState(9505, { scenarioId: 'old_town', personaId: 'ota_bd' });
    const v4Mock = { ...base, cash: 123456 } as Record<string, unknown>;
    delete v4Mock.otaWeight;
    delete v4Mock.memberPromoCooldown;
    delete v4Mock.memberPromoCountQuarter;
    delete v4Mock.memberRoomNightsAcc;
    delete v4Mock.daysSinceLastMemberPromo;
    delete v4Mock.upgradedRoomCounts;
    delete v4Mock.renovationDowntimeQueue;
    delete v4Mock.amenities;

    const migrated = sanitizeSavedRun(v4Mock);
    expect(migrated).not.toBeNull();
    expect(migrated!.otaWeight).toBe(OTA_WEIGHT_CONFIG.initialWeight);
    expect(migrated!.memberPromoCooldown).toBe(0);
    expect(migrated!.memberPromoCountQuarter).toBe(0);
    expect(migrated!.memberRoomNightsAcc).toBe(0);
    expect(migrated!.upgradedRoomCounts).toEqual({});
    expect(migrated!.renovationDowntimeQueue).toEqual([]);
    expect(migrated!.amenities).toEqual(DEFAULT_AMENITIES);
  });

  it('Phase 2 Modules 0-5: covers rebalance, v6 legacy migration, Member App R&D, F&B, Branch expansion/disposal, POMEC & Auto-Operate', () => {
    // 1. P0 Rebalance checks: Member cost < 18% OTA, Gold cooldown after expiry, Annex positive interest, wear cap <= 5.5
    const memberUnit = Math.round(350 * MEMBER_SYSTEM_CONFIG.memberPriceDiscountRate);
    const effectiveMemberCostRate = (350 - memberUnit + MEMBER_SYSTEM_CONFIG.memberPerkCostPerRoom) / 350;
    expect(effectiveMemberCostRate).toBeLessThan(0.18);
    expect(ENDLESS_V2_BALANCE.annexInstallmentCount * ENDLESS_V2_BALANCE.annexInstallmentAmount).toBeGreaterThan(
      ENDLESS_V2_BALANCE.annexMortgagePrincipal,
    );

    const goldState = createInitialGameState(9701, { scenarioId: 'old_town', personaId: 'ota_bd' });
    const postGold = gameReducer(
      { ...goldState, cash: 50000, phase: 'decision' },
      { type: 'SIGN_OTA_GOLD_CONTRACT' },
    );
    expect(postGold.otaGoldContractCooldownDays).toBe(0);
    let expiring: GameState = { ...postGold, otaGoldContractDaysLeft: 1, phase: 'audit' };
    expiring = gameReducer(expiring, { type: 'ADVANCE_NEXT_DAY' });
    expect(expiring.otaGoldContractDaysLeft).toBe(0);
    expect(expiring.otaGoldContractCooldownDays).toBe(OTA_WEIGHT_CONFIG.goldContractCooldownDays);
    const blockedRenew = gameReducer({ ...expiring, phase: 'decision' }, { type: 'SIGN_OTA_GOLD_CONTRACT' });
    expect(blockedRenew.otaGoldContractDaysLeft).toBe(0);

    // 2. Lossless legacy v5 -> v6 migration (branchCount, restaurantLevel, removed upgrades)
    const legacyRun = createInitialGameState(9702, { scenarioId: 'old_town', personaId: 'auditor' });
    const legacyRaw = {
      ...legacyRun,
      day: 12,
      branchCount: 2,
      restaurantLevel: 1,
      ownedUpgrades: ['direct_miniapp', 'mattress', 'soundproofing', 'smart_laundry'],
    } as Record<string, unknown>;
    delete legacyRaw.branches;
    delete legacyRaw.fnbState;
    delete legacyRaw.memberAppState;
    const migratedV6 = sanitizeSavedRun(legacyRaw)!;
    expect(migratedV6.branches).toHaveLength(2);
    expect(migratedV6.branches[0].currentRooms).toBe(BRANCH_CONFIG.legacyMigratedRooms);
    expect(migratedV6.branches[0].rampUpDaysLeft).toBe(0);
    expect(migratedV6.branchCount).toBe(0);
    expect(migratedV6.fnbState.built).toBe(true);
    expect(migratedV6.fnbState.positioning).toBe(DEFAULT_FNB_STATE.positioning);
    expect(migratedV6.memberAppState.tier).toBe('v1_lite');
    expect(migratedV6.upgradedRoomCounts.sleep_core).toBe(30);
    expect(migratedV6.upgradedRoomCounts.heavy_hardfit).toBe(30);
    expect(migratedV6.ownedUpgrades).toEqual(['smart_laundry']);

    // 3. Member App Pre-requisite Gate (none -> v1_lite -> v2_native)
    let inf = createInitialGameState(9703, { scenarioId: 'old_town', personaId: 'influencer' });
    expect(getMemberAppDevCost('v1_lite', 'none', 'influencer')).toBe(
      Math.round(MEMBER_APP_CONFIG.v1_lite.devCost * MEMBER_APP_CONFIG.v1_lite.influencerDiscountMult),
    );
    expect(getMemberAppDailyItOpex({ memberAppState: { tier: 'none', devInProgress: null, pendingInitialMembers: 0 } })).toBe(0);
    inf = gameReducer({ ...inf, phase: 'audit' }, { type: 'START_MEMBER_APP_DEV', targetTier: 'v1_lite' });
    expect(inf.memberAppState.devInProgress?.targetTier).toBe('v1_lite');
    // Day 2 & Day 3 transitions complete 2-day V1 build and inject pendingInitialMembers capped at 120
    inf = gameReducer(inf, { type: 'ADVANCE_NEXT_DAY' });
    inf = { ...inf, phase: 'audit' };
    inf = gameReducer(inf, { type: 'ADVANCE_NEXT_DAY' });
    expect(inf.memberAppState.tier).toBe('v1_lite');
    expect(inf.memberPool).toBe(SCENARIOS.old_town.initialMemberPool + 50);
    expect(inf.memberAppJustLaunchedDay).toBe(inf.day);
    expect(getMemberAppDailyItOpex(inf)).toBe(MEMBER_APP_CONFIG.v1_lite.dailyItOpex);

    // 4. F&B Restaurant build, fresh spoilage, room bundle & TRevPAR
    let fnb = createInitialGameState(9704, { scenarioId: 'old_town', personaId: 'ota_bd' });
    fnb = { ...fnb, cash: 500000, phase: 'audit' };
    fnb = gameReducer(fnb, { type: 'BUILD_FNB_RESTAURANT' });
    expect(fnb.cash).toBe(500000 - FNB_CONFIG.buildCapEx);
    expect(fnb.fnbState.constructionDaysLeft).toBe(FNB_CONFIG.buildDays);
    for (let i = 0; i < FNB_CONFIG.buildDays; i++) {
      fnb = { ...fnb, phase: 'audit' };
      fnb = gameReducer(fnb, { type: 'ADVANCE_NEXT_DAY' });
    }
    expect(fnb.fnbState.built).toBe(true);
    const rainySchedule = { ...fnb.schedule[0], weather: 'extreme' as const, conditionId: 'weekday_rain' as const };
    const fnbRes = simulateFnbDaily(
      { ...fnb, fnbState: { ...fnb.fnbState, positioning: 'bistro', ingredientMode: 'fresh' } },
      rainySchedule,
      2,
      30,
    );
    expect(fnbRes.fnbSpoilageLoss).toBeGreaterThan(0);
    expect(FNB_EVENTS.length).toBeGreaterThanOrEqual(2);

    // 5. Chain Branches opening, +10R expansion (with 51% JV share), and fire-sale disposal
    let brState = createInitialGameState(9705, { scenarioId: 'old_town', personaId: 'auditor' });
    brState = { ...brState, cash: 1_000_000, phase: 'audit' };
    brState = gameReducer(brState, {
      type: 'OPEN_BRANCH',
      targetId: BRANCH_TARGETS[0].id,
      financingMode: 'joint_venture',
    });
    const jvBranch = brState.branches[0];
    expect(jvBranch.equityRatio).toBe(0.51);
    const quote1 = getBranchExpansionQuote(jvBranch);
    expect(quote1.playerCost).toBe(Math.round(150000 * 0.51));
    brState = gameReducer(brState, { type: 'START_BRANCH_EXPANSION', branchId: jvBranch.id });
    expect(brState.branches[0].expansionInProgress?.daysLeft).toBe(BRANCH_CONFIG.expandBuildDays);
    const loanBranch = createBranchFromTarget(BRANCH_TARGETS[0].id, 'bank_loan', 10, [])!.branch;
    brState = { ...brState, branches: [loanBranch], pendingBranchDisposalId: loanBranch.id };
    const preDisposalCash = brState.cash;
    brState = gameReducer(brState, {
      type: 'RESOLVE_BRANCH_DISPOSAL',
      branchId: loanBranch.id,
      option: 'fire_sale',
    });
    expect(brState.branches).toHaveLength(0);
    expect(brState.cash).toBe(
      preDisposalCash +
        Math.round(loanBranch.totalInvestedCapEx * BRANCH_CONFIG.fireSaleSalvageRatio) -
        loanBranch.remainingLoanDebt,
    );

    // 6. POMEC exact weighted CapEx check (¥2,400 @ ¥0 -> ¥11,160 repair / ¥365 daily @ ¥730,000 weighted, ignoring branches/App)
    let pom = createInitialGameState(9706, { scenarioId: 'old_town', personaId: 'ota_bd' });
    expect(calculateRepairCost(pom, 20)).toBe(2400);
    expect(calculateDailyEngineeringFee(pom)).toBe(0);
    pom = { ...pom, cash: 3_000_000, isEndless: true, day: 35, quarter: 2, phase: 'audit' };
    pom = gameReducer(pom, { type: 'START_ROOM_UPGRADE_BATCH', upgradeId: 'sleep_core', batch: 10 }); // 42k * 1.0
    pom = gameReducer(pom, { type: 'BUILD_FNB_RESTAURANT' }); // 120k * 1.0
    pom = gameReducer(pom, { type: 'BUILD_AMENITY', amenityId: 'pool_outdoor' }); // 160k * 1.3 = 208k
    pom = gameReducer(pom, { type: 'BUY_STAR_REPOSITIONING' }); // 450k * 0.8 = 360k
    const breakdown = getMaintenanceAssetBreakdown(pom);
    expect(breakdown.weightedCapEx).toBe(730000);
    expect(calculateRepairCost(pom, 20)).toBe(11160);
    expect(calculateDailyEngineeringFee(pom)).toBe(365);
    expect(MAINTENANCE_BALANCE.baseCostPerPoint).toBe(120);
    // Branches & Member App must not alter POMEC
    pom = gameReducer(pom, { type: 'OPEN_BRANCH', targetId: BRANCH_TARGETS[0].id, financingMode: 'full_cash' });
    pom = gameReducer(pom, { type: 'START_MEMBER_APP_DEV', targetTier: 'v1_lite' });
    expect(getMaintenanceAssetBreakdown(pom).weightedCapEx).toBe(730000);
    expect(calculateRepairCost(pom, 20)).toBe(11160);

    // 7. Auto-Operate allocation & Circuit Breakers
    const autoBase = createInitialGameState(9707, { scenarioId: 'old_town', personaId: 'ota_bd' });
    const lockedAlloc = computeAutoDailyAllocation(
      { ...autoBase, day: 5, currentDecision: { adr: 320, otaQuota: 15, acceptGroup: false, staffMode: 'standard' } },
      { roomPrice: 320, otaShareRatio: 0.5, staffMode: 'standard' },
    );
    expect(lockedAlloc.decision.otaQuota).toBe(30); // appLocked forces 100% OTA
    expect(AUTO_OPERATE_MAX_SILENT_DAYS).toBe(7);

    const lowCondAlert = evaluateAutoCircuitBreaker({
      ...autoBase,
      day: 6,
      autoOperateEnabled: true,
      facilityCondition: 55,
      cash: 50000,
    });
    expect(lowCondAlert.triggered).toBe(true);
    expect(lowCondAlert.reason).toBe('low_facility');

    const appLaunchAlert = evaluateAutoCircuitBreaker({
      ...autoBase,
      day: 6,
      autoOperateEnabled: true,
      memberAppJustLaunchedDay: 6,
      cash: 50000,
    });
    expect(appLaunchAlert.triggered).toBe(true);
    expect(appLaunchAlert.reason).toBe('member_app_launched');
  });
});


