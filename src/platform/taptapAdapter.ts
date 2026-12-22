import type { AdPlacement, GameState, HallOfFameRecord } from '../engine/types';
import {
  clearLocalRun,
  loadLocalRecords,
  loadLocalRun,
  saveLocalRecord,
  saveLocalRun,
} from './mockAdapter';
import type {
  CapsuleSafeInsets,
  PlatformBridge,
  PlatformLoginResult,
  RewardedAdResult,
} from './types';
import {
  createTapServicesController,
  resolveTapLeaderboardId,
  type TapAchievementManager,
  type TapCloudSaveManager,
  type TapFileSystemManager,
} from './taptapServices';

export interface TapErrorPayload {
  errno?: number | string;
  errCode?: number | string;
  errMsg?: string;
}

export interface TapReviewErrorPayload {
  errno?: number | string;
  code?: string | number;
  errMsg?: string;
  detail?: string;
}

export interface TapRewardedVideoAd {
  onLoad(cb: () => void): void;
  offLoad?(cb: () => void): void;
  onError(cb: (err: TapErrorPayload) => void): void;
  offError?(cb: (err: TapErrorPayload) => void): void;
  onClose(cb: (res?: { isEnded?: boolean }) => void): void;
  offClose?(cb: (res?: { isEnded?: boolean }) => void): void;
  load(): Promise<void>;
  show(): Promise<void>;
  destroy?(): void;
}

export interface TapLeaderboardCallback {
  onSuccess?: (res?: unknown) => void;
  onFailure?: (code?: number | string, message?: string) => void;
}

export interface TapLeaderboardManager {
  submitScores(params: {
    scores: Array<{ leaderboardId: string; score: number }>;
    callback?: TapLeaderboardCallback;
  }): void | Promise<unknown>;
  openLeaderboard(params: {
    leaderboardId: string;
    collection?: 'public' | 'friends';
    callback?: TapLeaderboardCallback;
  }): void | Promise<unknown>;
}

export interface TapMenuButtonRect {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  width?: number;
  height?: number;
}

export interface TapGlobal {
  env?: { USER_DATA_PATH?: string };
  checkSession?: (opts: {
    success?: () => void;
    fail?: (err?: TapErrorPayload) => void;
  }) => void;
  login?: (opts: {
    success?: (res?: { code?: string }) => void;
    fail?: (err?: TapErrorPayload) => void;
  }) => void;
  createRewardedVideoAd?: (opts: {
    orientation?: 'portrait' | 'landscape';
  }) => TapRewardedVideoAd;
  getCloudSaveManager?: () => TapCloudSaveManager;
  getFileSystemManager?: () => TapFileSystemManager;
  createAchievementManager?: (opts?: { toastEnable?: boolean }) => TapAchievementManager;
  getLeaderboardManager?: () => TapLeaderboardManager;
  requestReview?: (opts?: {
    success?: (res?: unknown) => void;
    fail?: (err?: TapReviewErrorPayload) => void;
    complete?: () => void;
  }) => void | Promise<unknown>;
  getMenuButtonBoundingClientRect?: () => TapMenuButtonRect;
}

declare global {
  interface Window {
    tap?: TapGlobal;
  }
}

export interface TapTapAdapterOptions {
  leaderboardId?: string;
}

function getConfiguredLeaderboardId(options?: TapTapAdapterOptions): string {
  return resolveTapLeaderboardId(options?.leaderboardId);
}

