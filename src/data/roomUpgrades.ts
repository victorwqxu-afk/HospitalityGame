import type { LocalizedText } from '../data/scenarios';
import type { GameState } from '../engine/types';

export type RoomUpgradeId = 'soft_decor' | 'sleep_core' | 'heavy_hardfit';

export interface RoomUpgradeConfig {
  id: RoomUpgradeId;
  icon: string;
  name: LocalizedText;
  description: LocalizedText;
  costPerRoom: number;
  downtimeDays: number;
  fairPriceBonusPerRoom: number;
  vcReductionRatio: number;
  grantsNoiseImmunityAtHalf?: boolean;
  batchOptions: ReadonlyArray<5 | 10 | 'all'>;
}

export interface RenovationDowntimeItem {
  id: string;
  upgradeId: RoomUpgradeId;
  rooms: number;
  remainingDays: number;
  activeFromDay: number;
}

export const ROOM_UPGRADES: Record<RoomUpgradeId, RoomUpgradeConfig> = {
  soft_decor: {
    id: 'soft_decor',
    icon: '🛋️',
    name: { zh: '软装微调', en: 'Soft Furnishings' },
    description: {
      zh: '高支床品、遮光帘与记忆枕；日间快速换装无需封房',
      en: 'High-thread linens, blackout drapes & pillows; zero downtime',
    },
    costPerRoom: 800,
    downtimeDays: 0,
    fairPriceBonusPerRoom: 25,
    vcReductionRatio: 0,
    batchOptions: [5, 'all'],
  },
  sleep_core: {
    id: 'sleep_core',
    icon: '🛏️',
    name: { zh: '核心睡感', en: 'Core Sleep System' },
    description: {
      zh: '零压记忆床垫、高端洗护与智能马桶；施工单房停售 1 天',
      en: 'Zero-G mattress, spa bath gear & smart toilet; closes batch 1d',
    },
    costPerRoom: 4200,
    downtimeDays: 1,
    fairPriceBonusPerRoom: 95,
    vcReductionRatio: 0,
    batchOptions: [5, 10, 'all'],
  },
  heavy_hardfit: {
    id: 'heavy_hardfit',
    icon: '🏗️',
    name: { zh: '重度硬装', en: 'Full Smart Hardfit' },
    description: {
      zh: '全屋客控、断桥铝静音窗与新风；停售 2 天，完成间降耗 35%',
      en: 'Smart room controls, acoustic windows & HVAC; 2d closure, -35% VC',
    },
    costPerRoom: 7500,
    downtimeDays: 2,
    fairPriceBonusPerRoom: 140,
    vcReductionRatio: 0.35,
    grantsNoiseImmunityAtHalf: true,
    batchOptions: [5, 10, 'all'],
  },
};

export const ROOM_UPGRADE_LIST: readonly RoomUpgradeConfig[] = [
  ROOM_UPGRADES.soft_decor,
  ROOM_UPGRADES.sleep_core,
  ROOM_UPGRADES.heavy_hardfit,
];

export function getRenovationClosedRooms(
  queue: readonly RenovationDowntimeItem[] | undefined,
  currentDay: number,
  totalRooms: number,
): number {
  if (!queue || queue.length === 0) return 0;
  const closed = queue.reduce((sum, item) => {
    if (currentDay >= item.activeFromDay && item.remainingDays > 0) {
      return sum + Math.max(0, Math.round(item.rooms));
    }
    return sum;
  }, 0);
  return Math.max(0, Math.min(totalRooms, closed));
}

export function getRoomUpgradeProgress(
  state: Pick<GameState, 'upgradedRoomCounts' | 'renovationDowntimeQueue'>,
  upgradeId: RoomUpgradeId,
  totalRooms: number,
): {
  completed: number;
  inProgress: number;
  remaining: number;
  activeDaysLeft: number;
} {
  const safeTotal = Math.max(1, totalRooms);
  const completed = Math.max(
    0,
    Math.min(safeTotal, Math.round(state.upgradedRoomCounts?.[upgradeId] ?? 0)),
  );
  const queueItems = (state.renovationDowntimeQueue ?? []).filter(
    (item) => item.upgradeId === upgradeId && item.remainingDays > 0,
  );
  const inProgress = Math.min(
    safeTotal - completed,
    queueItems.reduce((sum, item) => sum + Math.max(0, Math.round(item.rooms)), 0),
  );
  const remaining = Math.max(0, safeTotal - completed - inProgress);
  const activeDaysLeft = queueItems.reduce(
    (maxDays, item) => Math.max(maxDays, item.remainingDays),
    0,
  );

  return { completed, inProgress, remaining, activeDaysLeft };
}

