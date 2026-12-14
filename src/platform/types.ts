import type { AdPlacement, GameState, HallOfFameRecord } from '../engine/types';

export interface RewardedAdResult {
  rewarded: boolean;
  cancelled?: boolean;
  errorCode?: number;
  errorMessage?: string;
}

export type MockAdRequester = (placement: AdPlacement) => Promise<RewardedAdResult>;

export interface PlatformBridge {
  env: 'taptap' | 'web';
  showRewardedAd(placement: AdPlacement): Promise<RewardedAdResult>;
  saveRun(state: GameState): void;
  loadRun(): GameState | null;
  clearRun(): void;
  saveBestRecord(record: HallOfFameRecord): HallOfFameRecord[];
  loadBestRecords(): HallOfFameRecord[];
  submitLeaderboardScore(score: number, avgRevPAR: number): Promise<boolean>;
  openLeaderboard(): Promise<boolean>;
}
