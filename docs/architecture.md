# Architecture

## Parts

```
shared ──► aircraft ──► sim ──► campaign ──► match ──► net ──► headless (tools, tests)
   └─────► world ───────┘                                └───► web (client) · server
```

| Package    | Knows about                                          | Never touches              |
| ---------- | ---------------------------------------------------- | -------------------------- |
| `shared`   | vectors, quaternions, seeded randomness              | anything else              |
| `aircraft` | numbers of real aircraft and weapons, their sources  | how they are used          |
| `world`    | atmosphere, terrain heights                          | aircraft                   |
| `sim`      | flight, weapons, damage, bots, rules of a battle     | DOM, Node, Three.js, clock |
| `campaign` | what stands on the battlefield, missions, the career | DOM, Node, Three.js, clock |
| `match`    | battles for several players: places, lives, score    | DOM, Node, Three.js, clock |
| `net`      | messages, snapshots, prediction of a battle          | DOM, Node, Three.js, clock |
| `headless` | flight tests, bot duels, terrain baking              | the browser                |
| `server`   | connections, rooms, the clock of the battles         | rules of the battle        |
| `web`      | drawing, input, sound, menus                         | rules of the battle        |

## Axes and units

World: x east, y up, z south. Body: x right, y up, z back, so the nose is −z, as for a Three.js
camera. SI units and radians everywhere except in data files.

## One step of the simulation

The simulation runs at 120 steps per second.

1. Every aircraft gets a `PilotCommand` from a player or a bot.
2. The instructor (`flight/instructor.ts`) turns the command into deflections of the controls.
3. The flight model (`flight/dynamics.ts`) turns deflections into forces, moments and motion.

   Close to the ground `flight/gear.ts` adds what wheels and hull feel.

4. Guns fire, damage goes on (leaks, fire, overstress), lost aircraft are credited.
5. All bullets move and are tested against every aircraft near them, both moving during the step.

Bots think twenty times a second and look around four times a second. What they know is a list of
contacts with the last seen position and motion (`battle/bot/`): nobody shoots at what he has not
seen, and whoever closes in on a target hardly notices anybody else.

Commands arrive less often than steps, so the instructor measures how fast an aim moves from one
change to the next. Without that the nose trails behind every turning target.

Between equal pilots at the same height the aircraft that turns tighter wins. Height, numbers and
experience make up for it; the difficulty of a battle is set with those, not with secret bonuses.

`FlightState` is plain data: it can be copied, sent over a network and stepped again, which is what
prediction in online play needs.

## Damage

A bullet is tested against thin sheets (wings, tail) and capsules (hull, engine, tanks, radiators,
pilot) in the axes of the aircraft (`battle/hits.ts`). Behind the skin it goes on for a random depth
and may find something that matters. `battle/damage.ts` turns collected damage into what the flight
model feels.

## Missiles, radar and decoys

Only aircraft with `missiles` and `sensors` in their data have any of this; for all others `Plane.sensors` is null and nothing
changes.

- `battle/sensors.ts` says what an instrument sees: the radar by range, echo of the target, land behind it and motion across the
  beam; a heat seeker by aspect, throttle, afterburner, clouds and sun. `Sensors` holds the chosen missile, the lock and the warnings of the
  receiver as plain data, so it travels to the player of an online battle like the rest.
- `battle/missiles.ts` flies a missile: motor, drag, limited load, steering towards the meeting point. `heat` follows by itself, `semi` needs the
  radar of the aircraft that launched it, `active` only until it is close. Each flare or bundle of chaff has one chance to
  fool it. All numbers are game values: they show how things work, not what a real missile can do.
- `battle/arsenal.ts` keeps what is in the air for the `World`. Online only the server launches and decides; a `Mirror` steers the
  missiles on between two snapshots.
- `battle/bot/jet.ts` lets bots choose and launch missiles, turn across the path of one that comes, and throw decoys. They know of a radar
  missile from their receiver, of a heat seeker only when they see its smoke: near enough, not behind a cloud or the
  own tail, and for the first time only while the motor burns.