export function getRoomUpgradeBonuses(
  state: Pick<GameState, 'upgradedRoomCounts'>,
  totalRooms: number,
): {
  fairPriceBonus: number;
  vcMultiplier: number;
  immuneNoise: boolean;
  totalUpgradedRooms: number;
} {
  const safeTotal = Math.max(1, totalRooms);
  const counts = state.upgradedRoomCounts ?? {};
  const softCount = Math.max(0, Math.min(safeTotal, counts.soft_decor ?? 0));
  const sleepCount = Math.max(0, Math.min(safeTotal, counts.sleep_core ?? 0));
  const hardCount = Math.max(0, Math.min(safeTotal, counts.heavy_hardfit ?? 0));

  const fairPriceBonus =
    ROOM_UPGRADES.soft_decor.fairPriceBonusPerRoom * (softCount / safeTotal) +
    ROOM_UPGRADES.sleep_core.fairPriceBonusPerRoom * (sleepCount / safeTotal) +
    ROOM_UPGRADES.heavy_hardfit.fairPriceBonusPerRoom * (hardCount / safeTotal);

  const vcMultiplier =
    1 - ROOM_UPGRADES.heavy_hardfit.vcReductionRatio * Math.min(1, hardCount / safeTotal);

  return {
    fairPriceBonus,
    vcMultiplier,
    immuneNoise: hardCount / safeTotal >= 0.5,
    totalUpgradedRooms: softCount + sleepCount + hardCount,
  };
}

export function getRoomUpgradeAssetValue(
  state: Pick<GameState, 'upgradedRoomCounts'>,
): number {
  const counts = state.upgradedRoomCounts ?? {};
  let totalCapex = 0;
  for (const cfg of ROOM_UPGRADE_LIST) {
    const completed = Math.max(0, Math.round(counts[cfg.id] ?? 0));
    totalCapex += completed * cfg.costPerRoom;
  }
  return Math.round(totalCapex * 0.8);
}

export function advanceRenovationQueue(
  queue: readonly RenovationDowntimeItem[] | undefined,
  upgradedRoomCounts: Partial<Record<RoomUpgradeId, number>> | undefined,
  nextDay: number,
  totalRooms: number,
): {
  nextQueue: RenovationDowntimeItem[];
  nextCounts: Partial<Record<RoomUpgradeId, number>>;
  alerts: LocalizedText[];
} {
  const nextCounts: Partial<Record<RoomUpgradeId, number>> = { ...(upgradedRoomCounts ?? {}) };
  const nextQueue: RenovationDowntimeItem[] = [];
  const alerts: LocalizedText[] = [];

  for (const item of queue ?? []) {
    if (nextDay <= item.activeFromDay) {
      // Day when renovation closure starts (nextDay === activeFromDay): stays at full downtime days
      nextQueue.push({ ...item });
      continue;
    }

    const updatedRemaining = item.remainingDays - 1;
    if (updatedRemaining > 0) {
      nextQueue.push({ ...item, remainingDays: updatedRemaining });
    } else {
      const cfg = ROOM_UPGRADES[item.upgradeId];
      const prevCount = Math.max(0, Math.round(nextCounts[item.upgradeId] ?? 0));
      nextCounts[item.upgradeId] = Math.min(totalRooms, prevCount + item.rooms);
      alerts.push({
        zh: `🛠️ ${item.rooms} 间【${cfg.name.zh}】已完工恢复营业（总计 ${nextCounts[item.upgradeId]}/${totalRooms} 间）！`,
        en: `🛠️ ${item.rooms} rooms finished [${cfg.name.en}] and reopened (${nextCounts[item.upgradeId]}/${totalRooms})!`,
      });
    }
  }

  return { nextQueue, nextCounts, alerts };
}
