import {
  getScaledStarRepositioningBaseCost,
  getScenarioScale,
  roundToHundred,
} from './endlessV2';
import type { DaySchedule, GameEvent, GameState } from '../engine/types';

export type PoolTier = 'none' | 'outdoor' | 'indoor_heated';

export type AmenityBuildActionId = 'gym' | 'spa' | 'pool_outdoor' | 'pool_indoor';

export type AmenityToggleTarget = 'gym_public_pass' | 'pool_public_pass';

export interface AmenitiesState {
  hasGym: boolean;
  hasSpa: boolean;
  poolTier: PoolTier;
  gymPublicPass: boolean;
  poolPublicPass: boolean;
}

export const DEFAULT_AMENITIES: AmenitiesState = {
  hasGym: false,
  hasSpa: false,
  poolTier: 'none',
  gymPublicPass: false,
  poolPublicPass: false,
};

export const AMENITY_CONFIG = {
  gym: {
    capex: 45000,
    dailyOpex: 150,
    fairPriceBonus: 15,
    weekdayDemandBonus: 0.15,
    ratingFloorProtection: 0.2,
    starDiscount: 50000,
    publicPassRevenue: 450,
    publicPassRatingDelta: -0.015,
  },
  spa: {
    capex: 95000,
    dailyOpex: 650,
    normalConversion: 0.25,
    counterCyclicalConversion: 0.50,
    spendPerGuest: 220,
  },
  poolOutdoor: {
    capex: 160000,
    dailyOpex: 950,
    fairPriceBonus: 100,
    sunnyWeekendDemandBonus: 0.25,
    memberConvMult: 1.3,
    publicPassRevenue: 1200,
    publicPassRatingDelta: -0.015,
  },
  poolIndoor: {
    capex: 320000,
    upgradeFromOutdoorCapex: 180000,
    dailyOpex: 1600,
    fairPriceBonus: 160,
    allWeatherDemandBonus: 0.2,
    memberConvMult: 1.45,
    publicPassRevenue: 1400,
    publicPassRatingDelta: -0.015,
  },
} as const;

export function getStarRepositioningEffectiveCost(
  state: Pick<GameState, 'amenities'> & Partial<Pick<GameState, 'baseTotalRooms' | 'scenarioId'>>,
): number {
  const baseCost = getScaledStarRepositioningBaseCost(state);
  const scale = getScenarioScale(state);
  const discount = state.amenities?.hasGym
    ? roundToHundred(AMENITY_CONFIG.gym.starDiscount * scale)
    : 0;
  return Math.max(0, baseCost - discount);
}

export function getAmenityFairPriceBonus(amenities?: AmenitiesState): number {
  if (!amenities) return 0;
  let bonus = amenities.hasGym ? AMENITY_CONFIG.gym.fairPriceBonus : 0;
  if (amenities.poolTier === 'indoor_heated') bonus += AMENITY_CONFIG.poolIndoor.fairPriceBonus;
  else if (amenities.poolTier === 'outdoor') bonus += AMENITY_CONFIG.poolOutdoor.fairPriceBonus;
  return bonus;
}

export function getAmenityAssetValue(amenities?: AmenitiesState): number {
  if (!amenities) return 0;
  let totalCapex = 0;
  if (amenities.hasGym) totalCapex += AMENITY_CONFIG.gym.capex;
  if (amenities.hasSpa) totalCapex += AMENITY_CONFIG.spa.capex;
  if (amenities.poolTier === 'outdoor') totalCapex += AMENITY_CONFIG.poolOutdoor.capex;
  else if (amenities.poolTier === 'indoor_heated') totalCapex += AMENITY_CONFIG.poolIndoor.capex;
  return Math.round(totalCapex * 0.8);
}

export interface AmenityDailyEffects {
  dailyOpex: number;
  fairPriceBonus: number;
  demandDelta: number;
  memberConvMult: number;
  isSpaCounterCyclical: boolean;
  spaRevenue: number;
  publicPassRevenue: number;
  amenityRevenue: number;
  publicPassRatingDelta: number;
  publicPassBadReviewMult: number;
  ratingFloorBonus: number;
}

