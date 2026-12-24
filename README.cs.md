# Dogfights 3D

[English](README.md) · **Čeština**

Letecké souboje nad Doverským průlivem v létě 1940 a 1944, v prohlížeči a se skutečným letovým
modelem.

![Spitfiry potkávají formaci He 111 nad večerními mraky](docs/images/bombers.jpg)

|                                                                        |                                                                     |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![Spitfire nad Doverem](docs/images/dover.jpg)                         | ![Kokpit s fungujícími přístroji](docs/images/cockpit.jpg)          |
| ![Bf 109 E se žlutým čumákem z konce léta 1940](docs/images/bf109.jpg) | ![Bombardér He 111](docs/images/he111.jpg)                          |
| ![Mustang III nad konvojem u Doveru](docs/images/mustang.jpg)          | ![Honba za létající pumou s pilotem letky](docs/images/mission.jpg) |

- **Let** se počítá pro každý pás křídla, ocasní plochy, vrtuli i motor. Spitfire Mk Ia a Bf 109 E
  z roku 1940 i Mustang III a Bf 109 G-6 z roku 1944 dosahují rychlostí a stoupavosti naměřených při
  zkouškách a liší se tak, jak je popisovali piloti: raný Merlin při potlačení vynechá, Messerschmitt
  ne; Mustang je rychlejší a křidélka mu slouží i ve střemhlavém letu, Gustav mu ustoupá.
- **Letíš myší** a kormidly hýbe instruktor, nebo gamepadem. Instruktora jde i vypnout a držet páku sám.
- **Vzlétni a přistaň** na travnatých letištích: odpružená kola, brzdy a ocas, který se chce stočit
  dopředu. Doma mechanici letadlo opraví, natankují a nabijí.
- **Zbraně** se skutečnou balistikou a poškození po částech: únik chladicí kapaliny, požár, ulomená
  křídla.
- **Lodě, stožáry radaru, balony, letiště a děla** stojí na obou stranách průlivu. Pumy shodíš
  podle zaměřovače, který ukazuje místo dopadu; pozor na flak a na lana balonů.
- **Deset misí** sleduje obě léta nad průlivem, od osamělého průzkumníka v červenci 1940 po poslední
  letiště v srpnu 1944: konvoje, balony, radar, poplach, létající pumy i rampu, ze které startují.
  Každá má briefing s mapou, úkoly, rádio a tři obtížnosti; začít můžeš ve vzduchu i na letišti.
- **Kariéra** tě provede všemi: čtyři hodnosti, vyznamenání, deník letů a letka dvanácti pilotů se
  jmény. Každým letem se učí, a kdo padne, už se nevrátí.
- **Boti** létají na stejných letadlech podle stejných pravidel a vidí jen to, co by viděl pilot. Mraky
  tě schovají před nimi a je před tebou.
- **Krajina je skutečná**: výšky a pokryv Kentu a francouzského pobřeží, konvoj u Doveru a radarové
  věže ve Swingate.
- Všechno, co vidíš a slyšíš, vzniká v kódu. Celá hra má pod dva megabajty.

Hra navazuje na dvourozměrné [Dogfights](https://github.com/djancz/dogfights).

> **Stav:** ve vývoji. Hrát jde kariéra, jednotlivé mise, rychlý souboj a volný let; další na řadě jsou
> online souboje, viz [docs/roadmap.md](docs/roadmap.md) (anglicky).

Mise vycházejí z toho, co se opravdu dělo. Letka, její piloti i nepřátelská esa jsou smyšlení.

## Spuštění

Potřebuje Node.js 24 nebo novější a [pnpm](https://pnpm.io) (`corepack enable`).

```bash
pnpm install
pnpm dev            # http://localhost:5180
```

Běží v současném Chromu, Edgi, Firefoxu a Safari s WebGL 2. Čtyři úrovně kvality obrazu sahají od
integrované grafiky po silné karty; `http://localhost:5180/?bench` je všechny změří.

## Ovládání

| Akce                       | Myš a klávesnice        | Gamepad             |
| -------------------------- | ----------------------- | ------------------- |
| Směr přídě                 | myš                     | levá páčka          |
| Střelba                    | levé tlačítko, mezerník | RT                  |
| Shození pumy               | T                       | A                   |
| Přiblížení                 | pravé tlačítko          | LT                  |
| Plyn                       | W / S, kolečko          | kříž nahoru / dolů  |
| Nouzový výkon              | Shift                   | X                   |
| Náklon, směrovka           | A / D, Q / E            | levá páčka, LB / RB |
| Rozhlížení, sledování cíle | C, X                    | pravá páčka         |
| Kokpit nebo pohled zvenku  | V                       | Y                   |
| Podvozek, brzdy kol        | G, B                    | kříž vlevo, vpravo  |
| Klapky, padák              | F, J                    | B, –                |
| Čas ×4 daleko od nepřítele | N (držet)               | –                   |
| Ukončit splněnou misi      | Enter                   | –                   |
| Pauza, zvuk, přístroje     | Esc, M, H               | Start               |

Šipkami se dá létat i bez myši.

## Vývoj

```bash
pnpm verify         # typy, lint, formát, testy
pnpm test:e2e       # testy v prohlížeči; nejdřív `pnpm build`
pnpm flight         # letové zkoušky proti historickým údajům
pnpm duel 2xspitfire1a@0.5 2xbf109e4@0.5+800    # bot proti botovi, jedna strana o 800 m výš
pnpm mission 3 medium 8                         # bot odletí třetí misi osmkrát
pnpm match mode=team planes=4 battles=4         # boti bojují podle pravidel bitev pro více hráčů
```

| Složka              | Obsah                                                              |
| ------------------- | ------------------------------------------------------------------ |
| `packages/shared`   | vektory, náhoda se seedem, šum                                     |
| `packages/aircraft` | letadla a zbraně jako data i se zdroji                             |
| `packages/world`    | atmosféra, mapy, slunce a mraky                                    |
| `packages/sim`      | deterministická simulace: let, zbraně, poškození, piloti           |
| `packages/campaign` | co stojí na bojišti, mise a kariéra                                |
| `packages/headless` | nástroje pro příkazovou řádku: letové zkoušky, souboje, mise, mapy |
| `apps/web`          | herní klient: Three.js, ovládání, zvuk, menu                       |

Víc v [docs/architecture.md](docs/architecture.md) a [docs/physics.md](docs/physics.md) (anglicky).

## Licence

Kód je pod [licencí MIT](LICENSE). Soubory map mají vlastní podmínky, které jsou se všemi zdroji
v [docs/ATTRIBUTIONS.md](docs/ATTRIBUTIONS.md). Názvy letadel jsou historické odkazy, projekt s jejich
výrobci nesouvisí.