- In the client `hud/jet.ts` draws lock, warnings, radar picture and head-up display, `audio/cues.ts` the growl of the seeker and
  the beeps of the receiver, `effects/jets.ts` smoke, flares and vapour.

## Airfields

A map lists its strips (`MapSpec.fields`). When the map is read, `layFields` lays each one into the
land as the plane that fits best and blends the ground around it, so the simulation and the picture
meet the same surface. `battle/landing.ts` judges every contact with the ground: rolling, a forced
landing, or a crash; at home it mends and reloads an aircraft that stands still.
`battle/bot/airfield.ts` flies take-offs, circuits and landings with the same commands a player has.

## Carriers

A ship whose kind has a `deck` (`FlightDeck` in `targets.ts`) carries a strip. When a battle has one, `World` wraps its land in a `Sea`
(`battle/decks.ts`), which adds the decks to `fields`; each step moves them to where the ships are. So
take-offs, the crew that reloads and the way home need nothing new. `Field.deck` holds what a strip on land does not have: the way of the
ship, the wires and the island. A deck that has gone down stays in the list, without length and out of reach, so that the numbers of the
others remain. Without a carrier the land is used as it is, and such battles end as before.

- `flight/gear.ts` works out every contact relative to what is below. The hook comes down with the wheels; the first wire it
  crosses holds the aircraft back until it stands. Whoever meets the end or the side of the ship deeper than the edge of a deck is gone.
- `battle/bot/deck.ts` flies the circuit of bots: past the ship, round behind it, and down a line that is measured on the deck. Too high, too
  far aside or with somebody still among the wires, they go round again. An aircraft that has landed is taken below after some seconds.
- `battle/paddles.ts` judges an approach as the landing officer does; the display draws his signals.
- `battle/torpedo.ts`: a torpedo falls like a bomb. If it was dropped low and slow enough it runs straight on through the water until it meets a hull. `meetingPoint` is
  what the sight of the player and `battle/bot/torpedo.ts` aim at.
- In an online battle the copy of a player works out the decks from its own things. While it repeats commands the server has not seen
  yet, it puts them back to where they were at that step.

## Eras

`packages/aircraft/src/eras.ts` says for every year how large its fights are against those of 1940: speeds,
distances, how far one sees, the heights to choose from. Bots, starting places, circuits and missions multiply
their numbers with it, and 1940 and 1944 have 1 everywhere. The flight model never looks at it.

A side may have several fighters in a year: `fightersOf` lists them, and `fighterOf(side, year, n)` mixes them
in a team. Pilots without a parachute (`parachute: false`) cannot jump; when the engine dies they glide.

## Things on the ground, bombs and flak

What stands, sails, rolls or hangs in the air is a `Thing` (`battle/things.ts`): a kind from
`TARGETS`, a place, perhaps a track, and the damage it has taken. Kinds are data: boxes for hits, the
share of bullets, shells and blast that counts, and the guns of its crew. `packages/campaign` places
them on the map: convoy, radar station, balloons with their cables, airfields and batteries.

- `battle/bombs.ts` drops bombs and predicts their impact; the bomb sight of the player and the bots
  use the same function. A bomb dropped low waits three seconds after the impact.
- `battle/flak.ts` lets crews pick targets they can see. Heavy guns set a time fuse for the place
  where the target will be, light ones fire tracers and correct what they see.
- An explosion hurts everything around it, and what goes up with it can set off more.
- `battle/bot/attack.ts` dives with bombs, steeply where the type has air brakes, strafes, chases flying bombs, and aims the sticks of level
  bombers.
- `battle/nuke.ts` knows the laws of nuclear explosions, `battle/bursts.ts` lets their waves run and strikes whoever they reach, and
  `battle/warning.ts` tells a crew in advance whether it gets away. `Plane.special` is the nuclear bomb in place of the usual load, `loadOf`
  what an aircraft carries in either case. The reasons stand in `docs/adr/0007-nuclear-explosions.md`. In the client
  `scene/effects/mushroom.ts` says how an explosion looks after some seconds and `blasts.ts` draws it; the land reads burnt earth, wave and
  flash from the same uniforms.
