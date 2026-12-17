import {
  BRANCH_BLACK_SWANS,
  BRANCH_CONFIG,
  BRANCH_DIRECTIVES,
  BRANCH_MANAGER_STYLES,
  BRANCH_TARGETS,
  type BranchDirective,
  type BranchFinancingMode,
  type BranchInstance,
  type BranchManagerStyle,
} from '../data/branchConfig';
import type { LocalizedText } from '../data/scenarios';
import { MARKET_CONDITIONS } from './constants';
import { getMatureBranchAppTrafficMult } from './memberAppSystem';
import { nextFloat, pickRandom } from './rng';
import type { DaySchedule, DeferredCashItem, GameState } from './types';

export function createBranchFromTarget(
  targetId: string,
  financingMode: BranchFinancingMode,
  day: number,
  existingBranches: readonly BranchInstance[],
): {
  branch: BranchInstance;
  upfrontCost: number;
  loanScheduleItems: DeferredCashItem[];
} | null {
  if (existingBranches.length >= BRANCH_CONFIG.maxBranches) return null;
  if (existingBranches.some((b) => b.targetId === targetId)) return null;
  const target = BRANCH_TARGETS.find((t) => t.id === targetId);
  if (!target) return null;

  const branchId = `branch_${target.id}_d${day}_${existingBranches.length + 1}`;
  let upfrontCost = target.price;
  let equityRatio = 1.0;
  let remainingLoanDebt = 0;
  const loanScheduleItems: DeferredCashItem[] = [];

  if (financingMode === 'bank_loan') {
    upfrontCost = Math.round(target.price * BRANCH_CONFIG.bankLoanDownRatio);
    const principal = Math.round(target.price * BRANCH_CONFIG.bankLoanPrincipalRatio);
    const totalDebt = Math.round(principal * (1 + BRANCH_CONFIG.bankLoanInterestRate));
    const count = BRANCH_CONFIG.bankLoanInstallments;
    const installmentAmt = Math.round(totalDebt / count);
    remainingLoanDebt = installmentAmt * count;

    for (let i = 1; i <= count; i++) {
      loanScheduleItems.push({
        amount: -installmentAmt,
        dueDay: day + i * BRANCH_CONFIG.bankLoanIntervalDays,
        kind: 'branch_loan',
        branchId,
        label: `${target.name.zh} 按揭第 ${i}/${count} 期`,
        labelI18n: {
          zh: `🏢 ${target.name.zh} 贷款分期 (${i}/${count})`,
          en: `🏢 ${target.name.en} Loan (${i}/${count})`,
        },
      });
    }
  } else if (financingMode === 'joint_venture') {
    equityRatio = BRANCH_CONFIG.jvEquityRatio;
    upfrontCost = Math.round(target.price * equityRatio);
  }

  const branch: BranchInstance = {
    id: branchId,
    targetId: target.id,
    name: { ...target.name },
    financingMode,
    equityRatio,
    currentRooms: target.initialRooms,
    maxRooms: target.maxRooms,
    expansionLevel: 0,
    expansionInProgress: null,
    totalInvestedCapEx: upfrontCost,
    baseFairRate: target.baseFairRate,
    initialBaseDailyFC: target.baseDailyFC,
    baseDailyFC: target.baseDailyFC,
    baseVcPerRoom: target.baseVcPerRoom,
    rating: BRANCH_CONFIG.initialNewRating,
    rampUpDaysLeft: BRANCH_CONFIG.rampUpDays,
    daysOpen: 0,
    managerStyle: 'conservative',
    directive: 'protect_cash',
    remainingLoanDebt,
    consecutiveLossDays: 0,
    cumulativeNetProfit: 0,
    pendingCashSettlement: 0,
    last5dProfitSummary: 0,
    activeBlackSwan: null,
  };

  return { branch, upfrontCost, loanScheduleItems };
}

