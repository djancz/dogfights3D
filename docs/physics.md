# Flight model

## Lifting surfaces

The wing is cut into twelve strips; the two halves of the tailplane, the fin and the side of the
fuselage are surfaces of their own. Each surface meets the air with its own speed and angle, because
the rotation of the aircraft is added at its place. Damping, adverse yaw, the stall of one wing,
spins and flight with a missing wing come out of this without extra rules.

A surface has a lift slope for its finite span, a largest lift coefficient, and induced drag. Behind
the stall it turns smoothly into a flat plate. The tail flies in the downwash of the wing. The inner
wing and the tail partly stand in the slipstream.

## Engine and propeller

Power depends on the pressure altitude including ram pressure, for three ratings: climb, combat and
emergency. The propeller is a disc: thrust and slipstream follow from the power by momentum theory
with one efficiency for blade losses. Torque rolls the aircraft against the propeller, the twist of
the slipstream pushes the fin, and the propeller acts as a gyroscope. The coolant heats up with
power and cools with airspeed; above the limit the engine wears out. A float carburettor starves
under negative load, fuel injection does not.

## Controls

Stick forces grow with dynamic pressure, so above a certain indicated speed the pilot no longer
reaches full deflection. The wing also twists against the ailerons. Together they make fast rolls
heavy, as both types were reported.

## Air brakes

The flaps of the Dauntless are split and full of holes. For landing only the lower half opens; in a dive
both halves do. The model adds their drag to that of the whole aircraft, fitted to the 240 knots at
which the type settled in a dive of seventy degrees. A change of trim or shaking of the tail is not
modelled. They open in the air only, with the wheels up.

## On the ground

Three wheels on sprung and damped legs push along the normal of the ground, roll, brake and grip
sideways. They act where the wheels are, so an aircraft bounces, swings round its main wheels and
stands on its tail wheel by itself. The hull and the wing tips touch at places of their own: with the
wheels up, or with a leg broken by a hard landing, the aircraft slides on its belly. Flaps raise the
largest lift by three quarters of what they add at a given angle.

The instructor steers with rudder and tail wheel, lifts the tail, takes the aircraft off when it is
fast enough and keeps the nose up in the first climb. With wheels and flaps down the aim is the path
instead of the nose: the pilot looks at the place where he wants to touch down. Over the strip the
instructor holds off, the more gently the closer the ground is.

`pnpm flight` also measures the take-off run and the landing on level grass. No historical figures
are claimed for them: strength, height and springs of the legs are estimates.

## Pilot

Sustained load above about 4.3 g narrows the sight, above 8 g the pilot faints within seconds.

## Checks

`pnpm flight` flies every aircraft with a simple test pilot through the same model as the game.
`references.test.ts` fails when a figure leaves its tolerance.

