import type { WorldFactory } from '../engine/world';
import { stairWorld } from './w01-stair';
import { canalWorld } from './w02-canal';
import { houseWorld } from './w03-house';
import { meadowWorld } from './w05-meadow';
import { townWorld } from './w06-town';
import { discWorld } from './w07-disc';
import { paperWorld } from './w08-paper';
import { towerWorld } from './w10-tower';

/** Order is the keyboard order: 1 to 9, then 0. A key without a world is left open. */
export const worlds: WorldFactory[] = [];
worlds[0] = stairWorld;
worlds[1] = canalWorld;
worlds[2] = houseWorld;
worlds[4] = meadowWorld;
worlds[5] = townWorld;
worlds[6] = discWorld;
worlds[7] = paperWorld;
worlds[9] = towerWorld;
