import { evaluateAchievements } from '../achievements';
import { describe, expect, it } from 'vitest';
import {
  BRIDGE_LOAN_PRINCIPAL,
  BRIDGE_LOAN_REPAY,
  DAY15_RENT_AMOUNT,
  INITIAL_FC_PER_DAY,
  INITIAL_VC_PER_ROOM,
  MAX_DAYS,
  OTA_COMMISSION_RATE,
  REVIVAL_CASH_AMOUNT,
  TOTAL_ROOMS,
} from '../constants';
import {
  estimateDecisionPreview,
  getMarketFairPrice,
  simulateDaySettlement,
} from '../economy';
import { DAILY_EVENTS, resolveEventChoice } from '../events';
import {
  getHotelAssetValuation,
  getNextExpansionOffer,
  getTotalRooms,
} from '../expansions';
import { createInitialGameState, gameReducer } from '../gameReducer';
import { buildFinalReport } from '../grading';
import { generateNightReviews } from '../reviews';
import { sanitizeSavedRun } from '../../platform/mockAdapter';

describe('Hospitality Economy & State Machine', () => {
  it('computes exact Revenue, OTA Commission, VC, FC, Profit, and RevPAR math', () => {
    const state = createInitialGameState(12345);
    const { audit } = simulateDaySettlement(state, {
      adr: 300,
      otaQuota: 30,
      acceptGroup: false,
    });

    expect(audit.roomsSold).toBe(audit.groupSold + audit.otaSold + audit.memberSold);
    expect(audit.revenue).toBe(audit.groupRevenue + audit.otaRevenue + audit.memberRevenue);
    expect(audit.commission).toBe(Math.round(audit.otaRevenue * OTA_COMMISSION_RATE));
    expect(audit.vc).toBe(audit.roomsSold * INITIAL_VC_PER_ROOM);
    expect(audit.fc).toBe(INITIAL_FC_PER_DAY);
    expect(audit.operatingProfit).toBe(
      Math.round(audit.revenue - audit.commission - audit.vc - audit.fc),
    );
    expect(audit.revPAR).toBe(Math.round(audit.revenue / TOTAL_ROOMS));
    expect(audit.occ).toBeCloseTo(audit.roomsSold / TOTAL_ROOMS, 6);
  });

  it('rewards aggressive peak pricing on concert nights while penalizing extreme gouging', () => {
    let state = createInitialGameState(2026);
    // Day 26 is guaranteed to be a concert night in calendar.ts
    state = {
      ...state,
      day: 26,
      rating: 4.1,
      memberPool: 14,
    };

    const concertDay = state.schedule[25];
    expect(concertDay.conditionId).toBe('concert');

    const marketFair = getMarketFairPrice(state, concertDay);
    expect(marketFair).toBeGreaterThan(400);

    const lowPrice = simulateDaySettlement(state, {
      adr: 320,
      otaQuota: 30,
      acceptGroup: false,
    });
    const smartPeak = simulateDaySettlement(state, {
      adr: 540,
      otaQuota: 14,
      acceptGroup: false,
    });
    const extremeGouge = simulateDaySettlement(state, {
      adr: 890,
      otaQuota: 30,
      acceptGroup: false,
    });

    expect(smartPeak.audit.operatingProfit).toBeGreaterThan(lowPrice.audit.operatingProfit);
    expect(extremeGouge.audit.ratingDelta).toBeLessThan(-0.1);
  });

  it('penalizes aggressive discount dumping on rating and long-term fairPrice anchor', () => {
    const state = createInitialGameState(777);
    const settled = simulateDaySettlement(state, {
      adr: 200, // well below 300 * 0.85 = 255
      otaQuota: 30,
      acceptGroup: false,
    });

    expect(settled.audit.ratingDelta).toBeLessThan(0);
    expect(settled.nextFairPrice).toBeLessThan(state.fairPrice);
  });

  it('models OTA-books-first channel waterfall so capping OTA saves commission when memberPool is strong', () => {
    const state = {
      ...createInitialGameState(999),
      day: 26, // concert peak
      rating: 4.3,
      memberPool: 16,
    };

    const uncapped = simulateDaySettlement(state, {
      adr: 460,
      otaQuota: 30,
      acceptGroup: false,
    });
    const controlled = simulateDaySettlement(state, {
      adr: 460,
      otaQuota: 14,
      acceptGroup: false,
    });

    expect(uncapped.audit.memberTurnedAway).toBeGreaterThan(0);
    expect(controlled.audit.memberSold).toBeGreaterThan(uncapped.audit.memberSold);
    expect(controlled.audit.commission).toBeLessThan(uncapped.audit.commission);
    expect(controlled.audit.operatingProfit).toBeGreaterThan(uncapped.audit.operatingProfit);
    expect(controlled.audit.memberTurnedAway).toBe(0);
    expect(controlled.audit.coachingTip).toBeUndefined();
    expect(uncapped.audit.coachingTip).toBeTruthy();
  });

  it('triggers Day 10, Day 15 (-8000 rent), Day 25 milestones and handles bankruptcy + 1-time revival', () => {
    let s = createInitialGameState(555);
    expect(s.schedule[9].milestoneId).toBe('day10_inspection');
    expect(s.schedule[14].milestoneId).toBe('day15_rent');
    expect(s.schedule[24].milestoneId).toBe('day25_festival');

    // Simulate reaching Day 15 with low cash -> triggers bankruptcy pending modal
    s = {
      ...s,
      day: 15,
      cash: 2500,
      phase: 'decision',
    };
    s = gameReducer(s, { type: 'CONFIRM_DECISION' });
    expect(s.phase).toBe('event');
    expect(s.currentEvent?.milestoneId).toBe('day15_rent');

    const payFull = s.currentEvent!.choices[0];
    s = gameReducer(s, { type: 'RESOLVE_EVENT_CHOICE', choiceId: payFull.id, usedAd: false });
    expect(s.phase).toBe('audit');
    expect(s.lastAudit?.eventCashDelta).toBe(-DAY15_RENT_AMOUNT);
    expect(s.cash).toBeLessThan(0);
    expect(s.pendingBankruptcy).toBe(true);

    // 1-time ad revival injects +6000
    const cashBeforeRevive = s.cash;
    s = gameReducer(s, { type: 'REVIVE_WITH_AD' });
    expect(s.revivalUsed).toBe(true);
    expect(s.cash).toBe(cashBeforeRevive + REVIVAL_CASH_AMOUNT);
    expect(s.pendingBankruptcy).toBe(false);

    // Subsequent bankruptcy cannot revive a second time
    s = {
      ...s,
      pendingBankruptcy: true,
      cash: -500,
    };
    const afterSecondReviveAttempt = gameReducer(s, { type: 'REVIVE_WITH_AD' });
    expect(afterSecondReviveAttempt.pendingBankruptcy).toBe(true);
    const gameover = gameReducer(afterSecondReviveAttempt, { type: 'ACCEPT_BANKRUPTCY' });
    expect(gameover.phase).toBe('gameover');
  });

  it('supports room expansion, renovation upgrades, Western restaurant, and branch dividends', () => {
    const baseState = {
      ...createInitialGameState(2027),
      phase: 'audit' as const,
      cash: 80000,
      rating: 4.5,
      memberPool: 12,
    };

    // Enforces reputation requirement before opening first branch when rating is too low
    const lowRatingState = { ...baseState, rating: 3.4 };
    const lockedBranch = getNextExpansionOffer(lowRatingState, 'open_branch');
    expect(lockedBranch.lockReason).toBeTruthy();
    expect(gameReducer(lowRatingState, { type: 'RUN_EXPANSION', expansionId: 'open_branch' })).toBe(
      lowRatingState,
    );

    const fairBefore = getMarketFairPrice(baseState, baseState.schedule[0]);

    // Purchase all 4 expansion tracks
    const roomOffer = getNextExpansionOffer(baseState, 'expand_rooms');
    let expanded = gameReducer(baseState, { type: 'RUN_EXPANSION', expansionId: 'expand_rooms' });
    expect(expanded.extraRooms).toBeGreaterThan(0);
    expect(getTotalRooms(expanded)).toBe(TOTAL_ROOMS + expanded.extraRooms);
    expect(expanded.cash).toBe(baseState.cash - roomOffer.cost);

    expanded = gameReducer(expanded, { type: 'RUN_EXPANSION', expansionId: 'renovate_rooms' });
    expect(expanded.renovationLevel).toBe(1);
    expect(getMarketFairPrice(expanded, expanded.schedule[0])).toBeGreaterThan(fairBefore);

    expanded = gameReducer(expanded, { type: 'RUN_EXPANSION', expansionId: 'upgrade_restaurant' });
    expect(expanded.restaurantLevel).toBe(1);

    expanded = gameReducer(expanded, { type: 'RUN_EXPANSION', expansionId: 'open_branch' });
    expect(expanded.branchCount).toBe(1);

    const { audit } = simulateDaySettlement(expanded, {
      adr: 340,
      otaQuota: getTotalRooms(expanded),
      acceptGroup: false,
    });

    expect(audit.totalRooms).toBe(getTotalRooms(expanded));
    expect(audit.restaurantProfit).toBeGreaterThan(0);
    expect(audit.branchProfit).toBeGreaterThan(0);
    expect(audit.operatingProfit).toBe(
      Math.round(
        audit.revenue -
          audit.commission -
          audit.vc -
          audit.fc +
          audit.restaurantProfit +
          audit.branchProfit,
      ),
    );

    const report = buildFinalReport({ ...expanded, phase: 'victory', history: [audit] });
    expect(report.assetValuation).toBe(getHotelAssetValuation(expanded));
    expect(report.assetValuation).toBeGreaterThan(0);
    expect(report.totalWealth).toBe(report.endingCash + report.assetValuation);
    expect(report.totalRooms).toBe(getTotalRooms(expanded));
    expect(report.branchCount).toBe(1);
    expect(report.restaurantLevel).toBe(1);
  });

  it('sanitizes corrupted saves, recovers phase soft-locks, and prevents NaN when 0 rooms available', () => {
    const valid = createInitialGameState(333);

    expect(sanitizeSavedRun(null)).toBeNull();
    expect(sanitizeSavedRun({ ...valid, cash: Number.NaN })).toBeNull();
    expect(sanitizeSavedRun({ ...valid, day: 0 })).toBeNull();
    expect(sanitizeSavedRun({ ...valid, schedule: [] })).toBeNull();

    // Missing currentEvent in event phase recovers cleanly to decision phase
    const brokenEventSave = {
      ...valid,
      phase: 'event',
      currentEvent: null,
      extraRooms: undefined,
      currentDecision: { adr: Number.NaN, otaQuota: 999, acceptGroup: false },
    };
    const recoveredEvent = sanitizeSavedRun(brokenEventSave);
    expect(recoveredEvent).not.toBeNull();
    expect(recoveredEvent!.phase).toBe('decision');
    expect(recoveredEvent!.extraRooms).toBe(0);
    expect(Number.isFinite(recoveredEvent!.currentDecision.adr)).toBe(true);
    expect(recoveredEvent!.currentDecision.otaQuota).toBe(30);

    // Missing lastAudit in audit phase recovers cleanly to morning phase
    const brokenAudit = sanitizeSavedRun({ ...valid, phase: 'audit', lastAudit: null });
    expect(brokenAudit?.phase).toBe('morning');

    // 0 available rooms + non-finite decision values produce zero NaNs
    const zeroRoomsState = {
      ...valid,
      activeBuffs: [
        {
          id: 'full_closure',
          label: '停业整顿',
          description: '全店客房维修',
          remainingDays: 2,
          unavailableRooms: 60,
        },
      ],
    };
    const preview = estimateDecisionPreview(zeroRoomsState, {
      adr: Number.NaN,
      otaQuota: Number.NaN,
      acceptGroup: true,
    });
    expect(preview.availableRooms).toBe(0);
    expect(Number.isFinite(preview.estProfitLow)).toBe(true);
    expect(Number.isFinite(preview.estOccHigh)).toBe(true);

    const { audit, nextCash } = simulateDaySettlement(zeroRoomsState, {
      adr: Number.NaN,
      otaQuota: Number.NaN,
      acceptGroup: false,
    });
    expect(audit.roomsSold).toBe(0);
    expect(Number.isFinite(audit.operatingProfit)).toBe(true);
    expect(Number.isFinite(nextCash)).toBe(true);
  });

  it('models lean vs standard vs premium staffing trade-offs accurately', () => {
    const offPeakState = {
      ...createInitialGameState(404),
      day: 1,
      rating: 3.3,
    };
    const std = simulateDaySettlement(offPeakState, {
      adr: 300,
      otaQuota: 30,
      acceptGroup: false,
      staffMode: 'standard',
    });
    const lean = simulateDaySettlement(offPeakState, {
      adr: 300,
      otaQuota: 30,
      acceptGroup: false,
      staffMode: 'lean',
    });
    expect(std.audit.occ).toBeLessThan(0.72);
    expect(lean.audit.fc).toBe(std.audit.fc - 450);
    expect(lean.audit.staffCostDelta).toBe(-450);
    expect(lean.audit.ratingDelta).toBe(std.audit.ratingDelta);

    // High occupancy peak day: lean triggers housekeeping penalty while premium adds rating & conversion
    const peakState = {
      ...createInitialGameState(2026),
      day: 26, // concert night
      rating: 4.0,
      memberPool: 10,
      ownedUpgrades: ['mattress', 'smart_laundry'] as Array<'mattress' | 'smart_laundry'>,
    };
    const peakStd = simulateDaySettlement(peakState, {
      adr: 400,
      otaQuota: 30,
      acceptGroup: false,
      staffMode: 'standard',
    });
    const peakLean = simulateDaySettlement(peakState, {
      adr: 400,
      otaQuota: 30,
      acceptGroup: false,
      staffMode: 'lean',
    });
    const peakPremium = simulateDaySettlement(peakState, {
      adr: 400,
      otaQuota: 30,
      acceptGroup: false,
      staffMode: 'premium',
    });

    expect(peakLean.audit.occ).toBeGreaterThanOrEqual(0.72);
    expect(peakLean.audit.ratingBreakdown.some((r) => r.label.includes('精简'))).toBe(true);
    expect(peakLean.audit.ratingDelta).toBeLessThan(peakStd.audit.ratingDelta);

    expect(peakPremium.audit.fc).toBe(peakStd.audit.fc + 550);
    expect(peakPremium.audit.ratingBreakdown.some((r) => r.label.includes('金牌管家'))).toBe(true);
    expect(peakPremium.audit.memberPoolDelta).toBeGreaterThan(peakStd.audit.memberPoolDelta);
  });

  it('generates context-aware night reviews and enables 4 new expansion/housekeeping events', () => {
    const expandedState = {
      ...createInitialGameState(2026),
      day: 26,
      rating: 4.3,
      memberPool: 16,
      renovationLevel: 2,
      restaurantLevel: 2,
      branchCount: 1,
    };

    const { audit } = simulateDaySettlement(expandedState, {
      adr: 520,
      otaQuota: 30,
      acceptGroup: false,
      staffMode: 'premium',
    });
    const reviews = generateNightReviews(expandedState, audit);
    expect(reviews).toHaveLength(2);
    expect(reviews.some((r) => r.guestType === '老会员' || r.guestType === '常旅客' || r.guestType === '美食住客')).toBe(true);

    // Lean overload on high occupancy produces housekeeping review
    const leanState = { ...expandedState, memberPool: 4, restaurantLevel: 0, branchCount: 0 };
    const { audit: leanAudit } = simulateDaySettlement(leanState, {
      adr: 360,
      otaQuota: 30,
      acceptGroup: false,
      staffMode: 'lean',
    });
    const leanReviews = generateNightReviews(leanState, leanAudit);
    expect(leanReviews.some((r) => r.text.includes('保洁'))).toBe(true);

    // Check eligibility gates and clean resolution for the 4 new events
    const base = createInitialGameState(808);
    const newIds = [
      'restaurant_food_critic',
      'branch_corporate_contract',
      'renovation_magazine_feature',
      'housekeeping_peak_rush',
    ];
    for (const id of newIds) {
      const ev = DAILY_EVENTS.find((e) => e.id === id);
      expect(ev).toBeDefined();
      expect(ev!.isEligible?.(base)).toBe(false);
      expect(ev!.isEligible?.(expandedState)).toBe(true);
      const res = resolveEventChoice(
        expandedState,
        expandedState.currentDecision,
        ev!,
        ev!.choices[0],
        false,
      );
      expect(Number.isFinite(res.dayEffects.eventCashDelta)).toBe(true);
      expect(Number.isFinite(res.dayEffects.ratingDelta)).toBe(true);
    }
  });

  it('evaluates all 8 hotel milestone achievements accurately', () => {
    const fresh = createInitialGameState(9001);
    const freshAchs = evaluateAchievements(fresh);
    expect(freshAchs).toHaveLength(8);
    expect(freshAchs.every((a) => !a.unlocked)).toBe(true);

    const { audit: baseAudit } = simulateDaySettlement(fresh, {
      adr: 300,
      otaQuota: 30,
      acceptGroup: false,
    });

    const masterState = {
      ...fresh,
      renovationLevel: 2,
      restaurantLevel: 1,
      branchCount: 1,
      history: [
        {
          ...baseAudit,
          day: 10,
          occ: 1,
          memberSold: 12,
          operatingProfit: 11200,
          eventResolution: {
            eventId: 'milestone_day10_pass',
            eventTitle: '第10日检查过关',
            choiceId: 'badge',
            choiceLabel: 'A',
            usedAd: false,
            outcomeText: '过关',
            cashDelta: 0,
            ratingDelta: 0.15,
            summaryTags: [],
          },
        },
        {
          ...baseAudit,
          day: 15,
          endingCash: 3200,
        },
      ],
    };

    const masterAchs = evaluateAchievements(masterState);
    expect(masterAchs.every((a) => a.unlocked)).toBe(true);
  });

  it('handles max-scale hotel (45 rooms, Lv3 reno, Lv2 restaurant, 2 branches, 6 upgrades) cleanly', () => {
    const maxedState = {
      ...createInitialGameState(2028),
      phase: 'victory' as const,
      day: 26,
      cash: 150000,
      rating: 4.6,
      memberPool: 25,
      extraRooms: 15,
      renovationLevel: 3,
      restaurantLevel: 2,
      branchCount: 2,
      ownedUpgrades: [
        'mattress',
        'smart_laundry',
        'lobby_coffee',
        'soundproofing',
        'vip_lounge',
        'direct_miniapp',
      ] as Array<
        'mattress' | 'smart_laundry' | 'lobby_coffee' | 'soundproofing' | 'vip_lounge' | 'direct_miniapp'
      >,
    };

    expect(getTotalRooms(maxedState)).toBe(45);
    const { audit } = simulateDaySettlement(maxedState, {
      adr: 520,
      otaQuota: 20,
      acceptGroup: false,
      staffMode: 'premium',
    });

    expect(audit.totalRooms).toBe(45);
    expect(audit.restaurantProfit).toBeGreaterThan(0);
    expect(audit.branchProfit).toBeGreaterThan(0);
    expect(Number.isFinite(audit.operatingProfit)).toBe(true);
    expect(Number.isFinite(audit.revPAR)).toBe(true);

    const history = Array.from({ length: MAX_DAYS }, (_, idx) => ({
      ...audit,
      day: idx + 1,
    }));
    const report = buildFinalReport({ ...maxedState, history });
    expect(report.grade).toBe('S');
    expect(report.totalRooms).toBe(45);
    expect(report.branchCount).toBe(2);
    expect(report.totalWealth).toBe(report.endingCash + report.assetValuation);
    expect(Number.isFinite(report.score)).toBe(true);
  });

  it('issues bridge loan below threshold and automatically repays it on dueDay night audit', () => {
    let s = {
      ...createInitialGameState(606),
      phase: 'audit',
      day: 5,
      cash: 4000,
    } as ReturnType<typeof createInitialGameState>;

    s = gameReducer(s, { type: 'TAKE_BRIDGE_LOAN' });
    expect(s.cash).toBe(4000 + BRIDGE_LOAN_PRINCIPAL);
    expect(s.bridgeLoan).not.toBeNull();
    expect(s.bridgeLoan!.dueDay).toBe(10);
    expect(s.bridgeLoan!.repayAmount).toBe(BRIDGE_LOAN_REPAY);

    // Jump to dueDay = 10 decision phase
    s = {
      ...s,
      day: 10,
      phase: 'decision' as const,
    };
    s = gameReducer(s, { type: 'CONFIRM_DECISION' });
    const choice = s.currentEvent!.choices[0];
    s = gameReducer(s, { type: 'RESOLVE_EVENT_CHOICE', choiceId: choice.id, usedAd: false });

    expect(s.lastAudit?.loanRepaidAmount).toBe(BRIDGE_LOAN_REPAY);
    expect(s.bridgeLoan).toBeNull();
  });

  it('completes a full 30-day state-machine run to victory with zero NaN values', () => {
    let s = {
      ...createInitialGameState(7777),
      cash: 45000,
    };

    for (let d = 1; d <= MAX_DAYS; d++) {
      s = gameReducer(s, { type: 'PROCEED_TO_DECISION' });
      expect(s.phase).toBe('decision');
      s = gameReducer(s, { type: 'CONFIRM_DECISION' });
      expect(s.phase).toBe('event');

      const safeChoice =
        s.currentEvent!.choices.find((c) => !c.requiresAd) ?? s.currentEvent!.choices[0];
      s = gameReducer(s, {
        type: 'RESOLVE_EVENT_CHOICE',
        choiceId: safeChoice.id,
        usedAd: false,
      });
      expect(s.phase).toBe('audit');
      expect(s.lastAudit).not.toBeNull();
      expect(Number.isFinite(s.lastAudit!.operatingProfit)).toBe(true);
      expect(Number.isFinite(s.cash)).toBe(true);

      s = gameReducer(s, { type: 'ADVANCE_NEXT_DAY' });
    }

    expect(s.phase).toBe('victory');
    expect(s.history).toHaveLength(MAX_DAYS);
  });
});
