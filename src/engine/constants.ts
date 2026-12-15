import type { LocalizedText } from '../data/scenarios';
import type { Difficulty, MarketConditionConfig, MarketConditionId, StaffingMode } from './types';

export const TOTAL_ROOMS = 30;
export const MAX_DAYS = 30;
export const QUARTER_LENGTH_DAYS = 30;

export const INITIAL_CASH = 15000;
export const INITIAL_RATING = 3.6;
export const INITIAL_OTA_SCORE = 3.8;
export const INITIAL_FACILITY_CONDITION = 82;
export const INITIAL_FAIR_PRICE = 300;
export const MIN_FAIR_PRICE_ANCHOR = 200;
export const INITIAL_VC_PER_ROOM = 45;
export const MIN_VC_PER_ROOM = 20;
export const INITIAL_FC_PER_DAY = 3200;
export const INITIAL_BILL_DAY_AMOUNT = 6000;
export const INITIAL_MEMBER_POOL = 15;
export const MAX_MEMBER_POOL = 180;

export const OTA_COMMISSION_RATE = 0.18;
export const MIN_OTA_COMMISSION_RATE = 0.10;
export const MIN_ADR = 120;
export const MAX_ADR = 1400;
export const ADR_STEP = 10;

export const ENDLESS_FC_INFLATION_RATE = 1.12;
export const ENDLESS_BILL_INFLATION_RATE = 1.15;
export const ENDLESS_QUARTER_DEMAND_PRESSURE = 0.04;

export const MAINTENANCE_COST = 1200;
export const MAINTENANCE_RESTORE = 18;

export const REVIVAL_CASH_AMOUNT = 6000;

export const BRIDGE_LOAN_PRINCIPAL = 6000;
export const BRIDGE_LOAN_REPAY = 6900;
export const BRIDGE_LOAN_TERM_DAYS = 5;
export const BRIDGE_LOAN_CASH_THRESHOLD = 8000;

export const FORECAST_RADAR_COOLDOWN_DAYS = 3;
export const FORECAST_RADAR_LOOKAHEAD_DAYS = 3;

export interface StaffingModeConfig {
  id: StaffingMode;
  label: string;
  labelI18n: LocalizedText;
  icon: string;
  fcDelta: number;
  shortTag: string;
  shortTagI18n: LocalizedText;
  shortHint: string;
  shortHintI18n: LocalizedText;
}

export const STAFFING_MODES: Record<StaffingMode, StaffingModeConfig> = {
  lean: {
    id: 'lean',
    label: '精简省钱',
    labelI18n: { zh: '精简 -¥450', en: 'Lean -¥450' },
    icon: '🧹',
    fcDelta: -450,
    shortTag: '-¥450',
    shortTagI18n: { zh: '-¥450', en: '-¥450' },
    shortHint: '日固定成本省 ¥450；入住率 ≥72% 保洁忙不过来会扣口碑',
    shortHintI18n: {
      zh: '日成本 -¥450；入住 ≥72% 保洁超负荷会掉口碑',
      en: 'Save ¥450/d; ≥72% occupancy hurts rating',
    },
  },
  standard: {
    id: 'standard',
    label: '标准班次',
    labelI18n: { zh: '标准班次', en: 'Standard' },
    icon: '👔',
    fcDelta: 0,
    shortTag: '标准',
    shortTagI18n: { zh: '标准', en: 'Std' },
    shortHint: '正常人手配置，成本和口碑最稳妥',
    shortHintI18n: {
      zh: '标准人手配置，成本与体验最均衡',
      en: 'Balanced staffing cost and guest service',
    },
  },
  premium: {
    id: 'premium',
    label: '金牌管家',
    labelI18n: { zh: '管家 +¥550', en: 'VIP +¥550' },
    icon: '🌟',
    fcDelta: 550,
    shortTag: '+¥550',
    shortTagI18n: { zh: '+¥550', en: '+¥550' },
    shortHint: '多花 ¥550；售出 ≥14 间时口碑 +0.05★、转老客 +6% 且更抗涨价',
    shortHintI18n: {
      zh: '成本 +¥550；售出 ≥14 间时口碑 +0.05★、留客更强且抗涨价',
      en: '+¥550/d; ≥14 sold gives +0.05★, higher conversion & rate tolerance',
    },
  },
};

export const STAFFING_MODE_LIST: StaffingModeConfig[] = [
  STAFFING_MODES.lean,
  STAFFING_MODES.standard,
  STAFFING_MODES.premium,
];

export const WEEKDAY_LABELS = [
  '周一',
  '周二',
  '周三',
  '周四',
  '周五',
  '周六',
  '周日',
] as const;

