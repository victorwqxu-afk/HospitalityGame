import { getAmenityAssetValue } from '../data/amenities';
import { ENDLESS_V2_BALANCE } from '../data/endlessV2';
import { getRoomUpgradeAssetValue } from '../data/roomUpgrades';
import { TOTAL_ROOMS } from './constants';
import type { ExpansionActionId, GameState } from './types';
import { UPGRADES } from './upgrades';

export interface RoomExpansionTier {
  level: number;
  name: string;
  nameEn: string;
  cost: number;
  addRooms: number;
  extraFc: number;
  assetValue: number;
  benefitText: string;
  benefitTextEn: string;
}

export interface RenovationTier {
  level: number;
  name: string;
  nameEn: string;
  cost: number;
  fairPriceBonus: number;
  instantRating: number;
  gougeBonus: number;
  memberConvBonus: number;
  assetValue: number;
  benefitText: string;
  benefitTextEn: string;
}

export interface RestaurantTier {
  level: number;
  name: string;
  nameEn: string;
  cost: number;
  profitPerRoom: number;
  fairPriceBonus: number;
  dailyRatingBonus: number;
  instantMembers: number;
  assetValue: number;
  benefitText: string;
  benefitTextEn: string;
}

export interface BranchTier {
  level: number;
  name: string;
  nameEn: string;
  cost: number;
  minRating: number;
  baseDailyProfit: number;
  instantMembers: number;
  assetValue: number;
  benefitText: string;
  benefitTextEn: string;
}

export const ROOM_EXPANSION_TIERS: readonly RoomExpansionTier[] = [
  {
    level: 1,
    name: '加盖行政新楼层',
    nameEn: 'Build Executive Wing',
    cost: 7500,
    addRooms: 5,
    extraFc: 300,
    assetValue: 8500,
    benefitText: '+5 间客房 · 日增房租 ¥300',
    benefitTextEn: '+5 rooms · +¥300 daily FC',
  },
  {
    level: 2,
    name: '扩建观景主题楼层',
    nameEn: 'Add Skyline Wing',
    cost: 9500,
    addRooms: 5,
    extraFc: 320,
    assetValue: 10500,
    benefitText: '+5 间客房 · 日增房租 ¥320',
    benefitTextEn: '+5 rooms · +¥320 daily FC',
  },
  {
    level: 3,
    name: '加盖空中全景套房',
    nameEn: 'Penthouse Suites Floor',
    cost: 12000,
    addRooms: 5,
    extraFc: 350,
    assetValue: 13500,
    benefitText: '+5 间客房 · 日增房租 ¥350',
    benefitTextEn: '+5 rooms · +¥350 daily FC',
  },
];

export const RENOVATION_TIERS: readonly RenovationTier[] = [
  {
    level: 1,
    name: '轻奢极简翻新',
    nameEn: 'Modern Minimal Refresh',
    cost: 5000,
    fairPriceBonus: 35,
    instantRating: 0.2,
    gougeBonus: 0,
    memberConvBonus: 0,
    assetValue: 5500,
    benefitText: '参考价 +¥35 · 口碑 +0.20★ · 设施焕新',
    benefitTextEn: 'Fair Rate +¥35 · Rep +0.20★ · Facility +35',
  },
  {
    level: 2,
    name: '设计师精品重装',
    nameEn: 'Designer Boutique Overhaul',
    cost: 8500,
    fairPriceBonus: 45,
    instantRating: 0.2,
    gougeBonus: 0.08,
    memberConvBonus: 0,
    assetValue: 9500,
    benefitText: '参考价 +¥45 · 口碑 +0.20★ · 抗涨价增强',
    benefitTextEn: 'Fair Rate +¥45 · Rep +0.20★ · Higher price cap',
  },
  {
    level: 3,
    name: '城市顶奢地标装潢',
    nameEn: 'Flagship Landmark Luxury',
    cost: 12500,
    fairPriceBonus: 55,
    instantRating: 0.25,
    gougeBonus: 0.08,
    memberConvBonus: 0.05,
    assetValue: 14000,
    benefitText: '参考价 +¥55 · 口碑 +0.25★ · 转会员提升',
    benefitTextEn: 'Fair Rate +¥55 · Rep +0.25★ · +5% member conv',
  },
];

export const RESTAURANT_TIERS: readonly RestaurantTier[] = [
  {
    level: 1,
    name: '开设精品西餐厅',
    nameEn: 'Open Bistro & Brunch',
    cost: 6500,
    profitPerRoom: 32,
    fairPriceBonus: 15,
    dailyRatingBonus: 0.02,
    instantMembers: 0,
    assetValue: 7500,
    benefitText: '每间售出 +¥32 餐费 · 参考价 +¥15',
    benefitTextEn: '+¥32/room dining profit · Fair Rate +¥15',
  },
  {
    level: 2,
    name: '升级主厨晚宴餐厅',
    nameEn: 'Chef Fine-Dining Upgrade',
    cost: 8500,
    profitPerRoom: 56,
    fairPriceBonus: 20,
    dailyRatingBonus: 0.02,
    instantMembers: 8,
    assetValue: 9500,
    benefitText: '每间售出 +¥56 餐费 · 会员 +8 人',
    benefitTextEn: '+¥56/room dining profit · +8 members',
  },
];

