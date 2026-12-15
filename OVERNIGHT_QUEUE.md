# Overnight queue

Player review of the private web playtest and of `app/` on `agent/expo-port` (2026-12-14). This file is the work queue. It is not a merge request for gameplay.

## Rules

- One item at a time. Take the item `scripts/overnight/next_item.sh` prints. Do not start a second item in the same turn.
- Branch from `grok/overnight-queue` as `grok/overnight/<ID>` (example: `grok/overnight/COL-01`). Open a **draft** pull request into `grok/overnight-queue`. Never open it against `main`.
- Never merge. Never deploy, publish, run `eas update`, or create a public or online match.
- Hard stop: **2026-12-15 11:30 America/New_York**. `next_item.sh` exits 2 after that. Stop even if items remain.
- No purchases and no new paid services.
- Two failed attempts on the same item: set status to `blocked`, write the error in **Result**, and stop. Do not try a third approach.
- When the item is finished, run `scripts/overnight/mark_done.sh <ID> done "<one line>"` on that item's branch, commit, and push the draft PR. Leave the PR in draft.
- `cd app && npm test` is the suite (57 tests on 2026-12-14). `cd app && npx tsc --noEmit` must stay clean. Do not weaken existing assertions to make a change pass.
- The simulation in `app/src/sim` stays free of React imports.

## Needs decision

These are not tasks. Do not implement them tonight.

- The hosted playtest `https://colony-private-playtest.jocoseriver7.chatgpt.site` identifies itself as `build colony-v15-dec7`. It is ahead of `agent/expo-port` (`6818fc3`, 2026-11-30): 8 factions (adds Burrow, Carpenter, Weaver), Honeydew instead of sugar, Small/Medium/Large maps, victory paths Domination / Tree Trade / Evolution / Pheromone / score at turn 100, Young Queen, Living Lab, Scent Gallery, Tree Market, a cargo forage loop, and a Play a friend invite screen. Open Godot PRs #6–#20 describe related systems. Porting that design is a product call.
- Fog of war on that build hid the rival for five turns of a small duel, so combat never started. Do not copy that vision radius without a call on how far a scout sees.
- That build's End Turn swallows the first tap to select an idle stack ("Last idle stack selected"). It is easy to read as a dead button. A confirm label is optional; do not copy the reselection behavior unless asked.
- Red Ant opening protein falls hard (web session: 12 → 5, report `protein -6.2`; headless seeds 2, 11, and 256 reach 0.4 by turn 3). COL-05 only explains the number. Changing starting protein, egg cost, or upkeep is a balance call.
- Play a friend on the hosted site has a live "Create invite" action. Do not create invites, deploy, or expose a match. Wiring `app/src/net/lobby.ts` into the menu is a separate decision.
- Hosted UI says "Fire Ants"; this repo's faction id is `red_ants` and the label is "Red Ants" (leader string is already Queen Ember). Renaming is a copy call.

## [x] COL-01 · P0 · S · Recenter the camera when the layer or a dig/build starts
**Status:** done
**Prompt:** The Expo map keeps the surface pan when you open the nest. In `app/src/render/MapView.tsx` the center effect bails out with `centered.current === world`, and `focus` is only the entrance hex, so a layer change or build mode does not move the camera. Reproduced on the local web export: pan the surface, tap Toggle layer, and the queen is clipped on the left with a black void filling the rest (`local_10_underground_after_pan.png`). Entering Granary build mode without another layer change leaves the same framing while the prompt says "Tap a gold tunnel" (`local_13_build_mode.png`). The hosted playtest does the same (`37_raft_choose.png`). Fix it in `MapView` and `app/src/GameScreen.tsx`. Extract a pure function `frameCamera(viewport, layoutSize, focusHex)` that returns `{ zoom, tx, ty }` using the current zoom clamp and the existing "center slightly above mid" placement. Recenter when the world identity changes, when `layer` changes, and when a `focusToken` string changes. `GameScreen` must change `focusToken` when entering or leaving dig/build mode even if the layer stays underground. Panning after that recenter must stick until the next token or layer change. Do not recenter on every pan frame. Add `app/__tests__/camera.test.ts` for `frameCamera`: a known viewport and hex produce a finite zoom inside the existing min/max and a translation that puts that hex's pixel near `(width/2, height*0.45)`. No simulation rule changes. No new assets.
**Acceptance criteria:**
- [ ] Switching Surface/Nest recenters on the local colony entrance
- [ ] Entering dig or build mode recenters even when the layer was already underground
- [ ] A pan after that recenter is kept until the next layer change or dig/build toggle
- [ ] `frameCamera` is covered by a jest test and does not import React
**Tests:** cd app && npx jest __tests__/camera.test.ts --watchman=false --forceExit && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** Draft PR #22: camera recenters on a new match, layer change, or dig/build token.