export function migrateLegacyBranches(legacyBranchCount: number): BranchInstance[] {
  const safeCount = Math.max(0, Math.min(2, Math.round(legacyBranchCount)));
  const legacyNames: LocalizedText[] = [
    { zh: '精品联营分店（成熟店）', en: 'Partner Sister Branch (Mature)' },
    { zh: '都市旗舰分店（成熟店）', en: 'Metro Flagship Branch (Mature)' },
  ];
  const migratedTargets = ['university_town', 'hsr_hub'];
  const result: BranchInstance[] = [];

  for (let i = 0; i < safeCount; i++) {
    const target = BRANCH_TARGETS.find((t) => t.id === migratedTargets[i]) ?? BRANCH_TARGETS[i];
    const baseFc = Math.round(target.baseDailyFC * (BRANCH_CONFIG.legacyMigratedRooms / target.initialRooms));
    result.push({
      id: `branch_legacy_${i + 1}`,
      targetId: target.id,
      name: { ...legacyNames[i] },
      financingMode: 'full_cash',
      equityRatio: 1.0,
      currentRooms: BRANCH_CONFIG.legacyMigratedRooms,
      maxRooms: BRANCH_CONFIG.maxRooms,
      expansionLevel: 0,
      expansionInProgress: null,
      totalInvestedCapEx: Math.round(target.price * (BRANCH_CONFIG.legacyMigratedRooms / target.initialRooms)),
      baseFairRate: target.baseFairRate,
      initialBaseDailyFC: baseFc,
      baseDailyFC: baseFc,
      baseVcPerRoom: target.baseVcPerRoom,
      rating: BRANCH_CONFIG.legacyMigratedRating,
      rampUpDaysLeft: 0,
      daysOpen: 15,
      managerStyle: 'conservative',
      directive: 'protect_cash',
      remainingLoanDebt: 0,
      consecutiveLossDays: 0,
      cumulativeNetProfit: 0,
      pendingCashSettlement: 0,
      last5dProfitSummary: 0,
      activeBlackSwan: null,
    });
  }

  return result;
}

export interface BranchExpansionQuote {
  canExpand: boolean;
  addedRooms: number;
  unitCost: number;
  grossCost: number;
  playerCost: number;
  extraDailyFc: number;
  reason?: 'max_rooms' | 'in_progress';
}

export function getBranchExpansionQuote(branch: BranchInstance): BranchExpansionQuote {
  if (branch.expansionInProgress && branch.expansionInProgress.daysLeft > 0) {
    return {
      canExpand: false,
      addedRooms: 0,
      unitCost: 0,
      grossCost: 0,
      playerCost: 0,
      extraDailyFc: 0,
      reason: 'in_progress',
    };
  }
  const roomGap = Math.max(0, branch.maxRooms - branch.currentRooms);
  if (roomGap <= 0) {
    return {
      canExpand: false,
      addedRooms: 0,
      unitCost: 0,
      grossCost: 0,
      playerCost: 0,
      extraDailyFc: 0,
      reason: 'max_rooms',
    };
  }
  const addedRooms = Math.min(BRANCH_CONFIG.expandStepRooms, roomGap);
  const unitCost = Math.round(
    BRANCH_CONFIG.expandBaseCostPerRoom *
      Math.pow(BRANCH_CONFIG.expandEscalationRate, Math.max(0, branch.expansionLevel)),
  );
  const grossCost = addedRooms * unitCost;
  const playerCost = Math.round(grossCost * branch.equityRatio);
  const extraDailyFc = Math.round(
    branch.initialBaseDailyFC *
      BRANCH_CONFIG.expandFcIncreaseRatio *
      (addedRooms / BRANCH_CONFIG.expandStepRooms),
  );

  return {
    canExpand: true,
    addedRooms,
    unitCost,
    grossCost,
    playerCost,
    extraDailyFc,
  };
}

export function startBranchExpansion(branch: BranchInstance): {
  nextBranch: BranchInstance;
  cost: number;
} | null {
  const quote = getBranchExpansionQuote(branch);
  if (!quote.canExpand) return null;
  return {
    cost: quote.playerCost,
    nextBranch: {
      ...branch,
      totalInvestedCapEx: branch.totalInvestedCapEx + quote.playerCost,
      expansionInProgress: {
        addedRooms: quote.addedRooms,
        daysLeft: BRANCH_CONFIG.expandBuildDays,
      },
    },
  };
}

export function updateBranchSettings(
  branch: BranchInstance,
  patch: Partial<{ managerStyle: BranchManagerStyle; directive: BranchDirective }>,
): BranchInstance {
  return {
    ...branch,
    ...patch,
  };
}

