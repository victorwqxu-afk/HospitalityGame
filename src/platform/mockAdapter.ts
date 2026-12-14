import type { AdPlacement, GameState, HallOfFameRecord } from '../engine/types';
import type { MockAdRequester, PlatformBridge, RewardedAdResult } from './types';

const RUN_STORAGE_KEY = 'xwg_hotel_active_run_v1';
const RECORDS_STORAGE_KEY = 'xwg_hotel_hall_of_fame_v1';

export function saveLocalRun(state: GameState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (state.phase === 'title' || state.phase === 'gameover' || state.phase === 'victory') {
      return;
    }
    window.localStorage.setItem(RUN_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadLocalRun(): GameState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(RUN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || typeof parsed.day !== 'number' || !Array.isArray(parsed.schedule)) {
      return null;
    }
    return {
      ...parsed,
      extraRooms: parsed.extraRooms ?? 0,
      renovationLevel: parsed.renovationLevel ?? 0,
      restaurantLevel: parsed.restaurantLevel ?? 0,
      branchCount: parsed.branchCount ?? 0,
    };
  } catch {
    return null;
  }
}

export function clearLocalRun(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(RUN_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadLocalRecords(): HallOfFameRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HallOfFameRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalRecord(record: HallOfFameRecord): HallOfFameRecord[] {
  const existing = loadLocalRecords().filter((r) => r.id !== record.id);
  const next = [record, ...existing]
    .sort((a, b) => b.score - a.score || b.endingCash - a.endingCash)
    .slice(0, 6);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore
  }
  return next;
}

export function createMockWebAdapter(requestMockAd?: MockAdRequester): PlatformBridge {
  return {
    env: 'web',

    async showRewardedAd(placement: AdPlacement): Promise<RewardedAdResult> {
      if (requestMockAd) {
        return requestMockAd(placement);
      }
      return { rewarded: true };
    },

    saveRun: saveLocalRun,
    loadRun: loadLocalRun,
    clearRun: clearLocalRun,
    saveBestRecord: saveLocalRecord,
    loadBestRecords: loadLocalRecords,

    async submitLeaderboardScore(): Promise<boolean> {
      return false;
    },

    async openLeaderboard(): Promise<boolean> {
      return false;
    },
  };
}
