import type { GameState } from '../engine/types';
import * as tapConstants from '../taptap-constants';

export type TapAchievementKey =
  | 'survive_month'
  | 'star_reposition'
  | 'annex_acquired'
  | 'chain_empire'
  | 'gourmet_bistro'
  | 'million_valuation';

export interface CloudSavePayload {
  version: 1;
  updatedAt: number;
  activeRun: GameState | null;
  meta: Record<string, unknown>;
}

export interface TapArchiveMeta {
  name: string;
  summary: string;
  playtime?: number;
}

export interface TapArchiveEntry {
  uuid?: string;
  fileId?: string;
  name?: string;
  modifiedTime?: number;
}

export interface TapCloudSaveManager {
  getArchiveList(opts: {
    success?: (res?: { saves?: TapArchiveEntry[] }) => void;
    fail?: (err?: unknown) => void;
  }): void | Promise<unknown>;
  getArchiveData(opts: {
    archiveUUID: string;
    archiveFileId: string;
    targetFilePath: string;
    success?: (res?: { filePath?: string }) => void;
    fail?: (err?: unknown) => void;
  }): void | Promise<unknown>;
  createArchive(opts: {
    archiveMetaData: TapArchiveMeta;
    archiveFilePath: string;
    success?: (res?: { uuid?: string; fileId?: string }) => void;
    fail?: (err?: unknown) => void;
  }): void | Promise<unknown>;
  updateArchive(opts: {
    archiveUUID: string;
    archiveMetaData: TapArchiveMeta;
    archiveFilePath: string;
    success?: (res?: { uuid?: string; fileId?: string }) => void;
    fail?: (err?: unknown) => void;
  }): void | Promise<unknown>;
}

export interface TapFileSystemManager {
  readFile(opts: { filePath: string; encoding: 'utf8'; success?: (res?: { data?: string }) => void; fail?: (err?: unknown) => void }): void;
  writeFile(opts: { filePath: string; data: string; encoding: 'utf8'; success?: () => void; fail?: (err?: unknown) => void }): void;
}

export interface TapAchievementManager {
  registerListener?(opts: {
    onAchievementSuccess?: (code?: number | string, achievement?: unknown) => void;
    onAchievementFailure?: (id?: string, code?: number | string, msg?: string) => void;
  }): void;
  unlockAchievement(opts: { achievementId: string }): void;
  showAchievements(): void;
}

export interface TapServiceHost {
  env?: { USER_DATA_PATH?: string };
  getCloudSaveManager?: () => TapCloudSaveManager;
  getFileSystemManager?: () => TapFileSystemManager;
  createAchievementManager?: (opts?: { toastEnable?: boolean }) => TapAchievementManager;
}

export const CLOUD_SAVE_MIN_INTERVAL_MS = 60_000;
const MAIN_ARCHIVE_NAME = 'main_save';

const rawConstants = tapConstants as Record<string, unknown>;
const configObj = (
  rawConstants.TAPTAP_CONFIG && typeof rawConstants.TAPTAP_CONFIG === 'object'
    ? rawConstants.TAPTAP_CONFIG
    : rawConstants
) as Record<string, unknown>;

