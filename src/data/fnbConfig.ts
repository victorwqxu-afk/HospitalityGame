import type { LocalizedText } from './scenarios';
import type { GameEvent } from '../engine/types';

export type FnbPositioning = 'buffet_breakfast' | 'bistro' | 'tea_lounge';
export type FnbIngredientMode = 'premade' | 'fresh';
export type FnbChefTier = 'standard_chef' | 'star_chef';

export interface FnbState {
  built: boolean;
  constructionDaysLeft: number;
  positioning: FnbPositioning;
  ingredientMode: FnbIngredientMode;
  chefTier: FnbChefTier;
  bundleWithRooms: boolean;
  premadeRisk: number;
  starChefDaysActive: number;
  hasGourmetAward: boolean;
}

export const DEFAULT_FNB_STATE: FnbState = {
  built: false,
  constructionDaysLeft: 0,
  positioning: 'buffet_breakfast',
  ingredientMode: 'fresh',
  chefTier: 'standard_chef',
  bundleWithRooms: false,
  premadeRisk: 0,
  starChefDaysActive: 0,
  hasGourmetAward: false,
};

export const FNB_CONFIG = {
  buildCapEx: 120000,
  buildDays: 3,
  assetValue: 100000,
  positioning: {
    buffet_breakfast: {
      id: 'buffet_breakfast' as const,
      name: { zh: '标准自助早餐', en: 'Buffet Breakfast' },
      desc: {
        zh: '仅服务住客，微利走量；赋予全店公允价 +¥45 与每日口碑 +0.01★',
        en: 'Guests-only buffet. Modest margin; grants +¥45 Fair Rate & +0.01★/day',
      },
      walkInBaseCovers: 0,
      guestAttachRate: 0.55,
      avgCheck: 68,
      roomFairPriceBonus: 45,
      dailyRatingBonus: 0.01,
      foodCostRateDelta: 0,
      memberConvBonus: 0,
      resortBoutiqueMemberConvBonus: 0,
      lowRatingThreshold: 0,
      lowRatingWalkInMult: 1.0,
    },
    bistro: {
      id: 'bistro' as const,
      name: { zh: '精品融合西餐', en: 'Artisan Fusion Bistro' },
      desc: {
        zh: '兼收住客与 Walk-in 客流，客单高；口碑 <4.0★ 时外部客流腰斩',
        en: 'Hotel + walk-in dining at high ticket; walk-ins halve if rating < 4.0★',
      },
      walkInBaseCovers: 22,
      guestAttachRate: 0.38,
      avgCheck: 165,
      roomFairPriceBonus: 20,
      dailyRatingBonus: 0,
      foodCostRateDelta: 0,
      memberConvBonus: 0.02,
      resortBoutiqueMemberConvBonus: 0.02,
      lowRatingThreshold: 4.0,
      lowRatingWalkInMult: 0.5,
    },
    tea_lounge: {
      id: 'tea_lounge' as const,
      name: { zh: '网红下午茶 + 酒廊', en: 'Tea & Cocktail Lounge' },
      desc: {
        zh: '甜品酒水食材成本 -8%，强力提升会员转化（海滨/网红店更明显）',
        en: '-8% food cost ratio on drinks & pastries; boosts direct member conversion',
      },
      walkInBaseCovers: 18,
      guestAttachRate: 0.45,
      avgCheck: 118,
      roomFairPriceBonus: 25,
      dailyRatingBonus: 0,
      foodCostRateDelta: -0.08,
      memberConvBonus: 0.08,
      resortBoutiqueMemberConvBonus: 0.14,
      lowRatingThreshold: 0,
      lowRatingWalkInMult: 1.0,
    },
  },
  ingredients: {
    premade: {
      id: 'premade' as const,
      name: { zh: '半成品 / 预制菜', en: 'Premade / Sous-Vide' },
      desc: {
        zh: '食材成本率仅 22% 且 0 报废，但每日积累食安舆情隐患风险',
        en: '22% ingredient cost & 0 spoilage, yet builds hidden PR scandal risk daily',
      },
      foodCostRate: 0.22,
      wastePerPortion: 0,
      dailyRiskGain: 12,
      scandalRiskThreshold: 45,
      dailyRatingDelta: -0.005,
      memberConvBonus: 0,
    },
    fresh: {
      id: 'fresh' as const,
      name: { zh: '新鲜冷链现做', en: 'Fresh Cold-Chain' },
      desc: {
        zh: '食材成本率 40% 且提升口碑；淡季/雨天滞销按 ¥18/份 计入食材报废亏损',
        en: '40% ingredient cost & rep boost; unsold stock spoils at ¥18/portion on slow/rainy days',
      },
      foodCostRate: 0.40,
      wastePerPortion: 18,
      dailyRiskGain: -15,
      scandalRiskThreshold: 999,
      dailyRatingDelta: 0.015,
      memberConvBonus: 0.03,
    },
  },
  chefs: {
    standard_chef: {
      id: 'standard_chef' as const,
      name: { zh: '常规厨师班底', en: 'Standard Kitchen Team' },
      desc: {
        zh: '固定人力 ¥650/天，出品稳健可控',
        en: '¥650/day fixed kitchen payroll; steady everyday execution',
      },
      dailyLaborCost: 650,
      checkBonus: 0,
      walkInMult: 1.0,
    },
    star_chef: {
      id: 'star_chef' as const,
      name: { zh: '重金明星主厨', en: 'Celebrity Executive Chef' },
      desc: {
        zh: '人力 ¥1,800/天，大幅拉高客单与客流；满 10 天有望入围城市必吃榜',
        en: '¥1,800/day payroll; lifts ticket & walk-ins; 10d tenure unlocks Gourmet Award',
      },
      dailyLaborCost: 1800,
      checkBonus: 45,
      walkInMult: 1.55,
      awardMinDays: 10,
      awardFairPriceBonus: 75,
      awardWalkInMult: 1.45,
    },
  },
  bundle: {
    offPeakDemandDelta: 0.18,
    freshIngredientCostPerRoom: 28,
    premadeIngredientCostPerRoom: 18,
  },
} as const;