export const WEEKDAY_LABELS_I18N: readonly LocalizedText[] = [
  { zh: '周一', en: 'Mon' },
  { zh: '周二', en: 'Tue' },
  { zh: '周三', en: 'Wed' },
  { zh: '周四', en: 'Thu' },
  { zh: '周五', en: 'Fri' },
  { zh: '周六', en: 'Sat' },
  { zh: '周日', en: 'Sun' },
];

export const MARKET_CONDITIONS: Record<MarketConditionId, MarketConditionConfig> = {
  weekday_normal: {
    id: 'weekday_normal',
    name: '平常工作日',
    nameI18n: { zh: '平常工作日', en: 'Regular Weekday' },
    shortTag: '平时',
    shortTagI18n: { zh: '平时', en: 'Normal' },
    weatherIcon: '🌤️',
    briefing: '周边客流节奏平稳，按公允参考价附近定价最稳妥。',
    briefingI18n: {
      zh: '周边客流节奏平稳，贴近参考价定价最稳妥。',
      en: 'Steady baseline traffic; pricing near fair value works best.',
    },
    demandMult: 0.85,
    priceMult: 0.98,
    upElasticity: 2.5,
    downElasticity: 1.15,
    gougeThreshold: 1.30,
  },
  weekday_rain: {
    id: 'weekday_rain',
    name: '阴雨降温天',
    nameI18n: { zh: '阴雨降温天', en: 'Rainy / Stormy' },
    shortTag: '风雨',
    shortTagI18n: { zh: '风雨', en: 'Rain/Storm' },
    weatherIcon: '🌧️',
    briefing: '受降雨/恶劣天气影响，线下散客明显收缩，接团或适度降价更稳现金。',
    briefingI18n: {
      zh: '降雨或恶劣天气抑制出行，可考虑接协议团或适度让利保入住。',
      en: 'Bad weather reduces walk-ins. Group blocks or gentle discounts help cash flow.',
    },
    demandMult: 0.68,
    priceMult: 0.88,
    upElasticity: 2.55,
    downElasticity: 1.05,
    gougeThreshold: 1.22,
  },
  weekend: {
    id: 'weekend',
    name: '热闹周末夜',
    nameI18n: { zh: '热闹周末夜', en: 'Busy Weekend' },
    shortTag: '周末',
    shortTagI18n: { zh: '周末', en: 'Weekend' },
    weatherIcon: '✨',
    briefing: '周末休闲度假客群出动，需求充沛，适合适度提价扩大毛利。',
    briefingI18n: {
      zh: '周末出行旺盛，可适度提价并预留直订配额。',
      en: 'Weekend travelers boost demand—raise ADR moderately and reserve direct rooms.',
    },
    demandMult: 1.25,
    priceMult: 1.10,
    upElasticity: 1.9,
    downElasticity: 1.18,
    gougeThreshold: 1.38,
  },
  expo: {
    id: 'expo',
    name: '大型峰会展会',
    nameI18n: { zh: '大型峰会展会', en: 'Major Expo / Summit' },
    shortTag: '峰会',
    shortTagI18n: { zh: '峰会', en: 'Expo' },
    weatherIcon: '🏛️',
    briefing: '商圈会展溢出明显，差旅预算充足，记得少放平台留房给免佣会员！',
    briefingI18n: {
      zh: '会展带来大量差旅高客单客户，果断提价并留房给会员！',
      en: 'Expo visitors pay higher rates—push ADR up and keep rooms for direct guests.',
    },
    demandMult: 1.65,
    priceMult: 1.20,
    upElasticity: 1.5,
    downElasticity: 1.12,
    gougeThreshold: 1.50,
  },
  concert: {
    id: 'concert',
    name: '万人热门盛典',
    nameI18n: { zh: '万人热门盛典', en: 'Mega Concert / Peak' },
    shortTag: '爆满',
    shortTagI18n: { zh: '爆满', en: 'Peak' },
    weatherIcon: '🎤',
    briefing: '全城一房难求！果断提价吃溢价并控制平台放房！',
    briefingI18n: {
      zh: '周边盛典引爆全城订房潮！果断提价并严控平台配额！',
      en: 'Citywide sell-out wave! Push rates hard and cap OTA allocations.',
    },
    demandMult: 1.80,
    priceMult: 1.35,
    upElasticity: 1.2,
    downElasticity: 1.08,
    gougeThreshold: 1.68,
  },
  slump: {
    id: 'slump',
    name: '行业平淡期',
    nameI18n: { zh: '行业平淡期', en: 'Slow Off-Peak' },
    shortTag: '平淡',
    shortTagI18n: { zh: '平淡', en: 'Slow' },
    weatherIcon: '🍃',
    briefing: '客流相对平淡，别盲目低于八五折砸盘，用团单和老客摊薄固定成本。',
    briefingI18n: {
      zh: '市场处于淡季低谷，避免恶性甩卖，善用团单与直订老客摊薄房租。',
      en: 'Quiet market day—avoid heavy dumping; use group offers to cover fixed rent.',
    },
    demandMult: 0.72,
    priceMult: 0.90,
    upElasticity: 2.45,
    downElasticity: 1.08,
    gougeThreshold: 1.24,
  },
};

