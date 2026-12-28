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
modelled. They open in the air only, with the gear lever up. The Val has separate brakes under
its wings and its spats stay down. The early Val dive figures we found were design requirements,
so its brake drag is estimated.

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

### On a deck

There is no wind in the game, so the 30 knots a carrier makes are all the wind over its deck. That is enough for every
aircraft with a hook to leave it with its bomb or torpedo, from the last place as well. Wheels and brakes work against
the deck, the wings against the air.

A wire stops an aircraft with the same force all the way, on 32 m, whatever its weight and speed: at a landing 23 m/s faster than the ship
that is 0.8 g. The hook hangs 1.25 m below the tail. Both numbers are estimates. During a take-off the instructor keeps to the middle of the deck, wherever the pilot looks. He does not hold off over it; he sets the
aircraft down at 2.3 to 3.2 m/s, which its legs are made for.

### Torpedoes

A torpedo that enters the water runs at its own speed in the direction in which it fell, at the right depth from the start. Dropped higher or
faster than its limits it breaks up; closer than its arming distance it does nothing. Depth, spread and failures of the early Mark 13, of which there
were many, are left out.

### Nuclear explosions

`battle/nuke.ts` follows S. Glasstone and P. J. Dolan, _The Effects of Nuclear Weapons_, third edition of 1977. Everything grows with the
power by the laws given there: distances of the wave with its cube root, the radius of the fireball with its power 0.4.

- **Wave.** Overpressure over distance is the fit of G. F. Kinney and K. J. Graham, _Explosive Shocks in Air_, scaled to the thinner air
  at height (Sachs). Its speed follows from its strength: faster than sound at first, with the speed of sound far away. On the ground it meets its
  echo and becomes stronger.
- **Heat.** 35 % of the power leaves as light, thinned by the square of the distance and by haze. Large bombs give it off over many seconds.
- **What it does.** Below 3.5 % of the pressure around an aircraft is only shaken. A fighter breaks up at about 30 %, a large bomber at
  19 %. The wind behind the wave throws it about. The skin of a bomber bears about 120 cal/cm² of light, that of a fighter 44. These limits are
  estimates. Buildings, ships and vehicles have limits of their own by the tables of chapter 5.
- **Bombs** are listed in `packages/aircraft/src/nuclear.ts` with their sources. Heights of the bursts, drag and parachutes are game values;
  those of the AN602 are fitted to the 188 seconds of its only flight.
- **Left out:** fallout, radiation, the pulse that disturbs radios, the second wave that comes back from the ground to an aircraft, and wind.

| Compared with the handbook                                   | Book       | Game       |
| ------------------------------------------------------------ | ---------- | ---------- |
| 1 kt in free air, 1360 ft away (§ 3.72)                      | 4.2 psi    | 4.9 psi    |
| 2 Mt, burst 40,000 ft away from 60,000 ft of height (§ 3.72) | 0.30 psi   | 0.35 psi   |
| 1 kt burst at 1100 ft, on the ground 2600 ft away (§ 3.73)   | 4 psi      | 4.0 psi    |
| 100 kt burst at 2320 ft, 1860 ft away (§ 3.73)               | 50 psi     | 50 psi     |
| 20 kt, wave after one and two miles (§ 3.04)                 | 3, 7.5 s   | 3.3, 7.8 s |
| 1 Mt, wave after one and two miles (§ 3.04)                  | 1.4, 4.5 s | 1.5, 5.0 s |

Compared with the flight of 30 October 1961: the bomb goes off 187 seconds after the drop (188), with the aircraft 45 km away (39 to 54 by
source). The wave catches up later than it did, after 130 to 170 km instead of 115, because the Tu-95 of the game keeps its full speed on the way
out, and the aircraft falls by some hundred metres instead of a thousand.

## Pilot

Sustained load above about 4.3 g narrows the sight, above 8 g the pilot faints within seconds.

## Checks

`pnpm flight` flies every aircraft with a simple test pilot through the same model as the game.
`references.test.ts` fails when a figure leaves its tolerance.