| Aircraft       | Figure                        | Reference | Tolerance | Source                      |
| -------------- | ----------------------------- | --------- | --------- | --------------------------- |
| Spitfire Mk Ia | speed at 3048 m               | 143.3 m/s | 5 %       | A&AEE, N.3171               |
| Spitfire Mk Ia | speed at 5761 m               | 158.3 m/s | 5 %       | A&AEE, N.3171               |
| Spitfire Mk Ia | speed at 7925 m               | 152.7 m/s | 5 %       | A&AEE, N.3171               |
| Spitfire Mk Ia | climb at 610 m                | 14.3 m/s  | 10 %      | A&AEE, N.3171               |
| Spitfire Mk Ia | climb at 3048 m               | 14.7 m/s  | 10 %      | A&AEE, N.3171               |
| Spitfire Mk Ia | climb at 6096 m               | 9.3 m/s   | 10 %      | A&AEE, N.3171               |
| Spitfire Mk Ia | tightest turn at 3658 m       | 212 m     | 10 %      | RAE, R&M 2361               |
| Bf 109 E       | speed at sea level            | 138.9 m/s | 5 %       | Messerschmitt data sheet    |
| Bf 109 E       | speed at 2000 m               | 147.2 m/s | 5 %       | Messerschmitt data sheet    |
| Bf 109 E       | speed at 5000 m               | 158.3 m/s | 5 %       | Messerschmitt data sheet    |
| Bf 109 E       | climb at 1500 m               | 17.5 m/s  | 10 %      | Messerschmitt data sheet    |
| Bf 109 E       | climb at 4500 m               | 15.2 m/s  | 12 %      | Messerschmitt data sheet    |
| Bf 109 E       | tightest turn at 3658 m       | 270 m     | 10 %      | RAE, R&M 2361               |
| Bf 109 E       | quickest turn, sea level      | 18.9 s    | 10 %      | Messerschmitt calculation   |
| Mustang III    | speed at sea level            | 160.9 m/s | 5 %       | A&AEE, +18 lb/sq in         |
| Mustang III    | speed at sea level, emergency | 174.3 m/s | 5 %       | A&AEE, +25 lb/sq in         |
| Mustang III    | speed at 4724 m               | 189.5 m/s | 5 %       | A&AEE, FX.953               |
| Mustang III    | speed at 8534 m               | 201.2 m/s | 5 %       | A&AEE, FX.953               |
| Mustang III    | speed at 6279 m, climb rating | 181.5 m/s | 5 %       | A&AEE, FX.953               |
| Mustang III    | climb at 3231 m               | 18.3 m/s  | 10 %      | A&AEE, FX.953               |
| Mustang III    | climb at 7132 m               | 13.7 m/s  | 10 %      | A&AEE, FX.953               |
| Mustang III    | climb at 5090 m, climb rating | 10.5 m/s  | 10 %      | A&AEE, FX.953               |
| Bf 109 G-6     | speed at sea level            | 136.1 m/s | 5 %       | Augsburg, W.Nr. 16476       |
| Bf 109 G-6     | speed at 6420 m               | 169.4 m/s | 5 %       | Augsburg, W.Nr. 16476       |
| Bf 109 G-6     | climb at sea level            | 17.5 m/s  | 10 %      | Messerschmitt, G variants   |
| Bf 109 G-6     | climb at 2700 m               | 17.3 m/s  | 10 %      | RAF Middle East             |
| Bf 109 G-6     | quickest turn at 1000 m       | 21.2 s    | 10 %      | NII VVS, quoted second-hand |
| F4F-4 Wildcat  | speed at sea level            | 122.5 m/s | 5 %       | US Navy trials, published   |
| F4F-4 Wildcat  | speed at 5913 m               | 142.2 m/s | 5 %       | US Navy trials, published   |
| F4F-4 Wildcat  | climb at 1524 m, climb rating | 9.1 m/s   | 10 %      | BuAer sheet, July 1943      |
| A6M2 Zero      | speed at sea level            | 120.7 m/s | 5 %       | US Navy, captured A6M2      |
| A6M2 Zero      | speed at 3048 m               | 136.3 m/s | 5 %       | US Navy, captured A6M2      |
| A6M2 Zero      | speed at 4877 m               | 145.7 m/s | 5 %       | US Navy, captured A6M2      |
| A6M2 Zero      | speed at 7620 m               | 140.8 m/s | 5 %       | US Navy, captured A6M2      |
| A6M2 Zero      | climb at 457 m                | 13.8 m/s  | 10 %      | US Navy, captured A6M2      |
| A6M2 Zero      | climb at 4572 m               | 12.1 m/s  | 10 %      | US Navy, captured A6M2      |
| A6M2 Zero      | climb at 6096 m               | 9.2 m/s   | 10 %      | US Navy, captured A6M2      |
| A6M2 Zero      | stalling speed                | 34.9 m/s  | 5 %       | US Navy, captured A6M2      |
| SBD-3          | speed at 4877 m               | 111.8 m/s | 5 %       | US Navy museum              |
| SBD-3          | climb at 300 m, climb rating  | 6.0 m/s   | 10 %      | SBD-4, published            |
| SBD-3          | dive at 70°, brakes open      | 123.5 m/s | 5 %       | US Naval Institute          |
| G4M1           | speed at 4200 m               | 118.9 m/s | 5 %       | published, 9500 kg          |
| G4M1           | climb at 300 m, climb rating  | 9.2 m/s   | 10 %      | published, 9500 kg          |

Stalling speeds are checked against the measured lift coefficients of 1.36 and 1.4. The RAE turning
figures and the Messerschmitt turn time were calculated by their authors from measured performance.
Moments of inertia are estimates.

The Mustang has no stalling speed among its references: the speeds in its trials were read off an
indicator with a large error at such angles, so its largest lift is an estimate. Its turn is checked
only against the Bf 109 G-6, which it out-turns as in the tactical trials of 1944. The thrust of the
exhausts, worth much at height, is counted in the efficiency of its propeller.

The Zero was measured by the US Navy in autumn 1942 on a repaired aircraft at 35 inches of mercury, so
the figures may understate it; what it did at its emergency boost is an estimate. Published rates of
climb of the F4F-4 differ between 1950 and 2300 ft/min near the ground. The model follows the 5.6
minutes to 10,000 ft of the Navy's own sheet, and no stalling speed was found for it.

No test report of the SBD-3 or the G4M1 was found. Their figures are published ones without the
conditions they were measured under: for the Dauntless the height of its highest speed is taken from the
second gear of its supercharger, and its climb from the SBD-4 with the same engine. Both are less certain
than those of the fighters.
