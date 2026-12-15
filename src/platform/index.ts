import { createMockWebAdapter } from './mockAdapter';
import { createTapTapAdapter } from './taptapAdapter';
import type { MockAdRequester, PlatformBridge } from './types';

export type {
  CapsuleSafeInsets,
  MockAdRequester,
  PlatformBridge,
  PlatformLoginResult,
  RewardedAdResult,
} from './types';

export function isTapTapMiniGameRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.tap !== 'undefined' &&
    (typeof window.tap.login === 'function' ||
      typeof window.tap.createRewardedVideoAd === 'function')
  );
}

export function getPlatformBridge(requestMockAd?: MockAdRequester): PlatformBridge {
  if (isTapTapMiniGameRuntime()) {
    return createTapTapAdapter();
  }
  return createMockWebAdapter(requestMockAd);
}
