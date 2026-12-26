# Flight model

## Lifting surfaces

The wing is cut into twelve strips; the two halves of the tailplane, the fin and the side of the
fuselage are surfaces of their own. Each surface meets the air with its own speed and angle, because
the rotation of the aircraft is added at its place. Damping, adverse yaw, the stall of one wing,
spins and flight with a missing wing come out of this without extra rules.

A surface has a lift slope for its finite span, a largest lift coefficient, and induced drag. Behind
the stall it turns smoothly into a flat plate. The tail flies in the downwash of the wing. The inner
wing and the tail partly stand in the slipstream.

## Several wings

A biplane or triplane lists its wings (`wing.decks`). Each is cut into strips at its own height and
station, so gap, stagger and dihedral act where they are. What the wings do to each other is counted as a
whole: the span efficiency of the cell follows Prandtl's theory of multiplanes and may be greater than 1.
Wires, struts and wheels that never fold belong to the parasite drag.

## Engine and propeller

Power depends on the pressure altitude including ram pressure, for three ratings: climb, combat and
emergency. The propeller is a disc: thrust and slipstream follow from the power by momentum theory
with one efficiency for blade losses. Torque rolls the aircraft against the propeller, the twist of
the slipstream pushes the fin, and the propeller acts as a gyroscope. The coolant heats up with
power and cools with airspeed; above the limit the engine wears out. A float carburettor starves
under negative load, fuel injection does not.

The cylinders of a rotary engine turn with the propeller. They count in its moment of inertia, so the nose
of a Camel or a triplane rises on one side and falls on the other as soon as it yaws. An engine without a
supercharger loses power with the density of the air after the rule of Gagg and Ferrar. A wooden propeller
of fixed pitch suits one speed: slower than that it holds the engine back, and with the throttle closed it
is a brake.

## Jets

A jet engine has a thrust instead of a power (`flight/jet.ts`). It falls with the density of the air and changes
with the Mach number as the usual approximation for low-bypass turbofans says (Mattingly). The engine needs three
seconds from idle to full power; the afterburner lights when it is there, and burns about four times the fuel.

- **Shock waves** add drag over a table of Mach numbers (`drag.waves`), fitted to the published highest speeds.
- **Swept wings**: the strips stand farther back towards the tips. Slender wings lift up to large angles on vortices,
  which cost much drag (`vortexDrag`), so a hard turn eats up the speed.
- **The computer of the controls** is part of the instructor. It holds the angle and the load (`limits.flown`), stops the
  nose in time before the largest angle, rolls the aircraft about its path instead of its hull, and rolls slower at large
  angles. Flaps come out with the wheels. `departure.test.ts` throws the aim about and makes sure that nobody falls out of
  the sky by that. In direct control there is no such help, and these aircraft have hardly any stability of their own.
- **On the runway** they stand on three level wheels, lift the nose when they are fast enough, and touch down with a nose held
  as high as the nozzles allow. The brake lever opens the air brakes in flight.
- A suit lets the pilot bear about two and a half g more.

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

Aircraft of 1918 have a skid instead of a tail wheel, and no brakes: the skid ploughs through the grass and
stops them. Their legs never fold, so the lever only tells the instructor that the pilot wants to land.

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

For 1918 the figures come from times to a height, so climbs are means between two heights. They are flown
at full throttle.

