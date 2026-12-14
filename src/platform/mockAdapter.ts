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

export function sanitizeSavedRun(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<GameState>;

  if (
    !Number.isInteger(parsed.day) ||
    (parsed.day as number) < 1 ||
    (parsed.day as number) > 30 ||
    !Array.isArray(parsed.schedule) ||
    parsed.schedule.length !== 30
  ) {
    return null;
  }

  if (
    !Number.isFinite(parsed.cash) ||
    !Number.isFinite(parsed.rating) ||
    !Number.isFinite(parsed.fairPrice) ||
    !Number.isFinite(parsed.memberPool)
  ) {
    return null;
  }

  const extraRooms =
    typeof parsed.extraRooms === 'number' && Number.isFinite(parsed.extraRooms)
      ? Math.max(0, Math.min(15, Math.round(parsed.extraRooms)))
      : 0;
  const renovationLevel =
    typeof parsed.renovationLevel === 'number' && Number.isFinite(parsed.renovationLevel)
      ? Math.max(0, Math.min(3, Math.round(parsed.renovationLevel)))
      : 0;
  const restaurantLevel =
    typeof parsed.restaurantLevel === 'number' && Number.isFinite(parsed.restaurantLevel)
      ? Math.max(0, Math.min(2, Math.round(parsed.restaurantLevel)))
      : 0;
  const branchCount =
    typeof parsed.branchCount === 'number' && Number.isFinite(parsed.branchCount)
      ? Math.max(0, Math.min(2, Math.round(parsed.branchCount)))
      : 0;

  let phase = parsed.phase ?? 'morning';
  if (phase === 'event' && !parsed.currentEvent) {
    phase = 'decision';
  } else if (phase === 'audit' && !parsed.lastAudit) {
    phase = 'morning';
  }

  const maxRooms = 30 + extraRooms;
  const rawDecision = parsed.currentDecision;
  const adr =
    rawDecision && typeof rawDecision.adr === 'number' && Number.isFinite(rawDecision.adr)
      ? Math.max(120, Math.min(900, Math.round(rawDecision.adr)))
      : 300;
  const otaQuota =
    rawDecision &&
    typeof rawDecision.otaQuota === 'number' &&
    Number.isFinite(rawDecision.otaQuota)
      ? Math.max(0, Math.min(maxRooms, Math.round(rawDecision.otaQuota)))
      : maxRooms;
  const acceptGroup = Boolean(rawDecision?.acceptGroup);
  const staffMode =
    rawDecision?.staffMode === 'lean' ||
    rawDecision?.staffMode === 'standard' ||
    rawDecision?.staffMode === 'premium'
      ? rawDecision.staffMode
      : 'standard';

  return {
    ...(parsed as GameState),
    phase,
    rating: Math.max(1.0, Math.min(5.0, parsed.rating as number)),
    fairPrice: Math.max(180, parsed.fairPrice as number),
    memberPool: Math.max(1.0, parsed.memberPool as number),
    extraRooms,
    renovationLevel,
    restaurantLevel,
    branchCount,
    ownedUpgrades: Array.isArray(parsed.ownedUpgrades) ? parsed.ownedUpgrades : [],
    activeBuffs: Array.isArray(parsed.activeBuffs) ? parsed.activeBuffs : [],
    usedEventIds: Array.isArray(parsed.usedEventIds) ? parsed.usedEventIds : [],
    history: Array.isArray(parsed.history) ? parsed.history : [],
    totalCommissionPaid:
      typeof parsed.totalCommissionPaid === 'number' && Number.isFinite(parsed.totalCommissionPaid)
        ? parsed.totalCommissionPaid
        : 0,
    totalCommissionSaved:
      typeof parsed.totalCommissionSaved === 'number' &&
      Number.isFinite(parsed.totalCommissionSaved)
        ? parsed.totalCommissionSaved
        : 0,
    difficulty:
      parsed.difficulty === 'easy' || parsed.difficulty === 'hard' ? parsed.difficulty : 'normal',
    currentDecision: {
      adr,
      otaQuota,
      acceptGroup,
      staffMode,
    },
  };
}

export function loadLocalRun(): GameState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(RUN_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeSavedRun(JSON.parse(raw));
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
