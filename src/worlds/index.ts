import type { WorldFactory } from '../engine/world';
import { stairWorld } from './w01-stair';
import { canalWorld } from './w02-canal';
import { houseWorld } from './w03-house';
import { cityWorld } from './w04-city';
import { meadowWorld } from './w05-meadow';
import { townWorld } from './w06-town';
import { discWorld } from './w07-disc';
import { paperWorld } from './w08-paper';
import { gyroidWorld } from './w09-gyroid';
import { towerWorld } from './w10-tower';

/** Order is the keyboard order: 1 to 9, then 0. */
export const worlds: WorldFactory[] = [stairWorld, canalWorld, houseWorld, cityWorld, meadowWorld, townWorld, discWorld, paperWorld, gyroidWorld, towerWorld];
