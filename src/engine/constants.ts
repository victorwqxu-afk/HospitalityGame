import type { MarketConditionConfig, MarketConditionId, StaffingMode } from './types';

export const TOTAL_ROOMS = 30;
export const MAX_DAYS = 30;

export const INITIAL_CASH = 18000;
export const INITIAL_RATING = 3.3;
export const INITIAL_FAIR_PRICE = 300;
export const MIN_FAIR_PRICE_ANCHOR = 220;
export const INITIAL_VC_PER_ROOM = 45;
export const MIN_VC_PER_ROOM = 20;
export const INITIAL_FC_PER_DAY = 3250;
export const INITIAL_MEMBER_POOL = 2.0;
export const MAX_MEMBER_POOL = 16;

export const OTA_COMMISSION_RATE = 0.18;
export const MIN_ADR = 120;
export const MAX_ADR = 900;
export const ADR_STEP = 10;

export const DAY10_INSPECTION_FINE = 3500;
export const DAY15_RENT_AMOUNT = 8000;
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
  icon: string;
  fcDelta: number;
  shortTag: string;
  shortHint: string;
}

export const STAFFING_MODES: Record<StaffingMode, StaffingModeConfig> = {
  lean: {
    id: 'lean',
    label: '精简省钱',
    icon: '🧹',
    fcDelta: -450,
    shortTag: '-¥450',
    shortHint: '日工资省 ¥450；入住率 ≥72% 保洁忙不过来会掉口碑',
  },
  standard: {
    id: 'standard',
    label: '标准班次',
    icon: '👔',
    fcDelta: 0,
    shortTag: '标准',
    shortHint: '正常人手配置，成本和口碑最稳妥',
  },
  premium: {
    id: 'premium',
    label: '金牌管家',
    icon: '🌟',
    fcDelta: 550,
    shortTag: '+¥550',
    shortHint: '多花 ¥550；售出 ≥14 间时口碑 +0.05★、转老客 +6% 且更抗涨价',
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

export const MARKET_CONDITIONS: Record<MarketConditionId, MarketConditionConfig> = {
  weekday_normal: {
    id: 'weekday_normal',
    name: '平常工作日',
    shortTag: '平时',
    weatherIcon: '🌤️',
    briefing: '周边商务客稳定，按参考价附近定价最稳妥。',
    demandMult: 0.71,
    priceMult: 0.96,
    upElasticity: 2.4,
    downElasticity: 1.15,
    gougeThreshold: 1.28,
  },
  weekday_rain: {
    id: 'weekday_rain',
    name: '下雨降温天',
    shortTag: '下雨',
    weatherIcon: '🌧️',
    briefing: '下雨导致路边散客变少，有团单包房时可以考虑接下保现金。',
    demandMult: 0.5,
    priceMult: 0.86,
    upElasticity: 2.55,
    downElasticity: 1.05,
    gougeThreshold: 1.2,
  },
  weekend: {
    id: 'weekend',
    name: '热闹周末',
    shortTag: '周末',
    weatherIcon: '✨',
    briefing: '周末出游和约会客人增多，可以适当涨价多赚一笔。',
    demandMult: 0.98,
    priceMult: 1.08,
    upElasticity: 1.9,
    downElasticity: 1.18,
    gougeThreshold: 1.36,
  },
  expo: {
    id: 'expo',
    name: '会展高峰期',
    shortTag: '会展',
    weatherIcon: '🏛️',
    briefing: '周边展会人流量大、差旅预算充足，记得多留些房给免抽成回头客。',
    demandMult: 1.18,
    priceMult: 1.18,
    upElasticity: 1.5,
    downElasticity: 1.12,
    gougeThreshold: 1.48,
  },
  concert: {
    id: 'concert',
    name: '热门演唱会',
    shortTag: '爆满',
    weatherIcon: '🎤',
    briefing: '旁边体育馆开演唱会，全城一房难求！果断涨价并少给平台放房。',
    demandMult: 1.48,
    priceMult: 1.35,
    upElasticity: 1.2,
    downElasticity: 1.08,
    gougeThreshold: 1.68,
  },
  slump: {
    id: 'slump',
    name: '淡季冷清天',
    shortTag: '淡季',
    weatherIcon: '🍃',
    briefing: '今天客流偏少，别盲目低价甩卖，接团单更稳妥。',
    demandMult: 0.53,
    priceMult: 0.88,
    upElasticity: 2.45,
    downElasticity: 1.08,
    gougeThreshold: 1.22,
  },
};

export const MILESTONE_INFO = {
  day10_inspection: {
    day: 10,
    shortLabel: 'D10 消防卫生质检',
    title: '消防与卫生合规大检查',
    hint: '第10天检查：需至少完成1项装修或设施升级且口碑 ≥3.2★，否则罚款 ¥3,500。',
  },
  day15_rent: {
    day: 15,
    shortLabel: 'D15 交房租 ¥8,000',
    title: '半月房租与设备月供到期日',
    hint: '第15天必须缴纳 ¥8,000 房租，记得提前留好现金。',
  },
  day25_festival: {
    day: 25,
    shortLabel: 'D25~28 音乐节',
    title: '城市音乐节黄金周',
    hint: '第25~28天迎来全年最旺客流，提前装修扩房就能狠狠大赚一笔！',
  },
} as const;

export interface DifficultyConfig {
  id: import('./types').Difficulty;
  label: string;
  icon: string;
  startCash: number;
  demandMult: number;
  fcExtra: number;
  badEventWeight: number;
  goodEventWeight: number;
  hint: string;
}

export const DIFFICULTIES: Record<import('./types').Difficulty, DifficultyConfig> = {
  easy: {
    id: 'easy', label: '轻松', icon: '🌱', startCash: 22000, demandMult: 1.05, fcExtra: -250,
    badEventWeight: 0.7, goodEventWeight: 1.3,
    hint: '起始资金多、客人多、麻烦事少，适合第一次上手',
  },
  normal: {
    id: 'normal', label: '标准', icon: '🏨', startCash: INITIAL_CASH, demandMult: 1, fcExtra: 0,
    badEventWeight: 1, goodEventWeight: 1,
    hint: '原汁原味的 30 天求生',
  },
  hard: {
    id: 'hard', label: '地狱', icon: '🔥', startCash: 14000, demandMult: 0.93, fcExtra: 350,
    badEventWeight: 1.8, goodEventWeight: 0.8,
    hint: '本钱少、每天开销更高、坏事特别多，考验极限操作',
  },
};

export function getDifficultyConfig(d?: import('./types').Difficulty): DifficultyConfig {
  return DIFFICULTIES[d ?? 'normal'] ?? DIFFICULTIES.normal;
}
