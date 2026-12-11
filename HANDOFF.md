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
