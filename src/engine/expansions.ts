import { getAmenityAssetValue } from '../data/amenities';
import { BRANCH_CONFIG, BRANCH_TARGETS } from '../data/branchConfig';
import { ENDLESS_V2_BALANCE, getScenarioScale } from '../data/endlessV2';
import { FNB_CONFIG } from '../data/fnbConfig';
import { getRoomUpgradeAssetValue } from '../data/roomUpgrades';
import { INITIAL_FC_PER_DAY, TOTAL_ROOMS } from './constants';
import type { BranchInstance, ExpansionActionId, GameState } from './types';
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

export const ROOM_EXPANSION_TIERS: readonly RoomExpansionTier[] = [
  {
    level: 1,
    name: '加盖行政新楼层',
    nameEn: 'Build Executive Wing',
    cost: 30000,
    addRooms: 5,
    extraFc: 480,
    assetValue: 26000,
    benefitText: '+5 间客房 · 日增房租 ¥480',
    benefitTextEn: '+5 rooms · +¥480 daily FC',
  },
  {
    level: 2,
    name: '扩建观景主题楼层',
    nameEn: 'Add Skyline Wing',
    cost: 38000,
    addRooms: 5,
    extraFc: 520,
    assetValue: 33000,
    benefitText: '+5 间客房 · 日增房租 ¥520',
    benefitTextEn: '+5 rooms · +¥520 daily FC',
  },
  {
    level: 3,
    name: '加盖空中全景套房',
    nameEn: 'Penthouse Suites Floor',
    cost: 46000,
    addRooms: 5,
    extraFc: 560,
    assetValue: 40000,
    benefitText: '+5 间客房 · 日增房租 ¥560',
    benefitTextEn: '+5 rooms · +¥560 daily FC',
  },
];

