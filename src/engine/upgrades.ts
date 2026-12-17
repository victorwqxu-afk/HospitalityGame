import type {
  MarketingActionConfig,
  MarketingActionId,
  UpgradeConfig,
  UpgradeId,
} from './types';

export const UPGRADES: Record<UpgradeId, UpgradeConfig> = {
  smart_laundry: {
    id: 'smart_laundry',
    name: '自助洗烘与智能锁',
    nameI18n: { zh: '自助洗烘与智能锁', en: 'Smart Laundry & Keyless' },
    cost: 3800,
    tag: '省钱降本',
    tagI18n: { zh: '省钱降本', en: 'Lower VC' },
    description: '集中洗烘床单搭配密码门锁，每卖一间房少花不少人工耗材。',
    descriptionI18n: {
      zh: '集中洗烘搭配密码门锁，每间房节省布草人工损耗。',
      en: 'Automated linen care & smart locks cut per-room cost.',
    },
    effectSummary: '单房打扫耗材成本 -¥9/间',
    effectSummaryI18n: { zh: '单房耗材 -¥9/间', en: 'Variable Cost -¥9/room' },
    vcReduction: 9,
  },
  lobby_coffee: {
    id: 'lobby_coffee',
    name: '大堂现磨咖啡角',
    nameI18n: { zh: '大堂现磨咖啡角', en: 'Craft Lobby Coffee Bar' },
    cost: 4500,
    tag: '口碑+留客',
    tagI18n: { zh: '口碑+留客', en: 'Rep & Direct' },
    description: '大堂增设精品手冲咖啡吧，退房扫码领券转化回头客更快。',
    descriptionI18n: {
      zh: '大堂增设精品现磨咖啡角，拉升氛围与直订转化。',
      en: 'Pour-over espresso bar wins reviews & direct signups.',
    },
    effectSummary: '参考价 +¥15 · 口碑+0.01 · 转会员加快',
    effectSummaryI18n: { zh: '参考价 +¥15 · 日口碑 +0.01 · 转会员+', en: 'Fair +¥15 · +0.01★/d · +Conv' },
    fairPriceBonus: 15,
    dailyRatingBonus: 0.01,
    memberConversionBonus: 0.06,
  },
  vip_lounge: {
    id: 'vip_lounge',
    name: '天台微醺酒廊',
    nameI18n: { zh: '天台微醺酒廊', en: 'Rooftop Cocktail Lounge' },
    cost: 5800,
    tag: '高阶溢价',
    tagI18n: { zh: '高端溢价', en: 'Luxury Tier' },
    description: '顶楼露台增设夜间特调与洽谈区，直接提升格调与参考房价。',
    descriptionI18n: {
      zh: '顶楼微醺酒廊营造高阶场景溢价与会员吸引力。',
      en: 'Rooftop bar lifts room rates and draws VIP stays.',
    },
    effectSummary: '参考价 +¥25 · 会员权益赋能',
    effectSummaryI18n: { zh: '参考价 +¥25 · 高阶溢价', en: 'Fair +¥25 · Prestige' },
    fairPriceBonus: 25,
    memberPoolBonus: 0,
  },
};

export const UPGRADE_LIST: UpgradeConfig[] = Object.values(UPGRADES);

export const MARKETING_ACTIONS: Record<MarketingActionId, MarketingActionConfig> = {
  frontdesk_gift: {
    id: 'frontdesk_gift',
    name: '前台送伴手礼',
    nameI18n: { zh: '前台送伴手礼', en: 'Front-Desk Welcome Gift' },
    cost: 600,
    tag: '攒会员',
    tagI18n: { zh: '攒会员', en: 'Convert' },
    description: '客人离店时送定制香薰片，引导扫码注册成为本店直订会员。',
    descriptionI18n: { zh: 'Scented souvenir converts guests into direct members.', en: 'Scented souvenir converts guests into direct members.' },
    effectSummary: '明日会员转化率大幅提升 (+25%)',
    effectSummaryI18n: { zh: '明日转会员率 +25%', en: '+25% member conv tomorrow' },
  },
  member_coupon: {
    id: 'member_coupon',
    name: '会员召回优惠券',
    nameI18n: { zh: '会员召回优惠券', en: 'Member Comeback Vouchers' },
    cost: 800,
    tag: '召唤老客',
    tagI18n: { zh: '唤回老客', en: 'Direct Surge' },
    description: '给沉睡会员发限时立减券，特别适合周末或盛典前拉动免佣直订。',
    descriptionI18n: { zh: 'Limited vouchers wake sleeping members for direct bookings.', en: 'Limited vouchers wake sleeping members for direct bookings.' },
    effectSummary: '明日会员需求 +45% · 立刻 +4 名会员',
    effectSummaryI18n: { zh: '明日会员需求 +45% · +4 人', en: '+45% member demand · +4 members' },
  },
  xhs_campaign: {
    id: 'xhs_campaign',
    name: '同城种草推广',
    nameI18n: { zh: '同城种草推广', en: 'Social Discovery Campaign' },
    cost: 1500,
    tag: '全店引流',
    tagI18n: { zh: '全店拉新', en: 'Traffic Boost' },
    description: '投放本地生活探店打卡推荐，提升未来 2 天全店热度与优质客流。',
    descriptionI18n: { zh: 'Local creator campaign lifts all channel demand for 2 days.', en: 'Local creator campaign lifts all channel demand for 2 days.' },
    effectSummary: '未来 2 天全店客流 +20% · +6 名会员',
    effectSummaryI18n: { zh: '2天全店客流 +20% · +6 人', en: '2d Demand +20% · +6 members' },
  },
};

export const MARKETING_ACTION_LIST: MarketingActionConfig[] = Object.values(MARKETING_ACTIONS);
