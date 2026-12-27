import { DEFAULT_SETTINGS } from './data';
import type { GameSettings, SaveSlotData } from './types';

const SETTINGS_KEY = 'dune_part1_settings_v1';
const SAVES_KEY = 'dune_part1_saves_v1';
const ACHIEVEMENTS_KEY = 'dune_part1_achievements_v1';
const UNLOCKED_CHAPTER_KEY = 'dune_part1_unlocked_chapter_v1';

export type SaveStore = Record<string, SaveSlotData | null>;

function canUseStorage(): boolean {
  try {
    const testKey = '__dune_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

export function loadSettings(): GameSettings {
  if (!canUseStorage()) return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): boolean {
  if (!canUseStorage()) return false;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function loadAllSaves(): SaveStore {
  const empty: SaveStore = { auto: null, slot1: null, slot2: null, slot3: null };
  if (!canUseStorage()) return empty;
  try {
    const raw = window.localStorage.getItem(SAVES_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as SaveStore;
    return {
      auto: parsed.auto ?? null,
      slot1: parsed.slot1 ?? null,
      slot2: parsed.slot2 ?? null,
      slot3: parsed.slot3 ?? null,
    };
  } catch {
    return empty;
  }
}

export function writeSaveSlot(data: SaveSlotData): boolean {
  if (!canUseStorage()) return false;
  try {
    const current = loadAllSaves();
    current[data.slotId] = data;
    window.localStorage.setItem(SAVES_KEY, JSON.stringify(current));
    return true;
  } catch {
    return false;
  }
}

export function deleteSaveSlot(slotId: string): boolean {
  if (!canUseStorage()) return false;
  try {
    const current = loadAllSaves();
    current[slotId] = null;
    window.localStorage.setItem(SAVES_KEY, JSON.stringify(current));
    return true;
  } catch {
    return false;
  }
}

export function getLatestSave(): SaveSlotData | null {
  const saves = loadAllSaves();
  const candidates = Object.values(saves).filter((s): s is SaveSlotData => Boolean(s));
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.timestamp - a.timestamp);
  return candidates[0];
}

export function loadAchievements(): string[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(ACHIEVEMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveAchievement(id: string): string[] {
  const list = loadAchievements();
  if (!list.includes(id)) {
    list.push(id);
    if (canUseStorage()) {
      try {
        window.localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(list));
      } catch {
        // ignore storage quota errors
      }
    }
  }
  return list;
}

export function loadUnlockedChapter(): number {
  if (!canUseStorage()) return 1;
  try {
    const raw = window.localStorage.getItem(UNLOCKED_CHAPTER_KEY);
    const val = raw ? parseInt(raw, 10) : 1;
    return Number.isFinite(val) ? Math.min(7, Math.max(1, val)) : 1;
  } catch {
    return 1;
  }
}

export function saveUnlockedChapter(chapter: number): void {
  if (!canUseStorage()) return;
  try {
    const prev = loadUnlockedChapter();
    if (chapter > prev) {
      window.localStorage.setItem(UNLOCKED_CHAPTER_KEY, String(Math.min(7, chapter)));
    }
  } catch {
    // ignore storage quota errors
  }
}