## [x] COL-02 · P0 · S · Say "1 rival" instead of "1 rivals"
**Status:** done
**Prompt:** The top bar in `app/src/ui/Hud.tsx` always appends the word `rivals`. A 2-colony game shows `Red Ants · pop 12 · 1 rivals` (local web screenshot `local_03_turn1.png` and the turn-1 text dump). Add a pure helper `countNoun(n, singular, plural)` in `app/src/ui/labels.ts` (plural defaults to singular + `s`). Use it for the rival count in `TopBar`. 0 → `0 rivals`, 1 → `1 rival`, 2 → `2 rivals`. Do not change population or chamber text that is already correct in `TurnReport.tsx`. Add `app/__tests__/labels.test.ts` with those three cases. No balance and no map changes.
**Acceptance criteria:**
- [x] A duel HUD reads `1 rival`
- [x] Two or more rivals still read `rivals`
- [x] The helper is unit-tested without rendering React
**Tests:** cd app && npx jest __tests__/labels.test.ts --watchman=false --forceExit && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** Duel HUD says 1 rival; 0 and 2 still say rivals.

## [x] COL-03 · P1 · S · Say when research is banking with nothing queued
**Status:** done
**Prompt:** The local web game was ended five times with no tech picked. Knowledge went 0, 5, 10, 15, 20, 26 while the chip kept saying `pick tech` and the Tech button only showed a `!`. Nothing in the turn report mentions it (`TurnReport.tsx` only lists a tech after it is learned). Players can bank a dozen knowledge and never notice. Add a pure function `researchIdleLine(currentTechId: string, knowledge: number): string | null` next to the research helpers in `app/src/sim/research.ts`. Return null when a tech is queued or knowledge is 0. Otherwise return `Research idle: N banked. Open Tech.` with N floored. `TurnReport.tsx` should show that line for the local colony. Do not auto-pick a tech and do not spend knowledge. Add the test in `app/__tests__/gameplay.test.ts` for the null and the idle string. Keep `app/src/sim` free of React imports.
**Acceptance criteria:**
- [x] A colony with knowledge and no current tech gets the idle line on the turn report
- [x] A colony that has a tech queued does not get the line
- [x] Knowledge is not spent and no tech is selected automatically
**Tests:** cd app && npx jest __tests__/gameplay.test.ts --watchman=false --forceExit && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** Turn report says Research idle when knowledge is banked and nothing is queued.

## [x] COL-04 · P1 · M · Keep one material party working through the opening protein dip
**Status:** done
**Prompt:** Idle Red Ants (auto-brood on, no player orders) gain no material for six turns on seeds 1, 7, 99, and 88: the ledger stays at 8, which is exactly one Granary. Other seeds (2, 3, 76739) climb immediately. In `app/src/sim/autopilot.ts`, `pickNode` only requests material when `material < 12` and the scarcer of sugar/protein is `> 4`. Opening upkeep pushes protein to about 4, so the material party never leaves and construction stalls after the starting stock. Change only that gate: still send at most the faction's `material_parties` (default 1), still skip material when `material >= 12`, and send that party when sugar is at least 8 even if protein is at or below 4. Do not change upkeep, egg cost, combat, or AI attack timing (`AI_EARLIEST_ATTACK` and the aggression table stay). Add a regression in `app/__tests__/gameplay.test.ts`: `newMatch(1, undefined, makeSeats('red_ants', 2))`, four `runTurn()` calls, no player orders, and the human colony's material is greater than 8. Run the full suite. If `app/__tests__/balance.test.ts` or `aivsai.test.ts` fail, fix the foraging gate rather than loosening those tests. If two attempts still break them, mark this item blocked.
**Acceptance criteria:**
- [x] Seed 1 Red Ants (human, no orders) have material greater than 8 after 4 turns
- [x] At most one material party is added by this change
- [x] Existing balance and AI-vs-AI tests still pass without edited expectations
**Tests:** cd app && npm test -- --watchman=false --forceExit && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** Seed 1 Red Ants gain material within 4 idle turns; material parties stay capped.

