import { TOTAL_ROOMS } from './constants';
import type { ExpansionActionId, GameState } from './types';
import { UPGRADES } from './upgrades';

export interface RoomExpansionTier {
  level: number;
  name: string;
  cost: number;
  addRooms: number;
  extraFc: number;
  assetValue: number;
  benefitText: string;
}

export interface RenovationTier {
  level: number;
  name: string;
  cost: number;
  fairPriceBonus: number;
  instantRating: number;
  gougeBonus: number;
  memberConvBonus: number;
  assetValue: number;
  benefitText: string;
}

export interface RestaurantTier {
  level: number;
  name: string;
  cost: number;
  profitPerRoom: number;
  fairPriceBonus: number;
  dailyRatingBonus: number;
  instantMembers: number;
  assetValue: number;
  benefitText: string;
}

export interface BranchTier {
  level: number;
  name: string;
  cost: number;
  minRating: number;
  baseDailyProfit: number;
  instantMembers: number;
  assetValue: number;
  benefitText: string;
}

export const ROOM_EXPANSION_TIERS: readonly RoomExpansionTier[] = [
  {
    level: 1,
    name: '加盖 7 楼客房',
    cost: 7500,
    addRooms: 5,
    extraFc: 300,
    assetValue: 8500,
    benefitText: '总房量 30→35 间 · 日增房租 ¥300',
  },
  {
    level: 2,
    name: '加盖 8 楼客房',
    cost: 9500,
    addRooms: 5,
    extraFc: 320,
    assetValue: 10500,
    benefitText: '总房量 35→40 间 · 日增房租 ¥320',
  },
  {
    level: 3,
    name: '加盖 9 楼空中套房',
    cost: 12000,
    addRooms: 5,
    extraFc: 350,
    assetValue: 13500,
    benefitText: '总房量 40→45 间 · 日增房租 ¥350',
  },
];

export const RENOVATION_TIERS: readonly RenovationTier[] = [
  {
    level: 1,
    name: '轻奢极简翻新',
    cost: 5000,
    fairPriceBonus: 35,
    instantRating: 0.2,
    gougeBonus: 0,
    memberConvBonus: 0,
    assetValue: 5500,
    benefitText: '参考房价 +¥35 · 口碑 +0.20★ · 告别老化',
  },
  {
    level: 2,
    name: '设计师精品重装',
    cost: 8500,
    fairPriceBonus: 45,
    instantRating: 0.2,
    gougeBonus: 0.08,
    memberConvBonus: 0,
    assetValue: 9500,
    benefitText: '参考房价 +¥45 · 口碑 +0.20★ · 涨价容忍度提升',
  },
  {
    level: 3,
    name: '城市顶奢地标装潢',
    cost: 12500,
    fairPriceBonus: 55,
    instantRating: 0.25,
    gougeBonus: 0.08,
    memberConvBonus: 0.05,
    assetValue: 14000,
    benefitText: '参考房价 +¥55 · 口碑 +0.25★ · 转回头客 +5%',
  },
];

export const RESTAURANT_TIERS: readonly RestaurantTier[] = [
  {
    level: 1,
    name: '开设精品西餐厅',
    cost: 6500,
    profitPerRoom: 32,
    fairPriceBonus: 15,
    dailyRatingBonus: 0.02,
    instantMembers: 0,
    assetValue: 7500,
    benefitText: '每入住 1 间净赚 +¥32 餐费 · 参考价 +¥15',
  },
  {
    level: 2,
    name: '升级主厨晚宴餐厅',
    cost: 8500,
    profitPerRoom: 56,
    fairPriceBonus: 20,
    dailyRatingBonus: 0.02,
    instantMembers: 2.0,
    assetValue: 9500,
    benefitText: '每入住 1 间净赚 +¥56 餐费 · 回头客 +2.0人',
  },
];

