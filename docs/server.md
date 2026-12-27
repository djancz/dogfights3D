# Running a server for online battles

One process hands out the game and runs the battles: one port, one address. It keeps everything in
memory and stores nothing. A battle with 16 aircraft and 8 players takes about 7 % of a processor core
and 17–22 kB/s for each player; the whole server stays below 200 MB of memory.

## In the local network

With Node.js 24 and pnpm:

```bash
pnpm install && pnpm build
pnpm server         # http://localhost:5188
```

Or with Docker, which needs nothing else:

```bash
docker compose up -d --build
```

The container runs without rights of an administrator on a file system it cannot write to, and Docker
asks it every half a minute whether it is well. Others in the network open `http://<your address>:5188`.

After an update of the repository run the same command again. `docker compose build --pull` also fetches
the newest base image. A restart ends all battles; players are told that their room is gone.

## Settings

| Variable            | Meaning                                                                 | Usual    |
| ------------------- | ----------------------------------------------------------------------- | -------- |
| `DF3D_PORT`         | port                                                                    | `5188`   |
| `DF3D_BIND`         | address to listen at                                                    | all      |
| `DF3D_LIST`         | `0` = no public list; rooms are found only by a link or a code          | `1`      |
| `DF3D_ROOMS`        | most rooms at the same time; count on a tenth of a core for each battle | `6`      |
| `DF3D_ROOMS_EACH`   | most rooms opened from one address                                      | `2`      |
| `DF3D_PLAYERS_EACH` | most players from one address                                           | `12`     |
| `DF3D_PROXY`        | `1` = the server stands behind a proxy that adds `X-Forwarded-For`      | `0`      |
| `DF3D_WEB`          | folder with the built client, only without Docker                       | the repo |

They work for `pnpm server` and, in the environment or in a file `.env` beside `compose.yaml`, for
Docker. `GET /health` tells whether the server runs and how many rooms, players and battles there are.

Places kept for players who have lost their connection count for `DF3D_PLAYERS_EACH` as well.

If all players of a Docker installation seem to come from one address, as with Docker Desktop, raise
`DF3D_PLAYERS_EACH` and `DF3D_ROOMS_EACH`.

## On the internet

Browsers want HTTPS, and names should not travel in the open. `compose.https.yaml` puts
[Caddy](https://caddyserver.com) in front, which gets a certificate and renews it. The name has to lead
to your machine, and ports 80 and 443 have to be open:

```bash
DF3D_DOMAIN=dogfights.example.com \
  docker compose -f compose.yaml -f compose.https.yaml up -d --build
```

The game itself then has no port of its own to the outside.

Only over HTTPS do browsers keep the game on the device, so that it starts without a connection. A proxy must not store
`worker.js`, `/` and the manifest for long: they bring new versions. The server says so in its answers.

With a proxy you already have, let the game listen only to it and pass connections on, here with nginx:

```nginx
server {
  listen 443 ssl;
  server_name dogfights.example.com;
  # ssl_certificate …

  location / {
    proxy_pass http://127.0.0.1:5188;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 60s;
  }
}
```

```bash
DF3D_BIND=127.0.0.1 DF3D_PROXY=1 docker compose up -d --build
```

Set `DF3D_PROXY=1` only behind a proxy. Without one, anybody could claim any address and slip past the
limits; behind one but without the setting, all players count as one.

## Strangers on a public server

- There are no accounts. Whoever wants to play chooses a name for the moment. Names are checked
  against a list of words, which no such list can make complete.
- Players can write nothing but their name. They talk with eight fixed sentences.
- The server makes up the names of the rooms, so the public list holds no text of strangers.
- Whoever leads a room can send others away, and their address cannot come back to this room.
- A room is closed when the last player has left it, or when nothing has happened in it for twenty
  minutes.
- `DF3D_LIST=0` turns the public list off, if it brings more trouble than joy.

## What the server knows about players

The name and the address, in memory, as long as somebody plays; the address of somebody who was sent
away as long as the room exists. Neither is written to the log or to a file. A proxy in front may keep a
log of its own: Caddy as set up here does not, nginx usually does.
