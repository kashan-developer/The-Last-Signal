import type { Difficulty } from '../config/game';

export type FlagValue = boolean | number | string;

/** One playthrough. Reset by "New Game". */
export interface RunState {
  difficulty: Difficulty;
  chapter: number; // 1..5
  flags: Record<string, FlagValue>;
  inventory: Record<string, number>;
  evidence: string[];
  health: number;
  battery: number; // 0..1
  flashlightOn: boolean;
  hints: number; // spare hints earned via ads
  checkpoint: { chapter: number; x: number; y: number; z: number; yaw: number } | null;
  decisions: Record<string, string>;
  dialogueHistory: { speaker: string; text: string }[];
  startedAt: number;
  playSeconds: number;
}

/** Persistent across playthroughs. */
export interface ProfileState {
  chaptersUnlocked: number; // highest chapter reachable from Chapter Select
  chaptersCompleted: number[];
  endingsUnlocked: string[];
  achievements: Record<string, { unlocked: boolean; progress: number; at?: number }>;
  stats: {
    totalPlaySeconds: number; deaths: number; puzzlesSolved: number; itemsCollected: number;
    evidenceFound: number; distanceWalked: number; gamesStarted: number; adsWatched: number;
  };
  cosmetics: string[];
  entitlements: string[];
  puzzlesSolvedIds: string[];
  evidenceSeen: string[];
  seenIntro: boolean;
  firstLaunchAt: number;
}

export interface SaveData {
  version: number;
  savedAt: number;
  run: RunState | null;
  profile: ProfileState;
}

export const SAVE_VERSION = 3;
