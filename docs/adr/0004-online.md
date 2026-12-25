# 4. One server decides, every client runs ahead of it

Status: accepted, 2026-12-24

## Context

About eight players should fight each other over the internet. Aircraft are fast: at 150 m/s a delay
of a tenth of a second is fifteen metres, more than a wing. Bullets need up to a second. Whoever aims
at where an enemy was misses.

An aircraft is also heavy. Measured in fights of bots, its position 150 ms ahead is known to about ten
centimetres from its present speed, load and turn, even when the pilot throws the stick to the other
side at that moment.

## Decision

- The server runs the only battle that counts (`BattleHost`): the same `World` as in the page, 120 steps
  a second. Clients send commands, never positions or hits.
- Every client keeps a copy that runs ahead of the server by the time a command needs to get there
  (`Mirror`). It flies its own aircraft with the real flight model and repeats its commands on top of
  every snapshot. The others keep their load and turn. So a player sees everybody where they will be
  when his shots count, and the server needs no way back in time to judge a hit.
- Each command names the step it is meant for. The server tells how early the newest one was, and the
  client lets its clock run a little faster or slower.
- Twenty snapshots a second, binary, the own aircraft in full and the others as far as one can see
  them. Things on the ground are sent when something happens to them. Shots along the nose are drawn by
  each client; hits come from the server.
- WebSocket with the package `ws`. Browsers offer WebTransport as well, Node has no server for it yet.
  `packages/net` knows nothing of the connection, so it can be exchanged.
- The server also hands out the files of the game: one port, one address, one certificate.
- There are no accounts. When a player is let in, the server gives him a random key that only he knows.
  A new connection that shows it takes over his place, also when the server has not yet noticed that the
  old one is dead. The place is kept for a minute, and a bot flies meanwhile.
- The public list is a plain request (`GET /rooms`), so nobody has to connect or to give a name to look
  at it. The server makes up the names of rooms. The only text players can send to others is their name.
- Limits count by address, for IPv6 by the first half of it. Behind a proxy only the last address in
  `X-Forwarded-For` counts, and only if the owner says that there is a proxy.
- Names and addresses stay in memory. Nothing is stored or written to a log.

## Consequences

- `pnpm net` flies eight players on lines of different quality in a time of its own. At 200 ms there and
  back they hit as well as without any delay.
- WebSocket waits for lost data. The copies bridge a gap of a quarter of a second; after a longer one an
  aircraft may jump.
- A changed client cannot fly or hit better than the rules allow, but it knows where everybody is, also
  behind clouds.
- Whoever is sent away can come back from another address or, if somebody else in the room shares his
  address, under another name. More would need accounts.
- A restart of the server ends all battles.
- A battle with 16 aircraft and 8 players takes about 7 % of a processor core and 17–22 kB/s for each
  player.
