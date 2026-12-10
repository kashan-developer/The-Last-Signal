import type { Vector3 } from '@babylonjs/core';
import type { World } from '../engine/World';
import type { ModelKey } from '../config/assets';
import type { GRADES } from '../rendering/GraphicsManager';

export interface ChapterModule {
  n: number;
  music: string;
  ambience: string[];
  grade: keyof typeof GRADES;
  outdoor: boolean;
  fog: number;
  tip: string;
  models: ModelKey[];
  build(w: World): Promise<void>;
  spawn(w: World): { pos: Vector3; yaw: number };
  onStart?(w: World, first: boolean): Promise<void>;
  update?(w: World, dt: number): void;
  onComplete?(w: World): Promise<void>;
  /** "Use radio" from the inventory */
  radioAction?(w: World): Promise<void>;
}
