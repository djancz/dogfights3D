# 6. Fingers are one more device, and the page keeps itself

Status: accepted, 2026-12-27

## Context

The game needed a mouse, a keyboard or a controller, and a server for every start. On a phone there are only thumbs, a
small display with a camera in it, and a connection that comes and goes. Safari on an iPhone shows nothing but videos on
the whole display unless the page was put on the home screen, it cannot be told to turn, and it may delete what a page
has saved when nobody has used it for a while.

## Decision

- Fingers write the same `PilotCommand` as every other device. A dragging finger moves the aim like a mouse; a stick
  under the thumb is a choice. No server, no snapshot and no rule of a battle knows how a player steers.
- Help for fingers may change where the aim is, never what the aircraft or its bullets do. The first version only slowed
  the aim down near the point to shoot at. That was not enough: a target flies away under the finger, and a thumb has
  to be lifted again and again to follow it. Now the aim goes along with a target close to it. Online the help is
  limited to what makes a thumb the equal of a mouse, as measured with `apps/web/src/game/virtual-player.ts`.
- Whoever finds a landing too hard can leave it to the bots' way of doing it (`Copilot`). It runs in the client and only
  writes commands, so the server needs to know nothing about it either.
- Buttons are elements of the page, not drawings on the canvas: the browser tells which finger rests on which of them,
  and a screen reader finds them. Which ones there are is decided by the data of the aircraft.
- A worker of our own, without a library, keeps the files of one version. Names of built files change with their
  content, so there are only two cases: files of the game come at once and all together, maps when they are used first
  or when the player asks for them.
- A new version is fetched beside the old one. It takes over only from the start page and only when the player says so.
  A page that is older than the server offers the change as well.
- The build writes the list of files, the manifest and the icon, which is the outline of the Spitfire from the game.
- Careers can be saved to a file and read again, as carefully as those in the browser.

## Consequences

- Browsers allow the worker only over HTTPS and on the own computer. In a local network over HTTP the game runs from
  the home screen on the whole display, but needs its server for every start.
- The page shows the version it has kept, not the newest one, until the player changes it.
- The home screen of an iPhone and Safari keep careers apart; the file is the way from one to the other.
- Browser tests switch the worker off, except those that are about it: it would answer in place of a test.
- Thumbs hit less well than a hand with a mouse. Online both fight by the same rules.
