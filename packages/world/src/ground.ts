/** What the simulation needs to know about the land. */
export interface Ground {
  /** Height of land or water in metres; never below 0. */
  height(x: number, z: number): number;
  isWater(x: number, z: number): boolean;
  /** Half size of the playable area, centred on the origin. */
  halfWidth: number;
  halfDepth: number;
}

/** Level land without borders, for flight tests. */
export const LEVEL_GROUND: Ground = {
  height: () => 0,
  isWater: () => false,
  halfWidth: Infinity,
  halfDepth: Infinity,
};