export const FNB_POSITIONING_LIST = [
  FNB_CONFIG.positioning.buffet_breakfast,
  FNB_CONFIG.positioning.bistro,
  FNB_CONFIG.positioning.tea_lounge,
] as const;

export const FNB_INGREDIENT_LIST = [
  FNB_CONFIG.ingredients.fresh,
  FNB_CONFIG.ingredients.premade,
] as const;

export const FNB_CHEF_LIST = [
  FNB_CONFIG.chefs.standard_chef,
  FNB_CONFIG.chefs.star_chef,
] as const;

export const FNB_EVENTS: GameEvent[] = [
  {
    id: 'fnb_premade_scandal',
    title: '【美食博主扒皮料理包】',
    titleI18n: { zh: '【美食博主扒皮料理包】', en: '[F&B Crisis] Premade Meal Pack Exposed' },
    category: 'crisis',
    categoryBadgeI18n: { zh: '餐饮运营 · 食安舆情', en: 'F&B · Kitchen PR' },
    story:
      '一名拥有数十万粉丝的美食测评博主在后厨垃圾桶拍到撕开的工业预制料理包包装，实拍对比视频正在同城热传，质问为何卖高价西餐却吃料理包！',
    storyI18n: {
      zh: '一名美食测评博主在后厨拍到大量撕开的预制料理包，视频正在同城热传！',
      en: 'A popular food blogger filmed torn commercial meal pouches in your kitchen alley and uploaded an exposé!',
    },
    isEligible: (s) =>
      Boolean(
        s.fnbState?.built &&
          s.fnbState.ingredientMode === 'premade' &&
          (s.fnbState.premadeRisk ?? 0) >= FNB_CONFIG.ingredients.premade.scandalRiskThreshold,
      ),
    choices: [
      {
        id: 'fnb_apologize_switch_fresh',
        label: 'A. 公开致歉赔付并立刻全线改用新鲜冷链现做',
        labelI18n: {
          zh: 'A. 公开致歉赔付并立刻切回新鲜冷链现做',
          en: 'A. Apologize, Compensate & Switch to Fresh Cold-Chain',
        },
        tag: '诚意整改',
        tagI18n: { zh: '诚意整改', en: 'Clean Reset' },
        previewSummary: '支出公关赔付并切换鲜食供应链',
        riskHint: {
          zh: '【付出一笔食安公关赔付 · 口碑轻微承压并切回新鲜冷链清零隐患】',
          en: '[Pays PR compensation · Mild rating dip and switches kitchen cleanly to Fresh supply]',
        },
        outcomeText: '你坦诚致歉退一赔三并直播改造透明冷链厨房，风波很快平息！',
        outcomeTextI18n: {
          zh: '你坦诚致歉退一赔三并直播改造透明冷链厨房，风波很快平息！',
          en: 'Transparent apologies and an open fresh-kitchen upgrade calmed critics quickly.',
        },
        effects: {
          cashDelta: -9000,
          ratingDelta: -0.25,
          resetFnbPremadeRisk: true,
          switchFnbToFresh: true,
        },
      },
      {
        id: 'fnb_deny_premade',
        label: 'B. 嘴硬发律师函称是“独家定制中央厨房半成品”',
        labelI18n: {
          zh: 'B. 强硬发声明辩称“定制半成品”并删评冷处理',
          en: 'B. Defend Supply Chain & Issue Cease-and-Desist',
        },
        tag: '硬扛反噬',
        tagI18n: { zh: '硬扛公关', en: 'Hardline' },
        previewSummary: '爆发全网嘲讽与大额公关罚款危机',
        riskHint: {
          zh: '【高额舆情损失与口碑暴跌 · 仍保留当前供应链配置】',
          en: '[Severe reputation slump & heavy PR penalty · Keeps current ingredient mode]',
        },
        outcomeText: '强硬声明彻底激怒了网友和点评群众，一星差评和退单刷屏整晚！',
        outcomeTextI18n: {
          zh: '强硬声明彻底激怒了网友和点评群众，一星差评和退单刷屏整晚！',
          en: 'The tone-deaf legal threat backfired online, triggering heavy backlash and lost bookings.',
        },
        effects: {
          cashDelta: -16000,
          ratingDelta: -0.5,
          resetFnbPremadeRisk: true,
        },
      },
    ],
  },
  {
    id: 'fnb_gourmet_award',
    title: '【入围城市必吃榜 / 黑珍珠推荐】',
    titleI18n: { zh: '【入围城市必吃榜 / 黑珍珠推荐】', en: '[F&B Milestone] City Gourmet & Black Pearl Award' },
    category: 'opportunity',
    categoryBadgeI18n: { zh: '餐饮荣耀 · 高阶破圈', en: 'F&B · Gourmet Honor' },
    story:
      '重金挖来的明星主厨带队连续打磨出品，你的酒店西餐厅正式入选年度【城市必吃榜 · 黑珍珠推荐】候选榜单！',
    storyI18n: {
      zh: '明星主厨带队打磨出品，酒店西餐厅正式入围年度【城市必吃榜 · 黑珍珠推荐】！',
      en: 'Under your celebrity chef, the hotel restaurant just earned a prestigious City Gourmet & Black Pearl nomination!',
    },
    isEligible: (s) =>
      Boolean(
        s.fnbState?.built &&
          s.fnbState.chefTier === 'star_chef' &&
          (s.fnbState.starChefDaysActive ?? 0) >= FNB_CONFIG.chefs.star_chef.awardMinDays &&
          !s.fnbState.hasGourmetAward,
      ),
    choices: [
      {
        id: 'fnb_launch_award_tasting',
        label: 'A. 举办榜单品鉴晚宴，打造“美食+精品宿”金招牌',
        labelI18n: {
          zh: 'A. 举办榜单品鉴晚宴，打响“美食+美宿”金字招牌',
          en: 'A. Host Award Tasting Gala & Co-Brand Rooms + Dining',
        },
        tag: '重磅跃迁',
        tagI18n: { zh: '重磅推荐', en: 'Award Gala' },
        previewSummary: '投入小型品鉴接待费，永久抬升餐厅客流与全店公允房价',
        riskHint: {
          zh: '【小额品鉴晚宴支出 · 永久抬升客房参考价并引爆餐厅外部客流】',
          en: '[Small gala spend · Permanently raises hotel fair rate & dining walk-in surge]',
        },
        outcomeText: '黑珍珠奖牌正式挂上大堂礼宾台！外地食客专程为了一顿主厨晚宴订房入住！',
        outcomeTextI18n: {
          zh: '黑珍珠奖牌正式挂上大堂礼宾台！外地食客专程为了一顿主厨晚宴订房入住！',
          en: 'The Black Pearl plaque gleams in your lobby—foodies now book rooms just for dinner!',
        },
        effects: {
          cashDelta: -4500,
          ratingDelta: 0.16,
          memberPoolDelta: 12,
          grantFnbAward: true,
        },
      },
      {
        id: 'fnb_accept_award_quietly',
        label: 'B. 低调挂牌营业，稳吃榜单自然溢出流量',
        labelI18n: {
          zh: 'B. 低调挂牌营业，零额外投入接住榜单流量',
          en: 'B. Hang the Plaque & Ride Organic Award Traffic',
        },
        tag: '零费挂牌',
        tagI18n: { zh: '稳健领奖', en: 'Zero Spend' },
        previewSummary: '不花举办费直接领取榜单加持，提升客流与公允价',
        riskHint: {
          zh: '【零资金支出 · 依然解锁榜单永久公允房价与餐饮客流加持】',
          en: '[Zero cash outlay · Still unlocks permanent fair rate & dining walk-in boost]',
        },
        outcomeText: '即便没大操大办，点评App 上的金色入围勋章依然引来了络绎不绝的食客！',
        outcomeTextI18n: {
          zh: '即便没大操大办，点评榜单金色勋章依然引来了络绎不绝的食客！',
          en: 'Even without a gala, the golden award badge fills dining tables night after night!',
        },
        effects: {
          ratingDelta: 0.08,
          grantFnbAward: true,
        },
      },
    ],
  },
];

export function pickLocalizedText(text: LocalizedText, lang: 'zh' | 'en'): string {
  return lang === 'en' ? text.en : text.zh;
}