| Aircraft       | Figure                        | Reference | Tolerance | Source                        |
| -------------- | ----------------------------- | --------- | --------- | ----------------------------- |
| Spitfire Mk Ia | speed at 3048 m               | 143.3 m/s | 5 %       | A&AEE, N.3171                 |
| Spitfire Mk Ia | speed at 5761 m               | 158.3 m/s | 5 %       | A&AEE, N.3171                 |
| Spitfire Mk Ia | speed at 7925 m               | 152.7 m/s | 5 %       | A&AEE, N.3171                 |
| Spitfire Mk Ia | climb at 610 m                | 14.3 m/s  | 10 %      | A&AEE, N.3171                 |
| Spitfire Mk Ia | climb at 3048 m               | 14.7 m/s  | 10 %      | A&AEE, N.3171                 |
| Spitfire Mk Ia | climb at 6096 m               | 9.3 m/s   | 10 %      | A&AEE, N.3171                 |
| Spitfire Mk Ia | tightest turn at 3658 m       | 212 m     | 10 %      | RAE, R&M 2361                 |
| Bf 109 E       | speed at sea level            | 138.9 m/s | 5 %       | Messerschmitt data sheet      |
| Bf 109 E       | speed at 2000 m               | 147.2 m/s | 5 %       | Messerschmitt data sheet      |
| Bf 109 E       | speed at 5000 m               | 158.3 m/s | 5 %       | Messerschmitt data sheet      |
| Bf 109 E       | climb at 1500 m               | 17.5 m/s  | 10 %      | Messerschmitt data sheet      |
| Bf 109 E       | climb at 4500 m               | 15.2 m/s  | 12 %      | Messerschmitt data sheet      |
| Bf 109 E       | tightest turn at 3658 m       | 270 m     | 10 %      | RAE, R&M 2361                 |
| Bf 109 E       | quickest turn, sea level      | 18.9 s    | 10 %      | Messerschmitt calculation     |
| Hurricane Mk I | speed at sea level            | 113.5 m/s | 6 %       | published, Merlin III         |
| Hurricane Mk I | speed at 4755 m               | 144.8 m/s | 5 %       | published, Merlin III         |
| Hurricane Mk I | speed at 6096 m               | 146.6 m/s | 5 %       | published, Merlin III         |
| Hurricane Mk I | tightest turn at 3048 m       | 202 m     | 10 %      | Ackroyd and Lamont            |
| Ju 87 B-2      | speed at 4090 m               | 105.6 m/s | 5 %       | published data sheet          |
| Ju 87 B-2      | loaded climb to 4000 m, mean  | 5.6 m/s   | 12 %      | published data sheet          |
| Ju 87 B-2      | dive at 70°, brakes open      | 152.8 m/s | 10 %      | published range, 500–600 km/h |
| Mustang III    | speed at sea level            | 160.9 m/s | 5 %       | A&AEE, +18 lb/sq in           |
| Mustang III    | speed at sea level, emergency | 174.3 m/s | 5 %       | A&AEE, +25 lb/sq in           |
| Mustang III    | speed at 4724 m               | 189.5 m/s | 5 %       | A&AEE, FX.953                 |
| Mustang III    | speed at 8534 m               | 201.2 m/s | 5 %       | A&AEE, FX.953                 |
| Mustang III    | speed at 6279 m, climb rating | 181.5 m/s | 5 %       | A&AEE, FX.953                 |
| Mustang III    | climb at 3231 m               | 18.3 m/s  | 10 %      | A&AEE, FX.953                 |
| Mustang III    | climb at 7132 m               | 13.7 m/s  | 10 %      | A&AEE, FX.953                 |
| Mustang III    | climb at 5090 m, climb rating | 10.5 m/s  | 10 %      | A&AEE, FX.953                 |
| Bf 109 G-6     | speed at sea level            | 136.1 m/s | 5 %       | Augsburg, W.Nr. 16476         |
| Bf 109 G-6     | speed at 6420 m               | 169.4 m/s | 5 %       | Augsburg, W.Nr. 16476         |
| Bf 109 G-6     | climb at sea level            | 17.5 m/s  | 10 %      | Messerschmitt, G variants     |
| Bf 109 G-6     | climb at 2700 m               | 17.3 m/s  | 10 %      | RAF Middle East               |
| Bf 109 G-6     | quickest turn at 1000 m       | 21.2 s    | 10 %      | NII VVS, quoted second-hand   |
| Fw 190 A-8     | speed at sea level, emergency | 155.0 m/s | 5 %       | published, 1.42 ata           |
| Fw 190 A-8     | speed at 5920 m, emergency    | 181.1 m/s | 5 %       | published                     |
| Fw 190 A-8     | climb, height open            | 15.0 m/s  | 12 %      | published                     |
| Me 262 A-1a    | speed at sea level            | 228.5 m/s | 5 %       | published data sheet          |
| Me 262 A-1a    | speed at 3000 m               | 236.1 m/s | 5 %       | published data sheet          |
| Me 262 A-1a    | speed at 6000 m               | 240.3 m/s | 5 %       | published data sheet          |
| Me 262 A-1a    | speed at 10,000 m             | 226.4 m/s | 6 %       | published data sheet          |
| Me 262 A-1a    | climb at sea level            | 20.0 m/s  | 15 %      | published data sheet          |
| Me 262 A-1a    | climb at 6000 m               | 11.0 m/s  | 25 %      | published data sheet          |
| F4U-1 Corsair  | speed at sea level            | 155.6 m/s | 5 %       | published after Navy trials   |
| F4U-1 Corsair  | speed at 6949 m               | 176.6 m/s | 5 %       | published after Navy trials   |
| F4U-1 Corsair  | climb, height open            | 14.7 m/s  | 12 %      | published after Navy trials   |
| Ki-43-II       | speed at 4000 m               | 147.2 m/s | 5 %       | published                     |
| Ki-43-II       | climb at 300 m                | 16.5 m/s  | 12 %      | published                     |
| Ki-43-II       | climb to 5000 m, mean         | 14.3 m/s  | 12 %      | published                     |
| F4F-4 Wildcat  | speed at sea level            | 122.5 m/s | 5 %       | US Navy trials, published     |
| F4F-4 Wildcat  | speed at 5913 m               | 142.2 m/s | 5 %       | US Navy trials, published     |
| F4F-4 Wildcat  | climb at 1524 m, climb rating | 9.1 m/s   | 10 %      | BuAer sheet, July 1943        |
| A6M2 Zero      | speed at sea level            | 120.7 m/s | 5 %       | US Navy, captured A6M2        |
| A6M2 Zero      | speed at 3048 m               | 136.3 m/s | 5 %       | US Navy, captured A6M2        |
| A6M2 Zero      | speed at 4877 m               | 145.7 m/s | 5 %       | US Navy, captured A6M2        |
| A6M2 Zero      | speed at 7620 m               | 140.8 m/s | 5 %       | US Navy, captured A6M2        |
| A6M2 Zero      | climb at 457 m                | 13.8 m/s  | 10 %      | US Navy, captured A6M2        |
| A6M2 Zero      | climb at 4572 m               | 12.1 m/s  | 10 %      | US Navy, captured A6M2        |
| A6M2 Zero      | climb at 6096 m               | 9.2 m/s   | 10 %      | US Navy, captured A6M2        |
| A6M2 Zero      | stalling speed                | 34.9 m/s  | 5 %       | US Navy, captured A6M2        |
| SBD-3          | speed at 4877 m               | 111.8 m/s | 5 %       | US Navy museum                |
| SBD-3          | climb at 300 m, climb rating  | 6.0 m/s   | 10 %      | SBD-4, published              |
| SBD-3          | dive at 70°, brakes open      | 123.5 m/s | 5 %       | US Naval Institute            |
| D3A1 Val       | speed at 3000 m               | 107.5 m/s | 5 %       | Francillon, D3A1              |
| D3A1 Val       | loaded climb to 3000 m, mean  | 7.8 m/s   | 10 %      | Francillon, D3A1              |
| B5N2 Kate      | speed at 3600 m, with torpedo | 104.9 m/s | 5 %       | Francillon, B5N2              |
| B5N2 Kate      | loaded climb to 3000 m, mean  | 6.5 m/s   | 10 %      | Francillon, B5N2              |
| TBF-1 Avenger  | speed at 3658 m               | 121.1 m/s | 5 %       | Profile and Swanborough       |
| TBF-1 Avenger  | loaded initial climb          | 7.3 m/s   | 10 %      | Profile and Swanborough       |
| G4M1           | speed at 4200 m               | 118.9 m/s | 5 %       | published, 9500 kg            |
| G4M1           | climb at 300 m, climb rating  | 9.2 m/s   | 10 %      | published, 9500 kg            |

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
| SPAD S.XIII   | speed at 1000 m    | 58.6 m/s  | 5 %       | after Davilla and Soltan        |
| SPAD S.XIII   | speed at 2000 m    | 57.9 m/s  | 5 %       | after Davilla and Soltan        |
| SPAD S.XIII   | speed at 4000 m    | 55.8 m/s  | 5 %       | after Davilla and Soltan        |
| SPAD S.XIII   | climb at 500 m     | 7.1 m/s   | 12 %      | after Davilla and Soltan        |
| SPAD S.XIII   | climb at 1500 m    | 5.6 m/s   | 10 %      | after Davilla and Soltan        |
| SPAD S.XIII   | climb at 2500 m    | 4.8 m/s   | 12 %      | after Davilla and Soltan        |
| SPAD S.XIII   | climb at 3500 m    | 3.8 m/s   | 15 %      | after Davilla and Soltan        |
| Fokker D.VII  | speed, height open | 52.8 m/s  | 5 %       | after Herris and Leckscheid     |
| Fokker D.VII  | climb at 500 m     | 5.6 m/s   | 10 %      | after Herris and Leckscheid     |
| Fokker D.VII  | climb at 1500 m    | 4.8 m/s   | 10 %      | after Herris and Leckscheid     |
| Fokker D.VII  | climb at 2500 m    | 3.7 m/s   | 12 %      | after Herris and Leckscheid     |
| Fokker D.VII  | climb at 3500 m    | 2.6 m/s   | 20 %      | after Herris and Leckscheid     |
| R.E.8         | speed at 1524 m    | 46.0 m/s  | 5 %       | Martlesham Heath, M.108B        |
| R.E.8         | speed at 3048 m    | 43.1 m/s  | 5 %       | Martlesham Heath, M.108B        |
| R.E.8         | climb at 762 m     | 2.2 m/s   | 12 %      | Martlesham Heath, M.108B        |
| R.E.8         | climb at 2515 m    | 1.3 m/s   | 20 %      | Martlesham Heath, M.108B        |
| D.F.W. C.V    | speed, height open | 43.1 m/s  | 5 %       | after Herris and Jane's of 1919 |
| D.F.W. C.V    | climb at 1500 m    | 3.3 m/s   | 15 %      | after Herris                    |
| D.F.W. C.V    | climb at 3500 m    | 1.7 m/s   | 25 %      | after Herris                    |

