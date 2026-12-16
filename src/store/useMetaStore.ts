import { SCENARIOS, SCENARIO_LIST, type ScenarioId } from '../data/scenarios';
import type { FinalGrade, FinalReportData, GameState, HallOfFameRecord } from '../engine/types';
import type { Language } from '../i18n';
import { createStore } from './createStore';

export const META_STORAGE_KEY = 'revpar_tycoon_meta_v2';
export const LEGACY_META_STORAGE_KEY = 'revpar_tycoon_meta_v1';

export interface EndlessRecord {
  maxDays: number;
  maxNetWorth: number;
  maxOwnerValuation?: number;
  bestQuarter: number;
  dateISO: string;
}

export interface MetaState {
  language: Language;
  unlockedScenarioIds: ScenarioId[];
  unlockAllTestMode: boolean;
  highestGrade: FinalGrade | null;
  unlockedTitles: string[];
  endlessRecords: Partial<Record<ScenarioId, EndlessRecord>>;
  hallOfFame: HallOfFameRecord[];

  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  toggleUnlockAllTestMode: () => void;
  setUnlockAllTestMode: (enabled: boolean) => void;
  isScenarioUnlocked: (id: ScenarioId) => boolean;
  unlockEndlessTitles: (titles: string[]) => void;
  recordRunOutcome: (
    report: FinalReportData,
    state: GameState,
    achievementTitles?: string[],
  ) => void;
  resetMetaForTests: () => void;
}

const GRADE_RANK: Record<FinalGrade, number> = {
  BANKRUPT: 0,
  D: 1,
  C: 2,
  B: 3,
  A: 4,
  S: 5,
};

const VALID_SCENARIO_IDS = new Set<ScenarioId>(SCENARIO_LIST.map((s) => s.id));

interface PersistedMetaSnapshot {
  language: Language;
  unlockedScenarioIds: ScenarioId[];
  unlockAllTestMode: boolean;
  highestGrade: FinalGrade | null;
  unlockedTitles: string[];
  endlessRecords: Partial<Record<ScenarioId, EndlessRecord>>;
  hallOfFame: HallOfFameRecord[];
}

function defaultMetaSnapshot(): PersistedMetaSnapshot {
  return {
    language: 'zh',
    unlockedScenarioIds: ['old_town'],
    unlockAllTestMode: false,
    highestGrade: null,
    unlockedTitles: [],
    endlessRecords: {},
    hallOfFame: [],
  };
}

function loadMetaSnapshot(): PersistedMetaSnapshot {
  const defaults = defaultMetaSnapshot();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    const rawV2 = window.localStorage.getItem(META_STORAGE_KEY);
    const rawLegacy = rawV2 ? null : window.localStorage.getItem(LEGACY_META_STORAGE_KEY);
    const raw = rawV2 ?? rawLegacy;
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedMetaSnapshot>;
    const unlocked = Array.isArray(parsed.unlockedScenarioIds)
      ? parsed.unlockedScenarioIds.filter((id): id is ScenarioId => VALID_SCENARIO_IDS.has(id))
      : [];
    if (!unlocked.includes('old_town')) unlocked.unshift('old_town');

    const snapshot: PersistedMetaSnapshot = {
      language: parsed.language === 'en' ? 'en' : 'zh',
      unlockedScenarioIds: Array.from(new Set(unlocked)),
      unlockAllTestMode: Boolean(parsed.unlockAllTestMode),
      highestGrade:
        parsed.highestGrade && parsed.highestGrade in GRADE_RANK ? parsed.highestGrade : null,
      unlockedTitles: Array.isArray(parsed.unlockedTitles)
        ? parsed.unlockedTitles.filter((t): t is string => typeof t === 'string')
        : [],
      endlessRecords:
        parsed.endlessRecords && typeof parsed.endlessRecords === 'object'
          ? parsed.endlessRecords
          : {},
      hallOfFame: Array.isArray(parsed.hallOfFame) ? parsed.hallOfFame : [],
    };
    if (!rawV2 && rawLegacy) {
      window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(snapshot));
    }
    return snapshot;
  } catch {
    return defaults;
  }
}