- `battle/bot/lead.ts` hands the lead of a formation on when its leader is lost.

Numbers of things start at 1001, so that a bullet's owner is always clear. In the client each kind is
one instanced mesh (`scene/objects/`).

## Missions

A mission is data (`packages/campaign/src/missions/`): groups of aircraft with routes and orders,
things to attack or to protect, goals, and triggers that let others enter or somebody speak on the
radio. Goals and triggers are made of tests such as "so many of this group are destroyed" or "somebody
of that group is near this place" (`mission/types.ts`).

`MissionRun` (`mission/run.ts`) puts everybody in place and looks at the battle ten times a second. It
only reads the world and uses the same few calls as anybody else (`enter`, `place`, `order`, `halt`),
so a mission repeats exactly like a battle. After a take-off the enemy waits until the player is near
the meeting point, and where the height matters (`own.high`) until he has most of it. `mission/result.ts` adds up the points.

A mission takes place on the usual map of its year, or on the one it names (`land`). Whoever has no strip there leaves out
`own.field`: he begins in the air, and after the mission is won he is home once he has left the map on the side
where home is (`mission/exit.ts`). Others who came from beyond the map are `afar`, so that they do not land on a strip that is
not theirs. `bare` leaves out what usually stands on a battlefield, and `manned` says which guns on land have a crew.

The sentences of a mission stand in its file in English, marked with `msg()`; a test makes sure that
each has a Czech entry in one of the dictionaries `apps/web/src/i18n-cs-*.ts`.

`pnpm mission <number|all> [easy|medium|hard] [flights] [first seed] [skill|idle]` flies missions
with a bot in the seat of the player. At medium difficulty a bot of skill 0.75 should win at least
half of its flights, and a player who does nothing none. Where a good wing would do all the work, a goal asks
for something the player did himself (`victories`, `hits`), or the wing is sent `against` one group only.

The missions of spring 1918 (`spring18-raf.ts`, `spring18-german.ts`) come after the ten of the career in the
list, so the numbers of the older ones stay. Nobody had a radio then: their lines are flares, bursts of
anti-aircraft fire and what the wingman points at. Those of the marines (`cactus-august.ts`,
`cactus-october.ts`) stand at the end, after the jets.

Those of 1989 and of our days (`autumn89.ts`) belong to no career; `SERIES` lists them. That war never came, and their texts say
so. `FlightPlan.unarmed` leaves the missiles at home. Wingmen would win some of them alone, as well as some of 1918, so
these ask for a victory of the player as well. When a mission is flown together, `victories` and `hits` count for the whole crew.

Those of the Japanese side (`rabaul.ts`) come last. Hardly anybody relied on the radio of a Zero, so what is heard there
are signs of the others, as in 1918. A victory of the player's own is asked for in the same way in all these missions
(`missions/own-victory.ts`): if the others have shot down everybody before him, somebody else comes for him alone.

## Career

A career leads through a campaign (`career/campaigns.ts`): its missions, ranks, awards, names of pilots and the
texts between the missions are data. There are five, one over the Strait, one on each side of the Somme and one on each
side of Guadalcanal, and the player may have a career in each. A new campaign is one more entry there.

`packages/campaign/src/career/` holds the rules, without a browser. A `Career` is the squadron, the
wing the player prefers and the log book; rank, awards and totals are worked out from the log book,
so they cannot contradict it. `enterFlight` turns a `MissionResult` into the next career and the news
about it. It accepts only the next mission, and only when it was won, so a lost flight costs nothing.

Pilots of the wing enter a mission with their names and skills. `fateOf` decides what became of those
who were lost: who jumped or came down in one piece is back when the nearest airfield is his own, and
a prisoner when it is not. Over the Somme the trenches decide it (`holder` of the theatre). Where only one side has
airfields, the theatre says where each side picks up its pilots (`havens`); whoever comes down elsewhere is missing.

