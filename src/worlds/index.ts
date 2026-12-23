import type { WorldFactory } from '../engine/world';
import { stairWorld } from './w01-stair';
import { houseWorld } from './w03-house';
import { meadowWorld } from './w05-meadow';
import { discWorld } from './w07-disc';
import { paperWorld } from './w08-paper';
import { towerWorld } from './w10-tower';

/** Order is the keyboard order: 1 to 9, then 0. A key without a world is left open. */
export const worlds: WorldFactory[] = [];
worlds[0] = stairWorld;
worlds[2] = houseWorld;
worlds[4] = meadowWorld;
worlds[6] = discWorld;
worlds[7] = paperWorld;
worlds[9] = towerWorld;
