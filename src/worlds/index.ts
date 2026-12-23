import type { WorldFactory } from '../engine/world';
import { stairWorld } from './w01-stair';
import { paperWorld } from './w08-paper';

/** Order is the keyboard order: 1 to 9, then 0. A key without a world is left open. */
export const worlds: WorldFactory[] = [];
worlds[0] = stairWorld;
worlds[7] = paperWorld;