Only the report on the triplane was read itself, in the translation of the NACA; the others are quoted from
later authors. Measured turns, rolls and dives of these types are not known. How they compare follows from
the model and agrees with what pilots wrote: the rotaries turn tighter, the SPAD is the fastest low down, and
the Fokker D.VII does everything better than the Albatros. The first D.VII reached the front in May 1918, a few weeks after the battles
shown here; it has the Mercedes of the first ones and not the stronger BMW of the summer.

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

Of all fighters of its war in the game the Zero has the lowest speed limit, and its ailerons are stiff long before. Bots that turned after
a diving Wildcat broke its tail, so pilots of 1942 end a dive at 85 % of that speed (`dive` in `eras.ts`), whatever they are after.

No test report of the SBD-3 or the G4M1 was found. Their figures are published ones without the
conditions they were measured under: for the Dauntless the height of its highest speed is taken from the
second gear of its supercharger, and its climb from the SBD-4 with the same engine. Both are less certain
than those of the fighters.

### Hurricane and Stuka of 1940

- **Hurricane.** No trial of the aircraft with the constant speed propeller could be read. Published highest speeds
  lie between 316 and 328 mph; the model follows 254 mph at sea level, 324 mph at 15,600 ft and 328 mph at 20,000 ft, and
  its climb comes out of that. The museum of the Canadian air force gives weights and wing area.
  [Technical specifications](https://www.canada.ca/en/air-force/services/aircraft/hawker-hurricane.html),
  [speeds](https://www.historyofwar.org/articles/weapons_hawker_hurricaneI.html)
- **Ju 87 B-2.** 380 km/h at 4090 m and 12 minutes to 4000 m are published without the load they were measured with;
  the climb is flown here with the bomb. The dive settles inside the published range of 500 to 600 km/h. One SC 500 hangs
  under the hull; the four small bombs under the wings are left out. The bent wing counts in the flight with its mean dihedral.
  [Data sheet](https://airpages.ru/eng/lw/ju87b2.shtml)

### Later fighters of the Second World War

- **Corsair.** No report of the Navy could be read itself; its figures come from a later compilation: 348 mph at sea level and
  395 mph at 22,800 ft at military power, 2890 ft/min of climb without a height. Other authors give 417 mph. It has no hook here:
  the marines flew it from land, and from February 1943 on only.
- **Ki-43-II.** 530 km/h at 4000 m and 5 min 49 s to 5000 m are published by several authors, take-off powers between 1105 and
  1300 hp. The first ones came to the Solomons at the end of 1942.
- **Fw 190 A-8.** 652 km/h at 5920 m and 15 m/s are published without the power they were flown with, and taken here as those of
  1.42 ata. The later boost of 1.65 ata is left out.
- **Me 262.** The data sheet for 6475 kg gives speeds and climbs at four heights. It is the only turbojet here: the thrust changes
  with the Mach number after Mattingly's rule for engines without a bypass, falls faster with height than that of modern ones, and
  needs nine seconds from idle to full power. Consumption and that time are estimates. The climb is worked out from the gain
  of speed in level flight, which leaves out that the speed grows in a climb. Its flaps stand on the inner, foremost part of a
  swept wing. Their lift acts behind the quarter chord (`back`), otherwise they would lift the nose. It takes off with a part of
  them; that share is an estimate.
  [Data sheet](https://airpages.ru/eng/lw/me262.shtml)

### The jets over the Yalu

| Aircraft  | Figure             | Reference | Tolerance | Source                   |
| --------- | ------------------ | --------- | --------- | ------------------------ |
| F-86F     | speed at sea level | 307.2 m/s | 4 %       | Wikipedia, after a sheet |
| F-86F     | speed at 35,000 ft | 267.8 m/s | 5 %       | Wikipedia, after a sheet |
| F-86F     | climb at sea level | 45.7 m/s  | 15 %      | Wikipedia, after a sheet |
| MiG-15bis | speed at sea level | 298.9 m/s | 4 %       | airwar.ru                |
| MiG-15bis | climb at sea level | 50.0 m/s  | 25 %      | airwar.ru                |

- **Drag near the speed of sound** decides who gets away in a dive. The MiG was not safe beyond Mach 0.92, and its drag rises steeply
  there; that of the Sabre does so later. Both curves are estimates that pass through the published speeds.
- **Controls.** Ailerons and tailplane of the Sabre are moved by hydraulics and stay light. The MiG was reported as heavy at high speed.
  No measured rates of roll were found.
- **Weapons.** Six machine guns with 1800 rounds against three cannon with 200. One hit of the 37 mm gun does the most, but it fires
  slowly and its shells drop early.

### Heavy bombers

| Aircraft | Figure            | Reference | Tolerance | Source                              |
| -------- | ----------------- | --------- | --------- | ----------------------------------- |
| B-52G    | speed at 10,700 m | 254.5 m/s | 5 %       | Mach 0.86, US Air Force             |
| Tu-95M   | speed at 7000 m   | 251.4 m/s | 5 %       | published, values differ by a tenth |

- **B-52G.** Eight turbojets, taken without the injection of water that helped at the take-off. It has no ailerons, only spoilers, so it
  rolls slowly. The wing is set at six degrees: in level flight the nose points down. Its many wheels are simplified to three legs.
- **Tu-95M.** Four turbines drive two propellers each that turn against each other (`direction: 0`): no torque, no gyroscope. The
  power counts the push of the exhaust in. How it falls with the height is an estimate.
- Both may be loaded with 1.8 g only, so the instructor turns them with less bank and never pushes them below a third of their weight.
- At a walking pace the wheel under their nose swings out by 34 degrees instead of 8, so that they can turn around on a strip. They
  are set down with 1.1 m/s: held off as long as a fighter, they would float past half of the strip.

### Carrier aircraft of 1942

- **Val.** Francillon and Profile No. 241 give the production proportions and 209 knots at 3000 m.
  The late Model 11 uses the Kinsei 44. The earlier Kinsei 43 ratings are recorded in the aircraft
  data. The game uses Francillon's 6 min 27 s to 3000 m. J-aircraft gives 5 min 48 s and a higher
  maximum weight. The 3650 kg loaded figure is treated as including the centreline bomb.
  [Francillon's D3A figures](https://www.combinedfleet.com/ijna/d3a.htm),
  [Profile No. 241](https://www.gruppofalchi.com/files/Profile-Publications-Aircraft-241---Aichi-D3A-Yokosuka-D4Y.pdf#page=25),
  [J-aircraft](https://j-aircraft.com/main/newkits/d3a1desc.htm)
- **Kate.** Francillon and the Pearl Harbor Aviation Museum give the dimensions, weight,
  Sakae 11 ratings, speed and 7 min 40 s to 3000 m. The museum also gives six 97-round drums
  and the gun's traverse. The 3800 kg figure is treated as including the torpedo.
  [Francillon's B5N figures](https://www.combinedfleet.com/ijna/b5n.htm),
  [Pearl Harbor Aviation Museum](https://www.pearlharboraviationmuseum.org/news/blog-archives/nakajima-b5n2-kate-type-97-3-carrier-attack-aircraft-at-pearl-harbor/)
- **Avenger.** The TBF-1/TBM-1 pilot's handbook gives the R-2600-8 ratings, normal torpedo
  weight schedule, and 500, 200 and 500 rounds for the fixed, turret and tunnel guns. The
  Smithsonian's Tarpon I supplies the length and height, and the 1943 recognition manual
  supplies the span. Published performance is 271 mph at 12,000 ft and 1430 ft/min initial
  climb. AeroWeb gives 257 mph. The initial climb is checked at 300 m with the torpedo.
  [Pilot's handbook](https://www.scribd.com/document/901899276/Grumman-TBF-1TBM-1-Pilots-Handbook),
  [Smithsonian](https://collections.si.edu/search/detail/edanmdm%3Anasm_A19610117000?print=yes),
  [FM 30-30](https://www.ibiblio.org/hyperwar/USN/ref/ONI/ONI-Misc/ArmyNavyAircraftRecogMan.pdf#page=66),
  [Published TBF-1 figures](https://www.armedconflicts.com/topic/view/1098/Grumman-TBF-1-Avenger),
  [AeroWeb](https://aero-web.org/specs/grumman/tbf-1.htm)

The Japanese climb checks use the published mean as a reference at 1500 m. The loads used for the
Japanese performance figures are uncertain. The Kate's speed check assumes the torpedo is fitted.
Drag and the estimated Japanese climb ratings are fitted to the references. Tail and gear dimensions,
lift limits, inertia, control forces and the Val's ammunition load are estimates.

The Val and Kate wear dark green over grey-green as a field finish for Shōkaku in August–October 1942. The exact colours and pattern on a particular aircraft are uncertain. The Avenger wears the
Navy's blue-grey over light grey with plain star discs, as used after Coral Sea.
[Japanese Navy colours](https://j-aircraft.com/faq/IJNAF_Colors.htm),
[Val relic paint](https://j-aircraft.com/faq/val_faqs.htm),
[Shōkaku Kate paint accounts](https://ww2aircraft.net/forum/threads/ijaaf-and-ijnas.37480/page-9?amp=1),
[Naval History and Heritage Command](https://www.history.navy.mil/our-collections/photography/numerical-list-of-images/nhhc-series/nh-series/80-G-403000/80-G-403259.html)

The Type 99 No. 25 uses the Naval Technical Mission's Model 1 dimensions. The Mk 13 uses the
USAF museum's 33.5-knot run and the early size and mass reported by NavWeaps. Its range is rounded
to 5700 m and its game drop limits are 40 m and 150 knots, well above the early 50 ft and 110 knots.
The Type 91 Mod 2 follows the Australian Naval Institute's 42 knots and 2000 m. US Navy OP 1507
gives 3300 yd. Its 100 m and 180 knot drop limits are game values. Both torpedoes have estimated
arming distances, air drag and blast. Store mass is added only while carried.
[Japanese bomb survey](https://www.fischer-tropsch.org/primary_documents/gvt_reports/USNAVY/USNTMJ%20Reports/USNTMJ-200E-0465-0531%20Report%200-23.pdf#page=20),
[USAF museum](https://www.nationalmuseum.af.mil/Visit/Museum-Exhibits/Fact-Sheets/Display/Article/195866/mk-xiii-aerial-torpedo/),
[NavWeaps](https://www.navweaps.com/Weapons/WTUS_WWII.php),
[Australian Naval Institute](https://navalinstitute.com.au/wp-content/uploads/Book-Prize-Essay_FINAL.pdf#page=13),
[US Navy OP 1507](https://www.ibiblio.org/hyperwar/NHC/NewPDFs/USN/USN%20Manuals%20and%20Reports/USN.Japanese.Underwater.Ordnance.1945-04-25.pdf#page=47)

## Checks of the jets

Pilots' manuals with curves of turning performance are not used here, so the jets are checked only against figures that
are published everywhere: highest speeds and climb. Turning, stalling and rolling are estimates, and so is almost
everything about the F-35 and the Su-57. Climb is worked out from how fast the aircraft gains speed in level flight. The weights behind the
published climbs are unknown and surely lower than the weights flown here, hence the wide tolerance.

One thing is made up on purpose: a European F-16A of 1989 carried heat seekers only. The two radar missiles it has here
came with a later version, and without them it would have no answer to its opponents at a distance.

| Aircraft  | Figure             | Reference | Tolerance | Source                          |
| --------- | ------------------ | --------- | --------- | ------------------------------- |
| F-16A     | speed at sea level | 405.6 m/s | 5 %       | F-16C figures, aerospaceweb.org |
| F-16A     | speed at 12 192 m  | 604 m/s   | 6 %       | F-16C figures, aerospaceweb.org |
| F-16A     | climb at sea level | 254 m/s   | 25 %      | F-16C figures, aerospaceweb.org |
| MiG-29    | speed at 11 000 m  | 679 m/s   | 6 %       | aerospaceweb.org and Wikipedia  |
| MiG-29    | climb at sea level | 330 m/s   | 25 %      | aerospaceweb.org and Wikipedia  |
| Su-27     | speed at sea level | 388.9 m/s | 5 %       | aerospaceweb.org and Wikipedia  |
| Su-27     | speed at 11 000 m  | 694.4 m/s | 6 %       | aerospaceweb.org and Wikipedia  |
| Su-27     | climb at sea level | 300 m/s   | 25 %      | aerospaceweb.org and Wikipedia  |
| F-35A     | speed at 11 000 m  | 472 m/s   | 5 %       | Wikipedia                       |
| F-15C     | speed at sea level | 408 m/s   | 5 %       | aerospaceweb.org                |
| F-15C     | speed at 11 000 m  | 737 m/s   | 6 %       | aerospaceweb.org                |
| F-15C     | climb at sea level | 254 m/s   | 30 %      | aerospaceweb.org                |
| MiG-21bis | speed at sea level | 361.1 m/s | 5 %       | airwar.ru and Wikipedia         |
| MiG-21bis | speed at 13 000 m  | 605 m/s   | 6 %       | airwar.ru and Wikipedia         |
| JAS 39C   | speed at sea level | 408 m/s   | 5 %       | Saab and Wikipedia              |
| JAS 39C   | speed at 15 000 m  | 590 m/s   | 6 %       | Saab and Wikipedia              |
| Su-57     | speed at sea level | 375 m/s   | 6 %       | Wikipedia, not confirmed        |
| Su-57     | speed at 11 000 m  | 590 m/s   | 7 %       | Wikipedia, not confirmed        |

- **MiG-21bis.** Its climb of 225 to 235 m/s was reached with a special afterburner for low heights, which is left out here;
  without it the model climbs at about two thirds of that. Its engine is a turbojet, but its thrust changes like that of the others.
  It carries two old radar missiles beside its four heat seekers.
- **Gripen.** The foreplanes ahead of the wing are its tailplane in the model: they lift when the stick is pulled and do not stand
  in the downwash. The Czech aircraft carry Sidewinders and AMRAAMs.
  [Czech army](https://acr.mo.gov.cz/scripts/detail.php?id=6100),
  [roundel](https://www.crwflags.com/fotw/flags/cz%5Eround.html)
