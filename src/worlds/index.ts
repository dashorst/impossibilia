import type { WorldFactory } from '../engine/world';
import { stairWorld } from './w01-stair';
import { meadowWorld } from './w05-meadow';

/** Order is the keyboard order: 1 to 9, then 0. A gap is a plate that is not drawn yet. */
const plates: (WorldFactory | undefined)[] = [stairWorld, undefined, undefined, undefined, meadowWorld];
export const worlds = plates as WorldFactory[];
