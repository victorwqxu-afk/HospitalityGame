import type { AdPlacement, GameState, HallOfFameRecord } from '../engine/types';
import {
  clearLocalRun,
  loadLocalRecords,
  loadLocalRun,
  saveLocalRecord,
  saveLocalRun,
} from './mockAdapter';
import type { PlatformBridge, RewardedAdResult } from './types';

interface TapErrorPayload {
  errno?: number | string;
  errCode?: number | string;
  errMsg?: string;
}

interface TapRewardedVideoAd {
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

interface TapLeaderboardManager {
  submitScores(params: {
    scores: Array<{ leaderboardId: string; score: number }>;
  }): Promise<unknown>;
  openLeaderboard(params: { leaderboardId: string }): Promise<unknown>;
}

interface TapGlobal {
  createRewardedVideoAd?: (opts: {
    adUnitId?: string;
    orientation?: 'portrait' | 'landscape';
  }) => TapRewardedVideoAd;
  getLeaderboardManager?: () => TapLeaderboardManager;
}

declare global {
  interface Window {
    tap?: TapGlobal;
  }
}

// Configure this ID in TapTap Developer Center -> 游戏服务 -> 游戏排行 before publishing
const TAPTAP_LEADERBOARD_ID = 'xwg_30d_score';

let singletonRewardedAd: TapRewardedVideoAd | null = null;

function extractTapErrorCode(err: TapErrorPayload | unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const payload = err as TapErrorPayload;
  const raw = payload.errCode !== undefined ? payload.errCode : payload.errno;
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function getOrCreateTapRewardedAd(): TapRewardedVideoAd | null {
  if (singletonRewardedAd) return singletonRewardedAd;
  if (typeof window === 'undefined' || !window.tap?.createRewardedVideoAd) {
    return null;
  }
  // TapTap H5 Mini Games omit adUnitId per official TapTap H5 docs
  singletonRewardedAd = window.tap.createRewardedVideoAd({
    orientation: 'portrait',
  });
  return singletonRewardedAd;
}

export function createTapTapAdapter(): PlatformBridge {
  return {
    env: 'taptap',

    async showRewardedAd(_placement: AdPlacement): Promise<RewardedAdResult> {
      const ad = getOrCreateTapRewardedAd();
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
            errorMessage:
              code === 1004
                ? '暂无合适广告填充，请稍后再试'
                : err?.errMsg || '广告加载失败，已平滑跳过',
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
                errorMessage:
                  code === 1004
                    ? '暂无合适广告填充，请稍后再试'
                    : '激励视频加载超时，请稍后再试',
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

    async submitLeaderboardScore(score: number): Promise<boolean> {
      try {
        const manager = window.tap?.getLeaderboardManager?.();
        if (!manager) return false;
        await manager.submitScores({
          scores: [{ leaderboardId: TAPTAP_LEADERBOARD_ID, score }],
        });
        return true;
      } catch {
        return false;
      }
    },

    async openLeaderboard(): Promise<boolean> {
      try {
        const manager = window.tap?.getLeaderboardManager?.();
        if (!manager) return false;
        await manager.openLeaderboard({ leaderboardId: TAPTAP_LEADERBOARD_ID });
        return true;
      } catch {
        return false;
      }
    },
  };
}