export function getAmenityDailyEffects(
  state: Pick<GameState, 'amenities' | 'activeMacroCycleId'>,
  daySchedule: DaySchedule,
  roomsSold: number,
): AmenityDailyEffects {
  const am = state.amenities ?? DEFAULT_AMENITIES;

  let dailyOpex = 0;
  if (am.hasGym) dailyOpex += AMENITY_CONFIG.gym.dailyOpex;
  if (am.hasSpa) dailyOpex += AMENITY_CONFIG.spa.dailyOpex;
  if (am.poolTier === 'outdoor') dailyOpex += AMENITY_CONFIG.poolOutdoor.dailyOpex;
  else if (am.poolTier === 'indoor_heated') dailyOpex += AMENITY_CONFIG.poolIndoor.dailyOpex;

  const fairPriceBonus = getAmenityFairPriceBonus(am);

  let demandDelta = 0;
  if (am.hasGym && !daySchedule.isWeekend) {
    demandDelta += AMENITY_CONFIG.gym.weekdayDemandBonus;
  }

  const isBadWeather = daySchedule.weather === 'rain' || daySchedule.weather === 'extreme';
  if (am.poolTier === 'indoor_heated') {
    demandDelta += AMENITY_CONFIG.poolIndoor.allWeatherDemandBonus;
  } else if (
    am.poolTier === 'outdoor' &&
    !isBadWeather &&
    (daySchedule.weather === 'sunny' || daySchedule.isWeekend)
  ) {
    demandDelta += AMENITY_CONFIG.poolOutdoor.sunnyWeekendDemandBonus;
  }

  const memberConvMult =
    am.poolTier === 'indoor_heated'
      ? AMENITY_CONFIG.poolIndoor.memberConvMult
      : am.poolTier === 'outdoor'
        ? AMENITY_CONFIG.poolOutdoor.memberConvMult
        : 1.0;

  const isSpaCounterCyclical =
    isBadWeather ||
    daySchedule.conditionId === 'weekday_rain' ||
    state.activeMacroCycleId === 'corp_winter';
  const spaConversion = isSpaCounterCyclical
    ? AMENITY_CONFIG.spa.counterCyclicalConversion
    : AMENITY_CONFIG.spa.normalConversion;
  const spaRevenue = am.hasSpa
    ? Math.round(Math.max(0, roomsSold) * spaConversion * AMENITY_CONFIG.spa.spendPerGuest)
    : 0;

  let publicPassRevenue = 0;
  let publicPassRatingDelta = 0;
  let publicPassBadReviewMult = 1.0;

  if (am.hasGym && am.gymPublicPass) {
    publicPassRevenue += AMENITY_CONFIG.gym.publicPassRevenue;
    publicPassRatingDelta += AMENITY_CONFIG.gym.publicPassRatingDelta;
    publicPassBadReviewMult += 0.12;
  }
  if (am.poolTier !== 'none' && am.poolPublicPass) {
    const poolRev =
      am.poolTier === 'indoor_heated'
        ? AMENITY_CONFIG.poolIndoor.publicPassRevenue
        : AMENITY_CONFIG.poolOutdoor.publicPassRevenue;
    publicPassRevenue += poolRev;
    publicPassRatingDelta += AMENITY_CONFIG.poolOutdoor.publicPassRatingDelta;
    publicPassBadReviewMult += 0.15;
  }

  return {
    dailyOpex,
    fairPriceBonus,
    demandDelta,
    memberConvMult,
    isSpaCounterCyclical,
    spaRevenue,
    publicPassRevenue,
    amenityRevenue: spaRevenue + publicPassRevenue,
    publicPassRatingDelta: Math.round(publicPassRatingDelta * 1000) / 1000,
    publicPassBadReviewMult,
    ratingFloorBonus: am.hasGym ? AMENITY_CONFIG.gym.ratingFloorProtection : 0,
  };
}

