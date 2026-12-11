# Colony handoff

**Start here for the current Safari/iPhone playtest.** The Godot project at the repository root is the older prototype. Keep it intact. For web work, use the v31 export checked in under [web-playtest/](web-playtest/).

- **Current shipped Safari build:** v31 Timber integration, December 9, 2026. [Playtest](https://colony-private-playtest.jocoseriver7.chatgpt.site). Original Safari source revision: `8296e1bbfd2c44b69483f12ab85995084affc281`. That revision is from the separate publishing history; you do not need to fetch it to use this repository.
- **What you have:** the exact runnable JavaScript browser build, map renderer and art, authoritative room server, SQLite schema, local preview, and regression tests. The full authoring-time TypeScript/component tree and Metro source maps for v31 are not in this export. Use the runtime and checked-in patch recipes rather than assuming an older TypeScript checkout is current.

## Open and verify

Use Node.js 24, with no install needed for this preview:

```sh
bash web-playtest/unpack.sh
cd web-playtest/runtime/colony-v31-web
node release-timber-worker/verify.mjs
node release-v16-draft/verify-friend-room.mjs
npm run dev -- --port 3000
```

Open `http://localhost:3000`. The local room server uses in-memory SQLite and doesn't access the live service. See `README-CODEX.md` in the extracted project for the UI bundle and patch/test entry points. Run both regression commands from inside the extracted project. Both passed on the exact export, including a 100-turn simulated friend room. No two-physical-iPhone claim.

## Current game and next work

- Eight factions are playable. Carpenter opens with eight Timber Workers instead of ordinary Foragers. Existing Carpenter saves preserve jobs, cargo, and brood progress while they convert; the single-depot cap is unchanged.
- Core live systems include Major-led stacks, queued travel, Auto Explore, Next Move, Auto Retreat, one-tile worker cover, barricades/Gatebreaker, Queen succession for founded second nests, Great Tree trade, and Victory standings. Check the existing behavior before rebuilding a feature.
- **Next:** [iPhone UI, game feel, and Hard AI brief](web-playtest/NEXT-PASS.md). The first visible goal is a readable board with a short action bar, usable panning/zoom, and clear worker, resource, and turn feedback. Preserve rules and existing saves unless a targeted test proves a bug. Hard's replacement Major/XP gap and physical iPhone multiplayer are known follow-ups.

## Handoff for the next agent

When shipping tested Colony changes, put the changes where the next agent can find them in this repo and update this file in the same change. Record the revision/build, what changed, how to run it, exactly what passed, and what's next. Prefer small reversible commits merged to `main` for the normal tested work Karon requests. Don't leave the latest implementation only in a chat, ZIP attachment, or a branch no one knows to check. GitHub integration is separate from publishing the Safari site; record the actual live revision and don't claim a deployment unless verified.