`saved.ts` reads a saved career item by item and makes anew what is damaged. A change that old
records cannot follow needs a new version number there. The client keeps the record in the storage of
the browser (`game/career-book.ts`).

## Battles for several players

`packages/match` puts rules around a `World`. A `Match` has a fixed number of places (`Seat`); each is
taken by a player or by a bot and flies one aircraft after the other. `World.handOver` changes the
pilot in flight, so a player who joins gets the aircraft of a bot as it is, and a bot flies on when he
leaves. What differs between the kinds of battles stands in `modes/`: teams, places to start from, who
may start again, and what decides.

- `side` says whose aircraft it is (livery, airfields), `team` whom its pilot fights for. Bots, guns
  and credits look only at `team`, so in a battle of everybody for himself each place has its own.
- In a battle of teams every loss takes an aircraft from the stock. When none is left on the ground, a
  player gets one that a bot flies.
- An aircraft far from every enemy may be flown home: that costs a pause, but no aircraft.
- The arena lies half way between the nearest airfields of both sides, or around a target. When a side
  has no airfield on the map, it lies where the theatre puts it.

Two kinds have goals, and everything a display needs to know about them is a `Story`
(`packages/campaign/src/mission/story.ts`): goals, radio, the way. In the page `MissionRun` makes it, from
a server it comes with the table, so the display draws both in the same way.

- **A mission together** (`modes/together.ts`): players sit where bots would fly beside a single player.
  The `Match` runs a `MissionRun` with `crew`: whatever players fly belongs to the group `player`, the
  rest of the flight to `wing`, and both change with the pilot. Nobody comes back, but whoever is shot
  down takes over the next aircraft a bot flies. It is lost when nobody of the flight is left. It does
  not count for a career.
- **Attack and defence** (`modes/assault.ts`): the battles in `scenarios.ts` say who attacks, what, how
  many targets have to go, in how many minutes, and how many aircraft each side may use up. Half of the
  attacking bots carry bombs, drop them, fly home and come back with new ones; the others escort them.
  The defending bots are told where the bombs are, as the display tells a player.
- **Battle of the carriers** (`modes/carriers.ts`): each side has a carrier under way and has to sink the other one.
  Of four bots one guards the ship, one flies ahead of the strike, and two bring bombs and torpedoes; they land and come back with
  another aircraft. The middle of the battle moves with the ships. `EXPERIENCE` and what the ships take make it even;
  measured with `pnpm match mode=carriers`.

`nuclear.ts` holds the rules for nuclear bombs in teams and when everybody fights for himself: which bombs the founder and the map allow,
how many a team has, and where somebody can start while a wave is under way.

`pnpm match [mode=team|free] [year=1944] [planes=4] [battles=8] …` lets bots fight such battles, also
`mode=assault scenario=ramp` and `mode=mission mission=convoy`. Between equal bots the tighter turning
types win, so in a battle of teams the bots of the Luftwaffe are more experienced (`EXPERIENCE` in
`modes/team.ts`). A scenario is balanced by the number of targets, by time and stock.

## Online

The decision and its reasons stand in `docs/adr/0004-online.md`.

- `packages/net/src/host.ts`: `BattleHost` runs a `Match`, takes commands and writes a snapshot for each
  client. It has no clock and no sockets, so tests run it in a time of their own.
- `mirror.ts`: `Mirror` is the copy of a client. `receive` takes a snapshot, `step` flies on, `pace` says
  how fast its clock should run, `look` works out what is drawn.
- `snapshot.ts`, `events.ts`, `command.ts`: the binary form of everything. The state of flight is written
  field by field from a sample (`plain.ts`), so a new field travels along by itself. A new kind of
  `BattleEvent` needs a line in `events.ts`; the compiler asks for it.
- `messages.ts`: everything about rooms, as JSON. Whatever comes from outside is read item by item.
  Raise `VERSION` when client and server would no longer understand each other.
- `apps/server`: `server.ts` has sockets, limits and the clock, `rooms.ts` and `room.ts` the players,
  `names.ts` the filter for their names, `address.ts` where they come from, and `files.ts` hands out the
  built client. `GET /health` tells how many rooms and players there are, `GET /rooms` is the public list.
