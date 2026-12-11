#!/usr/bin/env bash
set -euo pipefail
here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
destination="${1:-$here/runtime}"
mkdir -p -- "$destination"
if [[ -e "$destination/colony-v31-web" ]]; then
  printf 'Existing Colony workspace left untouched: %s\n' "$destination/colony-v31-web"
  printf 'To extract a fresh copy, pass a new destination to this script.\n'
  exit 0
fi
unzip -q -n "$here/Colony-v31-Web-Part-1.zip" -d "$destination"
unzip -q -n "$here/Colony-v31-Web-Part-2-CanvasKit.zip" -d "$destination"
(
  cd -- "$destination/colony-v31-web"
  node --input-type=module <<'NODE'
import fs from "node:fs";
import { createHash } from "node:crypto";
const { sha256 } = JSON.parse(fs.readFileSync("SHA256-RUNTIME.json", "utf8"));
for (const [filename, expected] of Object.entries(sha256)) {
  const actual = createHash("sha256").update(fs.readFileSync(filename)).digest("hex");
  if (actual !== expected) throw new Error("v31 runtime checksum mismatch: " + filename);
}
console.log("Verified " + Object.keys(sha256).length + " v31 runtime files.");
NODE
)
printf 'Ready: %s\n' "$destination/colony-v31-web"
