import type { AmenityBuildActionId, AmenityToggleTarget } from '../data/amenities';
import type {
  BranchDirective,
  BranchFinancingMode,
  BranchManagerStyle,
} from '../data/branchConfig';
import type {
  FnbChefTier,
  FnbIngredientMode,
  FnbPositioning,
} from '../data/fnbConfig';
import type { PersonaId } from '../data/personas';
import type { RoomUpgradeId } from '../data/roomUpgrades';
import type { ScenarioId } from '../data/scenarios';
import type { BranchDisposalOption } from '../engine/branchSystem';
import {
  createInitialGameState,
  createTitleState,
  gameReducer,
  type GameAction,
} from '../engine/gameReducer';
import type { Difficulty, GameState } from '../engine/types';
import { clearLocalRun, loadLocalRun, saveLocalRun } from '../platform/mockAdapter';
import { createStore } from './createStore';

export interface GameStoreState {
  state: GameState;
  dispatch: (action: GameAction) => void;
  startNewGame: (opts: {
    scenarioId: ScenarioId;
    personaId: PersonaId;
    difficulty: Difficulty;
    hotelName?: string;
    seed?: number;
  }) => void;
  loadSavedGame: (saved: GameState) => void;
  enterEndlessMode: () => void;
  confirmQuarterAudit: () => void;
  selectQuarterPolicyCard: (cardId: string) => void;
  buyStarRepositioning: () => void;
  acquireAnnexBuilding: () => void;
  startRoomUpgradeBatch: (upgradeId: RoomUpgradeId, batch: 5 | 10 | 'all') => void;
  buildAmenity: (amenityId: AmenityBuildActionId) => void;
  toggleAmenityPublicPass: (target: AmenityToggleTarget) => void;
  buildFnbRestaurant: () => void;
  setFnbConfig: (
    patch: Partial<{
      positioning: FnbPositioning;
      ingredientMode: FnbIngredientMode;
      chefTier: FnbChefTier;
      bundleWithRooms: boolean;
    }>,
  ) => void;
  openBranch: (targetId: string, financingMode: BranchFinancingMode) => void;
  startBranchExpansion: (branchId: string) => void;
  updateBranchSettings: (
    branchId: string,
    patch: Partial<{ managerStyle: BranchManagerStyle; directive: BranchDirective }>,
  ) => void;
  resolveBranchDisposal: (branchId: string, option: BranchDisposalOption) => void;
  startMemberAppDev: (targetTier: 'v1_lite' | 'v2_native') => void;
  buyOtaCpcBoost: () => void;
  signOtaGoldContract: () => void;
  toggleAutoOperate: (enabled?: boolean) => void;
  setAutoStopBigMarket: (enabled: boolean) => void;
  runAutoOperateStep: () => void;
  continueAutoOperate: () => void;
  pauseAutoOperate: () => void;
  dismissAutoAlert: () => void;
  retireEndless: () => void;
  dismissQuarterBriefing: () => void;
  replyGuestReview: (reviewIndex: number) => void;
  runFacilityMaintenance: () => void;
  resetToTitle: () => void;
}

