import type { WorldFactory } from '../engine/world';
import { stairWorld } from './w01-stair';
import { cityWorld } from './w04-city';
import { gyroidWorld } from './w09-gyroid';

/** Order is the keyboard order: 1 to 9, then 0. */
export const worlds: WorldFactory[] = [stairWorld, cityWorld, gyroidWorld];
