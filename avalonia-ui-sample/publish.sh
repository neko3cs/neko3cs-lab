#!/usr/bin/env bash
# Windows / macOS / Linux 向けに self-contained でまとめて publish するスクリプト。
# macOS 向けは .app バンドルも作成する。
#
# 使い方:
#   ./publish.sh                 # 全 RID
#   ./publish.sh osx-arm64       # 指定 RID のみ
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT="$SCRIPT_DIR/AvaloniaUiSample/AvaloniaUiSample.csproj"
OUT_ROOT="$SCRIPT_DIR/publish"
APP_NAME="AvaloniaUiSample"

RIDS=("$@")
if [ ${#RIDS[@]} -eq 0 ]; then
  RIDS=(win-x64 win-arm64 linux-x64 linux-arm64 osx-arm64 osx-x64)
fi

create_app_bundle() {
  local rid="$1"
  local src="$OUT_ROOT/$rid"
  local bundle="$OUT_ROOT/$APP_NAME-$rid.app"

  rm -rf "$bundle"
  mkdir -p "$bundle/Contents/MacOS" "$bundle/Contents/Resources"
  cp -R "$src/." "$bundle/Contents/MacOS/"

  cat > "$bundle/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>$APP_NAME</string>
  <key>CFBundleDisplayName</key><string>Avalonia UI Sample</string>
  <key>CFBundleIdentifier</key><string>com.neko3cs.avaloniauisample</string>
  <key>CFBundleVersion</key><string>1.0.0</string>
  <key>CFBundleShortVersionString</key><string>1.0.0</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>$APP_NAME</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
PLIST

  # 未署名のままだと Apple Silicon では起動できないため ad-hoc 署名する
  if command -v codesign >/dev/null 2>&1; then
    codesign --force --deep --sign - "$bundle"
  fi
  echo "  -> $bundle"
}

for rid in "${RIDS[@]}"; do
  echo "==> publish $rid"
  # 前回の出力が残ると古いファイルが混ざるため、毎回作り直す
  rm -rf "$OUT_ROOT/$rid"
  case "$rid" in
    osx-*)
      # .app にするため単一ファイル化はしない
      dotnet publish "$PROJECT" -c Release -r "$rid" --self-contained true \
        -o "$OUT_ROOT/$rid"
      create_app_bundle "$rid"
      ;;
    *)
      dotnet publish "$PROJECT" -c Release -r "$rid" --self-contained true \
        -p:PublishSingleFile=true \
        -p:IncludeNativeLibrariesForSelfExtract=true \
        -o "$OUT_ROOT/$rid"
      # SkiaSharp / HarfBuzzSharp のネイティブ .pdb (約 100MB) は配布に不要なので削除
      rm -f "$OUT_ROOT/$rid"/*.pdb
      ;;
  esac
done

echo "完了: $OUT_ROOT"