## [x] COL-05 · P1 · S · Show next-dawn food upkeep on the HUD
**Status:** done
**Prompt:** On the local web build, End Turn from a fresh Red Ant duel reported `gathered 8 · sugar +2.1, protein -6.2` and the protein chip fell from 12 to 5. The cause is real (upkeep plus eggs) but the HUD never says what dawn will eat, so it looks like foraging is broken. `Colony.upkeepPerTurn()` and `applyUpkeep` in `app/src/sim/systems/upkeep.ts` already know the cost. Add a pure function `upkeepLabel(sugar: number, protein: number): string` in `upkeep.ts` that returns `Dawn eats ~S sugar, ~P protein` with each number rounded to one decimal, omitting a resource that rounds to 0.0. Show that string in `TopBar` (`app/src/ui/Hud.tsx`) under the resource chips for the local colony, using `upkeepPerTurn()` and the current upkeep multiplier for a non-besieged nest. Do not change how much is actually drained. Add those two cases to `app/__tests__/gameplay.test.ts`: `(4.25, 6.2)` and a zero sugar side. This item does not raise starting protein.
**Acceptance criteria:**
- [x] The HUD shows the projected sugar and protein dawn cost before End Turn
- [x] Ledger numbers after a turn are unchanged versus current `applyUpkeep`
- [x] The label helper is unit-tested
**Tests:** cd app && npx jest __tests__/gameplay.test.ts --watchman=false --forceExit && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** HUD shows next-dawn sugar and protein upkeep; the label does not drain the ledger.

## [x] COL-06 · P1 · S · Zoom the web map with the mouse wheel
**Status:** done
**Prompt:** `app/src/render/MapView.tsx` zooms with pinch only. On the hosted playtest, the mouse wheel did nothing; the local web build has the same gap (no `onWheel`). Desktop play needs wheel zoom. Add a pure function `zoomAtPoint({ tx, ty, zoom, cursorX, cursorY, factor, min, max })` in a new `app/src/render/camera.ts` (move `frameCamera` here too if COL-01 already added it elsewhere; do not duplicate). It multiplies zoom by `factor`, clamps to the existing `MIN_ZOOM`/`MAX_ZOOM`, and keeps the world point under the cursor fixed. On web, the map `View` listens to `wheel`, calls `preventDefault`, and applies `zoomAtPoint` with factor `exp(-deltaY * 0.001)` then the existing `clamp` worklet. Trackpads must not pan the page. Do not change pinch. Put the three cases in `app/__tests__/camera.test.ts` (create the file if it is not there yet): zoom in, zoom out, and a factor that would pass the max stays at max with the focal point stable.
**Acceptance criteria:**
- [x] Wheel over the map zooms toward the cursor on web and does not scroll the page
- [x] Pinch behavior is unchanged
- [x] Zoom cannot leave the existing min/max
**Tests:** cd app && npx jest __tests__/camera.test.ts --watchman=false --forceExit && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** Mouse wheel zooms the web map toward the cursor and stays inside the zoom clamp.

## [x] COL-07 · P1 · S · Park the tips card above the bottom bar
**Status:** done
**Prompt:** `app/src/ui/Hints.tsx` pins the tip at `top: insets.top + 78`, which covers the upper map. On the hosted phone screenshot the card sits on top of unit stacks (`04_turn1_map.png`). On the local web build it covers the ground directly above the nest (`local_03_turn1.png`). Anchor the card to the bottom of the screen, above the bottom bar and the Nest/Tech buttons: use `bottom: insets.bottom + 132` (tune so End Turn, the layer toggle, and both round buttons stay fully visible and tappable). Remove the `top` offset. The card still dismisses with Got it and Hide tips. Do not change hint copy except wrapping. `pointerEvents` on the card stay active so its buttons work, and it must not stretch across the whole map. Typecheck is the test; do not snapshot the whole HUD.
**Acceptance criteria:**
- [x] Turn-1 tip no longer uses a top offset over the nest
- [x] End Turn, layer toggle, Nest, and Tech remain visible beside or above the card
- [x] Got it and Hide tips still call the existing callbacks
**Tests:** cd app && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** Tips sit above the bottom bar so the nest and End Turn stay visible.

