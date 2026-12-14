set -eu
swiftc -swift-version 5 -target arm64-apple-macos13.0 -module-cache-path "$PWD/../swift-cache" Model.swift Rows.swift main.swift -o verify-rows
./verify-rows
