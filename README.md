# Socket Gallery

A multiplayer 3D art gallery that runs in the browser. Visitors walk around as cubes, look at real
paintings and sculptures, and can hang their own pictures and 3D models in the room. Everything that
happens inside the room travels **directly between browsers** (WebRTC data channels); the server only
introduces peers.

```mermaid
flowchart LR
  subgraph Browser A
    A[Gallery client]
  end
  subgraph Browser B
    B[Gallery client]
  end
  S[(Signaling server<br/>Socket.IO + Redis rooms)]
  G[Google STUN<br/>stun.l.google.com:19302]
  A <-->|rooms, SDP, ICE candidates| S
  B <-->|rooms, SDP, ICE candidates| S
  A -.->|discover public address| G
  B -.->|discover public address| G
  A <==>|player poses, world edits, asset files| B
```

| Piece | Responsibility |
| --- | --- |
| `src/server` | Room management in Redis (create, join, leave, host hand-over, capacity) and relaying WebRTC negotiation messages **inside a room**. Never sees gameplay data. |
| Google STUN | Lets each browser learn its public address so ICE candidates can be exchanged. There is no TURN relay (see limits). |
| Browser | Full-mesh WebRTC: one connection per other visitor, three data channels each. |

## Running locally

```bash
docker run -d -p 6379:6379 redis:7-alpine      # rooms
npm install && (cd src/server && npm install)
npm run server                                  # signaling on :3001 (NODE_ENV=development)
npm run dev                                     # client on http://localhost:5173
```

Open the client in two windows (use different browsers/profiles to see inventory transfers: windows of
one profile share the same inventory and would skip the download).

### Configuration

| Variable | Where | Default |
| --- | --- | --- |
| `VITE_SIGNALING_URL` | client | dev: same host as the page, port 3001; builds: `https://galleryapi.coisas-mais-estranhas.com.br` |
| `PORT` | server | `3001` |
| `CORS_ORIGIN` | server | dev: any origin; prod: `https://gallery.coisas-mais-estranhas.com.br` (comma separated) |
| `MAX_PLAYERS` | server | `8` (a full mesh of 8 is 28 connections) |
| `REDIS_URL` or `REDIS_HOST` / `REDIS_PORT` / `REDIS_USERNAME` / `REDIS_PASSWORD` | server | `127.0.0.1:6379` |

Production: `npm run build` (client, outputs `dist/`) and `cd src/server && npm run build && npm start`.
The server clears its Redis keys (`gallery:*`) on boot because sockets do not survive a restart, so run
a single instance.

## Controls

`WASD` move · `Shift` sprint · `Space` jump · mouse look (click the scene to capture the mouse) ·
`V` first/third person · `I` inventory · `Esc` release the mouse.
Looking at one of your own objects: `F` move it, `X` take it down.
While placing: click to confirm, right-click to cancel, wheel to resize, `Q`/`E` to rotate (models).

## The gallery

`src/gallery/layout.ts` is the single description of the room: 13 paintings (public domain, in
`public/art`, metadata in `src/constants/artworks.ts`), a central plinth, four sculpture plinths, two
glass cases, two benches and two free-standing display walls. Both the renderer and the collision world
are generated from it, so every display is solid. Point the crosshair at a painting to read about it.

Collision is a vertical cylinder against oriented boxes (`src/physics`): you can jump onto benches,
step over ledges up to 25 cm, and cannot climb a 1 m plinth.

## Inventory and shared objects

* Open the inventory (`I`) and import `.glb` models (Draco and Meshopt supported) or PNG/JPEG/WebP/GIF
  pictures. They are stored in this browser's IndexedDB (`socket-gallery` database) and stay there between visits.
* **Place** an item: models stand on floors and plinths, pictures hang on walls. The green/red ghost shows
  whether the spot is free.
* Everyone else's browser asks you (or any other visitor that already has it) for the file over a
  WebRTC data channel in 16 KB chunks, verifies its SHA-256 and the announced size/type, then renders it.
  Until it arrives a translucent placeholder with the right footprint stands in (and is already solid).
* Downloaded files live **only in memory** (`assetRuntime` in `src/assets/runtime.ts`) and are dropped
  when you leave the room or close the tab. Only items that are currently placed in the room can be
  requested from you; the rest of your inventory is never served.
* Limits: 25 MB per file, 400k triangles, 4096×4096 px, 12 objects per visitor.
  `.gltf` with external files is rejected (use `.glb`).

## Peer protocol (what a malicious visitor can and cannot do)

Channels per peer (`src/net/peer.ts`): `pose` (unordered, unreliable), `reliable` (world edits) and
`bulk` (file transfer, so big files never delay edits). Every incoming message is validated and clamped
(`src/net/wire.ts`). Objects are keyed by the sender's id, so a peer can only add, move or remove its own.
A model's embedded references to external URLs are blocked, so a hostile `.glb` cannot make other
browsers contact a third party.

## Limits worth knowing

* **No TURN.** With Google STUN alone, two visitors that are both behind symmetric/carrier-grade NAT
  cannot connect; they show up as "no direct link" in the visitor list. Adding a TURN server to
  `iceServers` in `src/constants/server.ts` fixes that at the cost of relaying traffic.
* Keyboard and mouse only (no touch controls).
* If the signaling connection drops, existing peers stay connected but nobody new can join.

Earlier problems found in the project and how they were handled: [docs/BUGS.md](docs/BUGS.md).
