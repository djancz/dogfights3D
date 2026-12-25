/** Conversions used where a source gives imperial or metric horsepower units. */
export const mph = (v: number): number => v * 0.44704;
export const kmh = (v: number): number => v / 3.6;
export const knots = (v: number): number => v * 0.514444;
export const feet = (v: number): number => v * 0.3048;
export const inches = (v: number): number => v * 0.0254;
export const feetPerMinute = (v: number): number => (v * 0.3048) / 60;
export const pounds = (v: number): number => v * 0.45359237;
export const squareFeet = (v: number): number => v * 0.09290304;
/** British horsepower and metric PS to kilowatts. */
export const hp = (v: number): number => v * 0.7457;
export const ps = (v: number): number => v * 0.7355;
