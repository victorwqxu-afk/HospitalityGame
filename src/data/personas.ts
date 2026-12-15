import type { LocalizedText } from './scenarios';

export type PersonaId = 'auditor' | 'ota_bd' | 'influencer' | 'tycoon';

export interface PersonaConfig {
  id: PersonaId;
  icon: string;
  name: LocalizedText;
  summary: LocalizedText;
  prosTag: LocalizedText;
  consTag: LocalizedText;
  // Engine hooks
  cashDelta: number;
  reputationDelta: number;
  memberPoolDelta: number;
  fcMultiplier: number;
  canDeferBillDays: number;
  otaCommissionDelta: number;
  otaCommissionFloor: number;
  otaThrottleImmunityCharges: number;
  memberConversionMultiplier: number;
  positiveEventChanceBonus: number;
  reviewReplyBonusMultiplier: number;
  facilityDecayMultiplier: number;
  otaLockedUntilDay: number;
}

export const PERSONAS: Record<PersonaId, PersonaConfig> = {
  auditor: {
    id: 'auditor',
    icon: '📊',
    name: { zh: '前四大审计师', en: 'Ex-Big 4 Auditor' },
    summary: {
      zh: '擅长抠现金流与账期谈判，精算每一分固定成本，就是人看着有点严肃。',
      en: 'Master of cost control and payment terms, though a bit stiff with guests.',
    },
    prosTag: {
      zh: '日固定成本 -10% · 账单日可免息延期 3 天',
      en: '-10% Daily Fixed Cost · 3-Day Bill Deferral',
    },
    consTag: {
      zh: '过于刻板 · 初始口碑 -0.2',
      en: 'Overly rigid · Initial Rep -0.2',
    },
    cashDelta: 0,
    reputationDelta: -0.2,
    memberPoolDelta: 0,
    fcMultiplier: 0.9,
    canDeferBillDays: 3,
    otaCommissionDelta: 0,
    otaCommissionFloor: 0.1,
    otaThrottleImmunityCharges: 0,
    memberConversionMultiplier: 1.0,
    positiveEventChanceBonus: 0,
    reviewReplyBonusMultiplier: 1.0,
    facilityDecayMultiplier: 1.0,
    otaLockedUntilDay: 0,
  },
  ota_bd: {
    id: 'ota_bd',
    icon: '🤝',
    name: { zh: '前 OTA 资深 BD', en: 'Ex-OTA Senior BD' },
    summary: {
      zh: '熟透各大平台规则与扣点底线，开局少交佣金，还能硬刚一次平台限流。',
      en: 'Knows every OTA algorithm loophole. Cuts commission fees and blocks your first throttle.',
    },
    prosTag: {
      zh: '平台佣金 -5%（最低10%）· 自带 1 次限流免死金牌',
      en: 'OTA Fee -5% (min 10%) · 1x Throttle Shield',
    },
    consTag: {
      zh: '依赖平台 · 自有会员自然转化率减半 (0.5x)',
      en: 'Platform-reliant · Direct Member Growth 0.5x',
    },
    cashDelta: 0,
    reputationDelta: 0,
    memberPoolDelta: 0,
    fcMultiplier: 1.0,
    canDeferBillDays: 0,
    otaCommissionDelta: -0.05,
    otaCommissionFloor: 0.1,
    otaThrottleImmunityCharges: 1,
    memberConversionMultiplier: 0.5,
    positiveEventChanceBonus: 0,
    reviewReplyBonusMultiplier: 1.0,
    facilityDecayMultiplier: 1.0,
    otaLockedUntilDay: 0,
  },
  influencer: {
    id: 'influencer',
    icon: '📸',
    name: { zh: '初代网红博主', en: 'Viral Vlogger' },
    summary: {
      zh: '自带私域粉丝团与网感公关体质，出事容易反转圈粉，但重颜值疏于保养硬件。',
      en: 'Brings an instant fan club and lucky PR instincts, though heavy use wears down rooms faster.',
    },
    prosTag: {
      zh: '开局 +50 会员 · 概率好事 +20% · 回复好评 +25%',
      en: '+50 Members · +20% Lucky Event Odds · +25% Reply Gain',
    },
    consTag: {
      zh: '重颜值轻维护 · 设施每日损耗 +30%',
      en: 'Form over upkeep · +30% Facility Decay',
    },
    cashDelta: 0,
    reputationDelta: 0,
    memberPoolDelta: 50,
    fcMultiplier: 1.0,
    canDeferBillDays: 0,
    otaCommissionDelta: 0,
    otaCommissionFloor: 0.1,
    otaThrottleImmunityCharges: 0,
    memberConversionMultiplier: 1.0,
    positiveEventChanceBonus: 0.2,
    reviewReplyBonusMultiplier: 1.25,
    facilityDecayMultiplier: 1.3,
    otaLockedUntilDay: 0,
  },
  tycoon: {
    id: 'tycoon',
    icon: '🏢',
    name: { zh: '硬核地产老炮', en: 'Real Estate Veteran' },
    summary: {
      zh: '揣着雄厚启动现金进场，但看不上平台抽成规则，前 30 天纯靠会员、散客与团单硬扛！',
      en: 'Enters with +¥30,000 war chest, refuses OTA middlemen for Days 1–30—pure direct & group survival!',
    },
    prosTag: {
      zh: '开局资金直接 +¥30,000',
      en: '+¥30,000 Starting Cash',
    },
    consTag: {
      zh: '前 30 天强制禁用 OTA 平台渠道',
      en: 'OTA Channel Disabled for Days 1–30',
    },
    cashDelta: 30000,
    reputationDelta: 0,
    memberPoolDelta: 0,
    fcMultiplier: 1.0,
    canDeferBillDays: 0,
    otaCommissionDelta: 0,
    otaCommissionFloor: 0.1,
    otaThrottleImmunityCharges: 0,
    memberConversionMultiplier: 1.0,
    positiveEventChanceBonus: 0,
    reviewReplyBonusMultiplier: 1.0,
    facilityDecayMultiplier: 1.0,
    otaLockedUntilDay: 30,
  },
};

export const PERSONA_LIST: PersonaConfig[] = Object.values(PERSONAS);
