import { isRadial, type AircraftSpec } from '@df3d/aircraft';

/** Air-cooled engines are watched by the heat of their cylinders, not of a coolant. */
export const airCooled = isRadial;

/** Temperature (°C) on the gauge of the engine; the limit is the one of the type. */
export const engineCelsius = (spec: AircraftSpec, heat: number): number =>
  airCooled(spec) ? 60 + heat * 175 : 40 + heat * 75;
