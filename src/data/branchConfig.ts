import type { LocalizedText } from './scenarios';

export type BranchFinancingMode = 'full_cash' | 'bank_loan' | 'joint_venture';
export type BranchManagerStyle = 'conservative' | 'aggressive' | 'cost_cutter';
export type BranchDirective = 'protect_cash' | 'boost_rating' | 'grab_share';

export type BranchBlackSwanKind = 'subway_roadblock' | 'rival_price_war' | 'manager_misconduct';

export interface BranchBlackSwan {
  kind: BranchBlackSwanKind;
  name: LocalizedText;
  remainingDays: number;
  demandMult: number;
  dailyRatingDelta: number;
  extraDailyCost: number;
}

export interface BranchExpansionProgress {
  addedRooms: number;
  daysLeft: number;
}

export interface BranchInstance {
  id: string;
  targetId: string;
  name: LocalizedText;
  financingMode: BranchFinancingMode;
  equityRatio: number; // 1.0 full/loan, 0.51 JV
  currentRooms: number;
  maxRooms: number;
  expansionLevel: number;
  expansionInProgress: BranchExpansionProgress | null;
  totalInvestedCapEx: number; // initial paid + expansions paid + capital injections
  baseFairRate: number;
  initialBaseDailyFC: number;
  baseDailyFC: number;
  baseVcPerRoom: number;
  rating: number;
  rampUpDaysLeft: number;
  daysOpen: number;
  managerStyle: BranchManagerStyle;
  directive: BranchDirective;
  remainingLoanDebt: number;
  consecutiveLossDays: number;
  cumulativeNetProfit: number;
  pendingCashSettlement: number;
  last5dProfitSummary: number;
  activeBlackSwan: BranchBlackSwan | null;
}

export interface BranchTargetConfig {
  id: string;
  icon: string;
  name: LocalizedText;
  tagline: LocalizedText;
  price: number;
  initialRooms: number;
  maxRooms: number;
  baseFairRate: number;
  baseDailyFC: number;
  baseVcPerRoom: number;
  assetValue: number;
}

export const BRANCH_CONFIG = {
  maxBranches: 4,
  maxRooms: 60,
  defaultInitialRooms: 30,
  legacyMigratedRooms: 25,
  rampUpDays: 15,
  initialNewRating: 3.4,
  legacyMigratedRating: 4.0,
  expandStepRooms: 10,
  expandBaseCostPerRoom: 15000,
  expandEscalationRate: 1.2,
  expandBuildDays: 3,
  expandBuildDemandMult: 0.85,
  expandFcIncreaseRatio: 0.3,
  bankLoanDownRatio: 0.4,
  bankLoanPrincipalRatio: 0.6,
  bankLoanInterestRate: 0.15,
  bankLoanInstallments: 8,
  bankLoanIntervalDays: 10,
  jvEquityRatio: 0.51,
  settlementIntervalDays: 5,
  disposalConsecutiveLossDays: 10,
  disposalCumulativeLossThreshold: -100000,
  injectCapitalCost: 60000,
  replaceManagerCost: 120000,
  replaceManagerRatingBoost: 0.6,
  fireSaleSalvageRatio: 0.5,
} as const;