export const AMENITY_EVENTS: GameEvent[] = [
  {
    id: 'amenity_pool_chlorine_check',
    title: '泳池余氯水质飞检',
    titleI18n: { zh: '泳池余氯水质飞检', en: 'Surprise Pool Chlorine Inspection' },
    category: 'crisis',
    categoryBadgeI18n: { zh: '康体运营 · 水质监管', en: 'Wellness · Pool Compliance' },
    story: '卫监突击抽检酒店泳池循环过滤机房与余氯指标，检测报告将在今晚公示！',
    storyI18n: {
      zh: '卫监突击抽检酒店泳池循环过滤机房与余氯指标，检测报告将在今晚公示！',
      en: 'Health inspectors arrived unexpectedly to test pool filtration and chlorine levels!',
    },
    isEligible: (s) => (s.amenities?.poolTier ?? 'none') !== 'none',
    choices: [
      {
        id: 'pool_deep_flush',
        label: '立即停用并请第三方深度换水消毒',
        labelI18n: {
          zh: '立即停用并请第三方深度换水消毒',
          en: 'Close Pool & Run Emergency Deep Sanitization',
        },
        tag: '合规止损',
        tagI18n: { zh: '合规止损', en: 'Compliance' },
        previewSummary: '高额专业消毒支出，但能保住口碑并顺利过检',
        riskHint: {
          zh: '需支付一笔专业消杀与换水加急费，但可保住品牌与口碑评定',
          en: 'Costs an emergency water-treatment fee, but passes inspection cleanly',
        },
        outcomeText: '连夜换水加药后余氯指标全绿通过，住客称赞门店卫生严谨。',
        outcomeTextI18n: {
          zh: '连夜换水加药后余氯指标全绿通过，住客称赞门店卫生严谨。',
          en: 'Overnight deep sanitization passed every test; guests praised hygiene rigor.',
        },
        effects: {
          cashDelta: -5500,
          ratingDelta: 0.04,
          facilityConditionDelta: 3,
        },
      },
      {
        id: 'pool_minor_dose',
        label: '内部加投氯片硬扛检查',
        labelI18n: {
          zh: '内部加投氯片硬扛检查',
          en: 'Quick In-House Chlorine Adjustment',
        },
        tag: '赌一把',
        tagI18n: { zh: '赌过关', en: 'Gamble' },
        previewSummary: '零额外支出，但一旦余氯超标将引发罚款与差评',
        riskHint: {
          zh: '暂不花加急费，但存在被开罚单与皮肤刺激投诉的高风险',
          en: 'Avoids upfront fee, but risks a fine and skin-irritation complaints',
        },
        outcomeText: '内部应急加投了消毒片迎检，',
        outcomeTextI18n: {
          zh: '内部应急加投了消毒片迎检，',
          en: 'Staff dosed extra chlorine tablets ahead of the swab.',
        },
        effects: {
          probabilityBranch: {
            chance: 0.65,
            isPositiveBranch: false,
            triggeredText: '结果余氯严重刺眼超标被亮黄牌！领了罚单并招致住客退订。',
            triggeredTextI18n: {
              zh: '结果余氯严重刺眼超标被亮黄牌！领了罚单并招致住客退订。',
              en: 'Excess chlorine failed the test! Fined and hit by guest complaints.',
            },
            safeText: '侥幸踩线过关，不过有外卡居民抱怨池水味道偏重。',
            safeTextI18n: {
              zh: '侥幸踩线过关，不过有外卡居民抱怨池水味道偏重。',
              en: 'Barely scraped through, though a few swimmers noticed a strong odor.',
            },
            triggeredEffects: {
              cashDelta: -9000,
              ratingDelta: -0.18,
            },
          },
        },
      },
    ],
  },
  {
    id: 'amenity_gym_equipment_injury',
    title: '健身房器械老化伤客风波',
    titleI18n: { zh: '健身房器械老化伤客风波', en: 'Gym Equipment Strain Incident' },
    category: 'crisis',
    categoryBadgeI18n: { zh: '康体运营 · 安全事故', en: 'Wellness · Safety' },
    story: '一名夜跑住客在器械区使用力量架时滑轮卡顿导致扭伤，要求酒店立即出面处理！',
    storyI18n: {
      zh: '一名夜跑住客在器械区使用力量架时滑轮卡顿导致扭伤，要求酒店立即出面处理！',
      en: 'A guest sprained their wrist on a stiff cable pulley in the gym and wants accountability.',
    },
    isEligible: (s) => Boolean(s.amenities?.hasGym),
    choices: [
      {
        id: 'gym_full_replace',
        label: '全额医疗赔付 + 厂商更换钢索轴承',
        labelI18n: {
          zh: '全额医疗赔付 + 厂商更换钢索轴承',
          en: 'Cover Medical Care & Replace Cable Pulleys',
        },
        tag: '稳妥担责',
        tagI18n: { zh: '担当安抚', en: 'Care' },
        previewSummary: '花钱消灾并提升硬件耐久与住客好感',
        riskHint: {
          zh: '付出一笔慰问金与配件维保费，可稳住口碑并顺带保养设施',
          en: 'Costs compensation + repair fees, protecting reputation and hardware condition',
        },
        outcomeText: '店长亲自陪诊并用礼篮安抚，住客不仅撤销投诉还夸赞专业负责。',
        outcomeTextI18n: {
          zh: '店长亲自陪诊并用礼篮安抚，住客不仅撤销投诉还夸赞专业负责。',
          en: 'Escorted care and quick OEM parts earned praise instead of an angry review.',
        },
        effects: {
          cashDelta: -4200,
          ratingDelta: 0.03,
          facilityConditionDelta: 5,
        },
      },
      {
        id: 'gym_dispute_disclaimer',
        label: '搬出“运动自担风险免责牌”冷处理',
        labelI18n: {
          zh: '搬出“运动自担风险免责牌”冷处理',
          en: 'Cite Liability Waiver & Offer Ice Pack Only',
        },
        tag: '省钱冷处理',
        tagI18n: { zh: '省钱硬扛', en: 'Save Cash' },
        previewSummary: '省下当下支出，但极其容易引发社媒曝光与差评',
        riskHint: {
          zh: '账面暂不失血，但客诉升级与口碑暴跌风险极高',
          en: 'Saves immediate cash, but high chance of viral backlash and rating drop',
        },
        outcomeText: '住客怒将器械生锈照片发上本地生活榜，',
        outcomeTextI18n: {
          zh: '住客怒将器械生锈照片发上本地生活榜，',
          en: 'The frustrated guest posted photos of frayed gym cables online.',
        },
        effects: {
          ratingDelta: -0.14,
          facilityConditionDelta: -4,
        },
      },
    ],
  },
  {
    id: 'amenity_spa_therapist_poached',
    title: 'SPA 头牌技师被高薪挖角',
    titleI18n: { zh: 'SPA 头牌技师被高薪挖角', en: 'Lead SPA Therapist Poaching Offer' },
    category: 'competitor',
    categoryBadgeI18n: { zh: '康体运营 · 人才保卫', en: 'Wellness · Talent' },
    story: '隔壁新开的高端水疗会所开出高额底薪想挖走你的金牌芳疗师团队！',
    storyI18n: {
      zh: '隔壁新开的高端水疗会所开出高额底薪想挖走你的金牌芳疗师团队！',
      en: 'A rival luxury spa down the block is trying to poach your star aromatherapy team!',
    },
    isEligible: (s) => Boolean(s.amenities?.hasSpa),
    choices: [
      {
        id: 'spa_retention_bonus',
        label: '发放留任签字费 + 提高推油提成点位',
        labelI18n: {
          zh: '发放留任签字费 + 提高推油提成点位',
          en: 'Pay Retention Bonus & Slightly Lift Daily Pay',
        },
        tag: '留住骨干',
        tagI18n: { zh: '加薪留人', en: 'Retain' },
        previewSummary: '付出留任奖金与微幅日薪增项，但保住 SPA 高口碑与会员转化',
        riskHint: {
          zh: '消耗一笔留任补贴并略增几日人力支出，换取稳定体验与直订转化',
          en: 'Costs a retention bonus & mild temp OpEx, preserving guest praise and conversion',
        },
        outcomeText: '主理人团队全员留任并推出夜间安神香薰套餐，老客直订率明显抬头！',
        outcomeTextI18n: {
          zh: '主理人团队全员留任并推出夜间安神香薰套餐，老客直订率明显抬头！',
          en: 'Your lead therapists stayed and launched a signature aromatherapy ritual.',
        },
        effects: {
          cashDelta: -4800,
          ratingDelta: 0.05,
          memberPoolDelta: 6,
          newModifiers: [
            {
              id: 'spa_team_raise',
              label: { zh: 'SPA 技师留任加薪', en: 'SPA Team Retention Raise' },
              description: { zh: '短期康体人力微增', en: 'Temp SPA staff allowance' },
              remainingDays: 4,
              tempFcDelta: 220,
            },
          ],
        },
      },
      {
        id: 'spa_hire_temps',
        label: '放手任其跳槽，临时外包学徒顶岗',
        labelI18n: {
          zh: '放手任其跳槽，临时外包学徒顶岗',
          en: 'Let Them Walk & Hire Temp Trainees',
        },
        tag: '不加薪硬挺',
        tagI18n: { zh: '省钱换人', en: 'Cut Costs' },
        previewSummary: '不花一分留任费，但短期手艺参差可能导致差评与客流下跌',
        riskHint: {
          zh: '零现金留任支出，但短期口碑、熟客留存与需求热度均会受挫',
          en: 'No retention payout, yet temporary service slump hurts ratings & demand',
        },
        outcomeText: '外包学徒手法生疏引来老住客频繁吐槽，短期水疗与熟客热度回落。',
        outcomeTextI18n: {
          zh: '外包学徒手法生疏引来老住客频繁吐槽，短期水疗与熟客热度回落。',
          en: 'Inexperienced temp therapists triggered complaints and cooled repeat demand.',
        },
        effects: {
          ratingDelta: -0.1,
          newModifiers: [
            {
              id: 'spa_talent_slump',
              label: { zh: 'SPA 技师青黄不接', en: 'SPA Service Slump' },
              description: { zh: '短期客流热度略降', en: 'Mild demand drag after poaching' },
              remainingDays: 3,
              demandMultiplier: 0.88,
            },
          ],
        },
      },
    ],
  },
];
