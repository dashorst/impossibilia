import type { WorldFactory } from '../engine/world';
import { stairWorld } from './w01-stair';

/** Order is the keyboard order: 1 to 9, then 0. */
export const worlds: WorldFactory[] = [stairWorld];