function extractTapErrorCode(err: TapErrorPayload | unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const payload = err as TapErrorPayload;
  const raw = payload.errCode !== undefined ? payload.errCode : payload.errno;
  if (raw === undefined || raw === null || raw === '') return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function formatAdErrorMessage(
  code: number | undefined,
  errMsg?: string,
  fallback = '广告加载失败，已平滑跳过',
): string {
  if (code === 1004) return '暂无合适广告填充，请稍后再试';
  if (code === 2004 || code === 2005) return '广告请求过于频繁，请稍后再试';
  if (code === 100) return '当前容器暂不支持该广告类型';
  return errMsg || fallback;
}

function resolveViewportOrientation(): 'portrait' | 'landscape' {
  if (typeof window !== 'undefined' && window.innerWidth > window.innerHeight) {
    return 'landscape';
  }
  return 'portrait';
}

export function createTapTapAdapter(options?: TapTapAdapterOptions): PlatformBridge {
  const leaderboardId = getConfiguredLeaderboardId(options);
  const services = createTapServicesController();
  let rewardedAd: TapRewardedVideoAd | null = null;
  let rewardedAdOrientation: 'portrait' | 'landscape' | null = null;
  let reviewRequested = false;

  const getOrCreateRewardedAd = (): TapRewardedVideoAd | null => {
    if (typeof window === 'undefined' || !window.tap?.createRewardedVideoAd) {
      return null;
    }
    const desiredOrientation = resolveViewportOrientation();
    if (rewardedAd && rewardedAdOrientation === desiredOrientation) {
      return rewardedAd;
    }
    if (rewardedAd) {
      try {
        rewardedAd.destroy?.();
      } catch {
        // Ignore cleanup errors from container
      }
      rewardedAd = null;
    }
    // Official TapTap H5 docs: H5 Mini Games MUST omit adUnitId and pass orientation only
    try {
      rewardedAd = window.tap.createRewardedVideoAd({
        orientation: desiredOrientation,
      });
      rewardedAdOrientation = desiredOrientation;
      return rewardedAd;
    } catch {
      rewardedAd = null;
      rewardedAdOrientation = null;
      return null;
    }
  };

  const invokeTapLogin = (): Promise<PlatformLoginResult> => {
    const loginFn = typeof window !== 'undefined' ? window.tap?.login : undefined;
    if (typeof loginFn !== 'function') {
      return Promise.resolve({
        loggedIn: false,
        errorMessage: 'TapTap login API unavailable',
      });
    }

    // Security note: res.code MUST only be exchanged for session_key on a trusted backend server
    // via TapTap code2Session. Pure-client IAA gameplay never stores client secrets in the bundle.
    return new Promise<PlatformLoginResult>((resolve) => {
      let settled = false;
      const settle = (res: PlatformLoginResult) => {
        if (settled) return;
        settled = true;
        resolve(res);
      };

      try {
        const maybePromise = loginFn({
          success: (res) => {
            settle({
              loggedIn: Boolean(res?.code),
              code: res?.code,
            });
          },
          fail: (err) => {
            settle({
              loggedIn: false,
              errorCode: extractTapErrorCode(err) ?? err?.errMsg,
              errorMessage: err?.errMsg || 'TapTap login failed',
            });
          },
        }) as unknown;
        if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
          (maybePromise as Promise<unknown>).catch((err: unknown) => {
            const payload = err as TapErrorPayload | undefined;
            settle({
              loggedIn: false,
              errorCode: extractTapErrorCode(payload) ?? payload?.errMsg,
              errorMessage:
                payload?.errMsg ||
                (err instanceof Error ? err.message : 'TapTap login failed'),
            });
          });
        }
      } catch (err) {
        settle({
          loggedIn: false,
          errorMessage: err instanceof Error ? err.message : 'TapTap login error',
        });
      }
    });
  };

  return {
    env: 'taptap',

    async ensureLogin(): Promise<PlatformLoginResult> {
      const checkSessionFn =
        typeof window !== 'undefined' ? window.tap?.checkSession : undefined;
      if (typeof checkSessionFn !== 'function') {
        return invokeTapLogin();
      }

      const hasSession = await new Promise<boolean>((resolve) => {
        let settled = false;
        const settle = (ok: boolean) => {
          if (settled) return;
          settled = true;
          resolve(ok);
        };

        try {
          const maybePromise = checkSessionFn({
            success: () => settle(true),
            fail: () => settle(false),
          }) as unknown;
          if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
            (maybePromise as Promise<unknown>).catch(() => settle(false));
          }
        } catch {
          settle(false);
        }
      });

      if (hasSession) {
        return { loggedIn: true, reusedSession: true };
      }
      return invokeTapLogin();
    },

    async showRewardedAd(_placement: AdPlacement): Promise<RewardedAdResult> {
      const ad = getOrCreateRewardedAd();
      if (!ad) {
        return {
          rewarded: false,
          errorMessage: '激励视频组件暂未就绪，请稍后再试',
        };
      }

      return new Promise<RewardedAdResult>((resolve) => {
        let settled = false;

        const cleanup = () => {
          ad.offClose?.(handleClose);
          ad.offError?.(handleError);
        };

        const finish = (result: RewardedAdResult) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(result);
        };

        const handleClose = (res?: { isEnded?: boolean }) => {
          if (res && res.isEnded === true) {
            finish({ rewarded: true });
          } else {
            finish({
              rewarded: false,
              cancelled: true,
              errorMessage: '未完整观看激励视频，未能发放奖励',
            });
          }
        };

        const handleError = (err: TapErrorPayload) => {
          const code = extractTapErrorCode(err);
          finish({
            rewarded: false,
            errorCode: code,
            errorMessage: formatAdErrorMessage(code, err?.errMsg),
          });
        };

        ad.onClose(handleClose);
        ad.onError(handleError);

        ad.show().catch(() => {
          ad.load()
            .then(() => ad.show())
            .catch((err: TapErrorPayload) => {
              const code = extractTapErrorCode(err);
              finish({
                rewarded: false,
                errorCode: code,
                errorMessage: formatAdErrorMessage(
                  code,
                  err?.errMsg,
                  '激励视频加载超时，请稍后再试',
                ),
              });
            });
        });
      });
    },

    saveRun(state: GameState) {
      saveLocalRun(state);
    },

    loadRun(): GameState | null {
      return loadLocalRun();
    },

    clearRun() {
      clearLocalRun();
    },

    saveBestRecord(record: HallOfFameRecord): HallOfFameRecord[] {
      return saveLocalRecord(record);
    },

    loadBestRecords(): HallOfFameRecord[] {
      return loadLocalRecords();
    },

    canOpenLeaderboard(): boolean {
      try {
        return (
          Boolean(leaderboardId) &&
          typeof window !== 'undefined' &&
          typeof window.tap?.getLeaderboardManager === 'function'
        );
      } catch {
        return false;
      }
    },

    canOpenAchievements(): boolean {
      return services.canAchievements();
    },

    canUseCloudSave(): boolean {
      return services.canCloudSave();
    },

    loadCloudSnapshot() {
      return services.loadCloudSnapshot();
    },

    saveCloudSnapshot(payload, summary, playtimeSec) {
      return services.saveCloudSnapshot(payload, summary, playtimeSec);
    },

    unlockAchievement(key) {
      return services.unlockAchievement(key);
    },

    openAchievements() {
      return services.openAchievements();
    },

    async submitLeaderboardScore(score: number): Promise<boolean> {
      if (!leaderboardId) return false;
      const manager = typeof window !== 'undefined' ? window.tap?.getLeaderboardManager?.() : undefined;
      if (!manager) return false;

      const normalizedScore = Math.max(0, Math.trunc(score));

      return new Promise<boolean>((resolve) => {
        let settled = false;
        const settle = (ok: boolean) => {
          if (settled) return;
          settled = true;
          resolve(ok);
        };

        try {
          const maybePromise = manager.submitScores({
            scores: [{ leaderboardId, score: normalizedScore }],
            callback: {
              onSuccess: () => settle(true),
              onFailure: () => settle(false),
            },
          });
          if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
            (maybePromise as Promise<unknown>).catch(() => settle(false));
          }
        } catch {
          settle(false);
        }
      });
    },

    async openLeaderboard(): Promise<boolean> {
      if (!leaderboardId) return false;
      const manager = typeof window !== 'undefined' ? window.tap?.getLeaderboardManager?.() : undefined;
      if (!manager) return false;

      return new Promise<boolean>((resolve) => {
        let settled = false;
        const settle = (ok: boolean) => {
          if (settled) return;
          settled = true;
          resolve(ok);
        };

        try {
          const maybePromise = manager.openLeaderboard({
            leaderboardId,
            collection: 'public',
            callback: {
              onSuccess: () => settle(true),
              onFailure: () => settle(false),
            },
          });
          if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
            (maybePromise as Promise<unknown>).catch(() => settle(false));
          }
        } catch {
          settle(false);
        }
      });
    },

    async requestReview(): Promise<boolean> {
      if (reviewRequested) return false;
      const requestFn = typeof window !== 'undefined' ? window.tap?.requestReview : undefined;
      if (typeof requestFn !== 'function') return false;

      reviewRequested = true;

      return new Promise<boolean>((resolve) => {
        let settled = false;
        const settle = (ok: boolean) => {
          if (settled) return;
          settled = true;
          resolve(ok);
        };

        try {
          const maybePromise = requestFn({
            success: () => settle(true),
            fail: () => settle(false),
          });
          if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
            (maybePromise as Promise<unknown>).catch(() => settle(false));
          }
        } catch {
          settle(false);
        }
      });
    },

    getCapsuleSafeInsets(): CapsuleSafeInsets {
      try {
        const rect =
          typeof window !== 'undefined'
            ? window.tap?.getMenuButtonBoundingClientRect?.()
            : undefined;
        if (
          rect &&
          typeof rect.bottom === 'number' &&
          Number.isFinite(rect.bottom) &&
          rect.bottom > 0 &&
          rect.bottom <= 140
        ) {
          const topPx = Math.max(36, Math.min(96, Math.ceil(rect.bottom + 8)));
          const rawRight =
            typeof rect.left === 'number' &&
            Number.isFinite(rect.left) &&
            typeof window !== 'undefined' &&
            window.innerWidth > rect.left
              ? Math.ceil(window.innerWidth - rect.left + 10)
              : 108;
          const rightPx = Math.max(84, Math.min(140, rawRight));
          return { topPx, rightPx };
        }
      } catch {
        // Fallback to conservative default clearance
      }
      return { topPx: 44, rightPx: 108 };
    },
  };
}
