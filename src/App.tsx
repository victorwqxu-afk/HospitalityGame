import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AuditPhase } from './components/AuditPhase';
import { BankruptcyModal } from './components/BankruptcyModal';
import { EventPhase } from './components/EventPhase';
import { FinalReport } from './components/FinalReport';
import { HotelStage, type StagePopup } from './components/HotelStage';
import { Masthead } from './components/Masthead';
import { MockAdModal } from './components/MockAdModal';
import { OperationsDock } from './components/OperationsDock';
import { hasSeenQuickGuide, QuickGuideModal } from './components/QuickGuideModal';
import { TitleScreen } from './components/TitleScreen';
import { TrendModal } from './components/TrendModal';
import { evaluateAchievements } from './engine/achievements';
import { estimateDecisionPreview } from './engine/economy';
import { getNextExpansionOffer } from './engine/expansions';
import { createTitleState, gameReducer } from './engine/gameReducer';
import { buildFinalReport } from './engine/grading';
import type {
  AdPlacement,
  EventChoice,
  ExpansionActionId,
  GameState,
  HallOfFameRecord,
  MarketingActionId,
  UpgradeId,
} from './engine/types';
import type { Difficulty } from './engine/types';
import { getPlatformBridge } from './platform';
import type { RewardedAdResult } from './platform';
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