export const BRANCH_TIERS: readonly BranchTier[] = [
  {
    level: 1,
    name: '开设「滨海度假分店」',
    cost: 16000,
    minRating: 3.5,
    baseDailyProfit: 1250,
    instantMembers: 2.0,
    assetValue: 19000,
    benefitText: '每日分店分红约 ¥1,250 · 回头客 +2.0人',
  },
  {
    level: 2,
    name: '开设「CBD 旗舰分店」',
    cost: 24000,
    minRating: 3.8,
    baseDailyProfit: 1850,
    instantMembers: 2.5,
    assetValue: 28000,
    benefitText: '每日分店分红再增 ¥1,850 · 回头客 +2.5人',
  },
];

export interface ExpansionBonuses {
  extraFc: number;
  fairPriceBonus: number;
  gougeBonus: number;
  dailyRatingBonus: number;
  memberConvBonus: number;
  restaurantProfitPerRoom: number;
  branchBaseProfit: number;
}

export function getTotalRooms(state: Pick<GameState, 'extraRooms'>): number {
  return TOTAL_ROOMS + (state.extraRooms ?? 0);
}

export function getMaxMemberPool(state: Pick<GameState, 'extraRooms'>): number {
  return Math.max(16, Math.round(getTotalRooms(state) * 0.6));
}

export function getExpansionBonuses(
  state: Pick<GameState, 'extraRooms' | 'renovationLevel' | 'restaurantLevel' | 'branchCount'>,
): ExpansionBonuses {
  const roomCountLevel = Math.round((state.extraRooms ?? 0) / 5);
  let extraFc = 0;
  for (let i = 0; i < roomCountLevel && i < ROOM_EXPANSION_TIERS.length; i++) {
    extraFc += ROOM_EXPANSION_TIERS[i].extraFc;
  }

  let fairPriceBonus = 0;
  let gougeBonus = 0;
  let memberConvBonus = 0;
  const renoLv = state.renovationLevel ?? 0;
  for (let i = 0; i < renoLv && i < RENOVATION_TIERS.length; i++) {
    fairPriceBonus += RENOVATION_TIERS[i].fairPriceBonus;
    gougeBonus += RENOVATION_TIERS[i].gougeBonus;
    memberConvBonus += RENOVATION_TIERS[i].memberConvBonus;
  }

  let restaurantProfitPerRoom = 0;
  let dailyRatingBonus = 0;
  const restLv = state.restaurantLevel ?? 0;
  if (restLv >= 1) {
    const tier = RESTAURANT_TIERS[Math.min(restLv, RESTAURANT_TIERS.length) - 1];
    restaurantProfitPerRoom = tier.profitPerRoom;
  }
  for (let i = 0; i < restLv && i < RESTAURANT_TIERS.length; i++) {
    fairPriceBonus += RESTAURANT_TIERS[i].fairPriceBonus;
    dailyRatingBonus += RESTAURANT_TIERS[i].dailyRatingBonus;
  }

  let branchBaseProfit = 0;
  const branches = state.branchCount ?? 0;
  for (let i = 0; i < branches && i < BRANCH_TIERS.length; i++) {
    branchBaseProfit += BRANCH_TIERS[i].baseDailyProfit;
  }

  return {
    extraFc,
    fairPriceBonus,
    gougeBonus,
    dailyRatingBonus,
    memberConvBonus,
    restaurantProfitPerRoom,
    branchBaseProfit,
  };
}

