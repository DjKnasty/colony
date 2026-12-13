# Colony on iPhone

The Godot vertical slice starts a two-colony match on first launch and resumes the local autosave on later launches. Tap a hex to inspect it, drag to pan, pinch to zoom, switch layers with the bottom-left button, and tap **End Turn** to resolve a turn. Foraging and brood use the slice's existing autopilot.

## Export the Xcode project

1. Use a Mac with Xcode 26 or newer and the iOS SDK required by App Store Connect. Open Xcode once to install its components. Select it under **Xcode → Settings → Locations → Command Line Tools**. Check the active versions with the commands below. [Apple's current upload requirements](https://developer.apple.com/news/upcoming-requirements/)
2. Install the standard **Godot 4.3 stable** editor. Under **Editor → Manage Export Templates**, install **4.3.stable**. Standard GDScript templates include the device library. [Godot 4.3 downloads](https://godotengine.org/download/archive/4.3-stable/)
3. From the repository root, export into a fresh directory outside the checkout. These commands assume the editor is installed at `/Applications/Godot.app`.

```bash
xcodebuild -version
xcrun --sdk iphoneos --show-sdk-version
GODOT=/Applications/Godot.app/Contents/MacOS/Godot
"$GODOT" --version
out="$(mktemp -d)/Colony-iOS"
mkdir -p "$out"
"$GODOT" --headless --path . --import
"$GODOT" --headless --path . --export-release iOS "$out/Colony.xcodeproj"
open "$out/Colony.xcodeproj"
```

Keep the generated project, game pack, XCFrameworks and asset directories together. The preset targets arm64 iPhones in portrait, with bundle ID `com.djknasty.colony` and deployment target iOS 12.0, the floor in Godot 4.3's official device template. The SDK used to build and Apple's current minimum OS for the TestFlight client have separate requirements.

The **iPhone archive** pull-request check repeats the export on macOS, exercises the exported game pack, and runs the following build from the export directory. It needs no Apple account.

```bash
xcodebuild -project Colony.xcodeproj -scheme Colony -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$PWD/Colony.xcarchive" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO archive
```

## Sign and upload to TestFlight

1. Use an active Apple Developer Program membership with access to Certificates, Identifiers & Profiles and App Store Connect. In the developer account, register an **explicit App ID** for `com.djknasty.colony` under **Identifiers → + → App IDs → App**. If the ID already belongs to your team, use that record. [Apple identifier registration](https://developer.apple.com/help/account/identifiers/register-an-app-id/)
2. In **App Store Connect → Apps → + → New App**, choose **iOS**, a name and primary language, the matching bundle ID, and a unique SKU. An Account Holder, Admin or App Manager can create the record. [Create an app record](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app/)
3. Add your Apple account under **Xcode → Settings → Accounts**. In the exported project's **Colony target → Signing & Capabilities**, choose **All** configurations, enable **Automatically manage signing**, and select your developer team. This replaces the ten-zero placeholder Godot needs to generate an unsigned project. Confirm the bundle identifier. If Xcode reports conflicting signing settings, set **Build Settings → Code Signing Identity → Release → Any iOS SDK** to **Apple Development** for automatic signing. Allow Xcode to manage the profile. Organizer selects the distribution identity for upload.
4. The preset starts at marketing version `0.1.0` and build `1`. Before each subsequent upload, increase `application/version` in the iOS preset and re-export to a fresh directory. Set `application/short_version` to change the marketing version. Reapply your team after exporting, or set your real Team ID in the local preset before export.
5. Select scheme **Colony** and **Any iOS Device (arm64)**. Choose **Product → Archive**. In **Window → Organizer → Archives**, select that signed archive, then **Distribute App → App Store Connect → Upload**. Use automatic distribution signing, review the bundle ID, version and build, and upload. [Upload builds](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/)
6. In **App Store Connect → Apps → Colony → TestFlight**, wait for processing, complete any export compliance questions, and add the build to an internal testing group. Invite the tester and open the invitation in TestFlight on the iPhone. External groups may require Beta App Review. [TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)

## On-device checks and install requirements

- Install the signed build while online. Switch to Airplane Mode and cold-launch. The first screen should show the map and resources. Supabase configuration and cached login state are ignored in this build. No lobby, third-party native plugins, or camera, microphone, photo or location permissions are needed.
- Check both HUD rows clear the notch or Dynamic Island and the home indicator. Tap, drag, pinch, change layers and end two turns. Confirm the turn number and resources update.
- Background the app during turn resolution, terminate it after it has entered the background, and relaunch. The interrupted turn should finish once. Background it again between turns and check that the turn number is preserved.
- The game reads bundled definitions and art from `res://` and writes its autosave to `user://saves/autosave.json` in the app sandbox. Device installation requires signing, provisioning and access to the matching App Store Connect record. CI produces an unsigned compilation check. Only a signed device run verifies touch, safe-area layout, rendering and iOS lifecycle behavior on the phone.
