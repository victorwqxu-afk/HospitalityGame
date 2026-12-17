import { SCENARIOS } from './scenarios';
import type { GameEvent, GameState } from '../engine/types';

export const ENDLESS_V2_BALANCE = {
  // Module 1: Anti-explosion soft caps & additive demand rules
  demandFactorSoftCap: 2.2,
  demandFactorOverflowScale: 0.35,
  fairPriceBonusSoftCap: 400,
  fairPriceBonusOverflowScale: 0.55,

  // Module 2: Quarter-end tax & corporate profit distribution (soft reset)
  corporateTaxRate: 0.25,
  workingCapitalCushion: 200000,
  profitDistributionRate: 0.7,
  minPostTaxCashFloor: 30000,

  // Module 3: Dynamic proportional costs & crisis scaling (Q2+ Endless only)
  turnoverRentRate: 0.18,
  ffeReserveRate: 0.05,
  crmFreeMemberThreshold: 100,
  crmCostPerExtraMember: 8,
  endlessFacilityDecayMultiplier: 1.3,
  agingBadReviewThreshold: 65,
  crisisPenaltyMinCash: 50000,
  crisisPenaltyCashRatio: 0.25,
  staffBonusMinCash: 30000,
  staffBonusQuarterProfitRatio: 0.12,

  // Module 3 Heavy Assets (Q2+)
  starRepositioningCost: 450000,
  starRepositioningFairPriceBonus: 180,
  starRepositioningDemandBonus: 0.15,
  starRepositioningGougeBonus: 0.1,
  starRepositioningAssetValue: 480000,
  starRepositioningValuationBonus: 360000,
  starDecayStepDays: 10,
  starDecayPerStep: 0.15,
  starDecayMaxPenalty: 0.45,

  annexTotalPrice: 700000,
  annexDownPayment: 280000,
  annexMortgagePrincipal: 420000,
  annexAddedRooms: 20,
  annexInstallmentCount: 6,
  annexInstallmentAmount: 78000,
  annexInstallmentIntervalDays: 12,
  annexAssetValue: 700000,
  annexDownPaymentValuationBonus: 220000,
  annexInstallmentValuationBonus: 70000,

  // Module 4: Board KPI Dismissal Redlines (Q2+)
  initialBoardTrust: 2,
  gopCheckIntervalDays: 15,
  gopMinMargin: 0.15,
  maxConsecutiveLossDays: 5,
  brandMinRating: 4.0,
  brandMinFacilityCondition: 50,
  maxBrandRedlineDays: 3,
  idleCashThreshold: 500000,
  idleCashMaxDays: 7,
  idleCashSweepRatio: 0.4,
  idleCashValuationCreditRatio: 0.5,
};

export function roundToHundred(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value / 100) * 100;
}

export function getScenarioScale(
  state: Partial<Pick<GameState, 'baseTotalRooms' | 'scenarioId'>>,
): number {
  const baseRooms =
    typeof state.baseTotalRooms === 'number' && Number.isFinite(state.baseTotalRooms) && state.baseTotalRooms > 0
      ? state.baseTotalRooms
      : state.scenarioId && state.scenarioId in SCENARIOS
        ? SCENARIOS[state.scenarioId].totalRooms
        : 30;
  return baseRooms / 30;
}

export function getScaledStarRepositioningBaseCost(
  state: Partial<Pick<GameState, 'baseTotalRooms' | 'scenarioId'>>,
): number {
  return roundToHundred(ENDLESS_V2_BALANCE.starRepositioningCost * getScenarioScale(state));
}

export function getScaledCrisisPenaltyMin(
  state: Partial<Pick<GameState, 'baseTotalRooms' | 'scenarioId'>>,
): number {
  return roundToHundred(ENDLESS_V2_BALANCE.crisisPenaltyMinCash * getScenarioScale(state));
}

export function getScaledWorkingCapitalCushion(
  state: Partial<Pick<GameState, 'baseTotalRooms' | 'scenarioId'>>,
): number {
  return roundToHundred(ENDLESS_V2_BALANCE.workingCapitalCushion * getScenarioScale(state));
}

export function getScaledIdleCashThreshold(
  state: Partial<Pick<GameState, 'baseTotalRooms' | 'scenarioId'>>,
): number {
  return roundToHundred(ENDLESS_V2_BALANCE.idleCashThreshold * getScenarioScale(state));
}

export function applySoftCap(
  value: number,
  threshold: number,
  overflowScale: number,
): number {
  if (!Number.isFinite(value)) return threshold;
  if (value <= threshold) return value;
  return threshold + (value - threshold) * overflowScale;
}

