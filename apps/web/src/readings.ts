import { isRadial, type AircraftSpec } from '@df3d/aircraft';
import { fx } from './i18n.ts';

/** Air-cooled engines are watched by the heat of their cylinders, not of a coolant. */
export const airCooled = isRadial;

/** Power of a nuclear bomb: kilotons up to a thousand, megatons from there on. */
export const powerText = (kt: number): string => {
  const [v, unit] = kt < 1000 ? [kt, 'kt'] : [kt / 1000, 'Mt'];
  return `${fx(v, Number.isInteger(v) ? 0 : 1)} ${unit}`;
};

/** Temperature (°C) on the gauge of the engine; the limit is the one of the type. */
export const engineCelsius = (spec: AircraftSpec, heat: number): number =>
  airCooled(spec) ? 60 + heat * 175 : 40 + heat * 75;