- A `Person` outlives his connection (`Wire`): when it breaks, `Rooms` keeps the place in the room, and
  whoever says `hello` with the right key gets it back. Time in `Rooms` is counted in steps, so tests
  need not wait.
- In the client, `net/line.ts` is the connection and `net/remote-session.ts` a `Session` around a `Mirror`,
  so picture, sound and display do not know where a battle runs. `Session.online` holds what only such
  a battle has. `game/sorties.ts` follows the player from one flight to the next: a last look, the
  choice, and the aircraft of a friend to watch meanwhile. With a menu open the aircraft flies straight
  on; after some seconds the client falls silent, and the server lets a bot fly.
- When a connection breaks or falls silent, `Line` looks for the way back by itself, also after the page was
  loaded again. The copy of the battle stands still after two seconds without news.

`pnpm server` starts it on port 5188; `pnpm dev` passes connections on to it. `docs/server.md` lists its
settings and shows how to run it in Docker and behind HTTPS.

`pnpm net [seconds]` lets eight players fight on lines of different quality and prints how far they see
others from where they are, how well they hit, and what the line has to carry.

## Effects in the client

`BattleEvent`s and the state of damaged aircraft become particles. Each puff is written once at its
birth; the vertex shader works out its path and size, so thousands cost one draw call.

## A frame

1. Sky picture and haze volume for the position of the camera (`scene/air`).
2. Land and sea in one draw call: a quadtree of equal grids lifted by the height texture
   (`scene/land`). Fields, woods, towns and cliffs are worked out in the shader from land cover.
3. Clouds, marched at reduced resolution up to the depth of the land (`scene/clouds`).
4. Aircraft, smoke and tracers, with haze, cloud shadow and cloud cover applied to each.
5. Glare, exposure and film curve (`scene/frame.ts`).

`scene/graphics.ts` says what each level of quality costs. None of them changes who can see whom. `game/resolution.ts`
draws fewer pixels while frames come too slowly, and gives it up when that does not help: a phone that saves its
battery draws thirty pictures a second whatever is in them. A phone or tablet (`game/device.ts`) begins with the level
`phone`.

`?bench` flies three scenes at every level (`game/bench.ts`). On a phone it stops at the level that is too slow, and it
notes its results on the way: a browser that runs out of memory loads the page again without a word, and then the
page shows how far it came.

`tools/shoot.mjs` takes pictures of any situation in a headless browser.

## Input

`input/pilot.ts` puts mouse, keys, controller and fingers together into one `PilotCommand`; nothing behind it knows
what the player holds. The mouse and a dragging finger move the frame of the aim (`game/aim-frame.ts`), and
the instructor brings the nose there.

- `input/touch.ts` follows the fingers without knowing the page, so tests need no browser. A slow finger moves the aim
  about as far as the picture, a quick one more than three times as far. Taps are kept until they are read: a short one
  may fall between two pictures.
- `hud/touch-panel.ts` draws the buttons as elements of the page above the picture and hands every finger to `Touch`.
  Each button has a place of its own, so none moves when another one comes or goes.
- `game/touch-view.ts` decides by the data of the aircraft which buttons make sense at the moment.
- `game/device.ts`: the last press says whether fingers or a mouse fly. Fingers count like a mouse that is held: the
  flight does not stop for want of one. A phone that stands upright is asked to lie down, and the flight waits.
- `hud/room.ts` says where the display may write: beside the camera and under the thumbs it may not. On a computer that
  is the whole picture.

`game/assist.ts` joins the two kinds of help a player can get. Neither the flight nor the bullets know about them, so they
need no rule on the server.

- `game/aim-help.ts` lets the aim of a finger go along with the point to shoot at while it is close to it, pulls it gently
  there, and slows the finger down. How much comes from `game/virtual-player.ts`: a simple pilot whose hand is late and never
  quite right, once with a mouse and once with a thumb. With the level `light` both win as often; online nobody gets more.