export const useGameStore = createStore<GameStoreState>((set) => ({
  state: createTitleState(),

  dispatch: (action) => {
    set((prev) => {
      const next = gameReducer(prev.state, action);
      if (next === prev.state) return prev;
      if (next.phase === 'title' || next.phase === 'gameover' || next.phase === 'victory') {
        clearLocalRun();
      } else {
        saveLocalRun(next);
      }
      return { state: next };
    });
  },

  startNewGame: ({ scenarioId, personaId, difficulty, hotelName, seed }) => {
    clearLocalRun();
    const next = createInitialGameState(seed ?? (Date.now() & 0x7fffffff), {
      scenarioId,
      personaId,
      difficulty,
      hotelName,
    });
    saveLocalRun(next);
    set({ state: next });
  },

  loadSavedGame: (saved) => {
    set({ state: saved });
  },

  enterEndlessMode: () => {
    useGameStore.getState().dispatch({ type: 'ENTER_ENDLESS_MODE' });
  },

  confirmQuarterAudit: () => {
    useGameStore.getState().dispatch({ type: 'CONFIRM_QUARTER_AUDIT' });
  },

  selectQuarterPolicyCard: (cardId) => {
    useGameStore.getState().dispatch({ type: 'SELECT_QUARTER_POLICY_CARD', cardId });
  },

  buyStarRepositioning: () => {
    useGameStore.getState().dispatch({ type: 'BUY_STAR_REPOSITIONING' });
  },

  acquireAnnexBuilding: () => {
    useGameStore.getState().dispatch({ type: 'ACQUIRE_ANNEX_BUILDING' });
  },

  startRoomUpgradeBatch: (upgradeId, batch) => {
    useGameStore.getState().dispatch({ type: 'START_ROOM_UPGRADE_BATCH', upgradeId, batch });
  },

  buildAmenity: (amenityId) => {
    useGameStore.getState().dispatch({ type: 'BUILD_AMENITY', amenityId });
  },

  toggleAmenityPublicPass: (target) => {
    useGameStore.getState().dispatch({ type: 'TOGGLE_AMENITY_PUBLIC_PASS', target });
  },

  buildFnbRestaurant: () => {
    useGameStore.getState().dispatch({ type: 'BUILD_FNB_RESTAURANT' });
  },

  setFnbConfig: (patch) => {
    useGameStore.getState().dispatch({ type: 'SET_FNB_CONFIG', patch });
  },

  openBranch: (targetId, financingMode) => {
    useGameStore.getState().dispatch({ type: 'OPEN_BRANCH', targetId, financingMode });
  },

  startBranchExpansion: (branchId) => {
    useGameStore.getState().dispatch({ type: 'START_BRANCH_EXPANSION', branchId });
  },

  updateBranchSettings: (branchId, patch) => {
    useGameStore.getState().dispatch({ type: 'UPDATE_BRANCH_SETTINGS', branchId, patch });
  },

  resolveBranchDisposal: (branchId, option) => {
    useGameStore.getState().dispatch({ type: 'RESOLVE_BRANCH_DISPOSAL', branchId, option });
  },

  startMemberAppDev: (targetTier) => {
    useGameStore.getState().dispatch({ type: 'START_MEMBER_APP_DEV', targetTier });
  },

  buyOtaCpcBoost: () => {
    useGameStore.getState().dispatch({ type: 'BUY_OTA_CPC_BOOST' });
  },

  signOtaGoldContract: () => {
    useGameStore.getState().dispatch({ type: 'SIGN_OTA_GOLD_CONTRACT' });
  },

  toggleAutoOperate: (enabled) => {
    useGameStore.getState().dispatch({ type: 'TOGGLE_AUTO_OPERATE', enabled });
  },

  setAutoStopBigMarket: (enabled) => {
    useGameStore.getState().dispatch({ type: 'SET_AUTO_STOP_BIG_MARKET', enabled });
  },

  runAutoOperateStep: () => {
    useGameStore.getState().dispatch({ type: 'RUN_AUTO_OPERATE_STEP' });
  },

  continueAutoOperate: () => {
    useGameStore.getState().dispatch({ type: 'CONTINUE_AUTO_OPERATE' });
  },

  pauseAutoOperate: () => {
    useGameStore.getState().dispatch({ type: 'PAUSE_AUTO_OPERATE' });
  },

  dismissAutoAlert: () => {
    useGameStore.getState().dispatch({ type: 'DISMISS_AUTO_ALERT' });
  },

  retireEndless: () => {
    useGameStore.getState().dispatch({ type: 'RETIRE_ENDLESS' });
  },

  dismissQuarterBriefing: () => {
    useGameStore.getState().dispatch({ type: 'DISMISS_QUARTER_BRIEFING' });
  },

  replyGuestReview: (reviewIndex) => {
    useGameStore.getState().dispatch({ type: 'REPLY_GUEST_REVIEW', reviewIndex });
  },

  runFacilityMaintenance: () => {
    useGameStore.getState().dispatch({ type: 'RUN_FACILITY_MAINTENANCE' });
  },

  resetToTitle: () => {
    set({ state: createTitleState() });
  },
}));

export function getSavedLocalRun(): GameState | null {
  return loadLocalRun();
}