export function simulateBranchesDaily(
  state: Pick<GameState, 'day' | 'isEndless' | 'inflationMultiplier' | 'branches' | 'memberAppState'>,
  daySchedule: DaySchedule,
  rngState: number,
): {
  nextBranches: BranchInstance[];
  branchSettlementCash: number;
  branchDailyNetPnL: number;
  disposalBranchId: string | null;
  alerts: LocalizedText[];
  nextRngState: number;
} {
  const branches = state.branches ?? [];
  if (branches.length === 0) {
    return {
      nextBranches: branches,
      branchSettlementCash: 0,
      branchDailyNetPnL: 0,
      disposalBranchId: null,
      alerts: [],
      nextRngState: rngState,
    };
  }

  let curRng = rngState;
  const condition = MARKET_CONDITIONS[daySchedule.conditionId];
  const dayDemand = daySchedule.dayDemandMultiplier ?? condition.demandMult;
  const inflation = state.isEndless ? (state.inflationMultiplier ?? 1) : 1;
  const v2AppMult = getMatureBranchAppTrafficMult(state);
  const isSettlementDay = state.day % BRANCH_CONFIG.settlementIntervalDays === 0;
  const alerts: LocalizedText[] = [];
  let branchSettlementCash = 0;
  let branchDailyNetPnL = 0;
  let disposalBranchId: string | null = null;

  const nextBranches: BranchInstance[] = branches.map((b) => {
    let nextRooms = b.currentRooms;
    let nextExpansionLevel = b.expansionLevel;
    let nextBaseDailyFC = b.baseDailyFC;
    let nextExpansionProgress = b.expansionInProgress
      ? { ...b.expansionInProgress, daysLeft: b.expansionInProgress.daysLeft - 1 }
      : null;

    if (nextExpansionProgress && nextExpansionProgress.daysLeft <= 0) {
      const added = nextExpansionProgress.addedRooms;
      nextRooms = Math.min(b.maxRooms, b.currentRooms + added);
      nextExpansionLevel = b.expansionLevel + 1;
      const fcIncrease = Math.round(
        b.initialBaseDailyFC *
          BRANCH_CONFIG.expandFcIncreaseRatio *
          (added / BRANCH_CONFIG.expandStepRooms),
      );
      nextBaseDailyFC = b.baseDailyFC + fcIncrease;
      nextExpansionProgress = null;
      alerts.push({
        zh: `🏗️ 分店【${b.name.zh}】扩房 +${added} 间竣工！当前 ${nextRooms}/${b.maxRooms} 间，日固定成本同步 +¥${fcIncrease.toLocaleString()}。`,
        en: `🏗️ Branch [${b.name.en}] finished +${added} rooms (${nextRooms}/${b.maxRooms})! Daily FC +¥${fcIncrease.toLocaleString()}.`,
      });
    }

    const mgr = BRANCH_MANAGER_STYLES[b.managerStyle];
    const dir = BRANCH_DIRECTIVES[b.directive];
    const swan = b.activeBlackSwan;

    const isMature = b.rampUpDaysLeft <= 0;
    const rampUpPenalty = isMature
      ? 1.0
      : 0.12 + 0.28 * ((BRANCH_CONFIG.rampUpDays - b.rampUpDaysLeft) / BRANCH_CONFIG.rampUpDays);
    const expansionDemandMult = nextExpansionProgress ? BRANCH_CONFIG.expandBuildDemandMult : 1.0;
    const swanDemandMult = swan ? swan.demandMult : 1.0;
    const ratingDemandMult = Math.max(0.45, Math.min(1.22, 0.72 + (b.rating - 3.4) * 0.25));
    const matureAppMult = isMature ? v2AppMult : 1.0;

    const baseOcc =
      0.8 *
      Math.pow(dayDemand, 0.65) *
      rampUpPenalty *
      ratingDemandMult *
      mgr.occMult *
      dir.occMult *
      expansionDemandMult *
      swanDemandMult *
      matureAppMult;
    const occ = Math.max(0.08, Math.min(0.95, baseOcc));
    const sold = Math.round(nextRooms * occ);

    const adr = Math.round(b.baseFairRate * condition.priceMult * mgr.adrMult * dir.adrMult);
    const revenue = sold * adr;
    const commission = Math.round(revenue * 0.16);
    const vc = sold * b.baseVcPerRoom;
    const fc =
      Math.round(nextBaseDailyFC * inflation * mgr.fcMult * dir.fcMult) +
      (swan ? swan.extraDailyCost : 0);

    const rawDailyProfit = revenue - commission - vc - fc;
    const playerShareProfit = Math.round(rawDailyProfit * b.equityRatio);
    branchDailyNetPnL += playerShareProfit;

    const nextPending = b.pendingCashSettlement + playerShareProfit;
    const nextCumulative = b.cumulativeNetProfit + playerShareProfit;
    const nextLossStreak = playerShareProfit < 0 ? b.consecutiveLossDays + 1 : 0;

    let settlementCashThisBranch = 0;
    let finalPending = nextPending;
    let last5dSummary = b.last5dProfitSummary;
    if (isSettlementDay) {
      settlementCashThisBranch = nextPending;
      branchSettlementCash += settlementCashThisBranch;
      last5dSummary = nextPending;
      finalPending = 0;
      alerts.push({
        zh: `📊 分店【${b.name.zh}】5日汇总：${settlementCashThisBranch >= 0 ? '+' : '-'}¥${Math.abs(settlementCashThisBranch).toLocaleString()} 已并入总店现金。`,
        en: `📊 Branch [${b.name.en}] 5d Summary: ${settlementCashThisBranch >= 0 ? '+' : '-'}¥${Math.abs(settlementCashThisBranch).toLocaleString()} settled to HQ.`,
      });
    }

    let nextRating =
      b.rating +
      mgr.ratingDrift +
      dir.ratingDrift +
      (swan ? swan.dailyRatingDelta : 0) +
      (isMature && b.rating < 4.2 ? 0.015 : 0);
    nextRating = Math.round(Math.max(1.5, Math.min(5.0, nextRating)) * 100) / 100;

    let nextBlackSwan = swan ? { ...swan, remainingDays: swan.remainingDays - 1 } : null;
    if (nextBlackSwan && nextBlackSwan.remainingDays <= 0) {
      nextBlackSwan = null;
    } else if (!nextBlackSwan && b.daysOpen >= 4) {
      const roll = nextFloat(curRng);
      curRng = roll.rngState;
      if (roll.value < 0.045) {
        const picked = pickRandom(curRng, BRANCH_BLACK_SWANS);
        curRng = picked.rngState;
        const duration =
          picked.item.kind === 'subway_roadblock'
            ? 10
            : picked.item.kind === 'rival_price_war'
              ? 7
              : 5;
        nextBlackSwan = { ...picked.item, remainingDays: duration };
        alerts.push({
          zh: `⚠️ 区域黑天鹅突袭分店【${b.name.zh}】：${picked.item.name.zh}！`,
          en: `⚠️ Regional Black Swan hit [${b.name.en}]: ${picked.item.name.en}!`,
        });
      }
    }

    if (
      !disposalBranchId &&
      (nextLossStreak >= BRANCH_CONFIG.disposalConsecutiveLossDays ||
        nextCumulative <= BRANCH_CONFIG.disposalCumulativeLossThreshold)
    ) {
      disposalBranchId = b.id;
    }

    return {
      ...b,
      currentRooms: nextRooms,
      expansionLevel: nextExpansionLevel,
      expansionInProgress: nextExpansionProgress,
      baseDailyFC: nextBaseDailyFC,
      rating: nextRating,
      rampUpDaysLeft: Math.max(0, b.rampUpDaysLeft - 1),
      daysOpen: b.daysOpen + 1,
      consecutiveLossDays: nextLossStreak,
      cumulativeNetProfit: nextCumulative,
      pendingCashSettlement: finalPending,
      last5dProfitSummary: last5dSummary,
      activeBlackSwan: nextBlackSwan,
    };
  });

  return {
    nextBranches,
    branchSettlementCash,
    branchDailyNetPnL,
    disposalBranchId,
    alerts,
    nextRngState: curRng,
  };
}

