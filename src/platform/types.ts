import type { AdPlacement, GameState, HallOfFameRecord } from '../engine/types';

export interface RewardedAdResult {
  rewarded: boolean;
  cancelled?: boolean;
  errorCode?: number;
  errorMessage?: string;
}

export interface PlatformLoginResult {
  loggedIn: boolean;
  code?: string;
  reusedSession?: boolean;
  errorCode?: number | string;
  errorMessage?: string;
}

export interface CapsuleSafeInsets {
  topPx: number;
  rightPx: number;
}

export type MockAdRequester = (placement: AdPlacement) => Promise<RewardedAdResult>;

export interface PlatformBridge {
  env: 'taptap' | 'web';
  ensureLogin(): Promise<PlatformLoginResult>;
  showRewardedAd(placement: AdPlacement): Promise<RewardedAdResult>;
  saveRun(state: GameState): void;
  loadRun(): GameState | null;
  clearRun(): void;
  saveBestRecord(record: HallOfFameRecord): HallOfFameRecord[];
  loadBestRecords(): HallOfFameRecord[];
  submitLeaderboardScore(score: number, avgRevPAR: number): Promise<boolean>;
  openLeaderboard(): Promise<boolean>;
  requestReview(): Promise<boolean>;
  getCapsuleSafeInsets(): CapsuleSafeInsets;
}