function saveMetaSnapshot(state: MetaState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const payload: PersistedMetaSnapshot = {
      language: state.language,
      unlockedScenarioIds: state.unlockedScenarioIds,
      unlockAllTestMode: state.unlockAllTestMode,
      highestGrade: state.highestGrade,
      unlockedTitles: state.unlockedTitles,
      endlessRecords: state.endlessRecords,
      hallOfFame: state.hallOfFame,
    };
    window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

function pickHigherGrade(a: FinalGrade | null, b: FinalGrade): FinalGrade {
  if (!a) return b;
  return GRADE_RANK[b] > GRADE_RANK[a] ? b : a;
}

export const useMetaStore = createStore<MetaState>((set, get) => {
  const initial = loadMetaSnapshot();

  const updateAndPersist = (updater: (prev: MetaState) => Partial<MetaState>) => {
    set((prev) => {
      const patch = updater(prev);
      const next = { ...prev, ...patch };
      saveMetaSnapshot(next);
      return next;
    }, true);
  };

  return {
    ...initial,

    setLanguage: (lang) => {
      updateAndPersist(() => ({ language: lang }));
    },

    toggleLanguage: () => {
      updateAndPersist((prev) => ({
        language: prev.language === 'zh' ? 'en' : 'zh',
      }));
    },

    toggleUnlockAllTestMode: () => {
      updateAndPersist((prev) => ({
        unlockAllTestMode: !prev.unlockAllTestMode,
      }));
    },

    setUnlockAllTestMode: (enabled) => {
      updateAndPersist(() => ({ unlockAllTestMode: enabled }));
    },

    isScenarioUnlocked: (id) => {
      const s = get();
      if (s.unlockAllTestMode) return true;
      return s.unlockedScenarioIds.includes(id);
    },

    unlockEndlessTitles: (titles) => {
      if (titles.length === 0) return;
      updateAndPersist((prev) => {
        const titleSet = new Set<string>(prev.unlockedTitles);
        let changed = false;
        for (const t of titles) {
          if (t && !titleSet.has(t)) {
            titleSet.add(t);
            changed = true;
          }
        }
        return changed ? { unlockedTitles: Array.from(titleSet) } : {};
      });
    },

    recordRunOutcome: (report, state, achievementTitles = []) => {
      updateAndPersist((prev) => {
        const unlockedSet = new Set<ScenarioId>(prev.unlockedScenarioIds);
        if (report.isVictory) {
          if (state.scenarioId === 'old_town') {
            unlockedSet.add('cbd_flagship');
          }
          if (GRADE_RANK[report.grade] >= GRADE_RANK.B) {
            unlockedSet.add('coastal_resort');
          }
          if (GRADE_RANK[report.grade] >= GRADE_RANK.A) {
            unlockedSet.add('viral_boutique');
          }
        }

        const titleSet = new Set<string>(prev.unlockedTitles);
        titleSet.add(report.title);
        for (const t of achievementTitles) {
          titleSet.add(t);
        }

        const endlessRecords = { ...prev.endlessRecords };
        if (state.isEndless || report.daysSurvived >= 30) {
          const currentRec = endlessRecords[state.scenarioId];
          const maxDays = Math.max(currentRec?.maxDays ?? 0, report.daysSurvived);
          const maxNetWorth = Math.max(currentRec?.maxNetWorth ?? 0, report.totalWealth);
          const maxOwnerValuation = Math.max(
            currentRec?.maxOwnerValuation ?? 0,
            report.ownerValuation ?? 0,
          );
          const bestQuarter = Math.max(currentRec?.bestQuarter ?? 1, state.quarter);
          endlessRecords[state.scenarioId] = {
            maxDays,
            maxNetWorth,
            maxOwnerValuation,
            bestQuarter,
            dateISO: new Date().toISOString(),
          };
        }

        const runId = `${state.seed}_${state.scenarioId}_${report.daysSurvived}_${report.grade}`;
        const newHallEntry: HallOfFameRecord = {
          id: runId,
          dateISO: new Date().toISOString(),
          scenarioId: state.scenarioId,
          personaId: state.personaId,
          difficulty: state.difficulty,
          isEndless: state.isEndless,
          quarter: state.quarter,
          grade: report.grade,
          title: `${SCENARIOS[state.scenarioId].name.zh} · ${report.title}`,
          daysSurvived: report.daysSurvived,
          endingCash: report.endingCash,
          ownerValuation: report.ownerValuation,
          avgRevPAR: report.avgRevPAR,
          score: report.score,
          totalWealth: report.totalWealth,
          totalRooms: report.totalRooms,
          branchCount: report.branchCount,
        };
        const hallOfFame = [
          newHallEntry,
          ...prev.hallOfFame.filter((r) => r.id !== runId),
        ]
          .sort((a, b) => b.daysSurvived - a.daysSurvived || b.score - a.score)
          .slice(0, 8);

        return {
          unlockedScenarioIds: Array.from(unlockedSet),
          highestGrade: pickHigherGrade(prev.highestGrade, report.grade),
          unlockedTitles: Array.from(titleSet),
          endlessRecords,
          hallOfFame,
        };
      });
    },

    resetMetaForTests: () => {
      const fresh = defaultMetaSnapshot();
      set(fresh);
      saveMetaSnapshot(get());
    },
  };
});
