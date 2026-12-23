import type { WorldFactory } from '../engine/world';
import { stairWorld } from './w01-stair';
import { canalWorld } from './w02-canal';
import { townWorld } from './w06-town';

/** Order is the keyboard order: 1 to 9, then 0. Gaps are plates that are not drawn yet. */
export const worlds: WorldFactory[] = []; worlds[0] = stairWorld; worlds[1] = canalWorld; worlds[5] = townWorld;