export const RENOVATION_TIERS: readonly RenovationTier[] = [
  {
    level: 1,
    name: '公区门头轻奢翻新',
    nameEn: 'Lobby & Exterior Refresh',
    cost: 12000,
    fairPriceBonus: 12,
    instantRating: 0.15,
    gougeBonus: 0,
    memberConvBonus: 0,
    assetValue: 10000,
    benefitText: '公区翻新：参考价 +¥12 · 口碑 +0.15★ · 设施 +35',
    benefitTextEn: 'Public Area: Fair +¥12 · Rep +0.15★ · Facility +35',
  },
  {
    level: 2,
    name: '设计师大堂重装',
    nameEn: 'Designer Public Zone Overhaul',
    cost: 22000,
    fairPriceBonus: 15,
    instantRating: 0.2,
    gougeBonus: 0.08,
    memberConvBonus: 0,
    assetValue: 18500,
    benefitText: '公区翻新：参考价 +¥15 · 口碑 +0.20★ · 抗涨价增强',
    benefitTextEn: 'Public Area: Fair +¥15 · Rep +0.20★ · Higher price cap',
  },
  {
    level: 3,
    name: '标志性美学公区改造',
    nameEn: 'Landmark Aesthetic Lobby',
    cost: 36000,
    fairPriceBonus: 18,
    instantRating: 0.25,
    gougeBonus: 0.08,
    memberConvBonus: 0.05,
    assetValue: 30000,
    benefitText: '公区翻新：参考价 +¥18 · 口碑 +0.25★ · 转会员 +5%',
    benefitTextEn: 'Public Area: Fair +¥18 · Rep +0.25★ · +5% member conv',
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

export function getRoomExpansionExtraFc(
  state: Partial<Pick<GameState, 'baseFcPerDay' | 'baseTotalRooms'>>,
  tierIndex: number,
): number {
  const tier = ROOM_EXPANSION_TIERS[tierIndex];
  if (!tier) return 0;
  const baseFc = state.baseFcPerDay ?? INITIAL_FC_PER_DAY;
  const baseRooms = Math.max(1, state.baseTotalRooms ?? TOTAL_ROOMS);
  if (typeof state.baseFcPerDay === 'number' && Number.isFinite(state.baseFcPerDay)) {
    return Math.round((baseFc / baseRooms) * tier.addRooms * 0.85);
  }
  return tier.extraFc;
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
  state: Pick<GameState, 'extraRooms' | 'baseTotalRooms' | 'hasAnnexAcquired'> &
    Partial<Pick<GameState, 'memberAppState'>>,
): number {
  const tier = state.memberAppState?.tier;
  if (tier === 'none') return 0;
  if (tier === 'v1_lite') return 120;
  if (tier === 'v2_native') return Math.max(1200, getTotalRooms(state) * 25);
  return Math.max(450, getTotalRooms(state) * 10);
}

export function getExpansionBonuses(
  state: Pick<GameState, 'extraRooms' | 'renovationLevel' | 'restaurantLevel' | 'branchCount'> &
    Partial<Pick<GameState, 'baseFcPerDay' | 'baseTotalRooms'>>,
): ExpansionBonuses {
  const roomCountLevel = Math.round((state.extraRooms ?? 0) / 5);
  let extraFc = 0;
  for (let i = 0; i < roomCountLevel && i < ROOM_EXPANSION_TIERS.length; i++) {
    extraFc += getRoomExpansionExtraFc(state, i);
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

  return {
    extraFc,
    fairPriceBonus,
    gougeBonus,
    dailyRatingBonus: 0,
    memberConvBonus,
    restaurantProfitPerRoom: 0,
    branchBaseProfit: 0,
  };
}

export function getSingleBranchAssetValue(branch: BranchInstance): number {
  const target = BRANCH_TARGETS.find((t) => t.id === branch.targetId);
  const baseValuation = target
    ? target.assetValue * (branch.currentRooms / Math.max(1, target.initialRooms))
    : branch.currentRooms * BRANCH_CONFIG.expandBaseCostPerRoom * 0.8;
  const grossVal = Math.round(baseValuation * branch.equityRatio);
  return Math.max(0, grossVal - Math.max(0, branch.remainingLoanDebt));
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
  if (state.fnbState?.built) {
    total += FNB_CONFIG.assetValue;
  }
  for (const branch of state.branches ?? []) {
    total += getSingleBranchAssetValue(branch);
  }
  for (const id of state.ownedUpgrades) {
    const cfg = UPGRADES[id];
    if (cfg) total += Math.round(cfg.cost * 0.8);
  }
  total += getRoomUpgradeAssetValue(state);
  total += getAmenityAssetValue(state.amenities);
  if (state.hasStarRepositioning) {
    const scale = getScenarioScale(state);
    total += Math.max(
      0,
      Math.round(
        (ENDLESS_V2_BALANCE.starRepositioningAssetValue -
          ENDLESS_V2_BALANCE.starRepositioningValuationBonus) *
          scale,
      ),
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
    const dynamicFc = next ? getRoomExpansionExtraFc(state, level) : 0;
    return {
      id,
      icon: '🏗️',
      categoryLabel: `${currentRooms}/${maxPossibleRooms}`,
      level,
      maxLevel,
      title: next ? next.name : `已扩至 ${maxPossibleRooms} 间顶配`,
      titleEn: next ? next.nameEn : `Maxed at ${maxPossibleRooms} Rooms`,
      cost: next?.cost ?? 0,
      benefitText: next
        ? `+${next.addRooms} 间主楼客房 · 日增房租 ¥${dynamicFc}`
        : '主楼已满建加层',
      benefitTextEn: next
        ? `+${next.addRooms} main rooms · +¥${dynamicFc} daily FC`
        : 'All wings constructed',
      isMaxed: !next,
      affordable: Boolean(next && state.cash >= next.cost),
    };
  }

  const level = state.renovationLevel ?? 0;
  const maxLevel = RENOVATION_TIERS.length;
  const next = RENOVATION_TIERS[level];
  return {
    id: 'renovate_rooms',
    icon: '🎨',
    categoryLabel: `Lv.${level}/${maxLevel}`,
    level,
    maxLevel,
    title: next ? next.name : '公区装潢已满级',
    titleEn: next ? next.nameEn : 'Max Public Refresh',
    cost: next?.cost ?? 0,
    benefitText: next ? next.benefitText : '大堂与公区软装已达顶级水准',
    benefitTextEn: next ? next.benefitTextEn : 'Top benchmark public lobby design',
    isMaxed: !next,
    affordable: Boolean(next && state.cash >= next.cost),
  };
}
