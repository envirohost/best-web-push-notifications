#!/usr/bin/env bash
# Builds the installable plugin zip: dist/best-web-push-notifications-<version>.zip
#
#   bin/build-zip.sh            # zip for GitHub Releases
#   bin/build-zip.sh --wporg    # zip for WordPress.org (no Update URI header)
#
# Requires: composer, npm, zip. Runs composer install (Strauss prefixing) and the SDK build.
# Set SKIP_INSTALL=1 to reuse already-installed vendor-prefixed/ and public/js/.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SLUG="best-web-push-notifications"
WPORG=0
[[ "${1:-}" == "--wporg" ]] && WPORG=1

cd "$ROOT"
VERSION="$(sed -n 's/^ \* Version: *//p' "$SLUG.php" | tr -d '[:space:]')"
[[ -n "$VERSION" ]] || { echo "Version not found in $SLUG.php" >&2; exit 1; }

if [[ "${SKIP_INSTALL:-0}" != "1" ]]; then
  composer install --no-interaction --no-progress --quiet
  ( cd sdk && npm ci --no-audit --no-fund --loglevel=error && npm run build --silent )
fi
[[ -f vendor-prefixed/autoload.php ]] || { echo "vendor-prefixed/ is missing: run composer install" >&2; exit 1; }
[[ -f public/js/bwpn-sdk.min.js && -f public/js/bwpn-sw.min.js ]] || { echo "SDK build is missing: run npm run build in sdk/" >&2; exit 1; }

BUILD="$ROOT/dist/build/$SLUG"
rm -rf "$ROOT/dist/build" && mkdir -p "$BUILD"

# Whitelist of shipped files. Tests, tooling, sdk/node_modules and vendor/ stay out.
cp -R "$SLUG.php" uninstall.php index.php readme.txt LICENSE CHANGELOG.md \
      admin external includes integration languages lib public vendor-prefixed "$BUILD/"
# Readable SDK source next to the minified build (WordPress.org requirement).
mkdir -p "$BUILD/sdk"
cp -R sdk/src sdk/package.json sdk/webpack.prod.config.js sdk/LICENSE sdk/README.md "$BUILD/sdk/"
find "$BUILD/sdk/src" -name '*.test.js' -delete
rm -f "$BUILD/vendor-prefixed/composer/installed.json"

SUFFIX=""
if [[ $WPORG -eq 1 ]]; then
  sed -i.bak '/^ \* Update URI:/d' "$BUILD/$SLUG.php" && rm -f "$BUILD/$SLUG.php.bak"
  SUFFIX="-wporg"
fi

ZIP="$ROOT/dist/$SLUG-$VERSION$SUFFIX.zip"
rm -f "$ZIP"
( cd "$ROOT/dist/build" && zip -qr -X "$ZIP" "$SLUG" )
rm -rf "$ROOT/dist/build"
echo "$ZIP"