export type BranchDisposalOption = 'inject_capital' | 'replace_manager' | 'fire_sale';

export function resolveBranchDisposal(
  state: Pick<GameState, 'cash' | 'branches' | 'deferredCashQueue'>,
  branchId: string,
  option: BranchDisposalOption,
): {
  nextCash: number;
  nextBranches: BranchInstance[];
  nextDeferredCashQueue: DeferredCashItem[];
  alert: LocalizedText;
} | null {
  const branches = state.branches ?? [];
  const target = branches.find((b) => b.id === branchId);
  if (!target) return null;

  if (option === 'inject_capital') {
    const cost = BRANCH_CONFIG.injectCapitalCost;
    if (state.cash < cost) return null;
    const nextBranches = branches.map((b) =>
      b.id === branchId
        ? {
            ...b,
            totalInvestedCapEx: b.totalInvestedCapEx + cost,
            consecutiveLossDays: 0,
            cumulativeNetProfit: Math.max(0, b.cumulativeNetProfit + cost),
            rampUpDaysLeft: Math.min(b.rampUpDaysLeft, 3),
          }
        : b,
    );
    return {
      nextCash: Math.round(state.cash - cost),
      nextBranches,
      nextDeferredCashQueue: state.deferredCashQueue,
      alert: {
        zh: `💉 已向分店【${target.name.zh}】输血 ¥${cost.toLocaleString()}，稳住门店运营并加速回暖！`,
        en: `💉 Injected ¥${cost.toLocaleString()} into [${target.name.en}], stabilizing cash flow.`,
      },
    };
  }

  if (option === 'replace_manager') {
    const cost = BRANCH_CONFIG.replaceManagerCost;
    if (state.cash < cost) return null;
    const nextBranches = branches.map((b) =>
      b.id === branchId
        ? {
            ...b,
            totalInvestedCapEx: b.totalInvestedCapEx + cost,
            rating: Math.min(5.0, Math.round((b.rating + BRANCH_CONFIG.replaceManagerRatingBoost) * 100) / 100),
            activeBlackSwan: null,
            rampUpDaysLeft: 0,
            consecutiveLossDays: 0,
            cumulativeNetProfit: 0,
          }
        : b,
    );
    return {
      nextCash: Math.round(state.cash - cost),
      nextBranches,
      nextDeferredCashQueue: state.deferredCashQueue,
      alert: {
        zh: `👔 空降新店长整治【${target.name.zh}】：清除负面黑天鹅，口碑 +0.6★，分店步入正轨！`,
        en: `👔 Deployed elite GM to [${target.name.en}]: cleared black swan, +0.6★ rating!`,
      },
    };
  }

  // Option C: 50% Fire Sale minus remaining branch loan
  const salvageValue = Math.round(target.totalInvestedCapEx * BRANCH_CONFIG.fireSaleSalvageRatio);
  const debtRepaid = Math.max(0, target.remainingLoanDebt);
  const netCashRecovered = salvageValue - debtRepaid;
  const nextBranches = branches.filter((b) => b.id !== branchId);
  const nextDeferredCashQueue = (state.deferredCashQueue ?? []).filter(
    (item) => !(item.kind === 'branch_loan' && item.branchId === branchId),
  );

  return {
    nextCash: Math.round(state.cash + netCashRecovered),
    nextBranches,
    nextDeferredCashQueue,
    alert: {
      zh: `✂️ 断臂转让【${target.name.zh}】：按实投本金 ¥${target.totalInvestedCapEx.toLocaleString()} 的 50% 收回残值 ¥${salvageValue.toLocaleString()}${
        debtRepaid > 0 ? `，冲抵剩余按揭 ¥${debtRepaid.toLocaleString()}` : ''
      }，净变动 ${netCashRecovered >= 0 ? '+' : '-'}¥${Math.abs(netCashRecovered).toLocaleString()}。`,
      en: `✂️ Sold [${target.name.en}] at 50% salvage ¥${salvageValue.toLocaleString()}${
        debtRepaid > 0 ? ` minus ¥${debtRepaid.toLocaleString()} debt payoff` : ''
      } (net ${netCashRecovered >= 0 ? '+' : '-'}¥${Math.abs(netCashRecovered).toLocaleString()}).`,
    },
  };
}
