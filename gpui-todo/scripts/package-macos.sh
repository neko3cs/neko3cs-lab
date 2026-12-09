#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

arch="$(uname -m)"
case "$arch" in
  arm64) rust_arch=aarch64 ;;
  x86_64) rust_arch=x86_64 ;;
  *) echo "Unsupported architecture: $arch" >&2; exit 1 ;;
esac

target="$rust_arch-apple-darwin"
version="$(sed -nE 's/^version = "([0-9]+\.[0-9]+\.[0-9]+)"$/\1/p' Cargo.toml)"
[[ -n "$version" ]]
cargo build --release --locked --target "$target" --target-dir target

mkdir -p dist
stage="$(mktemp -d)"
trap 'rm -r -- "$stage"' EXIT
app="$stage/GPUI ToDo.app"
mkdir -p "$app/Contents/MacOS"
install -m 755 "target/$target/release/gpui-todo" "$app/Contents/MacOS/gpui-todo"
cat > "$app/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleExecutable</key><string>gpui-todo</string>
    <key>CFBundleIdentifier</key><string>com.neko3cs.gpuitodo</string>
    <key>CFBundleName</key><string>GPUI ToDo</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>CFBundleVersion</key><string>$version</string>
    <key>CFBundleShortVersionString</key><string>$version</string>
    <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
EOF
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
ln -s /Applications "$stage/Applications"
dmg="dist/gpui-todo-$version-macos-$rust_arch.dmg"
hdiutil create -ov -format UDZO -volname "GPUI ToDo" -srcfolder "$stage" "$dmg"
hdiutil verify "$dmg"
