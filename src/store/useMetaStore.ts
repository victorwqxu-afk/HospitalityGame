import { SCENARIOS, SCENARIO_LIST, type ScenarioId } from '../data/scenarios';
import { DEFAULT_HOTEL_NAME, sanitizeHotelName } from '../engine/gameReducer';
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

export interface PersistedMetaSnapshot {
  language: Language;
  customHotelName: string;
  unlockedScenarioIds: ScenarioId[];
  unlockAllTestMode: boolean;
  highestGrade: FinalGrade | null;
  unlockedTitles: string[];
  endlessRecords: Partial<Record<ScenarioId, EndlessRecord>>;
  hallOfFame: HallOfFameRecord[];
}

export interface MetaState {
  language: Language;
  customHotelName: string;
  unlockedScenarioIds: ScenarioId[];
  unlockAllTestMode: boolean;
  highestGrade: FinalGrade | null;
  unlockedTitles: string[];
  endlessRecords: Partial<Record<ScenarioId, EndlessRecord>>;
  hallOfFame: HallOfFameRecord[];

  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  setCustomHotelName: (name: string) => void;
  toggleUnlockAllTestMode: () => void;
  setUnlockAllTestMode: (enabled: boolean) => void;
  isScenarioUnlocked: (id: ScenarioId) => boolean;
  unlockEndlessTitles: (titles: string[]) => void;
  mergeCloudMeta: (cloud: Partial<PersistedMetaSnapshot>) => boolean;
  exportSnapshot: () => PersistedMetaSnapshot;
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

function defaultMetaSnapshot(): PersistedMetaSnapshot {
  return {
    language: 'zh',
    customHotelName: DEFAULT_HOTEL_NAME,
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
      customHotelName: sanitizeHotelName(parsed.customHotelName),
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
      customHotelName: state.customHotelName,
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

    setCustomHotelName: (name) => {
      const sanitized = sanitizeHotelName(name);
      updateAndPersist(() => ({ customHotelName: sanitized }));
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

    exportSnapshot: () => {
      const s = get();
      return {
        language: s.language,
        customHotelName: s.customHotelName,
        unlockedScenarioIds: [...s.unlockedScenarioIds],
        unlockAllTestMode: s.unlockAllTestMode,
        highestGrade: s.highestGrade,
        unlockedTitles: [...s.unlockedTitles],
        endlessRecords: { ...s.endlessRecords },
        hallOfFame: [...s.hallOfFame],
      };
    },

    mergeCloudMeta: (cloud) => {
      if (!cloud || typeof cloud !== 'object') return false;
      let changed = false;
      updateAndPersist((prev) => {
        const unlockedSet = new Set<ScenarioId>(prev.unlockedScenarioIds);
        if (Array.isArray(cloud.unlockedScenarioIds)) {
          for (const id of cloud.unlockedScenarioIds) {
            if (VALID_SCENARIO_IDS.has(id) && !unlockedSet.has(id)) {
              unlockedSet.add(id);
              changed = true;
            }
          }
        }

        const titleSet = new Set<string>(prev.unlockedTitles);
        if (Array.isArray(cloud.unlockedTitles)) {
          for (const t of cloud.unlockedTitles) {
            if (typeof t === 'string' && t && !titleSet.has(t)) {
              titleSet.add(t);
              changed = true;
            }
          }
        }

        let nextGrade = prev.highestGrade;
        if (cloud.highestGrade && cloud.highestGrade in GRADE_RANK) {
          const picked = pickHigherGrade(prev.highestGrade, cloud.highestGrade);
          if (picked !== prev.highestGrade) {
            nextGrade = picked;
            changed = true;
          }
        }

        const nextEndless = { ...prev.endlessRecords };
        if (cloud.endlessRecords && typeof cloud.endlessRecords === 'object') {
          for (const key of Object.keys(cloud.endlessRecords) as ScenarioId[]) {
            if (!VALID_SCENARIO_IDS.has(key)) continue;
            const cRec = cloud.endlessRecords[key];
            if (!cRec || typeof cRec !== 'object') continue;
            const lRec = nextEndless[key];
            const maxDays = Math.max(lRec?.maxDays ?? 0, cRec.maxDays ?? 0);
            const maxNetWorth = Math.max(lRec?.maxNetWorth ?? 0, cRec.maxNetWorth ?? 0);
            const maxOwnerValuation = Math.max(
              lRec?.maxOwnerValuation ?? 0,
              cRec.maxOwnerValuation ?? 0,
            );
            const bestQuarter = Math.max(lRec?.bestQuarter ?? 1, cRec.bestQuarter ?? 1);
            if (
              !lRec ||
              maxDays > lRec.maxDays ||
              maxNetWorth > lRec.maxNetWorth ||
              maxOwnerValuation > (lRec.maxOwnerValuation ?? 0) ||
              bestQuarter > lRec.bestQuarter
            ) {
              nextEndless[key] = {
                maxDays,
                maxNetWorth,
                maxOwnerValuation,
                bestQuarter,
                dateISO: cRec.dateISO || lRec?.dateISO || new Date().toISOString(),
              };
              changed = true;
            }
          }
        }

        const hallMap = new Map<string, HallOfFameRecord>();
        for (const r of prev.hallOfFame) {
          if (r && r.id) hallMap.set(r.id, r);
        }
        if (Array.isArray(cloud.hallOfFame)) {
          for (const r of cloud.hallOfFame) {
            if (!r || typeof r.id !== 'string') continue;
            const existing = hallMap.get(r.id);
            if (!existing || r.score > existing.score) {
              hallMap.set(r.id, r);
              changed = true;
            }
          }
        }
        const hallOfFame = Array.from(hallMap.values())
          .sort((a, b) => b.daysSurvived - a.daysSurvived || b.score - a.score)
          .slice(0, 8);

        let customHotelName = prev.customHotelName;
        if (
          prev.customHotelName === DEFAULT_HOTEL_NAME &&
          typeof cloud.customHotelName === 'string' &&
          cloud.customHotelName.trim()
        ) {
          const candidate = sanitizeHotelName(cloud.customHotelName);
          if (candidate !== prev.customHotelName) {
            customHotelName = candidate;
            changed = true;
          }
        }

        if (!changed) return {};
        return {
          customHotelName,
          unlockedScenarioIds: Array.from(unlockedSet),
          highestGrade: nextGrade,
          unlockedTitles: Array.from(titleSet),
          endlessRecords: nextEndless,
          hallOfFame,
        };
      });
      return changed;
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
        const displayName = state.hotelName || SCENARIOS[state.scenarioId].name.zh;
        const newHallEntry: HallOfFameRecord = {
          id: runId,
          dateISO: new Date().toISOString(),
          hotelName: state.hotelName,
          scenarioId: state.scenarioId,
          personaId: state.personaId,
          difficulty: state.difficulty,
          isEndless: state.isEndless,
          quarter: state.quarter,
          grade: report.grade,
          title: `${displayName} · ${report.title}`,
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
