import type { WorldFactory } from '../engine/world';
import { stairWorld } from './w01-stair';
import { houseWorld } from './w03-house';

/** Order is the keyboard order: 1 to 9, then 0. Places that are not drawn yet stay empty. */
export const worlds: WorldFactory[] = [];
worlds[0] = stairWorld;
worlds[2] = houseWorld;