export function getStarRepositioningDemandDecay(
  state: Pick<GameState, 'isEndless' | 'day' | 'hasStarRepositioning'>,
): number {
  if (!state.isEndless || state.hasStarRepositioning) return 0;
  const endlessDays = Math.max(0, state.day - 31);
  const steps = Math.floor(endlessDays / ENDLESS_V2_BALANCE.starDecayStepDays);
  return Math.min(
    ENDLESS_V2_BALANCE.starDecayMaxPenalty,
    Math.round(steps * ENDLESS_V2_BALANCE.starDecayPerStep * 1000) / 1000,
  );
}

export function computeDynamicCrisisPenalty(
  state: Pick<GameState, 'cash' | 'activeEndlessTitles'> &
    Partial<Pick<GameState, 'baseTotalRooms' | 'scenarioId'>>,
  kind: 'compliance' | 'pr' | 'hardware',
): number {
  const scaledMin = getScaledCrisisPenaltyMin(state);
  const base = Math.max(
    scaledMin,
    Math.floor(Math.max(0, state.cash) * ENDLESS_V2_BALANCE.crisisPenaltyCashRatio),
  );
  const titles = state.activeEndlessTitles ?? [];
  let mult = 1;
  if (kind === 'compliance' && titles.includes('black_swan_defuser')) {
    mult *= 0.7;
  }
  if (kind === 'pr' && titles.includes('tightrope_tycoon')) {
    mult *= 0.85;
  }
  return Math.max(10000, Math.round(base * mult));
}

export function computeDynamicStaffBonusDemand(
  state: Pick<GameState, 'quarterlyNetProfit'>,
): number {
  return Math.max(
    ENDLESS_V2_BALANCE.staffBonusMinCash,
    Math.floor(Math.max(0, state.quarterlyNetProfit) * ENDLESS_V2_BALANCE.staffBonusQuarterProfitRatio),
  );
}

