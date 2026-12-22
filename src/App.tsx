import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ENDLESS_TITLES } from './data/endlessTitles';
import { evaluateAchievements } from './engine/achievements';
import { estimateDecisionPreview } from './engine/economy';
import { getNextExpansionOffer } from './engine/expansions';
import { buildFinalReport } from './engine/grading';
import type {
  AdPlacement,
  Difficulty,
  EndlessTitleId,
  EventChoice,
  ExpansionActionId,
  GameState,
  MarketingActionId,
  UpgradeId,
} from './engine/types';
import type { PersonaId } from './data/personas';
import type { ScenarioId } from './data/scenarios';
import { pickText, UI_TEXT } from './i18n';
import { getPlatformBridge } from './platform';
import type { RewardedAdResult } from './platform';
import { getSavedLocalRun, useGameStore } from './store/useGameStore';
import { useMetaStore } from './store/useMetaStore';
import { AuditPhase } from './ui/AuditPhase';
import { BankruptcyModal } from './ui/BankruptcyModal';
import { BranchDisposalModal } from './ui/BranchDisposalModal';
import { EventPhase } from './ui/EventPhase';
import { FinalReport } from './ui/FinalReport';
import { HotelStage, type StagePopup } from './ui/HotelStage';
import { Masthead } from './ui/Masthead';
import { MockAdModal } from './ui/MockAdModal';
import { OperationsDock } from './ui/OperationsDock';
import { QuarterAuditModal } from './ui/QuarterAuditModal';
import { QuarterInflationModal } from './ui/QuarterInflationModal';
import { QuarterTransitionModal } from './ui/QuarterTransitionModal';
import { hasSeenQuickGuide, QuickGuideModal } from './ui/QuickGuideModal';
import { StartWizard } from './ui/StartWizard';
import { TrendModal } from './ui/TrendModal';
import {
  isMuted,
  playAlert,
  playCashResult,
  playOpenBusiness,
  playRoomPop,
  playTick,
  playUpgradeBuilt,
  setMuted,
} from './utils/sound';

interface PendingMockAd {
  placement: AdPlacement;
  resolve: (result: RewardedAdResult) => void;
}

export interface AppProps {
  layoutMode?: 'auto' | 'desktop' | 'mobile';
}

function detectAutoLayoutMode(): 'desktop' | 'mobile' {
  if (typeof window === 'undefined') return 'desktop';
  if (window.innerWidth <= 768) return 'mobile';
  if (window.innerWidth < window.innerHeight && window.innerWidth <= 900) return 'mobile';
  return 'desktop';
}

