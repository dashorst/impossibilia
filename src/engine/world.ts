import type * as THREE from 'three';
import type { Collider } from './collider';
import type { Gate } from './gate';
import type { WorldShader } from './material';
import type { CamSpec } from './orbit';
import type { Look, Room } from './pipeline';
import type { Footways } from './ways';
import type { Footing } from './walker';
import type { Ambience, Step } from '../audio/audio';
import type { Game } from './game';

export interface Wonder { id: string; line: string }
export interface Tessera { p: THREE.Vector3; up?: THREE.Vector3; /** Drawn size, for worlds whose measure changes from place to place. */ s?: number }
export interface Lamp { p: THREE.Vector3; r: number; c: THREE.Color; flicker?: number }

/** What a scripted walker presses in one frame: nothing a player could not press. Turns are in radians, zoom in natural-log units. */
export interface Press { wish?: THREE.Vector3; jump?: boolean; yaw?: number; pitch?: number; zoom?: number }
/** One leg of a route: a point to walk to, or steering that is asked every frame until it answers null. */
export type Leg = THREE.Vector3 | ((g: Game, dt: number) => Press | null);

/** What a world is. Everything beyond the required fields is an opt-in hook the game calls when present. */
export interface World {
  key: string; name: string;
  look: Look; shader: WorldShader; scene: THREE.Scene; collider: Collider; footing: Footing; cam: CamSpec;
  /** What the camera may not pass through, where that is less than what holds the walker: without railings and posts, which the material cuts open. */
  eye?: Collider;
  spawn: { p: THREE.Vector3; fwd: THREE.Vector3; up?: THREE.Vector3 };
  wonders: Wonder[];
  /** Benches somebody can open the game on, by the name an address has for them (SITS): where it stands, and from where the eye looks on. */
  rests?: Record<string, { at: THREE.Vector3; dir: THREE.Vector3; pitch: number; dist: number }>;
  /** Outline of this world's interlocking tile, unit sized, counter-clockwise. */
  tile: [number, number][]; tileColor: THREE.ColorRepresentation; /** What glows in the tiles, where a warm white would be one light among many. */ tileGlow?: THREE.ColorRepresentation;
  tesserae: Tessera[];
  lamps?: Lamp[];
  /** Where the wonders begin that begin somewhere, by name. The lamp leans that way for whoever has found nothing for a while. */
  leads?(g: Game): Record<string, THREE.Vector3 | null>;
  /** The ways through a place that knows them itself. Left out, those that tools/ways.mjs has recorded. */
  ways?: Footways;
  /** A walk from the spawn past every tessera and every wonder. tools/play.mjs walks it. */
  route?: Leg[];
  /** Symmetries under which the tesserae repeat, identity included. */
  copies?: THREE.Matrix4[];
  /** Per-frame life of the world. Runs after the walker moved and before drawing. */
  update?(g: Game, dt: number): void;
  /** A symmetry to apply to walker, camera and companions this frame, or null. Must leave the picture unchanged. */
  wrap?(g: Game): THREE.Matrix4 | null;
  /** Replaces the default walking step completely. */
  move?(g: Game, wish: THREE.Vector3, run: boolean, jump: boolean, dt: number): void;
  /** The round gate through which another place is seen and walked into. */
  gate?: Gate;
  /** Changes which way somebody goes before the walker takes the step, where a place wants to lend a hand. */
  lead?(g: Game, wish: THREE.Vector3): void;
  /** A second jump, off tiles in the air. For worlds that move the walker themselves; without it the walker's own fall is turned round. */
  again?(g: Game): void;
  /** The walker was put somewhere from outside (spawn, tests). Drop any private idea of where they are. */
  placed?(g: Game): void;
  /** What is walked on lies straight before the eye, like a sheet of paper: these are to the right on it, and ahead. The view never turns there. */
  sheet?: { side: THREE.Vector3; ahead: THREE.Vector3 };
  /** Puts somebody who comes out of the gate at p, where the place moves under them and p is not where they stay. Says whether it did. */
  comes?(g: Game, p: THREE.Vector3, fwd: THREE.Vector3): boolean;
  /** Last word on the camera, after the orbit. */
  camera?(g: Game, dt: number): void;
  /** Replaces the single opaque draw (portals). */
  draw?(gl: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, g: Game): void;
  /** Something the walker is in that has shadows of its own, or null. While it is there, `draw` is asked for what is drawn after the light as well. */
  room?(g: Game): Room | null;
  /** How loud each layer of the world's ambience is here and now, 0..1. A layer that is left out plays at full level. */
  sound?(g: Game): Partial<Record<keyof Ambience, number>>;
  /** How many voices of the canon sing here, 1 to 5. Left out, three come in one after another. */
  canon?(g: Game): number;
  /** What the walker treads on here, for the sound of the step. */
  step?(g: Game): Step;
  /** Whether the ground slides under a walker who keeps their place in the scene, here and now. */
  slides?(g: Game): boolean;
  /** Middle and radius of a world that is small enough for one shadow map, up to some 170 metres. */
  ground?: { c: THREE.Vector3; r: number };
  /** Set while nothing fades over the walker, because they are part of what would. */
  whole?: boolean;
  /** Set where nothing opens up round the walker, because the way is open and what comes between is worth seeing. Only what all but touches the lens goes. */
  uncut?: boolean;
  /** False where the lamp glow that marks the walker in a far view would be wrong. */
  mark?: boolean;
  dispose?(): void;
  /** Seconds of falling after which the walker is taken to be lost and comes back in from above. 2.2 unless the world has a longer fall in it. */
  fall?: number;
}
/** A picture of every place, for the folio. */
export const plateOf = (i: number) => `plates/${i + 1}.jpg`;
/** Worlds 0 to 9 are plates: they have a key, a place in the folio and a band on the cloak. What comes after them is where they lead, is never finished itself and opens when all ten are. */
export const PLATES = 10;
/** The page on which all of them are printed is a place as well. It comes before the first and after the last of them. */
export const FOLIO = 11;
/** ?sit=moon opens the game on a bench. In which place each of them is. */
export const SITS: Record<string, number> = { moon: 1 };
/** In which order the plates are numbered, hung and led to: the ones that ask most of whoever walks there come last but one. */
export const ORDER = [0, 1, 2, 7, 4, 5, 8, 6, 3, 9];
export type WorldFactory = (g: Game) => World;
