# Colony playtest guide

A short checklist for playtest sessions (Thomas + sewperent). Takes ~20 minutes per game.

## 1. Open the game (iPhone or Android, Expo Go)

1. Install **Expo Go** from the App Store / Play Store (it must support SDK 58; update it if it says otherwise).
2. Scan the QR code with the iPhone **Camera** app (Android: scan from inside Expo Go):
   - QR image: `colony-shots/playtest_qr.png` (ask Thomas for it)
   - or open this link on the phone:
     `exp://u.expo.dev/b8a88229-4073-4375-9cdc-a45a5e8bee2e?runtime-version=exposdk%3A58.0.0&channel-name=playtest`
3. The first load downloads the game (~10 MB) and takes a few seconds. After that it starts from cache.

This link points at the **`playtest` EAS Update channel**. It doesn't depend on anyone's computer
being on, and it always loads the newest published build. To get a new build, close Expo Go fully
(swipe it away) and open the link again.

Fallback only (needs the dev box running): the live dev server `exp://c-djknasty-5lnuxt-mx44iqq98qnkffbx.on.expo.app`.

### Publishing a new build (dev)

```
cd app
npm run publish:playtest -- "what changed"
```

This runs `eas update --channel playtest` as the `djknasty` Expo account. The link and QR code stay the same.

## 2. What to try

Start: **Main menu → New game**. Choose how many colonies (2–5, default 4), the AI aggression
(Easy / Normal / Hard), and your faction.

Please cover these:

- [ ] **One game on Easy with 4 colonies.** Does it feel winnable? When did the first AI attack arrive?
- [ ] **One game on Normal** as a different faction. Try every faction across the session:
      Red (balanced), Leafcutters (farmers), Sugar (spies that raid pantries), Army (nomadic raiders, no chambers), Bullet (glass-cannon Strikers).
- [ ] **Movement:** tap your stack, then a highlighted hex. Try split selection with the caste chips in the unit panel.
- [ ] **Nest (⬇ Nest / 🐜 Nest):** raise brood, dig a tunnel, build a chamber. Does the new tunnel show on the map right away?
- [ ] **Combat:** tap a red-ringed enemy and read the odds preview. Then attack. Does the result match the preview?
- [ ] **Research (💡):** pick a tech and watch the progress bar.
- [ ] **End Turn speed:** it should take about 1 second. Note any freeze longer than 2 seconds.
- [ ] **Map load:** a blurry map should show within a few seconds, then sharpen. Note how long it takes on your phone.
- [ ] **Save/resume:** use Menu → Save & main menu → Continue, and kill the app mid-game and reopen it. Is everything still there?
- [ ] Play to the end (win or lose). Check whether the end screen makes sense.

## 3. What to report

Open **☰ Menu**. The bug-report line at the bottom looks like this:

```
build 9b310cf · seed 36562 · turn 14 · 4 colonies · AI normal · Red Ants · ios
```

Tap **Share bug info** (or screenshot the menu) and send it along with:

1. What you did (the taps), what you expected, and what happened.
2. A screenshot or screen recording if you can.
3. For crashes: whether the "Something broke" screen appeared, and the error text on it.

Also worth sending:

- **Feel:** was anything confusing? Were there dead buttons, or text too small to read?
- **Balance:** which faction felt too strong or too weak, and when did the game get decided?
- **Performance:** your phone model, the map load time, and any stutter while panning or zooming.

## 4. Known rough edges

- The full-resolution map finishes in the background (blurry → sharp). On older phones this can take 15–20 s; the game is playable meanwhile.
- Multiplayer/cloud sync is not part of this playtest. Games are single-player against AI, saved on the device.
- Balance is tuned with AI-vs-AI games only (see `app/bench/balance-after.md`). Human play will differ, and we want to hear how.
- In 1v1 duels Sugar and Red win more often than Leafcutters and Army. Free-for-alls with 3–5 colonies are more even.