export function App({ layoutMode = 'auto' }: AppProps) {
  const state = useGameStore((s) => s.state);
  const dispatch = useGameStore((s) => s.dispatch);
  const startNewGame = useGameStore((s) => s.startNewGame);
  const loadSavedGame = useGameStore((s) => s.loadSavedGame);
  const enterEndlessMode = useGameStore((s) => s.enterEndlessMode);
  const confirmQuarterAudit = useGameStore((s) => s.confirmQuarterAudit);
  const selectQuarterPolicyCard = useGameStore((s) => s.selectQuarterPolicyCard);
  const buyStarRepositioning = useGameStore((s) => s.buyStarRepositioning);
  const acquireAnnexBuilding = useGameStore((s) => s.acquireAnnexBuilding);
  const startRoomUpgradeBatch = useGameStore((s) => s.startRoomUpgradeBatch);
  const buildAmenity = useGameStore((s) => s.buildAmenity);
  const toggleAmenityPublicPass = useGameStore((s) => s.toggleAmenityPublicPass);
  const buildFnbRestaurant = useGameStore((s) => s.buildFnbRestaurant);
  const setFnbConfig = useGameStore((s) => s.setFnbConfig);
  const openBranch = useGameStore((s) => s.openBranch);
  const startBranchExpansion = useGameStore((s) => s.startBranchExpansion);
  const updateBranchSettings = useGameStore((s) => s.updateBranchSettings);
  const resolveBranchDisposal = useGameStore((s) => s.resolveBranchDisposal);
  const startMemberAppDev = useGameStore((s) => s.startMemberAppDev);
  const buyOtaCpcBoost = useGameStore((s) => s.buyOtaCpcBoost);
  const signOtaGoldContract = useGameStore((s) => s.signOtaGoldContract);
  const toggleAutoOperate = useGameStore((s) => s.toggleAutoOperate);
  const setAutoStopBigMarket = useGameStore((s) => s.setAutoStopBigMarket);
  const runAutoOperateStep = useGameStore((s) => s.runAutoOperateStep);
  const continueAutoOperate = useGameStore((s) => s.continueAutoOperate);
  const pauseAutoOperate = useGameStore((s) => s.pauseAutoOperate);
  const dismissAutoAlert = useGameStore((s) => s.dismissAutoAlert);
  const retireEndless = useGameStore((s) => s.retireEndless);
  const dismissQuarterBriefing = useGameStore((s) => s.dismissQuarterBriefing);
  const replyGuestReview = useGameStore((s) => s.replyGuestReview);
  const runFacilityMaintenance = useGameStore((s) => s.runFacilityMaintenance);
  const resetToTitle = useGameStore((s) => s.resetToTitle);

  const lang = useMetaStore((s) => s.language);
  const unlockEndlessTitles = useMetaStore((s) => s.unlockEndlessTitles);
  const recordRunOutcome = useMetaStore((s) => s.recordRunOutcome);

  const [mockAd, setMockAd] = useState<PendingMockAd | null>(null);
  const [adBusy, setAdBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [savedRun, setSavedRun] = useState<GameState | null>(() => getSavedLocalRun());
  const [muted, setMutedState] = useState<boolean>(() => isMuted());
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showTrendModal, setShowTrendModal] = useState(false);
  const [autoLayoutMode, setAutoLayoutMode] = useState<'desktop' | 'mobile'>(() =>
    detectAutoLayoutMode(),
  );

  const [isSimulating, setIsSimulating] = useState(false);
  const [simProgress, setSimProgress] = useState(0);
  const unlockedEndlessIdsRef = useRef<Set<EndlessTitleId>>(new Set());
  const [floatingPopups, setFloatingPopups] = useState<StagePopup[]>([]);

  const recordedEndSeedRef = useRef<string | null>(null);
  const simTimersRef = useRef<number[]>([]);
  const lastCelebratedAuditDayRef = useRef<number>(0);
  const popupCounterRef = useRef<number>(0);
  const unlockedAchievementIdsRef = useRef<Set<string>>(new Set());
  const unlockedTapAchIdsRef = useRef<Set<string>>(new Set());
  const loginTriggeredRef = useRef(false);
  const runStartTimeRef = useRef<number>(Date.now());
  const lastCloudSyncMetaKeyRef = useRef<string>('');

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  const spawnPopup = useCallback(
    (text: string, tone: StagePopup['tone'], xPct = 50, yPct = 44) => {
      const id = `pop_${++popupCounterRef.current}`;
      setFloatingPopups((prev) => [...prev.slice(-6), { id, text, tone, xPct, yPct }]);
      window.setTimeout(() => {
        setFloatingPopups((prev) => prev.filter((p) => p.id !== id));
      }, 1500);
    },
    [],
  );

  const clearSimTimers = useCallback(() => {
    for (const id of simTimersRef.current) {
      window.clearTimeout(id);
      window.clearInterval(id);
    }
    simTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearSimTimers();
  }, [clearSimTimers]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const requestMockAd = useCallback((placement: AdPlacement) => {
    return new Promise<RewardedAdResult>((resolve) => {
      setMockAd({ placement, resolve });
    });
  }, []);

  const platform = useMemo(() => getPlatformBridge(requestMockAd), [requestMockAd]);
  const isTapTap = platform.env === 'taptap';
  const showLeaderboard = platform.canOpenLeaderboard();
  const showAchievements = platform.canOpenAchievements();
  const resolvedLayoutMode: 'desktop' | 'mobile' =
    layoutMode === 'auto' ? autoLayoutMode : layoutMode;
  const [capsuleInsets, setCapsuleInsets] = useState(() => platform.getCapsuleSafeInsets());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      if (layoutMode === 'auto') {
        setAutoLayoutMode(detectAutoLayoutMode());
      }
      if (isTapTap) {
        setCapsuleInsets(platform.getCapsuleSafeInsets());
      }
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [layoutMode, isTapTap, platform]);

  useEffect(() => {
    if (!isTapTap || loginTriggeredRef.current) return;
    loginTriggeredRef.current = true;
    void (async () => {
      const loginRes = await platform.ensureLogin();
      if (!loginRes.loggedIn || !platform.canUseCloudSave()) return;
      const cloud = await platform.loadCloudSnapshot();
      // Redline 1: empty or failed cloud save NEVER overwrites local progress
      if (!cloud) return;
      let restoredSomething = false;
      if (cloud.meta && typeof cloud.meta === 'object') {
        const metaChanged = useMetaStore
          .getState()
          .mergeCloudMeta(cloud.meta as Parameters<ReturnType<typeof useMetaStore.getState>['mergeCloudMeta']>[0]);
        if (metaChanged) restoredSomething = true;
      }
      if (cloud.activeRun && typeof cloud.activeRun === 'object') {
        const localRun = platform.loadRun();
        const cloudRun = cloud.activeRun;
        const cloudBeatsLocal =
          !localRun ||
          cloudRun.day > localRun.day ||
          (cloudRun.day === localRun.day &&
            (cloudRun.history?.length ?? 0) > (localRun.history?.length ?? 0));
        if (cloudBeatsLocal) {
          platform.saveRun(cloudRun);
          setSavedRun(cloudRun);
          restoredSomething = true;
        }
      }
      if (restoredSomething) {
        showToast(pickText(UI_TEXT.tapCloudSavedToast, lang));
      }
    })();
  }, [isTapTap, platform, showToast, lang]);

  useEffect(() => {
    if (state.phase === 'title') {
      unlockedAchievementIdsRef.current = new Set();
      unlockedEndlessIdsRef.current = new Set();
      setSavedRun(platform.loadRun());
      return;
    }

    const syncTapAchievements = () => {
      if (!platform.canOpenAchievements()) return;
      const checks: Array<[Parameters<typeof platform.unlockAchievement>[0], boolean]> = [
        ['survive_month', (state.phase === 'victory' && state.cash >= 0) || (state.isEndless && state.day >= 31)],
        ['star_reposition', Boolean(state.hasStarRepositioning)],
        ['annex_acquired', Boolean(state.hasAnnexAcquired)],
        ['chain_empire', (state.branches?.length ?? 0) >= 1],
        ['gourmet_bistro', Boolean(state.fnbState?.hasGourmetAward)],
        ['million_valuation', (state.ownerValuation ?? 0) >= 2_000_000],
      ];
      for (const [key, met] of checks) {
        if (met && !unlockedTapAchIdsRef.current.has(key)) {
          if (platform.unlockAchievement(key)) {
            unlockedTapAchIdsRef.current.add(key);
          }
        }
      }
    };
    syncTapAchievements();

    if (state.phase !== 'gameover') {
      const newlyUnlocked = evaluateAchievements(state).filter(
        (ach) => ach.unlocked && !unlockedAchievementIdsRef.current.has(ach.id),
      );
      if (newlyUnlocked.length > 0) {
        for (const ach of newlyUnlocked) {
          unlockedAchievementIdsRef.current.add(ach.id);
        }
        playUpgradeBuilt();
        spawnPopup(`🏆 ${pickText(newlyUnlocked[0].titleI18n, lang)}`, 'amber', 50, 22);
        showToast(
          `🏆 ${newlyUnlocked.map((a) => pickText(a.titleI18n, lang)).join(' / ')}`,
        );
      }

      const newlyUnlockedEndless = (state.activeEndlessTitles ?? []).filter(
        (id) => !unlockedEndlessIdsRef.current.has(id),
      );
      if (newlyUnlockedEndless.length > 0) {
        for (const id of newlyUnlockedEndless) {
          unlockedEndlessIdsRef.current.add(id);
        }
        unlockEndlessTitles(newlyUnlockedEndless.map((id) => ENDLESS_TITLES[id].name.zh));
        const firstCfg = ENDLESS_TITLES[newlyUnlockedEndless[0]];
        playUpgradeBuilt();
        spawnPopup(`${firstCfg.icon} ${pickText(firstCfg.name, lang)}`, 'amber', 50, 26);
        showToast(
          `${firstCfg.icon} ${newlyUnlockedEndless.map((id) => pickText(ENDLESS_TITLES[id].name, lang)).join(' / ')}`,
        );
      }
    }

    const playtimeSec = Math.max(0, Math.floor((Date.now() - runStartTimeRef.current) / 1000));

    if (state.phase === 'gameover' || state.phase === 'victory') {
      platform.clearRun();
      setSavedRun(null);

      const runKey = `${state.seed}_${state.history.length}_${state.phase}_${state.isEndless}`;
      if (recordedEndSeedRef.current !== runKey) {
        recordedEndSeedRef.current = runKey;
        const report = buildFinalReport(state);
        const unlockedTitles = [
          ...evaluateAchievements(state)
            .filter((a) => a.unlocked)
            .map((a) => pickText(a.titleI18n, 'zh')),
          ...(state.activeEndlessTitles ?? []).map((id) => ENDLESS_TITLES[id].name.zh),
        ];
        recordRunOutcome(report, state, unlockedTitles);
        void platform.submitLeaderboardScore(report.score, report.avgRevPAR);
        if (platform.canUseCloudSave()) {
          const metaSnap = useMetaStore.getState().exportSnapshot();
          void platform.saveCloudSnapshot(
            {
              version: 1,
              updatedAt: Date.now(),
              activeRun: null,
              meta: metaSnap as unknown as Record<string, unknown>,
            },
            `${state.hotelName || '栖梧公馆'} D${report.daysSurvived} ${report.grade}`,
            playtimeSec,
          );
        }
        if (state.phase === 'victory' && !state.isEndless) {
          void platform.requestReview();
        }
      }
      return;
    }

    platform.saveRun(state);
    if (platform.canUseCloudSave() && (state.phase === 'audit' || state.phase === 'quarter_start')) {
      const metaKey = `${state.seed}_${state.day}_${state.phase}`;
      if (lastCloudSyncMetaKeyRef.current !== metaKey) {
        lastCloudSyncMetaKeyRef.current = metaKey;
        const metaSnap = useMetaStore.getState().exportSnapshot();
        void platform.saveCloudSnapshot(
          {
            version: 1,
            updatedAt: Date.now(),
            activeRun: state,
            meta: metaSnap as unknown as Record<string, unknown>,
          },
          `${state.hotelName || '栖梧公馆'} D${state.day} ¥${state.cash}`,
          playtimeSec,
        );
      }
    }
  }, [state, platform, spawnPopup, showToast, lang, recordRunOutcome, unlockEndlessTitles]);

  useEffect(() => {
    if (state.phase !== 'audit' || !state.lastAudit) return;
    if (lastCelebratedAuditDayRef.current === state.lastAudit.day) return;
    lastCelebratedAuditDayRef.current = state.lastAudit.day;

    const audit = state.lastAudit;
    const profitPositive = audit.netCashChange >= 0;
    playCashResult(profitPositive);

    spawnPopup(
      `${profitPositive ? '+' : ''}¥${audit.netCashChange.toLocaleString()}`,
      profitPositive ? 'lime' : 'coral',
      38,
      40,
    );
    if (audit.ratingDelta !== 0) {
      spawnPopup(
        `★ ${audit.ratingDelta > 0 ? '+' : ''}${audit.ratingDelta.toFixed(2)}`,
        audit.ratingDelta > 0 ? 'amber' : 'coral',
        66,
        32,
      );
    }
  }, [state.phase, state.lastAudit, spawnPopup]);

  const runRewardedAd = useCallback(
    async (placement: AdPlacement, onRewarded: () => void) => {
      if (adBusy) return;
      setAdBusy(true);
      try {
        const res = await platform.showRewardedAd(placement);
        if (res.rewarded) {
          onRewarded();
        } else if (res.errorMessage) {
          showToast(res.errorMessage);
        }
      } finally {
        setAdBusy(false);
      }
    },
    [adBusy, platform, showToast],
  );

  const handleToggleMute = () => {
    const next = setMuted(!muted);
    setMutedState(next);
    if (!next) playTick();
  };

  const handleLaunchRun = (opts: {
    scenarioId: ScenarioId;
    personaId: PersonaId;
    difficulty: Difficulty;
    hotelName?: string;
  }) => {
    clearSimTimers();
    setIsSimulating(false);
    lastCelebratedAuditDayRef.current = 0;
    recordedEndSeedRef.current = null;
    unlockedAchievementIdsRef.current = new Set();
    runStartTimeRef.current = Date.now();
    lastCloudSyncMetaKeyRef.current = '';
    platform.clearRun();
    playTick();
    startNewGame(opts);
    if (!hasSeenQuickGuide()) {
      setShowGuideModal(true);
    }
  };

  const handleContinueRun = () => {
    if (!savedRun) return;
    clearSimTimers();
    setIsSimulating(false);
    lastCelebratedAuditDayRef.current = savedRun.lastAudit?.day ?? 0;
    recordedEndSeedRef.current = null;
    unlockedAchievementIdsRef.current = new Set(
      evaluateAchievements(savedRun)
        .filter((a) => a.unlocked)
        .map((a) => a.id),
    );
    playTick();
    loadSavedGame(savedRun);
  };

  const handleUnlockRadar = () => {
    void runRewardedAd('forecast_radar', () => {
      playUpgradeBuilt();
      dispatch({ type: 'UNLOCK_FORECAST_RADAR' });
      spawnPopup('📡 3D Radar', 'amber', 72, 26);
      showToast(lang === 'en' ? '3-Day Market Radar Unlocked' : '未来 3 日行情雷达已解锁');
    });
  };

  const preview = useMemo(() => estimateDecisionPreview(state, state.currentDecision), [state]);

  const finishOpeningShow = useCallback(() => {
    clearSimTimers();
    setIsSimulating(false);
    setSimProgress(1);
    playAlert();
    dispatch({ type: 'CONFIRM_DECISION' });
  }, [clearSimTimers, dispatch]);

  const handleConfirmDecision = () => {
    if (isSimulating) return;
    clearSimTimers();
    playOpenBusiness();
    setIsSimulating(true);
    setSimProgress(0.08);

    const totalSteps = 8;
    let step = 0;

    const intervalId = window.setInterval(() => {
      step += 1;
      const pct = Math.min(1, 0.08 + (step / totalSteps) * 0.92);
      setSimProgress(pct);

      if (step % 2 === 1) playRoomPop(step);
      if (step === 2 && preview.groupRooms > 0) {
        spawnPopup(`🚌 +${preview.groupRooms}`, 'cyan', 30, 52);
      } else if (step === 4) {
        spawnPopup(`¥${preview.effectiveAdr}`, 'amber', 48, 46);
      } else if (step === 6 && preview.estMemberDemand > 0) {
        spawnPopup(lang === 'en' ? 'Direct Members' : '会员直订免佣', 'lime', 68, 40);
      }

      if (step >= totalSteps) {
        finishOpeningShow();
      }
    }, 120);

    simTimersRef.current.push(intervalId);
  };

  const handleSelectEventChoice = (choice: EventChoice) => {
    if (choice.requiresAd) {
      void runRewardedAd(choice.adPlacement ?? 'event_rescue', () => {
        dispatch({ type: 'RESOLVE_EVENT_CHOICE', choiceId: choice.id, usedAd: true });
      });
    } else {
      dispatch({ type: 'RESOLVE_EVENT_CHOICE', choiceId: choice.id, usedAd: false });
    }
  };

  const handleReviveWithAd = () => {
    void runRewardedAd('bankruptcy_revival', () => {
      playUpgradeBuilt();
      dispatch({ type: 'REVIVE_WITH_AD' });
      spawnPopup('+¥6,000', 'lime', 50, 36);
      showToast(lang === 'en' ? 'Bailout ¥6,000 received!' : '白衣骑士注资 ¥6,000 已到账！');
    });
  };

  const handleBuyUpgrade = (upgradeId: UpgradeId) => {
    playUpgradeBuilt();
    dispatch({ type: 'BUY_UPGRADE', upgradeId });
    spawnPopup('✨ Upgrade', 'lime', 50, 34);
  };

  const handleRunExpansion = (expansionId: ExpansionActionId) => {
    const offer = getNextExpansionOffer(state, expansionId);
    if (offer.isMaxed || !offer.affordable || offer.lockReason) return;
    playUpgradeBuilt();
    dispatch({ type: 'RUN_EXPANSION', expansionId });
    spawnPopup(offer.icon, 'lime', 50, 32);
  };

  const handleRunMarketing = (actionId: MarketingActionId) => {
    playUpgradeBuilt();
    dispatch({ type: 'RUN_MARKETING_ACTION', actionId });
    spawnPopup('📣 Marketing', 'amber', 54, 38);
  };

  const handleReplyReview = (idx: number) => {
    playTick();
    replyGuestReview(idx);
    spawnPopup('💬 ★+', 'lime', 56, 36);
  };

  const handleRunMaintenance = () => {
    playUpgradeBuilt();
    runFacilityMaintenance();
    spawnPopup('🔧 +20%', 'lime', 50, 34);
  };

  const handleTakeLoan = () => {
    playTick();
    dispatch({ type: 'TAKE_BRIDGE_LOAN' });
    spawnPopup('+¥6,000', 'amber', 50, 40);
  };

  const handleBuyStarRepositioning = () => {
    playUpgradeBuilt();
    buyStarRepositioning();
    spawnPopup('🌟 四星换牌', 'lime', 50, 30);
  };

  const handleAcquireAnnex = () => {
    playUpgradeBuilt();
    acquireAnnexBuilding();
    spawnPopup('🏗️ +20 间副楼', 'amber', 50, 32);
  };

  const handleRoomUpgradeBatch: typeof startRoomUpgradeBatch = (upgradeId, batch) => {
    playUpgradeBuilt();
    startRoomUpgradeBatch(upgradeId, batch);
    spawnPopup(lang === 'en' ? '🛠️ Room Upgrade' : '🛠️ 客房改造', 'lime', 50, 32);
  };

  const handleBuildAmenity: typeof buildAmenity = (amenityId) => {
    playUpgradeBuilt();
    buildAmenity(amenityId);
    spawnPopup(lang === 'en' ? '🧖 Amenity Built' : '🧖 康体建成', 'lime', 50, 30);
  };

  const handleTogglePublicPass: typeof toggleAmenityPublicPass = (target) => {
    playTick();
    toggleAmenityPublicPass(target);
  };

  const handleBuyOtaCpc: typeof buyOtaCpcBoost = () => {
    playUpgradeBuilt();
    buyOtaCpcBoost();
    spawnPopup(lang === 'en' ? '📈 OTA CPC Boost' : '📈 OTA竞价推流', 'cyan', 48, 34);
  };

  const handleSignOtaGold: typeof signOtaGoldContract = () => {
    playUpgradeBuilt();
    signOtaGoldContract();
    spawnPopup(lang === 'en' ? '🤝 15d Gold Contract' : '🤝 15天金牌协议', 'amber', 50, 34);
  };

  const handleBuildFnbRestaurant: typeof buildFnbRestaurant = () => {
    playUpgradeBuilt();
    buildFnbRestaurant();
    spawnPopup(lang === 'en' ? '🍽️ F&B Project' : '🍽️ 西餐厅动工', 'lime', 50, 30);
  };

  const handleOpenBranch: typeof openBranch = (targetId, financingMode) => {
    playUpgradeBuilt();
    openBranch(targetId, financingMode);
    spawnPopup(lang === 'en' ? '🏬 Branch Signed' : '🏬 分店签约成功', 'lime', 50, 32);
  };

  const handleStartBranchExpansion: typeof startBranchExpansion = (branchId) => {
    playUpgradeBuilt();
    startBranchExpansion(branchId);
    spawnPopup(lang === 'en' ? '🏗️ +10 Rooms' : '🏗️ 分店扩建+10间', 'amber', 50, 32);
  };

  const handleStartMemberAppDev: typeof startMemberAppDev = (targetTier) => {
    playUpgradeBuilt();
    startMemberAppDev(targetTier);
    spawnPopup(lang === 'en' ? '📱 App R&D Started' : '📱 会员App立项', 'cyan', 48, 34);
  };

  const handleToggleAutoOperate: typeof toggleAutoOperate = (enabled) => {
    playTick();
    toggleAutoOperate(enabled);
  };

  const handleRunAutoOperateStep: typeof runAutoOperateStep = () => {
    playTick();
    runAutoOperateStep();
  };

  const handleContinueAutoOperate: typeof continueAutoOperate = () => {
    playTick();
    continueAutoOperate();
  };

  const handlePauseAutoOperate: typeof pauseAutoOperate = () => {
    playTick();
    pauseAutoOperate();
  };

  const handleOpenLeaderboard = async () => {
    const ok = await platform.openLeaderboard();
    if (!ok) {
      showToast(lang === 'en' ? 'TapTap client only' : '排行榜仅在 TapTap 客户端内可用');
    }
  };

  const handleOpenAchievements = () => {
    const ok = platform.openAchievements();
    if (!ok) {
      showToast(lang === 'en' ? 'TapTap client only' : '成就仅在 TapTap 客户端内可用');
    }
  };

  const isWizard = state.phase === 'title';
  const isEnd = state.phase === 'gameover' || state.phase === 'victory';
  const inActiveRun = !isWizard && !isEnd;

  const stageMode: 'preview' | 'simulating' | 'event' | 'audit' = isSimulating
    ? 'simulating'
    : state.phase === 'event' || state.phase === 'event_result'
      ? 'event'
      : state.phase === 'audit'
        ? 'audit'
        : 'preview';

  const stageStyle = isTapTap
    ? ({
        '--taptap-safe-top': `${capsuleInsets.topPx}px`,
        '--taptap-capsule-right': `${capsuleInsets.rightPx}px`,
      } as CSSProperties)
    : undefined;

  return (
    <div
      className={`app-stage layout-${resolvedLayoutMode}${isTapTap ? ' taptap-host' : ''}`}
      style={stageStyle}
    >

      <div
        className={`game-shell layout-${resolvedLayoutMode}${isTapTap ? ' taptap-host' : ''} ${isWizard ? 'is-wizard' : inActiveRun ? 'is-active' : 'is-report'}`}
      >

        {isWizard && (
          <StartWizard
            layoutMode={resolvedLayoutMode}
            savedRun={savedRun}
            isTapTap={isTapTap}
            showLeaderboard={showLeaderboard}
            showAchievements={showAchievements}
            onLaunch={handleLaunchRun}
            onContinueRun={handleContinueRun}
            onOpenLeaderboard={handleOpenLeaderboard}
            onOpenAchievements={handleOpenAchievements}
          />
        )}

        {inActiveRun && (
          <>
            <Masthead
              state={state}
              layoutMode={resolvedLayoutMode}
              isTapTap={isTapTap}
              muted={muted}
              onToggleMute={handleToggleMute}
              onOpenTrend={() => {
                playTick();
                setShowTrendModal(true);
              }}
              onOpenGuide={() => {
                playTick();
                setShowGuideModal(true);
              }}
              onRetireEndless={() => {
                playTick();
                retireEndless();
              }}
            />

            <div className="run-workspace">
              <div className="workspace-left">
                <HotelStage
                  state={state}
                  preview={preview}
                  mode={stageMode}
                  simProgress={simProgress}
                  floatingPopups={floatingPopups}
                  adBusy={adBusy}
                  onUnlockRadar={handleUnlockRadar}
                  onSkipSim={finishOpeningShow}
                  onInspectRoom={(text, tone) => {
                    playTick();
                    spawnPopup(text, tone, 50, 36);
                  }}
                />
              </div>

              <div className="workspace-right scrollbar-dark">
                {(state.phase === 'morning' || state.phase === 'decision') &&
                  (isSimulating ? (
                    <section className="dock-body phase-enter" aria-live="polite">
                      <div className="glass-card lime-edge" style={{ textAlign: 'center', padding: '26px 14px' }}>
                        <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--lime-bright)' }}>
                          🏨 {lang === 'en' ? 'Opening Check-In Desk...' : '正在开门迎客…'}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                          {lang === 'en'
                            ? 'Guests are checking in across active channels'
                            : '客人陆续办理入住中，即将结算今晚客流'}
                        </div>
                      </div>
                    </section>
                  ) : (
                    <OperationsDock
                      state={state}
                      preview={preview}
                      onUpdateDecision={(patch) => dispatch({ type: 'UPDATE_DECISION', patch })}
                      onConfirmDecision={handleConfirmDecision}
                      onBuyOtaCpcBoost={handleBuyOtaCpc}
                      onSignOtaGoldContract={handleSignOtaGold}
                      onStartMemberAppDev={handleStartMemberAppDev}
                      onToggleAutoOperate={handleToggleAutoOperate}
                      onSetAutoStopBigMarket={(stop) => {
                        playTick();
                        setAutoStopBigMarket(stop);
                      }}
                      onRunAutoOperateStep={handleRunAutoOperateStep}
                      onDismissAutoAlert={dismissAutoAlert}
                    />
                  ))}

                {(state.phase === 'event' || state.phase === 'event_result') && state.currentEvent && (
                  <EventPhase
                    day={state.day}
                    mode={state.phase}
                    event={state.currentEvent}
                    resolution={state.lastEventResolution}
                    adBusy={adBusy}
                    autoOperateEnabled={state.autoOperateEnabled}
                    lastAutoSkipSummary={state.lastAutoSkipSummary}
                    boardFireReason={state.boardFireReason}
                    cash={state.cash}
                    hotelName={state.hotelName}
                    onSelectChoice={handleSelectEventChoice}
                    onProceedToAudit={() => {
                      playTick();
                      dispatch({ type: 'PROCEED_TO_AUDIT' });
                    }}
                    onContinueAutoOperate={handleContinueAutoOperate}
                    onPauseAutoOperate={handlePauseAutoOperate}
                  />
                )}

                {state.phase === 'audit' && (
                  <AuditPhase
                    state={state}
                    onBuyUpgrade={handleBuyUpgrade}
                    onStartRoomUpgradeBatch={handleRoomUpgradeBatch}
                    onBuildAmenity={handleBuildAmenity}
                    onToggleAmenityPublicPass={handleTogglePublicPass}
                    onBuildFnbRestaurant={handleBuildFnbRestaurant}
                    onSetFnbConfig={(patch) => {
                      playTick();
                      setFnbConfig(patch);
                    }}
                    onOpenBranch={handleOpenBranch}
                    onStartBranchExpansion={handleStartBranchExpansion}
                    onUpdateBranchSettings={(branchId, patch) => {
                      playTick();
                      updateBranchSettings(branchId, patch);
                    }}
                    onStartMemberAppDev={handleStartMemberAppDev}
                    onRunMarketing={handleRunMarketing}
                    onRunExpansion={handleRunExpansion}
                    onBuyStarRepositioning={handleBuyStarRepositioning}
                    onAcquireAnnex={handleAcquireAnnex}
                    onReplyReview={handleReplyReview}
                    onRunMaintenance={handleRunMaintenance}
                    onTakeBridgeLoan={handleTakeLoan}
                    onAdvanceDay={() => {
                      playTick();
                      dispatch({ type: 'ADVANCE_NEXT_DAY' });
                    }}
                  />
                )}
              </div>
            </div>
          </>
        )}

        {isEnd && (
          <FinalReport
            state={state}
            showLeaderboard={showLeaderboard}
            showAchievements={showAchievements}
            onEnterEndless={() => {
              playUpgradeBuilt();
              enterEndlessMode();
            }}
            onRestart={() =>
              handleLaunchRun({
                scenarioId: state.scenarioId,
                personaId: state.personaId,
                difficulty: state.difficulty,
                hotelName: state.hotelName,
              })
            }
            onBackToTitle={() => {
              playTick();
              resetToTitle();
            }}
            onOpenLeaderboard={handleOpenLeaderboard}
            onOpenAchievements={handleOpenAchievements}
          />
        )}

        {state.phase === 'quarter_audit' && state.pendingQuarterAudit && inActiveRun && (
          <QuarterAuditModal
            audit={state.pendingQuarterAudit}
            onConfirm={() => {
              playUpgradeBuilt();
              confirmQuarterAudit();
            }}
          />
        )}

        {inActiveRun &&
          state.pendingBranchDisposalId &&
          (() => {
            const pendingDisposalBranch = (state.branches ?? []).find(
              (b) => b.id === state.pendingBranchDisposalId,
            );
            return pendingDisposalBranch ? (
              <BranchDisposalModal
                branch={pendingDisposalBranch}
                cash={state.cash}
                onResolve={(branchId, option) => {
                  playUpgradeBuilt();
                  resolveBranchDisposal(branchId, option);
                }}
              />
            ) : null;
          })()}

        {state.phase === 'quarter_start' && inActiveRun && (
          <QuarterTransitionModal
            state={state}
            onSelectCard={(cardId) => {
              playUpgradeBuilt();
              selectQuarterPolicyCard(cardId);
            }}
          />
        )}

        {state.pendingQuarterBriefing && state.phase !== 'quarter_start' && inActiveRun && (
          <QuarterInflationModal
            briefing={state.pendingQuarterBriefing}
            onDismiss={() => {
              playTick();
              dismissQuarterBriefing();
            }}
          />
        )}

        {state.pendingBankruptcy && (
          <BankruptcyModal
            day={state.day}
            cash={state.cash}
            revivalUsed={state.revivalUsed}
            adBusy={adBusy}
            onReviveWithAd={handleReviveWithAd}
            onAcceptBankruptcy={() => dispatch({ type: 'ACCEPT_BANKRUPTCY' })}
          />
        )}

        {showTrendModal && inActiveRun && (
          <TrendModal
            state={state}
            onClose={() => {
              playTick();
              setShowTrendModal(false);
            }}
          />
        )}

        {showGuideModal && (
          <QuickGuideModal
            personaId={state.personaId}
            onClose={() => {
              playTick();
              setShowGuideModal(false);
            }}
          />
        )}

        {mockAd && (
          <MockAdModal
            placement={mockAd.placement}
            onComplete={(rewarded) => {
              const resolver = mockAd.resolve;
              setMockAd(null);
              resolver(
                rewarded
                  ? { rewarded: true }
                  : {
                      rewarded: false,
                      cancelled: true,
                      errorMessage: lang === 'en' ? 'Ad skipped' : '提前退出广告，未发放奖励',
                    },
              );
            }}
          />
        )}

        {toastMsg && (
          <div className="toast-banner" role="status" aria-live="polite">
            {toastMsg}
          </div>
        )}

      </div>
    </div>
  );
}

export default App;
