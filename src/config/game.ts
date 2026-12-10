/** Gameplay tuning. All numbers in SI units (metres, seconds). */
export type Difficulty = 'story' | 'normal' | 'survival';

export interface DifficultyTuning {
  label: string;
  description: string;
  damageMultiplier: number;
  batteryDrainPerSecond: number; // fraction of a full battery per second with the flashlight on
  staminaDrainPerSecond: number;
  staminaRegenPerSecond: number;
  healthRegenPerSecond: number; // passive regen (0 = none)
  /** optional pickups tagged `extra` only spawn when this is true */
  extraSupplies: boolean;
  retryHealth: number; // health restored on free checkpoint retry
  hintsFree: boolean;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyTuning> = {
  story: {
    label: 'Story Mode', description: 'Exploration and story first. Forgiving hazards, generous supplies and free hints.',
    damageMultiplier: 0.4, batteryDrainPerSecond: 1 / 600, staminaDrainPerSecond: 0.12, staminaRegenPerSecond: 0.3,
    healthRegenPerSecond: 1.5, extraSupplies: true, retryHealth: 100, hintsFree: true,
  },
  normal: {
    label: 'Normal Mode', description: 'Balanced resource management and environmental danger.',
    damageMultiplier: 1, batteryDrainPerSecond: 1 / 300, staminaDrainPerSecond: 0.18, staminaRegenPerSecond: 0.22,
    healthRegenPerSecond: 0.3, extraSupplies: true, retryHealth: 75, hintsFree: true,
  },
  survival: {
    label: 'Survival Mode', description: 'Scarce batteries and medicine, harsher hazards, no passive healing.',
    damageMultiplier: 1.6, batteryDrainPerSecond: 1 / 180, staminaDrainPerSecond: 0.24, staminaRegenPerSecond: 0.16,
    healthRegenPerSecond: 0, extraSupplies: false, retryHealth: 50, hintsFree: false,
  },
};

export const PLAYER = {
  height: 1.75,
  eyeHeight: 1.62,
  crouchEyeHeight: 1.0,
  radius: 0.32,
  walkSpeed: 2.6,
  sprintSpeed: 4.6,
  crouchSpeed: 1.3,
  acceleration: 14,
  deceleration: 16,
  jumpVelocity: 4.6,
  gravity: 14,
  interactDistance: 2.6,
  maxHealth: 100,
  fallDamageSpeed: 9, // vertical speed above which landing hurts
  headBobAmount: 0.045,
  headBobFrequency: 1.9,
};

export const FLASHLIGHT = {
  intensity: 26,
  range: 32,
  angle: Math.PI / 4.2,
  lowBatteryThreshold: 0.15,
  batteryItemCharge: 1.0,
};

/** Ending requirements (see src/story/endings.ts). */
export const ENDING_RULES = {
  truthEvidenceRequired: 11, // key evidence items (of 13) needed for the Truth ending
};