| Aircraft      | Figure             | Reference | Tolerance | Source                          |
| ------------- | ------------------ | --------- | --------- | ------------------------------- |
| Sopwith Camel | speed at 3048 m    | 50.5 m/s  | 5 %       | Martlesham Heath, F.1/3         |
| Sopwith Camel | speed at 4572 m    | 47.6 m/s  | 5 %       | Martlesham Heath, F.1/3         |
| Sopwith Camel | climb at 991 m     | 5.5 m/s   | 10 %      | Martlesham Heath, F.1/3         |
| Sopwith Camel | climb at 2515 m    | 3.9 m/s   | 12 %      | Martlesham Heath, F.1/3         |
| Sopwith Camel | climb at 3810 m    | 2.5 m/s   | 15 %      | Martlesham Heath, F.1/3         |
| Sopwith Camel | stall              | 21.5 m/s  | 6 %       | later specification             |
| S.E.5a        | speed at 3048 m    | 58.1 m/s  | 5 %       | Martlesham Heath, B4862         |
| S.E.5a        | speed at 4572 m    | 53.6 m/s  | 5 %       | 200 hp Viper, after J. M. Bruce |
| S.E.5a        | climb at 991 m     | 5.2 m/s   | 10 %      | 200 hp Viper, after J. M. Bruce |
| S.E.5a        | climb at 2515 m    | 4.0 m/s   | 12 %      | 200 hp Viper, after J. M. Bruce |
| S.E.5a        | climb at 3810 m    | 2.5 m/s   | 15 %      | 200 hp Viper, after J. M. Bruce |
| Fokker Dr.I   | speed at 2800 m    | 43.3 m/s  | 5 %       | flight of 9 April 1918, TN 147  |
| Fokker Dr.I   | speed at 4300 m    | 38.3 m/s  | 10 %      | flight of 9 April 1918, TN 147  |
| Fokker Dr.I   | climb at 2780 m    | 4.0 m/s   | 12 %      | flight of 9 April 1918, TN 147  |
| Fokker Dr.I   | climb at 4180 m    | 2.2 m/s   | 25 %      | flight of 9 April 1918, TN 147  |
| Albatros D.Va | speed, height open | 47.8 m/s  | 5 %       | type test, after Herris         |
| Albatros D.Va | climb at 500 m     | 4.2 m/s   | 10 %      | type test, after Herris         |
| Albatros D.Va | climb at 1500 m    | 3.5 m/s   | 10 %      | type test, after Herris         |
| Albatros D.Va | climb at 2500 m    | 2.8 m/s   | 12 %      | type test, after Herris         |
| Albatros D.Va | climb at 3500 m    | 2.1 m/s   | 20 %      | type test, after Herris         |
| R.E.8         | speed at 1524 m    | 46.0 m/s  | 5 %       | Martlesham Heath, M.108B        |
| R.E.8         | speed at 3048 m    | 43.1 m/s  | 5 %       | Martlesham Heath, M.108B        |
| R.E.8         | climb at 762 m     | 2.2 m/s   | 12 %      | Martlesham Heath, M.108B        |
| R.E.8         | climb at 2515 m    | 1.3 m/s   | 20 %      | Martlesham Heath, M.108B        |
| D.F.W. C.V    | speed, height open | 43.1 m/s  | 5 %       | after Herris and Jane's of 1919 |
| D.F.W. C.V    | climb at 1500 m    | 3.3 m/s   | 15 %      | after Herris                    |
| D.F.W. C.V    | climb at 3500 m    | 1.7 m/s   | 25 %      | after Herris                    |

Only the report on the triplane was read itself, in the translation of the NACA; the others are quoted from
later authors. Measured turns, rolls and dives of these types are not known. How they compare follows from
the model and agrees with what pilots wrote: the rotaries turn tighter, the S.E.5a is the fastest.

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

## Checks of the jets

Pilots' manuals with curves of turning performance are not used here, so the four jets are checked only against figures that
are published everywhere: highest speeds and climb. Turning, stalling and rolling are estimates, and so is almost
everything about the F-35. Climb is worked out from how fast the aircraft gains speed in level flight. The weights behind the
published climbs are unknown and surely lower than the weights flown here, hence the wide tolerance.

One thing is made up on purpose: a European F-16A of 1989 carried heat seekers only. The two radar missiles it has here
came with a later version, and without them it would have no answer to its opponents at a distance.

| Aircraft | Figure             | Reference | Tolerance | Source                          |
| -------- | ------------------ | --------- | --------- | ------------------------------- |
| F-16A    | speed at sea level | 405.6 m/s | 5 %       | F-16C figures, aerospaceweb.org |
| F-16A    | speed at 12 192 m  | 604 m/s   | 6 %       | F-16C figures, aerospaceweb.org |
| F-16A    | climb at sea level | 254 m/s   | 25 %      | F-16C figures, aerospaceweb.org |
| MiG-29   | speed at 11 000 m  | 679 m/s   | 6 %       | aerospaceweb.org and Wikipedia  |
| MiG-29   | climb at sea level | 330 m/s   | 25 %      | aerospaceweb.org and Wikipedia  |
| Su-27    | speed at sea level | 388.9 m/s | 5 %       | aerospaceweb.org and Wikipedia  |
| Su-27    | speed at 11 000 m  | 694.4 m/s | 6 %       | aerospaceweb.org and Wikipedia  |
| Su-27    | climb at sea level | 300 m/s   | 25 %      | aerospaceweb.org and Wikipedia  |
| F-35A    | speed at 11 000 m  | 472 m/s   | 5 %       | Wikipedia                       |