## [x] COL-08 · P1 · S · Add a center-on-nest control
**Status:** done
**Prompt:** After a long pan there is no way back to the nest except guessing. The hosted playtest recovers by tapping the minimap (`38_ug_minimap.png`). This build has no minimap. Add a small "Center" control on the map chrome in `app/src/GameScreen.tsx`, next to the Nest/Tech buttons, `accessibilityLabel="Center on nest"`. Pressing it recenters on the local colony entrance at the current layer without ending the turn, without clearing a build/dig mode, and without submitting an order. Implement the recenter by bumping the `focusToken` that COL-01 added, or, if that token does not exist yet, thread a numeric `focusNonce` into `MapView` and include it in the center effect's dependencies so the effect runs again. Do not draw a full minimap in this pass. Do not change terrain baking.
**Acceptance criteria:**
- [x] Center on nest moves the camera to the local entrance on the current layer
- [x] An in-progress dig or build mode stays active
- [x] No order is submitted and the turn does not advance
**Tests:** cd app && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** Center on nest recenters the camera without ending the turn or clearing build mode.

## [x] COL-09 · P2 · S · Ease camera moves and shake the map when an attack resolves
**Status:** done
**Prompt:** Recenter currently snaps `tx`/`ty`/`zoom` shared values in `MapView.tsx`. Attack results are only a toast string in `GameScreen.tsx` (`Killed N, lost M`). Add two pure helpers in `app/src/render/camera.ts`: `shakeOffsets(steps: number)` returns a short list of `{ x, y }` pixel offsets that sum toward zero (6 steps, amplitude 6px, deterministic, no randomness), and use Reanimated `withTiming` (~280ms, ease out) when applying a recenter from `frameCamera` / the center effect. On a successful player attack (the `say(...)` path after `game.order('attack')` in `GameScreen.tsx`), run the shake on the map transform only, then return to the unshaken translation. Do not shake the HUD. If `window.matchMedia('(prefers-reduced-motion: reduce)')` matches, snap the camera and skip the shake. Jest `shakeOffsets(6)`: length 6, each axis within ±6, and the last sample is `{ x: 0, y: 0 }`. No new art.
**Acceptance criteria:**
- [x] A recenter animates instead of popping, except under reduced motion
- [x] A resolved player attack shakes only the map and settles back
- [x] Reduced motion snaps and does not shake
- [x] `shakeOffsets` is deterministic and unit-tested
**Tests:** cd app && npx jest __tests__/camera.test.ts --watchman=false --forceExit && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** Recenter eases over 280ms and a resolved attack shakes only the map.

## [x] COL-10 · P2 · S · Light underground chambers with soft 2D radial lights
**Status:** done
**Prompt:** The fresh underground view (`local_08_underground_fresh.png`) is a flat dark bake. The queen and tunnels read as stickers on dirt. In `app/src/render/overlay.ts` (underground branch only), draw a soft radial gradient at each friendly chamber hex and at the local colony's royal hex: amber core `rgba(255, 196, 120, 0.22)` falling to transparent at about `1.4 * hex size`. Use Skia, no new image files, no normal maps (there are no normal textures in `app/assets`). Lights are part of the overlay picture, so they rebuild with the world version and do not rerun during pan. Add `lightHexes(world, layer, colonyId)` in `app/src/render/overlay.ts` or `camera.ts` returning the axial keys to light, and test it in `app/__tests__/camera.test.ts` (create that file if it is not there yet): the local royal hex is included on the underground layer and a surface call for the same colony returns an empty list. Do not change surface terrain art. Do not change sim state.
**Acceptance criteria:**
- [x] Underground chambers and the royal hex get a soft radial light
- [x] Surface rendering does not gain those lights
- [x] Pan and zoom do not rebake the lights beyond the existing overlay rebuild
- [x] `lightHexes` is unit-tested
**Tests:** cd app && npx jest __tests__/camera.test.ts --watchman=false --forceExit && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** Underground chambers and the royal hex get a soft radial light; the surface does not.

