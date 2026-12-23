import type { WorldFactory } from '../engine/world';
import { stairWorld } from './w01-stair';
import { meadowWorld } from './w05-meadow';
import { discWorld } from './w07-disc';

/** Order is the keyboard order: 1 to 9, then 0. A gap is a plate that is not drawn yet. */
const plates: (WorldFactory | undefined)[] = [stairWorld, undefined, undefined, undefined, meadowWorld, undefined, discWorld];
export const worlds = plates as WorldFactory[];
