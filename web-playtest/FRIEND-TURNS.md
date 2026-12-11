# Friend turns on v31

This local candidate starts at workspace commit `c65ca27`. The exact candidate revision is available with `git log -1 --format=%H -- web-playtest/edits/friend-turns.mjs`. Use [the repeatable commands](README.md#play-a-friend-checks) to compare the two versions. Neither command contacts the live site.

## What changed

- [Friend turns](edits/friend-turns.mjs) updates the sending label independently of the board. An order only changes selection or shows success after confirmation. The round report identifies the ready round. A failed connection shows automatic retry and a manual read. An expired seat stops polling.
- The controller blocks concurrent submissions and suppresses an identical second tap within 300 ms. A lost response triggers a seat read. If the server already applied the order, that read restores the paid state. A read cannot prove which tap produced a revision, so the client asks the player to check the board. It never automatically repeats an ambiguous write. The original one-time End retry still requires an explicit 409 rejection, the same turn and an unready seat.
- [Room terrain](edits/room-terrain.mjs) bounds the synchronous preview image to the known hexes and the existing margin. The change matters when scouting replaces a server placeholder. The previous client rebuilt an image covering the whole map, including the hidden area. The clip, camera, high-resolution pass, server mask and solo bounds stay intact. Gains can shrink as more of the map becomes known.
- The room Worker, simulation, permissions, revision checks, expiry policy and saved-seat keys are unchanged. On a 204, game version and map stay put. A ready seat polls after 325 ms for the first five seconds after a changed revision or foreground refresh, then after 650 ms. Active play still uses 950 ms then 2 s. Background polling stops. Retry waits grow from 900 ms to 6 s.

## Measurements

Chromium 156 with software WebGL on Linux, Python Playwright 1.62, two fresh contexts, Fire Ants and Leafcutters. The normal room opener randomizes its seed. These are individual local observations, with variation from terrain, rendering and poll timing. The slow case adds 250 ms each way to room requests. Human thinking time is excluded.

A tap starts at pointer-down. Pending is the first animation frame with the sending label present. HTTP is the successful response header at the test adapter before artificial return delay, a proxy for server acceptance. Accepted UI is the DOM update that retires the pending state after delivery. Remote refresh runs from B's successful header to A's first board WebGL draw after the new turn label. Drag runs from the first touch move to a board draw. These are browser milestones, with no measurement of physical display scanout.

All times are milliseconds. Each cell shows v31 → candidate. Each interval is rounded separately.

| Network | Action | Tap to pending frame | Pending to HTTP | Pending to accepted UI | Tap to accepted UI |
| --- | --- | ---: | ---: | ---: | ---: |
| Local | Scout move | 18 → 18 | 8 → 2 | 836 → 399 | 853 → 417 |
| Local | A ends first | 17 → 19 | 2 → 2 | 15 → 79 | 32 → 97 |
| Local | B ends second | 17 → 16 | 84 → 83 | 1192 → 493 | 1209 → 509 |
| +500 ms RTT | Scout move | 15 → 15 | 248 → 249 | 1369 → 826 | 1384 → 841 |
| +500 ms RTT | A ends first | 17 → 16 | 284 → 249 | 544 → 512 | 561 → 528 |
| +500 ms RTT | B ends second | 22 → 18 | 273 → 271 | 1569 → 863 | 1592 → 881 |

| Network | B accepted to A turn frame | B accepted to A board draw | Drag to board draw |
| --- | ---: | ---: | ---: |
| Local | 1206 → 497 | 1229 → 528 | 53 → 54 |
| +500 ms RTT | 1954 → 1071 | 1972 → 1083 | 55 → 54 |

The biggest improvement was rendering after the scouting move and the second End. The first local End took 65 ms longer in this pair, with the same pending-to-HTTP time. An earlier local run measured 32 → 31 ms for that action. Treat it as variable. Drag was similar. No sample included a rejected stale POST or time spent waiting on a human.

With negligible RTT, the short waiting interval changes ideal mean time to the next poll from 325 to about 163 ms. Request rate rises from 1.54 to 3.08 GETs/s during that window, about eight extra reads in five seconds. With 500 ms RTT the theoretical rates are 0.87 and 1.21 GETs/s because the next timeout starts after a reply. A new revision restarts the window. A long wait with no changes returns to the original rate.

## Recovery and limitations

Two rapid taps on Build Gate Barricade with the accepted response dropped produced one POST and one four-Material debit. Two unchanged polls yielded zero board draws. Disconnect, manual retry, closing A after acceptance, B ending while A was away, and opening a fresh page in A's context restored Fire Ants at Turn 2 without a write. Browser expiry checks inject a terminal 403 locally and follow an invalid invite. The separate SQLite check expires a real disposable invite and seat. No player records or active rooms were used.

The archived `release-v19-draft/verify-queued-travel.mjs` fails at line 44 on both original and candidate. The Worker simulation places the Major at q=3 where that script expects q=4. No movement rule or test expectation was changed. Physical iPhone Safari, iOS suspension and wide-area networks still need a device check. The WebKit browser download was unavailable in this environment.

## Two minutes on iPhone

1. Start `node web-playtest/web.mjs` on a computer on trusted Wi-Fi. Open `http://<computer-LAN-IP>:3000` in regular Safari. Choose **Play a friend**, pick Fire Ants and create an invite. Open the displayed link on a second device or separate browser profile and join as Leafcutters. Copy the displayed URL manually if the clipboard button is unavailable over HTTP.
2. Move a scout. Look for immediate sending feedback and a single move. Tap **End Turn** twice, using **End now** if prompted to review ants. A should say **Waiting for friend** on Turn 1. Close A's tab. End B's turn once.
3. Reopen the same address in A's original Safari profile. Choose **Play a friend → Resume last online match**. Check Fire Ants, Turn 2, the saved move and responsive dragging. Keep the server running throughout. Stopping it discards the temporary room.
