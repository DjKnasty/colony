# Colony handoff

**Start here for the current Safari/iPhone playtest.** The Godot project at the repository root is the older prototype. Keep it intact. For web work, use the v31 export checked in under [web-playtest/](web-playtest/).

- **Current shipped Safari build:** v31 Timber integration, December 9, 2026. [Playtest](https://colony-private-playtest.jocoseriver7.chatgpt.site). Original Safari source revision: `8296e1bbfd2c44b69483f12ab85995084affc281`. That revision is from the separate publishing history; you do not need to fetch it to use this repository.
- **What you have:** the exact runnable JavaScript browser build, map renderer and art, authoritative room server, SQLite schema, local preview, and regression tests. The full authoring-time TypeScript/component tree and Metro source maps for v31 are not in this export. Use the runtime and checked-in patch recipes rather than assuming an older TypeScript checkout is current.

## Open and verify

With Node.js 24, Bash and unzip, run this from the repository root. No npm install is needed.

```sh
node web-playtest/web.mjs
```

This verifies the v31 archive, prepares the ignored web workspace, runs the Carpenter, browser/room parity, controller, Next Move and 100-turn friend-room checks, then serves http://localhost:3000. Use `--check` for checks only, `--prepare` for a build only, or `--baseline` for the original v31 runtime. The preview uses in-memory SQLite and independent local saves. See [the workspace guide](web-playtest/README.md) and [module index](web-playtest/modules.json). Commit changes in `web-playtest/edits`, never the generated runtime.

The workspace workflow was tested on the 77 verified inputs from `1442697aeb313466e9512b6c036baf4815a3a376`. With no edits, both dist trees compared byte-for-byte equal. Both original regressions and the new parity test passed. The public playtest was not updated.

## December 25 playtest follow-up: stacking, forage, goals, and online recovery

This candidate sits on the v33 group-match branch. It does not deploy the live Site.

- Auto Forage re-evaluates each turn from stocks, dawn upkeep and storage caps, and prefers the current deficit (protein, honeydew, or materials).
- Selecting ants and tapping a reachable friendly stack joins them, with stack size and HP feedback. Nearby stack taps snap to the stack instead of a neighboring patch. The map is inset above the bottom HUD.
- A compact victory-goal tracker lets the player pick Domination, Trade, Evolution or Pheromone and shows the next concrete step.
- End Turn refreshes a stale revision before sending, retries while the seat is still planning, and no longer tells the player to check a tile. Idle review is labeled before the first tap, with End now available immediately. Waiting status lists who is ready and who is still playing.
- Round-summary Continue is tappable on the first press. Reload or in-app browser resume reopens the saved seat and shows a missed round report.
- Verify with `node web-playtest/web.mjs --check`. New coverage is in `web-playtest/checks/playtest-fixes.mjs` and `web-playtest/checks/next-move.mjs`.

## December 24 follow-up: larger group matches and smoother input

- Safari v33 is live at the same origin from Sites source `fea70cb6999af02aed251486d6fb5759d76c1fb3`. New matches support two to four real players and zero to four CPU colonies, capped at five total on Small and eight on Medium and Large. Random is the default for every CPU slot; use Choose CPU factions to set any individual slot. One invite fits all remaining seats. Only the host starts, once full. No 100-turn score cutoff in newly created group-format matches. Legacy rules, room IDs, database schema and existing saves are preserved.
- The group Worker regression covers concurrent and idempotent joins, move/ready authorization and per-seat fog, actual CPU slots, advancing past 100, eliminated-seat quorum, and Domination. A Chromium browser run showed three filled seats and Start; the board snapshot timed out after starting with three rendering tabs, so physical phone and three-board rendering remain unverified.
- Input follow-up separates a rejected stale scout move from an unconfirmed one: refresh and retry at most once only for a verified rejection, same room and turn, eligible original units. Timeouts never replay. Map pan activation suppresses accidental tile taps or holds; the next deliberate tap is still processed.
- Pass all checks with `node web-playtest/web.mjs --check` before releasing. The release helper keeps older hashed entries and uses the existing D1 binding. Do not roll back to a Worker without group room support while group room data is active.

## December 24 browser candidate: friend lobby, reconnect, and production queues

This set builds on the original v31 Timber archive; the Godot root and Expo build are unchanged.

- A new invite lets the host choose the victory mode and Small, Medium or Large. Both seats see the shared settings while they wait. Only the host can start, after the guest has joined. The last surviving colony and turn-limit scoring still apply. Existing rooms and old invites use their original flow; no room data migration.
- Temporary gateway rejection no longer expires the seat. Foreground and online events retry reads without replaying a move. The reported five-minute interruption was not reproduced on an iPhone.
- Nest/Brood shows a readable production queue above Fred. Chambers shows its own building queue first, then one optional recommendation with the normal placement action.
- Local regression covered all five modes, three increasing map footprints, two seats, host start authorization, old invite compatibility, the 100-turn room test, reconnect, and both production panel components. Browser preview verified a Trade/Medium host and guest reached the map. Physical iPhone verification remains outstanding.
- Rebuild with `node web-playtest/web.mjs --check`. To package for the existing Site, `node web-playtest/site-release.mjs <absolute-v31-sites-checkout>` stages cache-busted assets and the Worker while keeping the original v31 assets and database binding.

## Latest tested local candidate · v31 friend turns

The shipped reference is v31. The local default adds two browser edits on top of the workspace at `c65ca27ae763a012626a31c109332615d9e4b432`. Find the exact revision with `git log -1 --format=%H -- web-playtest/edits/friend-turns.mjs`. No update to the live site, Godot, rules, room Worker or player data was made.

- Read [Friend turns](web-playtest/FRIEND-TURNS.md) for timings, polling load and the two-minute iPhone check. Sending, waiting, round ready, connection retry and expiry are distinct. Only confirmed orders show success. The synchronous online terrain preview now covers the revealed area plus its existing margin.
- Both baseline and candidate passed the workspace checks including 100 normal room turns and the separate Evolution finish. The candidate also passed mixed forage, depot screen, Commerce friend and combat room checks. Two isolated Chromium touch profiles covered healthy and delayed play, a lost paid response, rapid taps, unchanged polls, disconnection, expiry and reopening the same seat after its opponent advanced. Physical Safari remains to be checked.
- Known baseline failure in both builds — `release-v19-draft/verify-queued-travel.mjs:44` sees the Major at q=3 and expects q=4. Keep this finding separate from the network tests.

## Current game and next work

- Eight factions are playable. Carpenter opens with eight Timber Workers instead of ordinary Foragers. Existing Carpenter saves preserve jobs, cargo, and brood progress while they convert; the single-depot cap is unchanged.
- Core live systems include Major-led stacks, queued travel, Auto Explore, Next Move, Auto Retreat, one-tile worker cover, barricades/Gatebreaker, Queen succession for founded second nests, Great Tree trade, and Victory standings. Check the existing behavior before rebuilding a feature.
- **Next:** [iPhone UI, game feel, and Hard AI brief](web-playtest/NEXT-PASS.md). The first visible goal is a readable board with a short action bar, usable panning/zoom, and clear worker, resource, and turn feedback. Preserve rules and existing saves unless a targeted test proves a bug. Hard's replacement Major/XP gap and physical iPhone multiplayer are known follow-ups.

## Handoff for the next agent

When shipping tested Colony changes, put the changes where the next agent can find them in this repo and update this file in the same change. Record the revision/build, what changed, how to run it, exactly what passed, and what's next. Prefer small reversible commits merged to `main` for the normal tested work Karon requests. Don't leave the latest implementation only in a chat, ZIP attachment, or a branch no one knows to check. GitHub integration is separate from publishing the Safari site; record the actual live revision and don't claim a deployment unless verified.

### Safari v35: gatherer danger warnings

Published Sites source `ed5586ab5894da5ef4d5f0704487137f7eb1b311`. A read-only, fog-safe warning identifies endangered Foragers and Honeydew carriers near visible rival fighters. Tap to locate the stack; multiple warnings cycle from the header. Worker and saved data unchanged. Full web checks and disposable Chromium HUD/selection tested; physical Safari not yet tested.
