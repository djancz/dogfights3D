/** Heights (m) of the tables, and the density of the standard air there against sea level. */
const AIR = [
  [0, 1],
  [1500, 0.8637],
  [3000, 0.7422],
  [4500, 0.6343],
  [6000, 0.5389],
  [7500, 0.4549],
] as const;

/**
 * Power (kW) over the height of an engine without a supercharger, from its power at sea level: the
 * usual rule of Gagg and Ferrar (NACA, 1934), P/P₀ = 1.132 σ − 0.132.
 */
export const unblown = (kilowatts: number): readonly (readonly [number, number])[] =>
  AIR.map(([h, sigma]) => [h, kilowatts * (1.132 * sigma - 0.132)] as const);
