# Bug map of the original project

Found by reading the code of commit `7b34729`, plus the checks marked **verified**. Every item is
addressed in the rewrite (right column).

## Not actually peer to peer

| # | Finding | Fix |
| --- | --- | --- |
| 1 | `simple-peer` was installed but never used. All gameplay (`world-data`, `player-data`) went through Socket.IO, and the server re-broadcast it. The `offer`/`answer`/`ice-candidate` handlers were dead code. | Native WebRTC mesh, 3 data channels per peer (`src/net/peer.ts`). The server only relays negotiation. |
| 2 | The host owned and replicated the whole world (every mesh serialised 20×/s, re-sent in full whenever a player joined). Host leaves = frozen world. | No authority: every visitor owns and announces its own objects. |
| 3 | `Room.players` is typed `Player[]` but the client treated it as a map (`Object.keys`), so "new player" detection worked by accident. | Rooms carry plain socket ids; no client logic depends on them. |

## Server and Redis

| # | Finding | Fix |
| --- | --- | --- |
| 4 | `findPeerRoom` and `getAll` ran `KEYS *` + `MGET` over the whole Redis database: O(N), blocking, and `JSON.parse` crashes on any non-room key. | Namespaced keys (`gallery:*`) and a room index set. |
| 5 | `setPlayer` was read-modify-write: simultaneous joins lost players. | Join/leave/create are Lua scripts (verified: 7 concurrent joins kept all 8 players). |
| 6 | Rooms survived the host leaving (zombie room, nobody in charge); no capacity limit. | Host is reassigned on leave, empty rooms are deleted, `MAX_PLAYERS` enforced. |
| 7 | `offer`/`answer`/`ice-candidate` were relayed to **any** socket id, across rooms. | `signal` is delivered only inside the sender's room, payload size/shape checked, sender id stamped by the server (verified). |
| 8 | Room ids came from `Math.random()` (guessable); room names unvalidated. | 72 random bits from `crypto.randomBytes`; names trimmed to 40 chars. |
| 9 | Redis settings only read from env when `NODE_ENV=production`, while `npm run dev` did not set it: dev used the production CORS origin and `port: Number(undefined)` = `NaN`. | Env always honoured, with defaults. |
| 10 | Dev CORS allowed `localhost:3000`, but Vite serves on 5173. | Both allowed; configurable via `CORS_ORIGIN`. |
| 11 | `handleDisconnection` called `socket.leave`/`socket.emit` on an already disconnected socket; two `RoomService` instances meant two Redis connections. | One service, one connection. |
| 12 | Server compiled only because it imported client types that import `three`, resolved through the parent `node_modules`. Junk dependencies (`http`, `@types/typescript`), wrong `main`. | Self-contained `src/shared/protocol.ts` (types only); cleaned package. |

## Client

| # | Finding | Fix |
| --- | --- | --- |
| 13 | **Verified:** assets were loaded with relative URLs (`monalisa.jpg`, `textures/...`). On `/gallery/:roomId` they resolve to `/gallery/...` and return `index.html` (`curl` shows `text/html`), so guests got no floor, wall or picture textures. | `publicUrl()` (`BASE_URL`-relative). |
| 14 | **Verified:** `npm run build` failed (`tsconfig.node.json` TS5096) and `eslint` reported an error. | Both clean. |
| 15 | `createBrowserRouter` was called inside `App`: toggling the theme rebuilt the router and remounted the gallery (session lost). `StrictMode` was applied twice. | Router at module scope; single `StrictMode`. |
| 16 | `MainMenu` auto-navigated back into the previous room on mount because the last room stayed in a global context. | Menu has no room state; navigation is explicit. |
| 17 | `useSocket` never disconnected: leaving the page left a ghost player; `joined-room`/`room-created` listeners were never removed; `socket.id` was read before connecting. | Session object with a full teardown (`GallerySession.close`). |
| 18 | `e.key` was used for movement: `Shift+W` yields `"W"`, so sprinting forward never worked and keys could stick. | `KeyboardEvent.code`. |
| 19 | Movement used the full camera forward vector: looking up/down slowed you down. Movement was per frame, not per second. | Yaw-only direction, delta-time based. |
| 20 | `velocityY` decreased every frame, even while standing: walking off a ledge or an object would tunnel through the floor. State was held in `useState` and set every frame (full re-render at 60 Hz). | Proper grounded handling; physics lives in refs. |
| 21 | Collision cast rays from the body centre to every vertex. Frames and lamps registered meshes with empty geometry (not solid); the player spawned at y=0 with feet 0.25 m inside the floor (floor at -0.5, half-height 0.75). | Cylinder-vs-oriented-box physics; every display has a collider. Verified with edge-case checks (jumping onto benches, ledges, corners, 33 minutes of random walking). |
| 22 | The 20 Hz `forceUpdate` hack: render-time reads of refs (`useMeshesData`, `isLocked`) only worked because everything re-rendered each tick. | Event driven; no polling re-render. |
| 23 | Hover cards used R3F pointer events, which do not move while the pointer is locked. | Centre-screen raycast and an HUD card. |
| 24 | `Frame` subtracted 0.1 from z on every instantiation; guests re-applied it to the already-shifted position, and on side walls the shift ran along the wrong axis. | Frames are mounted in wall space. |
| 25 | One texture object was shared by floor, ceiling and walls with different `repeat` (last writer wins), and only `map` was tiled, not the normal/AO/roughness maps. Walls were 12 m tall (poking through the ceiling and floor). | Per-surface tiled copies of every map; walls match the room height. |
| 26 | Mouse sensitivity of 0.025 rad/px (about 10× typical). | 0.0025, one constant. |
| 27 | `LoadedObject` rebuilt Vector3/Euler props on each render, remounting lamps and frames. | Gone with the host/guest scene split. |
| 28 | Leftovers: `index.html` title "Vite + React + TS", `var global = window` and Buffer/stream polyfills for the unused `simple-peer`, committed build output (`vite.config.d.ts`). | Removed. |

## Not changed on purpose

* The theme, the menu look and the Redis-backed room list were kept.
* Characters are still plain cubes (as requested).