## [x] COL-11 · P2 · S · Grade the map with a warm tonemap
**Status:** done
**Prompt:** The map canvas in `MapView.tsx` draws terrain and the overlay with no color grade, so the underground and the grass sit at the texture's raw contrast. Add a Skia `ColorMatrix` color filter on the transformed `Group` that contains the terrain images and the overlay picture, not on the HUD (the HUD is outside the canvas). Use this matrix and do not tune it further in this pass: contrast about 1.05, a slight warm lift in the red row (+6 on the translate column), no change to alpha. Put the 20 floats in `app/src/render/grade.ts` as `MAP_GRADE` and a one-line comment that it is a display tonemap, not a sim input. Test that in `app/__tests__/camera.test.ts` (create the file if it is not there yet): the matrix has length 20 and the last row is `0,0,0,1,0`. Skip the filter when it cannot be constructed so web without the color-filter API still draws. No new sprites and no normal maps.
**Acceptance criteria:**
- [x] The map group uses `MAP_GRADE` and the HUD does not
- [x] The matrix is exactly the one in `grade.ts` and is unit-tested
- [x] Missing color-filter support still draws the unfiltered map
**Tests:** cd app && npx jest __tests__/camera.test.ts --watchman=false --forceExit && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** The map canvas uses a warm 1.05 contrast tonemap; the HUD is outside it.

## [x] COL-12 · P2 · S · Letterbox the web build to a phone column
**Status:** done
**Prompt:** The hosted playtest at 1280×800 stretches the HUD and End Turn across the full window (`51_desktop_wide_turn1.png`). `app/` uses the same full-bleed React Native layout (`GameScreen` root and `Hud` bars are `left: 0, right: 0` with no max width), so a desktop browser does the same. On `Platform.OS === 'web'`, wrap the app content in `app/src/AppShell.tsx` (or the root view in `GameScreen` if the shell cannot see it) in a centered column with `maxWidth: 480`, `width: '100%'`, `alignSelf: 'center'`, and a `#0c0a08` backdrop on the outer page. Native iOS/Android must stay full-bleed with no max width. The map, HUD, and sheets all live inside the column so taps still line up with hexes. Do not add a desktop sidebar. Typecheck only.
**Acceptance criteria:**
- [x] Web layout is capped at 480px and centered
- [x] Native builds do not get a max width
- [x] HUD, map, and sheets share that column
**Tests:** cd app && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** Web layout is a centered 480px column; native stays full-bleed.

## [x] COL-13 · P1 · S · Log what the brood advisor queued
**Status:** done
**Prompt:** New games set `flags.auto_brood = 1` on the human colony in `app/src/sim/worldFactory.ts`. The Nest sheet has the switch, but a player who only presses End Turn never opens it. On the local web build, population still grew from 12 to 18 by turn 6 and the report only said `Hatched`, with no line that the advisor spent larvae. In `brood()` in `app/src/sim/systems/ai.ts`, when `auto_brood` queues a caste for a non-AI colony, `world.logEvent` an `info` event whose text is `Advisor queued <caste name> (hatches in N).` using the caste's display name and the brood turns. Do not log for AI colonies (their brood is not the player's advisor). Do not turn auto-brood off. Add a jest test: a `newMatch` with `makeSeats('red_ants', 2)`, one `runTurn()`, and the human colony either has a brood entry or the turn log contains `Advisor queued`. If the opening larvae cannot afford a unit, say so in the test name and assert the log is absent rather than forcing a purchase. Run `app/__tests__/aivsai.test.ts` as well so AI matches did not pick up the new log in a way that breaks winner checks (they should not, the log is text only).
**Acceptance criteria:**
- [x] A human colony with auto-brood on records an advisor line when it queues a caste
- [x] AI colonies do not get that line
- [x] Auto-brood stays on by default
- [x] AI-vs-AI winner tests still pass
**Tests:** cd app && npx jest __tests__/aivsai.test.ts __tests__/gameplay.test.ts --watchman=false --forceExit && npx tsc --noEmit
**Do not:** merge, deploy, publish
**Result:** The human advisor logs each queued caste; AI colonies do not.
