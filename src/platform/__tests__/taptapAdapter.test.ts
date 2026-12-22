import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPlatformBridge, isTapTapMiniGameRuntime } from '../index';
import {
  createTapTapAdapter,
  type TapErrorPayload,
  type TapGlobal,
} from '../taptapAdapter';

interface MockWindowShape {
  innerWidth: number;
  innerHeight: number;
  tap?: TapGlobal;
}

const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');

function setMockWindow(win: MockWindowShape | undefined): void {
  if (win === undefined) {
    Reflect.deleteProperty(globalThis, 'window');
    return;
  }
  Object.defineProperty(globalThis, 'window', {
    value: win,
    configurable: true,
    writable: true,
  });
}

describe('TapTap H5 platform adapter', () => {
  beforeEach(() => {
    setMockWindow({ innerWidth: 1280, innerHeight: 720 });
  });

  afterEach(() => {
    if (originalWindowDescriptor) {
      Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
    vi.restoreAllMocks();
  });

  it('detects TapTap runtime via window.tap.login or createRewardedVideoAd', () => {
    expect(isTapTapMiniGameRuntime()).toBe(false);
    expect(getPlatformBridge().env).toBe('web');

    setMockWindow({
      innerWidth: 390,
      innerHeight: 844,
      tap: { login: () => undefined },
    });
    expect(isTapTapMiniGameRuntime()).toBe(true);
    expect(getPlatformBridge().env).toBe('taptap');

    setMockWindow({
      innerWidth: 390,
      innerHeight: 844,
      tap: { createRewardedVideoAd: vi.fn() as TapGlobal['createRewardedVideoAd'] },
    });
    expect(isTapTapMiniGameRuntime()).toBe(true);
  });

  it('ensureLogin reuses active session and falls back cleanly to tap.login', async () => {
    const loginSpy = vi.fn<NonNullable<TapGlobal['login']>>((opts) => {
      opts.success?.({ code: 'fresh_code_01' });
    });

    setMockWindow({
      innerWidth: 390,
      innerHeight: 844,
      tap: {
        checkSession: (opts) => opts.success?.(),
        login: loginSpy,
      },
    });

    const adapter = createTapTapAdapter();
    const reused = await adapter.ensureLogin();
    expect(reused).toEqual({ loggedIn: true, reusedSession: true });
    expect(loginSpy).not.toHaveBeenCalled();

    setMockWindow({
      innerWidth: 390,
      innerHeight: 844,
      tap: {
        checkSession: (opts) => opts.fail?.({ errno: -1, errMsg: 'expired' }),
        login: loginSpy,
      },
    });

    const fresh = await adapter.ensureLogin();
    expect(loginSpy).toHaveBeenCalledTimes(1);
    expect(fresh).toEqual({ loggedIn: true, code: 'fresh_code_01' });

    setMockWindow({
      innerWidth: 390,
      innerHeight: 844,
      tap: {
        login: (opts) => opts.fail?.({ errCode: '5001', errMsg: 'user cancelled' }),
      },
    });
    const failed = await createTapTapAdapter().ensureLogin();
    expect(failed.loggedIn).toBe(false);
    expect(failed.errorCode).toBe(5001);
  });

  it('rewarded video omits adUnitId, adapts orientation to viewport, and checks isEnded & errors', async () => {
    const createOptsLog: Array<{ orientation?: string; adUnitId?: unknown }> = [];
    const destroySpy = vi.fn();
    let closeCb: ((res?: { isEnded?: boolean }) => void) | undefined;
    let errorCb: ((err: TapErrorPayload) => void) | undefined;

    const createAdMock = vi.fn((opts: { orientation?: 'portrait' | 'landscape' }) => {
      createOptsLog.push({ ...opts });
      return {
        onLoad: vi.fn(),
        onError: (cb: (err: TapErrorPayload) => void) => {
          errorCb = cb;
        },
        offError: vi.fn(),
        onClose: (cb: (res?: { isEnded?: boolean }) => void) => {
          closeCb = cb;
        },
        offClose: vi.fn(),
        load: vi.fn().mockResolvedValue(undefined),
        show: vi.fn().mockResolvedValue(undefined),
        destroy: destroySpy,
      };
    });

    const win: MockWindowShape = {
      innerWidth: 1280,
      innerHeight: 720,
      tap: {
        createRewardedVideoAd: createAdMock,
      },
    };
    setMockWindow(win);

    const adapter = createTapTapAdapter();

    // Landscape desktop viewport -> rewarded complete
    const p1 = adapter.showRewardedAd('event_rescue');
    closeCb?.({ isEnded: true });
    expect(await p1).toEqual({ rewarded: true });
    expect(createOptsLog[0]).toEqual({ orientation: 'landscape' });
    expect('adUnitId' in createOptsLog[0]).toBe(false);

    // Resize to portrait -> destroys previous instance and recreates portrait ad -> cancelled watch
    win.innerWidth = 390;
    win.innerHeight = 844;
    const p2 = adapter.showRewardedAd('bankruptcy_revival');
    closeCb?.({ isEnded: false });
    const r2 = await p2;
    expect(destroySpy).toHaveBeenCalledTimes(1);
    expect(createOptsLog[1]).toEqual({ orientation: 'portrait' });
    expect(r2.rewarded).toBe(false);
    expect(r2.cancelled).toBe(true);

    // iOS string errorCode '1004' and numeric 2004 frequency cap
    const p3 = adapter.showRewardedAd('forecast_radar');
    errorCb?.({ errCode: '1004', errMsg: 'no fill' });
    const r3 = await p3;
    expect(r3.rewarded).toBe(false);
    expect(r3.errorCode).toBe(1004);
    expect(r3.errorMessage).toContain('暂无合适广告填充');

    const p4 = adapter.showRewardedAd('forecast_radar');
    errorCb?.({ errno: 2004, errMsg: 'freq limit' });
    const r4 = await p4;
    expect(r4.errorCode).toBe(2004);
    expect(r4.errorMessage).toContain('频繁');
  });

  it('leaderboard passes callback object and skips calls when leaderboardId is unset', async () => {
    const submitScoresSpy = vi.fn((params) => {
      params.callback?.onSuccess?.({});
    });
    const openLeaderboardSpy = vi.fn((params) => {
      params.callback?.onFailure?.(404, 'not ready');
    });

    setMockWindow({
      innerWidth: 1280,
      innerHeight: 720,
      tap: {
        getLeaderboardManager: () => ({
          submitScores: submitScoresSpy,
          openLeaderboard: openLeaderboardSpy,
        }),
      },
    });

    const unconfigured = createTapTapAdapter({ leaderboardId: '' });
    expect(await unconfigured.submitLeaderboardScore(1234, 410)).toBe(false);
    expect(await unconfigured.openLeaderboard()).toBe(false);
    expect(submitScoresSpy).not.toHaveBeenCalled();

    const configured = createTapTapAdapter({ leaderboardId: 'revpar_30d_score' });
    expect(await configured.submitLeaderboardScore(8842.6, 485)).toBe(true);
    expect(submitScoresSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        scores: [{ leaderboardId: 'revpar_30d_score', score: 8842 }],
        callback: expect.objectContaining({
          onSuccess: expect.any(Function),
          onFailure: expect.any(Function),
        }),
      }),
    );

    expect(await configured.openLeaderboard()).toBe(false);
    expect(openLeaderboardSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        leaderboardId: 'revpar_30d_score',
        collection: 'public',
        callback: expect.objectContaining({
          onSuccess: expect.any(Function),
          onFailure: expect.any(Function),
        }),
      }),
    );
  });

  it('requestReview guards once per session and handles iOS/Android/PC error formats', async () => {
    const reviewSpy = vi.fn((opts) => {
      opts?.fail?.({ code: 'REVIEW_ALREADY_EXISTS', detail: 'already reviewed' });
    });

    setMockWindow({
      innerWidth: 390,
      innerHeight: 844,
      tap: { requestReview: reviewSpy },
    });

    const adapter = createTapTapAdapter();
    expect(await adapter.requestReview()).toBe(false);
    expect(await adapter.requestReview()).toBe(false);
    expect(reviewSpy).toHaveBeenCalledTimes(1);

    const okSpy = vi.fn((opts) => opts?.success?.({}));
    setMockWindow({
      innerWidth: 390,
      innerHeight: 844,
      tap: { requestReview: okSpy },
    });
    expect(await createTapTapAdapter().requestReview()).toBe(true);
  });

  it('getCapsuleSafeInsets reads menu button rect and provides safe fallback', () => {
    setMockWindow({
      innerWidth: 390,
      innerHeight: 844,
      tap: {
        getMenuButtonBoundingClientRect: () => ({
          top: 12,
          bottom: 44,
          left: 294,
          right: 380,
          width: 86,
          height: 32,
        }),
      },
    });

    expect(createTapTapAdapter().getCapsuleSafeInsets()).toEqual({
      topPx: 52,
      rightPx: 106,
    });

    setMockWindow({ innerWidth: 1280, innerHeight: 720, tap: {} });
    expect(createTapTapAdapter().getCapsuleSafeInsets()).toEqual({
      topPx: 44,
      rightPx: 108,
    });
  });

  it('checks each TapTap service capability independently without throwing', () => {
    setMockWindow({ innerWidth: 390, innerHeight: 844, tap: {} });
    const adapter = createTapTapAdapter({ leaderboardId: 'lb_1' });
    expect(adapter.canOpenLeaderboard()).toBe(false);
    expect(adapter.canOpenAchievements()).toBe(false);
    expect(adapter.canUseCloudSave()).toBe(false);
    expect(adapter.openAchievements()).toBe(false);
    expect(adapter.unlockAchievement('survive_month')).toBe(false);
  });

  it('cloud save enforces empty-list non-overwrite, 60s throttle, and single-flight lock', async () => {
    const createArchiveSpy = vi.fn((opts) => {
      opts.success?.({ uuid: 'uuid_1', fileId: 'file_1' });
    });
    const updateArchiveSpy = vi.fn((opts) => {
      opts.success?.({ uuid: 'uuid_1', fileId: 'file_2' });
    });
    const deferredList: { resolve?: (res: { saves: [] }) => void } = {};
    const getArchiveListSpy = vi.fn((opts: { success?: (res: { saves: [] }) => void }) => {
      deferredList.resolve = opts.success;
    });

    setMockWindow({
      innerWidth: 390,
      innerHeight: 844,
      tap: {
        env: { USER_DATA_PATH: 'tapfile://usr' },
        getFileSystemManager: () => ({
          readFile: ({ success }) => success?.({ data: '{}' }),
          writeFile: ({ success }) => success?.(),
        }),
        getCloudSaveManager: () => ({
          getArchiveList: getArchiveListSpy,
          getArchiveData: vi.fn(),
          createArchive: createArchiveSpy,
          updateArchive: updateArchiveSpy,
        }),
      },
    });

    const adapter = createTapTapAdapter();
    expect(adapter.canUseCloudSave()).toBe(true);

    // Single-flight lock on concurrent loadCloudSnapshot
    const p1 = adapter.loadCloudSnapshot();
    const p2 = adapter.loadCloudSnapshot();
    expect(getArchiveListSpy).toHaveBeenCalledTimes(1);
    expect(await p2).toBeNull();
    // Empty archive list returns null (never overwrites local progress)
    deferredList.resolve?.({ saves: [] });
    expect(await p1).toBeNull();

    // First upload succeeds using archiveMetaData + ASCII name
    const payload = { version: 1 as const, updatedAt: Date.now(), activeRun: null, meta: {} };
    expect(await adapter.saveCloudSnapshot(payload, 'Hotel D5', 42)).toBe(true);
    expect(createArchiveSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        archiveMetaData: expect.objectContaining({
          name: 'main_save',
          summary: 'Hotel D5',
          playtime: 42,
        }),
        archiveFilePath: 'tapfile://usr/save.json',
      }),
    );

    // Second immediate upload is throttled (>= 60s)
    expect(await adapter.saveCloudSnapshot(payload, 'Hotel D6', 45)).toBe(false);
    expect(updateArchiveSpy).not.toHaveBeenCalled();
  });

  it('sanitizeHotelName and sanitizeSavedRun preserve custom names and default legacy saves', async () => {
    const { DEFAULT_HOTEL_NAME, createInitialGameState, sanitizeHotelName } = await import(
      '../../engine/gameReducer'
    );
    const { sanitizeSavedRun } = await import('../mockAdapter');

    expect(sanitizeHotelName('「星澜大酒店」')).toBe('星澜大酒店');
    expect(sanitizeHotelName('   ')).toBe(DEFAULT_HOTEL_NAME);
    expect(sanitizeHotelName('一二三四五六七八九十甲乙丙丁')).toBe('一二三四五六七八九十甲乙');

    const customRun = createInitialGameState(1234, { hotelName: '「云海行馆」' });
    expect(customRun.hotelName).toBe('云海行馆');
    expect(sanitizeSavedRun(customRun)?.hotelName).toBe('云海行馆');

    const legacy = { ...customRun } as Record<string, unknown>;
    delete legacy.hotelName;
    expect(sanitizeSavedRun(legacy)?.hotelName).toBe(DEFAULT_HOTEL_NAME);
  });
});