export function App() {
  const [state, dispatch] = useReducer(gameReducer, undefined, createTitleState);
  const [mockAd, setMockAd] = useState<PendingMockAd | null>(null);
  const [adBusy, setAdBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [savedRun, setSavedRun] = useState<GameState | null>(null);
  const [records, setRecords] = useState<HallOfFameRecord[]>([]);
  const [muted, setMutedState] = useState<boolean>(() => isMuted());
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showTrendModal, setShowTrendModal] = useState(false);

  const [isSimulating, setIsSimulating] = useState(false);
  const [simProgress, setSimProgress] = useState(0);
  const [floatingPopups, setFloatingPopups] = useState<StagePopup[]>([]);

  const recordedEndSeedRef = useRef<string | null>(null);
  const simTimersRef = useRef<number[]>([]);
  const lastCelebratedAuditDayRef = useRef<number>(0);
  const popupCounterRef = useRef<number>(0);
  const unlockedAchievementIdsRef = useRef<Set<string>>(new Set());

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
    const t = window.setTimeout(() => setToastMsg(null), 2400);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const requestMockAd = useCallback((placement: AdPlacement) => {
    return new Promise<RewardedAdResult>((resolve) => {
      setMockAd({ placement, resolve });
    });
  }, []);

  const platform = useMemo(() => getPlatformBridge(requestMockAd), [requestMockAd]);

  useEffect(() => {
    setSavedRun(platform.loadRun());
    setRecords(platform.loadBestRecords());
  }, [platform]);

  useEffect(() => {
    if (state.phase === 'title') {
      unlockedAchievementIdsRef.current = new Set();
      setSavedRun(platform.loadRun());
      setRecords(platform.loadBestRecords());
      return;
    }

    if (state.phase !== 'gameover') {
      const newlyUnlocked = evaluateAchievements(state).filter(
        (ach) => ach.unlocked && !unlockedAchievementIdsRef.current.has(ach.id),
      );
      if (newlyUnlocked.length > 0) {
        for (const ach of newlyUnlocked) {
          unlockedAchievementIdsRef.current.add(ach.id);
        }
        playUpgradeBuilt();
        spawnPopup(`🏆 成就：${newlyUnlocked[0].title}`, 'amber', 50, 22);
        showToast(`🏆 解锁成就：${newlyUnlocked.map((a) => a.title).join('、')}`);
      }
    }

    if (state.phase === 'gameover' || state.phase === 'victory') {
      platform.clearRun();
      setSavedRun(null);

      const runKey = `${state.seed}_${state.history.length}_${state.phase}`;
      if (recordedEndSeedRef.current !== runKey) {
        recordedEndSeedRef.current = runKey;
        const report = buildFinalReport(state);
        const rec: HallOfFameRecord = {
          id: runKey,
          dateISO: new Date().toISOString(),
          grade: report.grade,
          title: report.title,
          daysSurvived: report.daysSurvived,
          endingCash: report.endingCash,
          avgRevPAR: report.avgRevPAR,
          score: report.score,
          totalWealth: report.totalWealth,
          totalRooms: report.totalRooms,
          branchCount: report.branchCount,
        };
        setRecords(platform.saveBestRecord(rec));
        void platform.submitLeaderboardScore(report.score, report.avgRevPAR);
      }
      return;
    }

    platform.saveRun(state);
  }, [state, platform, spawnPopup, showToast]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [state.phase, state.day]);

  // Celebrate audit arrival with SFX + stage popup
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

  const handleStartNew = (difficulty: Difficulty = 'normal') => {
    clearSimTimers();
    setIsSimulating(false);
    lastCelebratedAuditDayRef.current = 0;
    recordedEndSeedRef.current = null;
    unlockedAchievementIdsRef.current = new Set();
    platform.clearRun();
    playTick();
    dispatch({ type: 'START_NEW_GAME', difficulty });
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
    dispatch({ type: 'LOAD_SAVED_GAME', state: savedRun });
  };

  const handleUnlockRadar = () => {
    void runRewardedAd('forecast_radar', () => {
      playUpgradeBuilt();
      dispatch({ type: 'UNLOCK_FORECAST_RADAR' });
      spawnPopup('📡 情报已解锁', 'amber', 72, 26);
      showToast('未来 3 日行情雷达已解锁');
    });
  };

  const preview = useMemo(() => {
    if (state.phase === 'title') {
      return estimateDecisionPreview(state, state.currentDecision);
    }
    return estimateDecisionPreview(state, state.currentDecision);
  }, [state]);

  const finishOpeningShow = useCallback(() => {
    clearSimTimers();
    setIsSimulating(false);
    setSimProgress(1);
    playAlert();
    dispatch({ type: 'CONFIRM_DECISION' });
  }, [clearSimTimers]);

  const handleConfirmDecision = () => {
    if (isSimulating) return;
    clearSimTimers();
    playOpenBusiness();
    setIsSimulating(true);
    setSimProgress(0.08);

    const totalSteps = 10;
    let step = 0;

    const intervalId = window.setInterval(() => {
      step += 1;
      const pct = Math.min(1, 0.08 + (step / totalSteps) * 0.92);
      setSimProgress(pct);

      if (step % 2 === 1) {
        playRoomPop(step);
      }
      if (step === 2 && preview.groupRooms > 0) {
        spawnPopup(`🚌 团单 +${preview.groupRooms}间`, 'cyan', 30, 52);
      } else if (step === 4) {
        spawnPopup(`+¥${preview.effectiveAdr} 入住`, 'amber', 48, 46);
      } else if (step === 6 && preview.estRestaurantHigh > 0) {
        spawnPopup('🍽️ 西餐厅营业', 'amber', 32, 34);
      } else if (step === 7 && preview.estMemberDemand > 0) {
        spawnPopup('回头客免抽成', 'lime', 68, 40);
      } else if (step === 8 && preview.estBranchProfit > 0) {
        spawnPopup('🏢 分店联动分红', 'cyan', 70, 30);
      }

      if (step >= totalSteps) {
        finishOpeningShow();
      }
    }, 150);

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
      spawnPopup('+¥6,000 急救', 'lime', 50, 36);
      showToast('白衣骑士应急注资 ¥6,000 已到账！');
    });
  };

  const handleBuyUpgrade = (upgradeId: UpgradeId) => {
    playUpgradeBuilt();
    dispatch({ type: 'BUY_UPGRADE', upgradeId });
    spawnPopup('✨ 设施升级完工', 'lime', 50, 34);
    showToast('设施升级已完工并点亮酒店外观');
  };

  const handleRunExpansion = (expansionId: ExpansionActionId) => {
    const offer = getNextExpansionOffer(state, expansionId);
    if (offer.isMaxed || !offer.affordable || offer.lockReason) return;
    playUpgradeBuilt();
    dispatch({ type: 'RUN_EXPANSION', expansionId });
    const popupLabel =
      expansionId === 'expand_rooms'
        ? '🏗️ 扩建客房完工'
        : expansionId === 'renovate_rooms'
          ? '✨ 翻新装修完工'
          : expansionId === 'upgrade_restaurant'
            ? '🍽️ 西餐厅已开业'
            : '🏢 新分店已开业';
    spawnPopup(popupLabel, 'lime', 50, 32);
    showToast(`${offer.title}已竣工启用`);
  };

  const handleRunMarketing = (actionId: MarketingActionId) => {
    playUpgradeBuilt();
    dispatch({ type: 'RUN_MARKETING_ACTION', actionId });
    spawnPopup('📣 招揽老客已启动', 'amber', 54, 38);
    showToast('招揽老客活动已启动');
  };

  const handleTakeLoan = () => {
    playTick();
    dispatch({ type: 'TAKE_BRIDGE_LOAN' });
    spawnPopup('+¥6,000 借款', 'amber', 50, 40);
    showToast('应急借款 ¥6,000 已到账，5 日后自动扣回');
  };

  const handleOpenLeaderboard = async () => {
    const ok = await platform.openLeaderboard();
    if (!ok) {
      showToast('排行榜仅在 TapTap 客户端内可用');
    }
  };

  const inActiveRun =
    state.phase !== 'title' && state.phase !== 'gameover' && state.phase !== 'victory';

  const stageMode: 'preview' | 'simulating' | 'event' | 'audit' = isSimulating
    ? 'simulating'
    : state.phase === 'event'
      ? 'event'
      : state.phase === 'audit'
        ? 'audit'
        : 'preview';

  return (
    <div className="app-stage">
      <div className="stage-grid-overlay" aria-hidden="true" />
      <div className="stage-vignette" aria-hidden="true" />

      <div className="game-shell">
        <div className="laser-line-top" aria-hidden="true" />

        {state.phase === 'title' && (
          <TitleScreen
            hasSavedRun={Boolean(savedRun)}
            savedDay={savedRun?.day}
            savedCash={savedRun?.cash}
            records={records}
            isTapTap={platform.env === 'taptap'}
            onStartNew={handleStartNew}
            onContinueRun={handleContinueRun}
            onOpenLeaderboard={handleOpenLeaderboard}
          />
        )}

        {inActiveRun && (
          <>
            <Masthead
              state={state}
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
            />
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
          </>
        )}

        {(state.phase === 'morning' || state.phase === 'decision') &&
          (isSimulating ? (
            <section className="dock-body phase-enter" aria-live="polite">
              <div className="glass-card lime-edge" style={{ textAlign: 'center', padding: '22px 14px' }}>
                <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--lime-bright)' }}>
                  🏨 正在开门迎客…
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  客人陆续办理入住中，即将结算今晚客流
                </div>
              </div>
            </section>
          ) : (
            <OperationsDock
              state={state}
              preview={preview}
              onUpdateDecision={(patch) => dispatch({ type: 'UPDATE_DECISION', patch })}
              onConfirmDecision={handleConfirmDecision}
            />
          ))}

        {state.phase === 'event' && state.currentEvent && (
          <EventPhase
            day={state.day}
            event={state.currentEvent}
            adBusy={adBusy}
            onSelectChoice={handleSelectEventChoice}
          />
        )}

        {state.phase === 'audit' && (
          <AuditPhase
            state={state}
            onBuyUpgrade={handleBuyUpgrade}
            onRunMarketing={handleRunMarketing}
            onRunExpansion={handleRunExpansion}
            onTakeBridgeLoan={handleTakeLoan}
            onAdvanceDay={() => {
              playTick();
              dispatch({ type: 'ADVANCE_NEXT_DAY' });
            }}
          />
        )}

        {(state.phase === 'gameover' || state.phase === 'victory') && (
          <FinalReport
            state={state}
            isTapTap={platform.env === 'taptap'}
            onRestart={() => handleStartNew(state.difficulty ?? 'normal')}
            onBackToTitle={() => {
              playTick();
              dispatch({ type: 'RESET_TO_TITLE' });
            }}
            onOpenLeaderboard={handleOpenLeaderboard}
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
                      errorMessage: '提前退出广告，未发放本次奖励',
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

        <div className="laser-line-bottom" aria-hidden="true" />
      </div>
    </div>
  );
}

export default App;
