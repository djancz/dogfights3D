# Dogfights 3D

[English](README.md) · **Čeština**

Letecké souboje v prohlížeči se skutečným letovým modelem. Spitfire Mk Ia a Bf 109 E létají podle
vztlaku, odporu a výkonu motoru počítaných pro každou část křídla a dosahují rychlostí, stoupavosti
a poloměrů zatáček naměřených v letech 1938–1940.

Hra navazuje na dvourozměrné [Dogfights](https://github.com/djancz/dogfights).

> **Stav:** ve vývoji, viz [docs/roadmap.md](docs/roadmap.md) (anglicky).

## Spuštění

Potřebuje Node.js 24 nebo novější a [pnpm](https://pnpm.io) (`corepack enable`).

```bash
pnpm install
pnpm dev            # http://localhost:5180
```

## Vývoj

```bash
pnpm verify         # typy, lint, formát, testy
pnpm flight         # letové zkoušky proti historickým údajům
```

| Složka              | Obsah                                                    |
| ------------------- | -------------------------------------------------------- |
| `packages/shared`   | vektory, náhoda se seedem, šum                           |
| `packages/aircraft` | letadla jako data i se zdroji                            |
| `packages/world`    | atmosféra, terén                                         |
| `packages/sim`      | deterministická simulace: let, zbraně, poškození, piloti |
| `packages/headless` | nástroje pro příkazovou řádku: letové zkoušky, souboje   |
| `apps/web`          | herní klient: Three.js, ovládání, zvuk, menu             |

Víc v [docs/architecture.md](docs/architecture.md) a [docs/physics.md](docs/physics.md) (anglicky).

## Licence

[MIT](LICENSE). Data třetích stran uvádí [docs/ATTRIBUTIONS.md](docs/ATTRIBUTIONS.md).
Názvy letadel jsou historické odkazy, projekt s jejich výrobci nesouvisí.
