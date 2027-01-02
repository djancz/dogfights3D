# Attributions

Accepted: things made in code, CC0 or public domain, and open data that may be adapted and passed on
with a notice. Every item is listed here before it is committed.

| Item                                                | Source                                                             | Licence                                   | Used for                             | Added      |
| --------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------- | ------------------------------------ | ---------- |
| Heights in `packages/world/maps/dover.bin`          | Copernicus DEM GLO-30, https://copernicus-dem-30m.s3.amazonaws.com | Copernicus WorldDEM-30 licence, see below | Relief of Kent and the French coast  | 2026-12-24 |
| Land cover in `packages/world/maps/dover.bin`       | ESA WorldCover 2021 v200, https://esa-worldcover.org               | CC BY 4.0, see below                      | Where fields, woods and towns stand  | 2026-12-24 |
| Heights in `packages/world/maps/guadalcanal.bin`    | Copernicus DEM GLO-30, https://copernicus-dem-30m.s3.amazonaws.com | Copernicus WorldDEM-30 licence, see below | Relief of Guadalcanal and Florida    | 2026-12-25 |
| Land cover in `packages/world/maps/guadalcanal.bin` | ESA WorldCover 2021 v200, https://esa-worldcover.org               | CC BY 4.0, see below                      | Where forest, grass and palms stand  | 2026-12-25 |
| Heights in `packages/world/maps/somme.bin`          | Copernicus DEM GLO-30, https://copernicus-dem-30m.s3.amazonaws.com | Copernicus WorldDEM-30 licence, see below | Relief of Picardy                    | 2026-12-25 |
| Land cover in `packages/world/maps/somme.bin`       | ESA WorldCover 2021 v200, https://esa-worldcover.org               | CC BY 4.0, see below                      | Where fields, woods and towns stand  | 2026-12-25 |
| Heights in `packages/world/maps/harz.bin`           | Copernicus DEM GLO-30, https://copernicus-dem-30m.s3.amazonaws.com | Copernicus WorldDEM-30 licence, see below | Relief of the Harz and its forelands | 2026-12-25 |
| Land cover in `packages/world/maps/harz.bin`        | ESA WorldCover 2021 v200, https://esa-worldcover.org               | CC BY 4.0, see below                      | Where fields, woods and towns stand  | 2026-12-25 |
| Heights in `packages/world/maps/stewart.bin`        | Copernicus DEM GLO-30, https://copernicus-dem-30m.s3.amazonaws.com | Copernicus WorldDEM-30 licence, see below | The atoll of the Stewart Islands     | 2026-12-26 |
| Land cover in `packages/world/maps/stewart.bin`     | ESA WorldCover 2021 v200, https://esa-worldcover.org               | CC BY 4.0, see below                      | Where its palms and beaches are      | 2026-12-26 |
| Heights in `packages/world/maps/yalu.bin`           | Copernicus DEM GLO-30, https://copernicus-dem-30m.s3.amazonaws.com | Copernicus WorldDEM-30 licence, see below | Relief of the mouth of the Yalu      | 2026-12-28 |
| Heights in `packages/world/maps/novaya.bin`         | Copernicus DEM GLO-30, https://copernicus-dem-30m.s3.amazonaws.com | Copernicus WorldDEM-30 licence, see below | Relief of Novaya Zemlya              | 2026-12-28 |
| Land cover in `packages/world/maps/novaya.bin`      | ESA WorldCover 2021 v200, https://esa-worldcover.org               | CC BY 4.0, see below                      | Where tundra, rock and ice are       | 2026-12-28 |
| Land cover in `packages/world/maps/yalu.bin`        | ESA WorldCover 2021 v200, https://esa-worldcover.org               | CC BY 4.0, see below                      | Where rice, woods and towns stand    | 2026-12-28 |

The MIT licence of this repository does not cover the map files. Whoever passes them on is bound by
the terms below.

## Copernicus DEM

Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH
2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The
organisations in charge of the Copernicus programme by law or by delegation do not incur any
liability for any use of the Copernicus WorldDEM-30.

The heights were resampled to 42 m (84 m around the Harz and at the Yalu, 168 m on Novaya Zemlya), smoothed and rounded to quarters of a metre.

## ESA WorldCover

© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA
WorldCover consortium.

The classes were resampled to 42 m (84 m around the Harz and at the Yalu, 168 m on Novaya Zemlya), joined into seven, and the towns reduced towards their size
in 1940; around the Harz they kept the size of today. On the
Somme the ground along the front and on the battlefield of 1916 was turned into torn earth.
On Guadalcanal the towns, fields and ponds of today were taken away; plantations by the sea and grass on
the ridges were added from the relief.

At the Yalu only the cores of the towns were kept, and the land around them turned into fields.

## Historical figures

The direction of Henderson Field is that of the runway on the same place today, looked up in OpenStreetMap;
its position and the length of both strips on Guadalcanal follow the articles on Henderson Field and the
Cactus Air Force in Wikipedia.

