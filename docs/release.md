# Releasing

## Every release

1. Update the version in three places:
   - `best-web-push-notifications.php`: `Version:` header and `BWPN_VERSION`
   - `readme.txt`: `Stable tag:` (and `Tested up to:` for a new WordPress version)
   - `CHANGELOG.md` and the `== Changelog ==` section of `readme.txt`
2. Commit, then tag and push:

   ```
   git tag v2.0.1
   git push origin main v2.0.1
   ```

3. GitHub Actions (`.github/workflows/release.yml`) checks that the tag,
   `Version` and `Stable tag` match, builds the zips, and creates the GitHub
   Release with `best-web-push-notifications-<version>.zip` attached.

To build locally instead: `bin/build-zip.sh` (GitHub zip) or
`bin/build-zip.sh --wporg` (WordPress.org zip, without the `Update URI`
header). Both land in `dist/`.

## Before the first WordPress.org submission

1. Create or sign in to a WordPress.org account and turn on two-factor
   authentication (required for committers). Put that username in
   `Contributors:` in `readme.txt` (currently `envirohost`).
2. Build the WordPress.org zip and run the official
   [Plugin Check](https://wordpress.org/plugins/plugin-check/) plugin on it.
   Status on 2026-12-14: no errors on WordPress 7.2.
3. Submit the zip at
   [wordpress.org/plugins/developers/add](https://wordpress.org/plugins/developers/add/).
   Expect a review email within a few weeks; reply from the same account.
4. Have a fallback name ready in case the reviewers question "Best" in the
   name. The slug cannot be changed after approval.
5. Listing images are in `.wordpress-org/` (copied to SVN `assets/` on
   deploy); replace them with your own artwork if you like: `banner-772x250.png`, `banner-1544x500.png`, `icon-128x128.png`,
   `icon-256x256.png`, and `screenshot-1.png` ... `screenshot-4.png` matching
   the `== Screenshots ==` captions in `readme.txt`.

## After WordPress.org approval

In the GitHub repository settings:

- **Secrets and variables > Actions > Secrets**: add `SVN_USERNAME` (your
  WordPress.org username) and `SVN_PASSWORD` (your WordPress.org SVN
  password from your profile page).
- **Variables**: add `WPORG_DEPLOY` = `true`.

From then on, every `v*` tag also deploys to WordPress.org SVN (`trunk`,
`tags/<version>`, `assets`). Sites update through the normal WordPress
updates screen.