export const MILESTONE_INFO = {
  bill_day_10: {
    day: 10,
    shortLabel: { zh: 'D10 物业账单日', en: 'D10 Bill Day' },
    title: { zh: '季度第 10 天物业与刚性账单日', en: 'Cycle Day 10 Fixed Bill Settlement' },
    hint: { zh: '每 30 天周期的第 10 天必须结清刚性物业账单（前四大审计师可申请 3 天免息延期）。', en: 'Pay mandatory property bill on Cycle Day 10 (Auditor may defer 3 days interest-free).' },
  },
  bill_day_20: {
    day: 20,
    shortLabel: { zh: 'D20 刚性账单日', en: 'D20 Bill Day' },
    title: { zh: '季度第 20 天设备分期与税费账单日', en: 'Cycle Day 20 Equipment & Tax Bill' },
    hint: { zh: '每 30 天周期的第 20 天触发第二次刚性账单结算，请提前留出备用现金。', en: 'Prepare reserve cash for the second mandatory bill on Cycle Day 20.' },
  },
  quarter_festival: {
    day: 25,
    shortLabel: { zh: 'D25~27 超级峰值周', en: 'D25–27 Peak Window' },
    title: { zh: '全城盛典黄金周窗口', en: 'Citywide Peak Festival Window' },
    hint: { zh: '每周期第 25~27 天迎来最猛客流峰值，提价与控房的好时机！', en: 'Peak demand surge on Cycle Days 25–27. Raise rates and manage OTA quota!' },
  },
} as const;

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  labelI18n: LocalizedText;
  icon: string;
  cashOffset: number;
  demandMult: number;
  fcMult: number;
  badEventWeight: number;
  goodEventWeight: number;
  hint: string;
  hintI18n: LocalizedText;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  standard: {
    id: 'standard',
    label: '标准',
    labelI18n: { zh: '标准', en: 'Standard' },
    icon: '🏨',
    cashOffset: 0,
    demandMult: 1.0,
    fcMult: 1.0,
    badEventWeight: 1.0,
    goodEventWeight: 1.0,
    hint: '按剧本原版参数开局，平衡考验现金流、定价与口碑运营',
    hintI18n: {
      zh: '按剧本原版参数开局，平衡考验定价、渠道与账单日现金规划',
      en: 'True-to-scenario baseline testing pricing, channels, and bill-day cash planning',
    },
  },
  hard: {
    id: 'hard',
    label: '困难',
    labelI18n: { zh: '困难', en: 'Hard' },
    icon: '⚡',
    cashOffset: -2000,
    demandMult: 0.94,
    fcMult: 1.08,
    badEventWeight: 1.35,
    goodEventWeight: 0.9,
    hint: '启动现金 -¥2,000、固定成本 +8%、客流更挑剔且危机事件更频繁',
    hintI18n: {
      zh: '起始现金 -¥2,000、日租 +8%、客流小幅收紧且危机事件增加',
      en: '-¥2,000 start cash, +8% daily fixed cost, tighter demand & more crises',
    },
  },
  hell: {
    id: 'hell',
    label: '地狱',
    labelI18n: { zh: '地狱', en: 'Hell' },
    icon: '🔥',
    cashOffset: -4000,
    demandMult: 0.88,
    fcMult: 1.15,
    badEventWeight: 1.75,
    goodEventWeight: 0.8,
    hint: '极限高压生存：现金 -¥4,000、日租 +15%、客流紧缩且危机扎堆来袭',
    hintI18n: {
      zh: '极限高压：现金 -¥4,000、日租 +15%、客流紧缩且危机扎堆',
      en: 'Extreme survival: -¥4,000 cash, +15% fixed cost, strict demand & frequent crises',
    },
  },
};

export const DIFFICULTY_LIST: DifficultyConfig[] = [
  DIFFICULTIES.standard,
  DIFFICULTIES.hard,
  DIFFICULTIES.hell,
];

export function getDifficultyConfig(d?: string): DifficultyConfig {
  if (d === 'hard' || d === 'hell' || d === 'standard') {
    return DIFFICULTIES[d];
  }
  return DIFFICULTIES.standard;
}