Figures of aircraft performance are facts taken from period documents: A&AEE trials of Spitfire I
N.3171 and K.9787, RAE Reports and Memoranda No. 2361, NACA wartime report L-334, and the
Messerschmitt data sheet of the Bf 109 E. For 1944: A&AEE trials of Mustang III FX.953, Messerschmitt
flight tests of the Bf 109 G-6 W.Nr. 16476 and the comparison of the G variants, and RAF Middle East
trials of the Bf 109 G, read from the transcriptions at wwiiaircraftperformance.org and kurfurst.org.
Turn times from Soviet trials of the Bf 109 G are quoted from secondary sources. For 1942: the trials of
a captured A6M2 in Informational Intelligence Summary No. 85 (December 1942, on Wikisource), and the
Bureau of Aeronautics sheet of the F4F-4 of July 1943 as quoted at scharch.org; the remaining figures of
both types and their engines are from Wikipedia and other secondary sources. The SBD-3 follows the figures
published by the National Naval Aviation Museum, its dive with open brakes those of the US Naval Institute
and the Pearl Harbor Aviation Museum; the G4M1 follows Wikipedia and airpages.ru (engine, propeller and
magazines). Sizes and guns of the Japanese ships are from the Wikipedia articles on the Kagero class, the
battleship Hiei and the transports Kinugawa Maru and Hirokawa Maru.

For the carriers: length, width and flight decks of the Yorktown and Shokaku classes and the sizes and guns of the Atlanta,
Sims and Benson classes are published figures; heights, wires, islands and what stands on them are estimates. The numbers of the Val, the Kate, the Avenger, their bombs and torpedoes have their sources in
`docs/physics.md`. The battle takes its place and its ships from the articles on the battles of the Eastern Solomons and of the Santa Cruz
Islands in Wikipedia; its course is invented.

For the nuclear weapons: S. Glasstone and P. J. Dolan, _The Effects of Nuclear Weapons_ (US Department of Defense and Energy Research
and Development Administration, 1977, public domain), and the fit of the blast wave by G. F. Kinney and K. J. Graham. Weights, sizes and
powers of the bombs, the flight of 30 October 1961 and the loss of the RB-47H on 1 July 1960 follow published figures and Wikipedia.

For 1918: Martlesham Heath trials of the Camel F.1/3, of S.E.5a B4862 and of the R.E.8 (M.108B), and German type
tests of the Albatros D.Va and D.F.W. C.V, quoted from J. M. Bruce, J. Herris and others; the flight of a
Fokker Dr.I on 9 April 1918 from _Technische Berichte_ III/5 in the translation NACA TN 147; a period weight
sheet of the Camel. Airfields of April 1918 follow the atlas at anciens-aerodromes.com, the front follows unit
histories, C. E. W. Bean and the reports of the British Fourth Army. Between the known places it is a guess.

For the jets: figures of the F-16C, MiG-29, Su-27 and F-35A as published at aerospaceweb.org and in Wikipedia, thrust of the
engines as published by their makers, change of thrust after J. D. Mattingly, _Aircraft Engine Design_. Numbers of radars,
seekers and missiles are game values. The airfields around the Harz are real places; that fighters were based at them, and
the length of their runways, is made up. The course of the border is drawn by hand after the articles on it.

For Korea: figures of the F-86F after Wikipedia, those of the MiG-15bis after airwar.ru. Direction and place of the runways of Langtou
and Dadonggou are those of the runways in OpenStreetMap today (© OpenStreetMap contributors); their length is made up. The bridges
and the dam stand at their real places in a simple form. That the MiGs were based at Antung follows J. T. Correll, "MiG Alley", Air Force
Magazine, April 2010.

For the bombers of 1961: figures of the B-52G after the fact sheets of the US Air Force and the Pima Air & Space Museum, those of the Tu-95M
after Wikipedia, FAS and others, which differ from one another. The runway of Rogachevo is the one in OpenStreetMap (© OpenStreetMap
contributors), a little longer. The snow is drawn from the relief: no picture of that day was used.

The notes "What really happened" in the missions follow battleofbritain1940.com (11, 12 and 15 August
and 15 September 1940), naval-history.net (convoy CW8), the Kent heritage records of the Swingate radar
station, the British statement of November 1944 on flying bombs shot down, and accounts of Operation
Undergo. The missions themselves are invented.

Those of Guadalcanal follow the Marine Corps histories "The Guadalcanal Campaign" (J. L. Zimmerman) and "Time of
the Aces" (P. B. Mersky), the US Navy combat narrative of the air attacks of 13 and 14 November 1942, all at
ibiblio.org/hyperwar, and the Wikipedia articles on the Cactus Air Force, the Battle of the Eastern Solomons, the
Battle for Henderson Field, the Naval Battle of Guadalcanal and the battleship Hiei. Where they disagree, on losses
of 21 August or on the day when the transports of October were attacked, the text says only what most of them
share. In the game Zeros fly in place of the reconnaissance aircraft of 13 September, and the bombers of the Ryujo
are only spoken of: there are no such models.

Those of the Japanese side follow the same articles and those on the Tainan and the 6th Air Group, Saburo Sakai, the
Shokaku and the Order of the Golden Kite; pacificeagles.net and warfarehistorynetwork.com for 7 August; the log
of the Shokaku at combinedfleet.com for 24 August; and Zimmerman for the mud of 25 October. The number of Zeros of 7 and of 24 August
and the losses of 25 October differ between them, and the texts name both. The fleets of 24 August were several times farther
apart than in the game. That pilots from Rabaul went aboard the Shokaku is invented.

The careers of 1918 use the ranks and orders of the Royal Air Force and of Prussia at that time. Ranks, orders and medals of the career are those of the Royal Air Force; their ribbons are drawn in
the colours of the real ones. The marines have the ranks and medals of the United States, the Japanese pilots the ranks of their navy. What they are given for is a rule of the game. The names of the pilots
are invented; they were compared with the list of airmen of the Battle of Britain and that of the Japanese aces.
