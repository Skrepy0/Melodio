# Release and App Updates

The sole editing source for release notes is `CHANGELOG.md` in the repository root. The Release workflow writes the corresponding `## [version]` section into both the Release body and the optional `notes` field in `update.json`. The app renders these notes as Markdown, with raw HTML and remote images disabled. HTTP(S) links open through the system browser.

Update checks read `https://github.com/Skrepy0/Melodio/releases/latest/download/update.json` directly, without the GitHub REST API or an embedded token. The manifest supplies the version, package size, SHA-256, and optional notes; APK and release-page URLs are pinned to that version in this repository. Older manifests without notes remain supported. The complete UTF-8 manifest must fit within 65,536 bytes. Validated checks are cached for five minutes within the app process; server rate-limit deadlines are respected.

## Initial Setup

1. Confirm the already-distributed official APKs: use `aapt dump badging old.apk` from Android build-tools to check the actual versionCode, and `apksigner verify --print-certs old.apk` to check the certificate SHA-256. **Do not infer the old version's values from the source code.**
2. Keep the original release keystore and back it up securely and separately. The new APK must be signed with the original certificate.
3. Set the repository Actions variable `LEGACY_VERSION_CODE` to the maximum value among historically distributed APKs. This is a permanently retained historical lower bound; the workflow also checks existing stable releases that have an update.json.
4. Set the following values in repository Actions secrets. No need to pre-create a GitHub Environment named release:

| Secret                    | Content                                            |
| ------------------------- | -------------------------------------------------- |
| `RELEASE_KEYSTORE_BASE64` | Base64 of the original keystore                    |
| `RELEASE_STORE_PASSWORD`  | keystore password                                  |
| `RELEASE_KEY_ALIAS`       | original signing alias                             |
| `RELEASE_KEY_PASSWORD`    | original signing private key password              |
| `RELEASE_CERT_SHA256`     | certificate SHA-256 of the old APK, colons allowed |
| `API_SECRET`              | native music API signing config, if used           |

5. Verify that the Actions GITHUB_TOKEN can write to Releases as declared by the workflow; restrict tag push permissions and configure branch protection on main requiring CI to pass. If manual release approval is needed, you may add a protected Environment yourself.
6. Adjust `VERSION_CODE` in `android/version.properties` to an integer greater than all the values above. The currently introduced value is 2 and **does not represent a confirmed online version baseline**.

## Every Release

1. Update the version in package.json and package-lock.json; the Android versionName reads it automatically.
2. Increment VERSION_CODE; it must not be changed again when rerunning the same build. The display version only supports stable `X.Y.Z`.
3. Move the Unreleased entries in CHANGELOG into the single `## [X.Y.Z] - YYYY-MM-DD` section, with at least one content-bearing list item. Do not write unreleased features into old version sections.
4. Locally run `npm run test:release`, `npm run test:unit -- --run`, `npm run lint`, `npm run build`, `npm run test:e2e`, and after syncing, run the Android checks.
5. After merging into main, create and push a `vX.Y.Z` tag for that commit. The Release workflow first runs CI on the same commit, then verifies that the commit belongs to main and validates the version and the old-version lower bound.
6. After APK signing and identity verification pass, upload the APK, update.json, and SHA256SUMS to a draft; publish only after all uploads succeed. A certificate mismatch or missing credentials fails the workflow directly.

The workflow does not overwrite any existing Release (including leftover drafts). If an upload is interrupted, inspect the draft and artifacts; the maintainer confirms and handles the draft before rerunning. Do not overwrite published installers or move already-released tags. The workflow uses pinned Actions SHAs; re-verify the official repository commits when upgrading.

## Local Official Build

Configure in the git-untracked `android/signing.properties`:

```properties
RELEASE_STORE_FILE=D:/path/to/existing-release.jks
RELEASE_STORE_PASSWORD=<existing password>
RELEASE_KEY_ALIAS=<existing alias>
RELEASE_KEY_PASSWORD=<existing key password>
```

Environment variables with the same names may also be used to override. Debug builds do not require any release credentials. API_SECRET is read from an environment variable or the original android/local.properties. Do not commit the keystore, passwords, or signing properties to the repository.

## Update Boundaries and Acceptance

- Manually check for the latest stable version; no automatic downloads, no hot updates.
- APK downloads execute on a native thread, use system TLS verification, and are restricted to GitHub download sources and redirects.
- The private update directory is isolated from the song media library; retry is possible after cancellation or process interruption, with no guarantee of background keep-alive or resumable downloads.
- Before installation, verify SHA-256, size, package name, version, minimum system version, and current signing certificate; key replacement and certificate rotation are not supported in this phase.
- The APK is handed to the system installer only after the user taps. After returning from the "install from this source" authorization settings, tap install again to continue. "System installer opened" does not mean installation succeeded.
- If the already-distributed old version lacks the update feature, the first time requires manually installing a version containing the updater over it; only subsequent versions can be updated in-app.
- Before release, perform an overwrite upgrade using a real old APK and verify playlists, settings, playback, and authorization flows; Debug test packages are signed differently from official release packages and cannot substitute for this acceptance.

## Clean Install Dependencies

The original MainActivity uses `Bridge.isRendererDestroyed` to prevent executing JS after the renderer is destroyed. `scripts/capacitor-patch.mjs` reproduces this existing patch during npm postinstall; it fails explicitly if upstream anchor changes are detected. CI does not rely on manually edited node_modules on a developer machine.