function readLeaderboardIdFromExports(): string {
  const envId = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_TAPTAP_LEADERBOARD_ID : undefined;
  if (typeof envId === 'string' && envId.trim()) return envId.trim();
  const group = configObj.LEADERBOARDS as Record<string, unknown> | undefined;
  if (group && typeof group === 'object') {
    for (const val of Object.values(group)) {
      if (typeof val === 'string' && val.trim()) return val.trim();
      if (val && typeof val === 'object' && typeof (val as { id?: unknown }).id === 'string') return (val as { id: string }).id.trim();
    }
  }
  for (const [key, val] of Object.entries(configObj)) {
    if (key.startsWith('LEADERBOARD') && typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

function readAchievementIdFromExports(key: TapAchievementKey): string {
  const group = configObj.ACHIEVEMENTS as Record<string, unknown> | undefined;
  if (group && typeof group === 'object') {
    const entry = group[key] ?? group[key.toUpperCase()];
    if (typeof entry === 'string' && entry.trim()) return entry.trim();
    if (entry && typeof entry === 'object' && typeof (entry as { displayId?: unknown }).displayId === 'string') return (entry as { displayId: string }).displayId.trim();
    if (entry && typeof entry === 'object' && typeof (entry as { display_id?: unknown }).display_id === 'string') return (entry as { display_id: string }).display_id.trim();
  }
  const exact = configObj[`ACHIEVEMENT_${key.toUpperCase()}`];
  return typeof exact === 'string' && exact.trim() ? exact.trim() : '';
}

export function resolveTapLeaderboardId(override?: string): string {
  return override !== undefined ? override.trim() : readLeaderboardIdFromExports();
}

export function getTapHost(): TapServiceHost | undefined {
  try {
    return typeof window !== 'undefined' ? (window as unknown as { tap?: TapServiceHost }).tap : undefined;
  } catch {
    return undefined;
  }
}

export function canUseTapCloudSave(): boolean {
  const tap = getTapHost();
  return Boolean(
    typeof tap?.getCloudSaveManager === 'function' &&
      typeof tap?.getFileSystemManager === 'function' &&
      typeof tap?.env?.USER_DATA_PATH === 'string' &&
      tap.env.USER_DATA_PATH.length > 0,
  );
}

export function canUseTapAchievements(): boolean {
  return typeof getTapHost()?.createAchievementManager === 'function';
}

export function createTapServicesController() {
  let cloudInFlight = false;
  let lastUploadAt = 0;
  let cachedArchiveUUID: string | null = null;
  let achManager: TapAchievementManager | null = null;

  const getAchManager = (): TapAchievementManager | null => {
    const tap = getTapHost();
    if (typeof tap?.createAchievementManager !== 'function') return null;
    if (achManager) return achManager;
    try {
      achManager = tap.createAchievementManager({ toastEnable: true });
      achManager.registerListener?.({ onAchievementSuccess: () => undefined, onAchievementFailure: () => undefined });
      return achManager;
    } catch {
      return null;
    }
  };

  return {
    canCloudSave: canUseTapCloudSave,
    canAchievements: canUseTapAchievements,

    loadCloudSnapshot(): Promise<CloudSavePayload | null> {
      if (!canUseTapCloudSave() || cloudInFlight) return Promise.resolve(null);
      const tap = getTapHost()!;
      const cloud = tap.getCloudSaveManager!();
      const fs = tap.getFileSystemManager!();
      const filePath = `${tap.env!.USER_DATA_PATH}/save.json`;
      cloudInFlight = true;
      return new Promise<CloudSavePayload | null>((resolve) => {
        const done = (val: CloudSavePayload | null) => { cloudInFlight = false; resolve(val); };
        try {
          cloud.getArchiveList({
            success: (listRes) => {
              const saves = Array.isArray(listRes?.saves) ? listRes!.saves : [];
              const target = saves.find((s) => s?.name === MAIN_ARCHIVE_NAME) ?? saves.sort((a, b) => (b.modifiedTime ?? 0) - (a.modifiedTime ?? 0))[0];
              if (!target?.uuid || !target?.fileId) return done(null);
              cachedArchiveUUID = target.uuid;
              cloud.getArchiveData({
                archiveUUID: target.uuid,
                archiveFileId: target.fileId,
                targetFilePath: filePath,
                success: (dl) => fs.readFile({
                  filePath: dl?.filePath || filePath,
                  encoding: 'utf8',
                  success: (file) => {
                    try {
                      const parsed = JSON.parse(file?.data || '') as Partial<CloudSavePayload>;
                      done(parsed && parsed.version === 1 && typeof parsed.updatedAt === 'number' ? (parsed as CloudSavePayload) : null);
                    } catch { done(null); }
                  },
                  fail: () => done(null),
                }),
                fail: () => done(null),
              });
            },
            fail: () => done(null),
          });
        } catch { done(null); }
      });
    },

    saveCloudSnapshot(payload: CloudSavePayload, summary: string, playtimeSec: number): Promise<boolean> {
      if (!canUseTapCloudSave() || cloudInFlight) return Promise.resolve(false);
      const now = Date.now();
      if (lastUploadAt > 0 && now - lastUploadAt < CLOUD_SAVE_MIN_INTERVAL_MS) return Promise.resolve(false);
      const tap = getTapHost()!;
      const cloud = tap.getCloudSaveManager!();
      const fs = tap.getFileSystemManager!();
      const filePath = `${tap.env!.USER_DATA_PATH}/save.json`;
      const meta: TapArchiveMeta = { name: MAIN_ARCHIVE_NAME, summary: (summary || 'Hotel Tycoon Save').slice(0, 120), playtime: Math.max(0, Math.floor(playtimeSec)) };
      cloudInFlight = true;
      return new Promise<boolean>((resolve) => {
        const done = (ok: boolean) => { cloudInFlight = false; if (ok) lastUploadAt = Date.now(); resolve(ok); };
        try {
          fs.writeFile({
            filePath, data: JSON.stringify(payload), encoding: 'utf8',
            success: () => {
              const opts = {
                archiveMetaData: meta,
                archiveFilePath: filePath,
                success: (res?: { uuid?: string }) => { if (res?.uuid) cachedArchiveUUID = res.uuid; done(true); },
                fail: () => done(false),
              };
              if (cachedArchiveUUID) cloud.updateArchive({ archiveUUID: cachedArchiveUUID, ...opts });
              else cloud.createArchive(opts);
            },
            fail: () => done(false),
          });
        } catch { done(false); }
      });
    },

    unlockAchievement(key: TapAchievementKey): boolean {
      const id = readAchievementIdFromExports(key);
      if (!id) return false;
      const mgr = getAchManager();
      if (!mgr) return false;
      try { mgr.unlockAchievement({ achievementId: id }); return true; } catch { return false; }
    },

    openAchievements(): boolean {
      const mgr = getAchManager();
      if (!mgr) return false;
      try { mgr.showAchievements(); return true; } catch { return false; }
    },
  };
}