export function getHotelAssetValuation(state: GameState): number {
  let total = 0;
  const roomCountLevel = Math.round((state.extraRooms ?? 0) / 5);
  for (let i = 0; i < roomCountLevel && i < ROOM_EXPANSION_TIERS.length; i++) {
    total += ROOM_EXPANSION_TIERS[i].assetValue;
  }
  const renoLv = state.renovationLevel ?? 0;
  for (let i = 0; i < renoLv && i < RENOVATION_TIERS.length; i++) {
    total += RENOVATION_TIERS[i].assetValue;
  }
  const restLv = state.restaurantLevel ?? 0;
  for (let i = 0; i < restLv && i < RESTAURANT_TIERS.length; i++) {
    total += RESTAURANT_TIERS[i].assetValue;
  }
  const branches = state.branchCount ?? 0;
  for (let i = 0; i < branches && i < BRANCH_TIERS.length; i++) {
    total += BRANCH_TIERS[i].assetValue;
  }
  for (const id of state.ownedUpgrades) {
    const cfg = UPGRADES[id];
    if (cfg) total += Math.round(cfg.cost * 0.8);
  }
  return total;
}

export interface ExpansionOfferCard {
  id: ExpansionActionId;
  icon: string;
  categoryLabel: string;
  level: number;
  maxLevel: number;
  title: string;
  cost: number;
  benefitText: string;
  isMaxed: boolean;
  affordable: boolean;
  lockReason?: string;
}

export function getNextExpansionOffer(
  state: GameState,
  id: ExpansionActionId,
): ExpansionOfferCard {
  if (id === 'expand_rooms') {
    const level = Math.round((state.extraRooms ?? 0) / 5);
    const maxLevel = ROOM_EXPANSION_TIERS.length;
    const next = ROOM_EXPANSION_TIERS[level];
    return {
      id,
      icon: '🏗️',
      categoryLabel: `客房 ${getTotalRooms(state)}/45间`,
      level,
      maxLevel,
      title: next ? next.name : '客房已扩至 45 间顶配',
      cost: next?.cost ?? 0,
      benefitText: next ? next.benefitText : '主楼已满建 9 层共 45 间客房',
      isMaxed: !next,
      affordable: Boolean(next && state.cash >= next.cost),
    };
  }

  if (id === 'renovate_rooms') {
    const level = state.renovationLevel ?? 0;
    const maxLevel = RENOVATION_TIERS.length;
    const next = RENOVATION_TIERS[level];
    return {
      id,
      icon: '🎨',
      categoryLabel: `装修 Lv.${level}/${maxLevel}`,
      level,
      maxLevel,
      title: next ? next.name : '顶奢地标装潢已满级',
      cost: next?.cost ?? 0,
      benefitText: next ? next.benefitText : '全店装潢已达城市顶级标杆',
      isMaxed: !next,
      affordable: Boolean(next && state.cash >= next.cost),
    };
  }

  if (id === 'upgrade_restaurant') {
    const level = state.restaurantLevel ?? 0;
    const maxLevel = RESTAURANT_TIERS.length;
    const next = RESTAURANT_TIERS[level];
    return {
      id,
      icon: '🍽️',
      categoryLabel: `西餐厅 Lv.${level}/${maxLevel}`,
      level,
      maxLevel,
      title: next ? next.name : '主厨西餐厅已满级',
      cost: next?.cost ?? 0,
      benefitText: next ? next.benefitText : '每入住 1 间房稳定贡献 +¥56 餐饮净利',
      isMaxed: !next,
      affordable: Boolean(next && state.cash >= next.cost),
    };
  }

  const level = state.branchCount ?? 0;
  const maxLevel = BRANCH_TIERS.length;
  const next = BRANCH_TIERS[level];
  const ratingBlocked = next && state.rating < next.minRating;
  return {
    id,
    icon: '🏢',
    categoryLabel: `分店 ${level}/${maxLevel}家`,
    level,
    maxLevel,
    title: next ? next.name : '双城连锁分店已开业',
    cost: next?.cost ?? 0,
    benefitText: next ? next.benefitText : '两家分店每日稳定输出高额分红',
    isMaxed: !next,
    affordable: Boolean(next && state.cash >= next.cost && !ratingBlocked),
    lockReason: ratingBlocked ? `需口碑达 ${next.minRating.toFixed(1)}★` : undefined,
  };
}
