# Colony web workspace

Run `node web-playtest/web.mjs` from a fresh clone with Node.js 24, Bash and unzip. The command checks both runtimes and starts a local server on port 3000. No install, remote lobby, account or deployment is involved. Use a trusted network because the existing preview listens on all interfaces. Stopping it discards the in-memory room database. Local solo saves belong to the browser origin. Use different ports or profiles for comparisons.

| Option | Use |
| --- | --- |
| `--check` | Prepare and test without starting a server |
| `--prepare` | Rebuild only |
| `--port 3102` | Choose a different local port |
| `--baseline` | Run against the unmodified shipped files instead of applying tracked edits |
| `--module client:1294` | Print the selected-unit factory to stdout, optionally with `--baseline` |
| `--module server:32` | Print the corresponding Worker factory by its own index |

## Parity inventory

The input is the two v31 archives checked into Git at `1442697`. Their manifest identifies the separate publishing revision `8296e1bbfd2c44b69483f12ab85995084affc281`. All 77 files match its SHA-256 entries. The live site's HTTP tunnel returned 403 during inspection. The archive is the verified reference. There was no independent comparison with a newer deployed marker.

| Location | What actually exists |
| --- | --- |
| Browser | `dist/client/index.html` bootstraps the index chunk and AppShell. AppShell contains 481 Metro factories, including React UI, solo simulation, storage and networking. CanvasKit, art and sound are included. |
| Rooms | `dist/server/index.js` contains a separate array of 59 JS factories. Module 0 owns authentication, revision checks, seat filtering and room resolution. Module 1 exposes the simulation. The SQLite schema and local adapter are included. |
| Earlier Expo | `agent/expo-port` at `6818fc3` and `feature/m5a-simultaneous-strikes` at `cf352d2` contain editable GameScreen, GameController and UnitPanel files. Neither tree has the v31 Timber Worker definitions, queued travel or the seatView room client. The other Expo and species branches are earlier work. |
| Recovery boundary | The export has no TS/TSX files or Metro maps. There are no sourceMappingURL references in dist. Exact original components would require the publishing checkout with its authoring sources or a matching map with sourcesContent. A factory is compiled JS, even if its name matches an older component. |

## Edit one thing

1. Look up a real ID in [modules.json](modules.json). Inspect it with `node web-playtest/web.mjs --module client:1296`. For more context see `runtime/colony-v31-web/README-CODEX.md` and `release-wide-maps/probe.mjs` in the unpacked export. The latter loads both engines and indexes the client factories and dependencies.
2. Put a focused recipe in [edits](edits/README.md). The builder matches the anchor exactly once in that factory, and the original factory exactly once in the bundle. Unknown IDs, changed checksums or ambiguous matches stop the build. The old release recipes document already-applied changes. Do not rerun them as a patch series.
3. Run `node web-playtest/web.mjs --check` and the relevant extra script from `web-playtest/runtime/work`. Restart the preview after rebuilding. Check the original with `--baseline --check` if needed. Without edits, `diff -qr web-playtest/runtime/{colony-v31-web,work}/dist` should print nothing.

`runtime/colony-v31-web` is the reference. `runtime/work` is regenerated and overwritten. Neither belongs in Git. If you need to preserve an old local edit, move that directory aside before building. Never commit player saves, invitations, seat storage or generated packages.

## What checks run

The shipped Timber regression checks both engines, including migration of synthetic older workers, pending brood, cargo and depot rules. [checks/parity.mjs](checks/parity.mjs) compares both fresh rosters, loads exactly the same pre-Timber bytes in each engine, and verifies the authenticated Worker roster through the actual compact browser decoder. It checks one ready seat, one advancement and a seat-private report. The shipped friend test covers 100 turns, stale requests, conditional polls and a separate Evolution finish. All rooms are disposable.

## Play a Friend checks

The candidate also runs [room-controller.mjs](checks/room-controller.mjs) and the shipped 12-colony Next Move check. The controller test exercises the actual client with an in-memory transport and controllable timers. The parity check expires temporary database records and verifies that the real room API rejects an invite, read and write.

For optional touch timing and recovery runs, use Python 3 with Playwright and Chromium. Run the two previews in separate terminals on a trusted network. Each has its own disposable database.

```sh
node web-playtest/web.mjs --baseline --port 3101
node web-playtest/web.mjs --port 3102
```

In another terminal run the following. Set `CHROMIUM` to an installed browser path to use a system Chromium. Otherwise use Playwright's Chromium. Run one sample at a time, since the two seats share GPU resources.

```sh
for delay in 0 500; do
  for port in 3101 3102; do
    python3 web-playtest/checks/friends.py "$port" "$delay"
  done
done
python3 web-playtest/checks/friends.py 3102 0 --recovery
```

The harness opens two isolated 390 × 844 touch contexts on localhost and creates a room via Play a friend. Only the harness wraps room fetches. It adds half the selected delay before a request and half after receiving the response headers. It never logs invites, tokens, game payloads or screenshots. No telemetry ships with the client. See [the test notes](FRIEND-TURNS.md) for timing boundaries, measured costs and the iPhone check.
