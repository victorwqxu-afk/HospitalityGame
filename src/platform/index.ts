import { createMockWebAdapter } from './mockAdapter';
import { createTapTapAdapter } from './taptapAdapter';
import type { MockAdRequester, PlatformBridge } from './types';

export type { MockAdRequester, PlatformBridge, RewardedAdResult } from './types';

export function isTapTapMiniGameRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.tap?.createRewardedVideoAd);
}

export function getPlatformBridge(requestMockAd?: MockAdRequester): PlatformBridge {
  if (isTapTapMiniGameRuntime()) {
    return createTapTapAdapter();
  }
  return createMockWebAdapter(requestMockAd);
}
