#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
app="$PWD/随声提词.app"
cache="$PWD/../swift-cache"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$cache"
cp Info.plist "$app/Contents/"
cp AppIcon.icns "$app/Contents/Resources/Suisheng.icns"
cp Suisheng.png "$app/Contents/Resources/"
swiftc -parse-as-library -swift-version 5 -target arm64-apple-macos13.0 -module-cache-path "$cache" -O Model.swift Rows.swift Studio.swift -o "$app/Contents/MacOS/BitStudyTeleprompter"
codesign --force --sign - "$app"
codesign --verify --strict --deep "$app"