export const BRANCH_TARGETS: readonly BranchTargetConfig[] = [
  {
    id: 'university_town',
    icon: '🎓',
    name: { zh: '大学城流量店', en: 'University Quarter Hub' },
    tagline: {
      zh: '30 间高周转青春旅宿，性价比走量、周末与开学季满房极快',
      en: '30 value-driven rooms packed with student & campus event traffic',
    },
    price: 500000,
    initialRooms: 30,
    maxRooms: 60,
    baseFairRate: 280,
    baseDailyFC: 2900,
    baseVcPerRoom: 38,
    assetValue: 420000,
  },
  {
    id: 'hsr_hub',
    icon: '🚄',
    name: { zh: '高铁枢纽商旅店', en: 'High-Speed Rail Business Inn' },
    tagline: {
      zh: '30 间高铁沿线过夜枢纽，客流稳定且吃全国差旅频次红利',
      en: '30 transit-corridor rooms with steady rail commuter volume',
    },
    price: 600000,
    initialRooms: 30,
    maxRooms: 60,
    baseFairRate: 350,
    baseDailyFC: 3600,
    baseVcPerRoom: 45,
    assetValue: 500000,
  },
  {
    id: 'cbd_satellite',
    icon: '🏙️',
    name: { zh: 'CBD 卫星商务店', en: 'CBD Satellite Corporate Hotel' },
    tagline: {
      zh: '30 间商务精品客房，平日高溢价但极度挑剔口碑与固定租金',
      en: '30 corporate suites with crisp weekday margins and tight quality demands',
    },
    price: 680000,
    initialRooms: 30,
    maxRooms: 60,
    baseFairRate: 420,
    baseDailyFC: 4300,
    baseVcPerRoom: 52,
    assetValue: 570000,
  },
  {
    id: 'ancient_town',
    icon: '🏮',
    name: { zh: '古镇文旅精品店', en: 'Ancient Town Cultural Boutique' },
    tagline: {
      zh: '30 间高客单文旅院落，旺季利润惊人但淡季波幅与养护压力大',
      en: '30 heritage courtyard rooms boasting top ADR and pronounced seasonal swings',
    },
    price: 750000,
    initialRooms: 30,
    maxRooms: 60,
    baseFairRate: 490,
    baseDailyFC: 4800,
    baseVcPerRoom: 58,
    assetValue: 640000,
  },
];

export const BRANCH_MANAGER_STYLES: Record<
  BranchManagerStyle,
  {
    id: BranchManagerStyle;
    name: LocalizedText;
    occMult: number;
    adrMult: number;
    fcMult: number;
    ratingDrift: number;
  }
> = {
  conservative: {
    id: 'conservative',
    name: { zh: '保守稳健派', en: 'Conservative' },
    occMult: 0.96,
    adrMult: 1.0,
    fcMult: 0.98,
    ratingDrift: 0.015,
  },
  aggressive: {
    id: 'aggressive',
    name: { zh: '激进冲量派', en: 'Volume Chaser' },
    occMult: 1.15,
    adrMult: 0.94,
    fcMult: 1.04,
    ratingDrift: -0.01,
  },
  cost_cutter: {
    id: 'cost_cutter',
    name: { zh: '成本控制狂', en: 'Cost Cutter' },
    occMult: 0.94,
    adrMult: 1.02,
    fcMult: 0.88,
    ratingDrift: -0.02,
  },
};

export const BRANCH_DIRECTIVES: Record<
  BranchDirective,
  {
    id: BranchDirective;
    name: LocalizedText;
    occMult: number;
    adrMult: number;
    fcMult: number;
    ratingDrift: number;
  }
> = {
  protect_cash: {
    id: 'protect_cash',
    name: { zh: '保现金流', en: 'Protect Cash' },
    occMult: 1.0,
    adrMult: 0.98,
    fcMult: 0.93,
    ratingDrift: 0,
  },
  boost_rating: {
    id: 'boost_rating',
    name: { zh: '冲口碑', en: 'Boost Rating' },
    occMult: 0.96,
    adrMult: 1.03,
    fcMult: 1.05,
    ratingDrift: 0.03,
  },
  grab_share: {
    id: 'grab_share',
    name: { zh: '抢份额', en: 'Grab Share' },
    occMult: 1.14,
    adrMult: 0.92,
    fcMult: 1.02,
    ratingDrift: -0.012,
  },
};

export const BRANCH_BLACK_SWANS: readonly Omit<BranchBlackSwan, 'remainingDays'>[] = [
  {
    kind: 'subway_roadblock',
    name: { zh: '修地铁封路 10 天', en: 'Subway Road Closure' },
    demandMult: 0.72,
    dailyRatingDelta: 0,
    extraDailyCost: 0,
  },
  {
    kind: 'rival_price_war',
    name: { zh: '竞品贴身价格战', en: 'Local Rival Price War' },
    demandMult: 0.8,
    dailyRatingDelta: -0.01,
    extraDailyCost: 450,
  },
  {
    kind: 'manager_misconduct',
    name: { zh: '分店店长失职客诉', en: 'Manager Service Misconduct' },
    demandMult: 0.88,
    dailyRatingDelta: -0.04,
    extraDailyCost: 600,
  },
];