export const BRANCH_TIERS: readonly BranchTier[] = [
  {
    level: 1,
    name: '开设「精品联营分店」',
    nameEn: 'Open Partner Sister Hotel',
    cost: 16000,
    minRating: 3.5,
    baseDailyProfit: 1350,
    instantMembers: 8,
    assetValue: 19000,
    benefitText: '日分店分红约 ¥1,350 · 会员 +8 人',
    benefitTextEn: '~¥1,350/d branch dividend · +8 members',
  },
  {
    level: 2,
    name: '开设「都市旗舰分店」',
    nameEn: 'Open Metro Flagship Branch',
    cost: 24000,
    minRating: 3.8,
    baseDailyProfit: 2100,
    instantMembers: 12,
    assetValue: 28000,
    benefitText: '日分店分红再增 ¥2,100 · 会员 +12 人',
    benefitTextEn: '+¥2,100/d dividend · +12 members',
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

export function getTotalRooms(
  state: Pick<GameState, 'extraRooms' | 'baseTotalRooms' | 'hasAnnexAcquired'>,
): number {
  return (
    (state.baseTotalRooms ?? TOTAL_ROOMS) +
    (state.extraRooms ?? 0) +
    (state.hasAnnexAcquired ? ENDLESS_V2_BALANCE.annexAddedRooms : 0)
  );
}

export function getMaxMemberPool(
  state: Pick<GameState, 'extraRooms' | 'baseTotalRooms' | 'hasAnnexAcquired'>,
): number {
  return Math.max(450, getTotalRooms(state) * 10);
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
  total += getRoomUpgradeAssetValue(state);
  total += getAmenityAssetValue(state.amenities);
  if (state.hasStarRepositioning) {
    total += Math.max(
      0,
      ENDLESS_V2_BALANCE.starRepositioningAssetValue -
        ENDLESS_V2_BALANCE.starRepositioningValuationBonus,
    );
  }
  if (state.hasAnnexAcquired) {
    const capitalizedAnnexEquity =
      ENDLESS_V2_BALANCE.annexDownPaymentValuationBonus +
      (state.annexInstallmentsPaid ?? 0) * ENDLESS_V2_BALANCE.annexInstallmentValuationBonus;
    total += Math.max(
      0,
      ENDLESS_V2_BALANCE.annexAssetValue -
        capitalizedAnnexEquity -
        Math.max(0, state.annexDebtRemaining ?? 0),
    );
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
  titleEn: string;
  cost: number;
  benefitText: string;
  benefitTextEn: string;
  isMaxed: boolean;
  affordable: boolean;
  lockReason?: string;
  lockReasonEn?: string;
}

export function getNextExpansionOffer(
  state: GameState,
  id: ExpansionActionId,
): ExpansionOfferCard {
  const baseRooms = state.baseTotalRooms ?? TOTAL_ROOMS;
  const currentRooms = getTotalRooms(state);
  const maxPossibleRooms = baseRooms + 15;

  if (id === 'expand_rooms') {
    const level = Math.round((state.extraRooms ?? 0) / 5);
    const maxLevel = ROOM_EXPANSION_TIERS.length;
    const next = ROOM_EXPANSION_TIERS[level];
    return {
      id,
      icon: '🏗️',
      categoryLabel: `${currentRooms}/${maxPossibleRooms}`,
      level,
      maxLevel,
      title: next ? next.name : `已扩至 ${maxPossibleRooms} 间顶配`,
      titleEn: next ? next.nameEn : `Maxed at ${maxPossibleRooms} Rooms`,
      cost: next?.cost ?? 0,
      benefitText: next ? next.benefitText : '主楼已满建加层',
      benefitTextEn: next ? next.benefitTextEn : 'All wings constructed',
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
      categoryLabel: `Lv.${level}/${maxLevel}`,
      level,
      maxLevel,
      title: next ? next.name : '顶奢装潢已满级',
      titleEn: next ? next.nameEn : 'Max Luxury Renovation',
      cost: next?.cost ?? 0,
      benefitText: next ? next.benefitText : '全店装潢已达城市顶级标杆',
      benefitTextEn: next ? next.benefitTextEn : 'Top benchmark interior design',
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
      categoryLabel: `Lv.${level}/${maxLevel}`,
      level,
      maxLevel,
      title: next ? next.name : '主厨西餐厅已满级',
      titleEn: next ? next.nameEn : 'Max Chef Bistro',
      cost: next?.cost ?? 0,
      benefitText: next ? next.benefitText : '每售出 1 间房净赚 +¥56 餐费',
      benefitTextEn: next ? next.benefitTextEn : '+¥56/room net dining margin',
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
    categoryLabel: `${level}/${maxLevel}`,
    level,
    maxLevel,
    title: next ? next.name : '连锁分店已满编',
    titleEn: next ? next.nameEn : 'All Branches Open',
    cost: next?.cost ?? 0,
    benefitText: next ? next.benefitText : '两家分店每日稳定输出分红',
    benefitTextEn: next ? next.benefitTextEn : 'Both sister branches paying daily dividends',
    isMaxed: !next,
    affordable: Boolean(next && state.cash >= next.cost && !ratingBlocked),
    lockReason: ratingBlocked ? `需口碑 ≥ ${next.minRating.toFixed(1)}★` : undefined,
    lockReasonEn: ratingBlocked ? `Need ${next.minRating.toFixed(1)}★ Rep` : undefined,
  };
}