export const ENDLESS_V2_CRISIS_EVENTS: GameEvent[] = [
  {
    id: 'endless_staff_bonus_demand',
    title: '【员工季度分红逼宫】',
    titleI18n: { zh: '【员工季度分红逼宫】', en: '[Endless Crisis] Staff Profit-Share Ultimatum' },
    category: 'crisis',
    story:
      '扩店营收看涨，核心服务团队联合提出必须按本季利润兑现专项绩效分红，否则夜班与客房班组将立刻缩减人力。',
    storyI18n: {
      zh: '扩店营收看涨，核心服务团队联合提出必须按本季利润兑现专项绩效分红，否则夜班与客房班组将立刻缩减人力。',
      en: 'Seeing brisk revenue, your core team demands a profit-linked quarterly bonus or night shifts will stall.',
    },
    isEligible: (s) => Boolean(s.isEndless && s.day >= 35),
    choices: [
      {
        id: 'pay_staff_bonus',
        label: 'A. 顺应人心，按本季利润比例全额兑现分红',
        labelI18n: {
          zh: 'A. 顺应人心，按本季利润比例全额兑现分红',
          en: 'A. Honor full profit-linked team bonus',
        },
        tag: '重金安抚',
        tagI18n: { zh: '重金安抚', en: 'Full Payout' },
        previewSummary: '按季度净利比例发放现金分红并稳住口碑',
        riskHint: {
          zh: '【支出与本季利润挂钩的现金分红 · 凝聚士气小幅提口碑】',
          en: '[Cash bonus scaling with quarterly profit · Lifts morale & rating]',
        },
        outcomeText: '分红快速落地，全员干劲十足，住客服务体验明显提升！',
        outcomeTextI18n: {
          zh: '分红快速落地，全员干劲十足，住客服务体验明显提升！',
          en: 'Payout hit accounts cleanly—morale rebounded and service reviews improved!',
        },
        effects: {
          cashDelta: -ENDLESS_V2_BALANCE.staffBonusMinCash,
          ratingDelta: 0.12,
        },
      },
      {
        id: 'negotiate_half_bonus',
        label: 'B. 削减方案折中发放部分奖金并签书面承诺',
        labelI18n: {
          zh: 'B. 折中发放部分奖金并签署阶段考核承诺',
          en: 'B. Negotiate partial bonus & review targets',
        },
        tag: '折中协商',
        tagI18n: { zh: '折中协商', en: 'Compromise' },
        previewSummary: '支出中等比例分红，口碑略有微降',
        riskHint: {
          zh: '【中等比例现金支出 · 部分骨干仍有怨气，口碑轻度承压】',
          en: '[Reduced cash payout · Slight morale friction hurts rating mildly]',
        },
        outcomeText: '团队勉强接受了折中方案，虽然现金没大伤，但前厅服务热情稍显冷淡。',
        outcomeTextI18n: {
          zh: '团队勉强接受了折中方案，虽然现金没大伤，但前厅服务热情稍显冷淡。',
          en: 'Staff reluctantly accepted the compromise—cash held steady, though lobby smiles cooled.',
        },
        effects: {
          cashDelta: -Math.round(ENDLESS_V2_BALANCE.staffBonusMinCash * 0.55),
          ratingDelta: -0.1,
        },
      },
      {
        id: 'reject_staff_bonus',
        label: 'C. 拒绝额外分红要求，严格执行固定薪酬',
        labelI18n: {
          zh: 'C. 拒绝额外分红，严格按原合同执行薪酬',
          en: 'C. Refuse bonus & enforce baseline payroll',
        },
        tag: '强硬零付',
        tagI18n: { zh: '强硬零付', en: 'Stand Firm' },
        previewSummary: '零现金支出，但触发人员怠工与口碑打击',
        riskHint: {
          zh: '【零现金流出 · 口碑承压且未来几日可售房量受人手制约】',
          en: '[Zero cash cost · Sharp reputation hit & multi-day capacity squeeze]',
        },
        outcomeText: '管理层寸步不让保住了账面现金，但夜班连续请假导致部分房间来不及翻台！',
        outcomeTextI18n: {
          zh: '管理层寸步不让保住了账面现金，但夜班连续请假导致部分房间来不及翻台！',
          en: 'Cash stayed intact, yet sick calls left multiple rooms uncleaned for days.',
        },
        effects: {
          ratingDelta: -0.3,
          newModifiers: [
            {
              id: 'endless_staff_slowdown',
              label: { zh: '团队消极怠工', en: 'Staff Slowdown' },
              description: {
                zh: '未来 3 天人手短缺导致部分房源暂停售卖',
                en: 'Staff shortage closes 5 rooms for 3 days',
              },
              remainingDays: 3,
              tempClosedRooms: 5,
            },
          ],
        },
      },
    ],
  },
  {
    id: 'endless_compliance_rectify',
    title: '【全城合规突击复检】',
    titleI18n: { zh: '【全城合规突击复检】', en: '[Endless Crisis] Citywide Compliance Audit' },
    category: 'crisis',
    story:
      '监管部门对连锁及中高端酒店展开特种设备、消防喷淋与排风新规专项复核，不符合最新标准须立刻拨付专项工程款整改。',
    storyI18n: {
      zh: '监管部门对连锁及中高端酒店展开特种设备、消防喷淋与排风新规专项复核，不符合最新标准须立刻拨付专项工程款整改。',
      en: 'Inspectors enforced stricter fire-sprinkler and ventilation standards—non-compliant properties must fund immediate retrofits.',
    },
    isEligible: (s) => Boolean(s.isEndless && s.day >= 35),
    choices: [
      {
        id: 'rectify_full_upgrade',
        label: 'A. 连夜委托甲级消防工程队全面达标验收',
        labelI18n: {
          zh: 'A. 委托顶级工程队连夜全面整改验收',
          en: 'A. Fund full overnight compliance retrofit',
        },
        tag: '一步到位',
        tagI18n: { zh: '一步到位', en: 'Full Fix' },
        previewSummary: '按账户现金比例支付整改费，设施大幅翻新并提口碑',
        riskHint: {
          zh: '【高额按现金比例支出 · 设施硬件明显焕新并加口碑分】',
          en: '[Proportional cash hit · Restores facility condition & boosts rating]',
        },
        outcomeText: '整改一次通过！验收专家顺便帮你排查了多处暗病，设施新旧度回升！',
        outcomeTextI18n: {
          zh: '整改一次通过！验收专家顺便帮你排查了多处暗病，设施新旧度回升！',
          en: 'Passed cleanly! Inspectors signed off and facility hardware feels noticeably refreshed.',
        },
        effects: {
          cashDelta: -ENDLESS_V2_BALANCE.crisisPenaltyMinCash,
          facilityConditionDelta: 14,
          ratingDelta: 0.08,
        },
      },
      {
        id: 'rectify_partial_patch',
        label: 'B. 关停部分楼层优先保重点通道过审',
        labelI18n: {
          zh: 'B. 暂停部分客房先保核心通道过检',
          en: 'B. Close wing temporarily & patch core exits',
        },
        tag: '局部整改',
        tagI18n: { zh: '局部整改', en: 'Patch Wing' },
        previewSummary: '中等比例罚款，今日停售部分客房',
        riskHint: {
          zh: '【折半合规支出 · 今夜少卖数间房且口碑轻度受挫】',
          en: '[Reduced fine · Partial room closure tonight & minor rating drop]',
        },
        outcomeText: '消防队同意局部封停并限期复查，今晚客流空间被压缩了一截。',
        outcomeTextI18n: {
          zh: '消防队同意局部封停并限期复查，今晚客流空间被压缩了一截。',
          en: 'Inspectors approved a temporary wing closure with reduced fine, cutting tonight’s inventory.',
        },
        effects: {
          cashDelta: -Math.round(ENDLESS_V2_BALANCE.crisisPenaltyMinCash * 0.55),
          unavailableRoomsToday: 6,
          ratingDelta: -0.1,
        },
      },
    ],
  },
  {
    id: 'endless_pr_burst_crisis',
    title: '【舆情公关与主管道爆裂危机】',
    titleI18n: { zh: '【舆情与主管道爆裂危机】', en: '[Endless Crisis] Viral PR & Main Pipe Burst' },
    category: 'crisis',
    story:
      '高楼层热水主管道突发爆裂，几段漏水现场视频在同城热搜疯传，住客与自媒体正紧盯你的赔偿与危机公关态度！',
    storyI18n: {
      zh: '高楼层热水主管道突发爆裂，几段漏水现场视频在同城热搜疯传，住客与自媒体正紧盯你的赔偿与危机公关态度！',
      en: 'An upper-floor hot-water main burst and clips hit local feeds—guests and vloggers are watching your response.',
    },
    isEligible: (s) => Boolean(s.isEndless && s.day >= 35),
    choices: [
      {
        id: 'pr_crisis_all_in',
        label: 'A. 全额退一赔三兼紧急公关，连夜更换全新铜管',
        labelI18n: {
          zh: 'A. 诚意全额赔付+公关维稳，连夜换新管路',
          en: 'A. Full compensation, PR push & overnight pipe swap',
        },
        tag: '危机公关',
        tagI18n: { zh: '危机公关', en: 'All-In PR' },
        previewSummary: '高额比例支出换取口碑逆转与硬件加固',
        riskHint: {
          zh: '【按现金比例重金兜底 · 扭转舆情风向并修缮硬件】',
          en: '[Proportional cash payout · Protects reputation & repairs plumbing]',
        },
        outcomeText: '你的“老板亲自致歉+诚意补偿”反而在同城刷了一波好感，工程连夜抢通！',
        outcomeTextI18n: {
          zh: '你的“老板亲自致歉+诚意补偿”反而在同城刷了一波好感，工程连夜抢通！',
          en: 'Fast refunds and transparent repairs turned potential outrage into public praise!',
        },
        effects: {
          cashDelta: -ENDLESS_V2_BALANCE.crisisPenaltyMinCash,
          ratingDelta: 0.1,
          facilityConditionDelta: 10,
        },
      },
      {
        id: 'pr_crisis_emergency_seal',
        label: 'B. 封停漏水区域并按行规最低标准致歉赔付',
        labelI18n: {
          zh: 'B. 封停漏水区并按最低行规致歉赔偿',
          en: 'B. Seal leak zone & offer minimal standard refund',
        },
        tag: '低配止损',
        tagI18n: { zh: '低配止损', en: 'Minimal Fix' },
        previewSummary: '折半比例赔付，口碑承压且封房两天',
        riskHint: {
          zh: '【中等比例现金支出 · 口碑受损且未来两日停售数间房】',
          en: '[Moderate cash hit · Rating drops & 6 rooms offline for 2 days]',
        },
        outcomeText: '虽然省下了一笔公关费，但热搜评论区依然吐槽声不断，受损楼层关停两天。',
        outcomeTextI18n: {
          zh: '虽然省下了一笔公关费，但热搜评论区依然吐槽声不断，受损楼层关停两天。',
          en: 'Saved cash up front, but angry comments lingered and the damaged wing shut for 2 days.',
        },
        effects: {
          cashDelta: -Math.round(ENDLESS_V2_BALANCE.crisisPenaltyMinCash * 0.55),
          ratingDelta: -0.18,
          newModifiers: [
            {
              id: 'endless_burst_closed',
              label: { zh: '爆管楼层停售', en: 'Leak Wing Closure' },
              description: {
                zh: '主管道抢修期间暂停 6 间受损房售卖',
                en: '6 damaged rooms offline for 2 days during repair',
              },
              remainingDays: 2,
              tempClosedRooms: 6,
            },
          ],
        },
      },
    ],
  },
];