- `Copilot` (`packages/sim/src/battle/bot/copilot.ts`) lands and takes off the way the bots do. He works on a copy of the
  aircraft and only writes commands, in the page as well as ahead of a server. Whoever moves the controls has them back.

## The game as an app

The decision and its reasons stand in `docs/adr/0006-phones-and-offline.md`.

- `apps/web/plugins/app.ts` runs at the end of a build. It draws the icons (`icon.ts`), writes the manifest, and puts the
  list of built files and a version in front of the worker.
- `src/worker.ts` keeps the files of one version in a cache of its own. The game comes at once with the map behind the
  menu, the other maps when they are fetched for the first time. It has a `tsconfig` of its own, since a worker knows
  other names than a page, and it must not import anything.
- `game/installation.ts` starts the worker, looks for new versions and changes to one when the player wants it, which only
  the start page and the refusal of an outdated page offer.
- `game/kept-maps.ts` knows which maps are on the device, `packages/campaign/src/career/file.ts` reads and writes careers in
  a file.

There is no worker in `pnpm dev`. To try it, run `pnpm build && pnpm server` and open `http://localhost:5188`: browsers
trust the own computer without HTTPS.

## Aircraft

`scene/aircraft/shapes.ts` holds outlines read from three-view drawings, `plans.ts` turns them into
plan forms; fuselages are lofted through them and wings follow the plan form of the simulation.
`details/` adds what makes a type recognisable; `radial.ts` builds the cowling and the cylinders of
air-cooled engines. `paint/` draws the livery in metres as seen from above, below and both sides; the
shader projects these drawings onto the model. A new aircraft needs its data with a year, an outline, its
details, a livery and the fittings of its cockpit; quick battles then pair the fighters of one year.

Aircraft of 1918 have an open cockpit (`openCockpit`), several wings (`wings`), wheels that never fold and
sheets of their own for every wing, since drawings from above cannot tell one wing from the other. Struts and
wires (`details/rigging.ts`) start from the spars, so they follow when the data of a wing change.

## Maps

A battlefield is data: `packages/world/src/maps/` says where it lies, which airfields and places it has,
its climate, and the season and hours of its battles. `packages/headless/src/terrain/bake.ts` samples open
elevation and land cover data once and writes a file of about a megabyte; the game never asks a map
service. The simulation and the picture read the same heights. On Guadalcanal the bake also takes away
what was built after 1942, and plants palms and bares ridges where descriptions have them; that part
is a guess and says so.

- `packages/campaign/src/theatres/` puts guns, ships and stores on each map and says where its battles
  take place. `mapOf(year)` pairs a year with its map.
- The climate decides about clouds (`WEATHERS`), the colours of land and sea (`scene/land/ground-glsl.ts`,
  `tropic-glsl.ts`) and what grows (`plants.ts`). What grows densely is thinned out with the distance.
- A map with a `front` has trenches: the bake tears up the ground along that line and on the `wasteland` of
  earlier battles (`terrain/front.ts`, land cover `waste`). The client turns the line into a small texture with
  the distance to it (`scene/land/front-texture.ts`); the shader draws trenches, wire and craters from it
  (`front-glsl.ts`). Other maps pay nothing for it.
- The climate `arctic` has snow, ice and black beaches (`arctic-glsl.ts`), and nothing grows there. Its land cover `crops` means glaciers.
- A map with `paddies` has rice fields between low banks, muddy water and lakes above the sea (`PADDIES` in `ground-glsl.ts`); the
  bake leaves only the cores of its towns.
- A side without an airfield on a map has a `homewardDeg` instead: it flies in from there, and whoever
  goes home leaves over the edge of the map without a loss.
- A map that is `modern` has a ground shader of its own (`modern-glsl.ts`, `concrete-glsl.ts`). The border, motorways and power lines of
  the Harz are lines in `lines.ts`, drawn through one small texture of distances; only the picture knows of them.
- The client loads a map when it is needed for the first time (`game/battlefield.ts`). Snapshots of an
  online battle wait for it. A server reads all maps when it starts.

## Decisions

Architecture decisions are recorded in `docs/adr/`.
