import type {
  MarketingActionConfig,
  MarketingActionId,
  UpgradeConfig,
  UpgradeId,
} from './types';

export const UPGRADES: Record<UpgradeId, UpgradeConfig> = {
  mattress: {
    id: 'mattress',
    name: '零压记忆绵床垫',
    cost: 4200,
    tag: '涨价底气',
    description: '全店更换五星级同款零压床垫，客人睡得好差评自然少。',
    effectSummary: '参考房价 +¥20 · 每天口碑 +0.01★',
    fairPriceBonus: 20,
    dailyRatingBonus: 0.01,
  },
  smart_laundry: {
    id: 'smart_laundry',
    name: '自助洗烘与智能锁',
    cost: 3800,
    tag: '省钱降本',
    description: '集中洗烘床单搭配密码门锁，每卖一间房少花不少人工耗材。',
    effectSummary: '单房打扫耗材成本 -¥9/间',
    vcReduction: 9,
  },
  lobby_coffee: {
    id: 'lobby_coffee',
    name: '大堂现磨咖啡角',
    cost: 4500,
    tag: '口碑+留客',
    description: '大堂增设精品手冲咖啡吧，退房扫码领券转化回头客更快。',
    effectSummary: '参考价 +¥15 · 口碑+0.01 · 转老客+6%',
    fairPriceBonus: 15,
    dailyRatingBonus: 0.01,
    memberConversionBonus: 0.06,
  },
  soundproofing: {
    id: 'soundproofing',
    name: '双层中空隔音窗',
    cost: 3500,
    tag: '不怕吵闹',
    description: '临街客房全部加装隔音密封窗，不再怕半夜施工或团客喧哗差评。',
    effectSummary: '免疫噪音差评 · 每天口碑 +0.01★',
    dailyRatingBonus: 0.01,
    immuneNoise: true,
  },
  vip_lounge: {
    id: 'vip_lounge',
    name: '天台微醺酒廊',
    cost: 5800,
    tag: '高阶溢价',
    description: '顶楼露台增设夜间特调与洽谈区，直接锁定一批高消费老客户。',
    effectSummary: '参考价 +¥25 · 立刻新增 +2.5 位回头客',
    fairPriceBonus: 25,
    memberPoolBonus: 2.5,
  },
  direct_miniapp: {
    id: 'direct_miniapp',
    name: '酒店直订小程序',
    cost: 4800,
    tag: '少交抽成',
    description: '搭建官方微信直订入口，让更多平台客人下次直接免抽成订房。',
    effectSummary: '转老客率 +10% · 立刻新增 +2 位回头客',
    memberConversionBonus: 0.1,
    memberPoolBonus: 2,
  },
};

export const UPGRADE_LIST: UpgradeConfig[] = Object.values(UPGRADES);

export const MARKETING_ACTIONS: Record<MarketingActionId, MarketingActionConfig> = {
  frontdesk_gift: {
    id: 'frontdesk_gift',
    name: '前台送伴手礼',
    cost: 600,
    tag: '攒回头客',
    description: '平台客人离店时送定制香薰片，引导加微信成为本店直订回头客。',
    effectSummary: '明天平台客人变回头客比例 +25%',
  },
  member_coupon: {
    id: 'member_coupon',
    name: '老客发优惠券',
    cost: 800,
    tag: '召唤老客',
    description: '给沉睡老客户发限时立减券，特别适合周末或演唱会前夕拉动直订。',
    effectSummary: '明天回头客订房 +45% · 立刻 +1 位老客',
  },
  xhs_campaign: {
    id: 'xhs_campaign',
    name: '同城探店推广',
    cost: 1500,
    tag: '全店引流',
    description: '投放本地生活探店打卡推荐，提升全店热度与优质客流。',
    effectSummary: '未来2天全店客流 +20% · +1.5 位老客',
  },
};

export const MARKETING_ACTION_LIST: MarketingActionConfig[] = Object.values(MARKETING_ACTIONS);
