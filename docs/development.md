# Developing Melodio

[Project home](../README.md) · [中文](chinese/development.md)

## Build from source

Install these prerequisites:

- Node.js 22 or later and npm.
- Android Studio and JDK 21.
- Android SDK Platform 36. The minimum supported API level is 24; compile and target SDK levels are both 36.
- Python 3.11 for Chaquopy packaging. Gradle checks `CHAQUOPY_BUILD_PYTHON`, then the `chaquopy.buildPython` Gradle property, `uv python find 3.11`, and common installation paths. If Gradle cannot find Python, set `CHAQUOPY_BUILD_PYTHON` to a Python 3.11 executable.

Run in a terminal:

```bash
git clone https://github.com/Skrepy0/Melodio.git
cd Melodio
npm ci --legacy-peer-deps
npm run build
npx cap sync android
npm run android:open
```

The install command matches CI because the MediaStore plugin declares Capacitor 6 peer dependencies and this project uses Capacitor 8.

In Android Studio, wait for Gradle sync, select a device or emulator, and run the app. The first build downloads JavaScript and Gradle dependencies. Chaquopy installs pinned Python packages offline from `android/python-deps/wheelhouse`, including Android-native wheels for the supported ABIs.

For later frontend changes, `npm run android:dev` builds the frontend, copies its assets, and opens Android Studio. Run `npx cap sync android` again after installing or updating Capacitor plugins.

Use `npm run dev` to work on the web interface. Test library scanning, native background playback, and system media controls on Android.

## Development and checks

The frontend uses Vue 3, TypeScript, and Ionic Vue 8. Vite builds it, and Capacitor 8 connects it to Android. State management uses Pinia; translations use vue-i18n. Styles use SCSS, and icons come from Iconify.

The native playback plugin uses Java, MediaPlayer, and MediaSessionCompat. Chaquopy runs Python 3.11 and `musicdl` 2.13.4 inside the APK for embedded search. All configured sources share the same dispatch and result normalization code. The build installs pinned Python packages from the bundled wheelhouse without downloading them.

Run from the repository root:

```bash
npm run lint
npx vue-tsc --noEmit
npm run test:unit -- --run
npm run test:release
```

Other checks:

| Check                       | Command                                                               |
| --------------------------- | --------------------------------------------------------------------- |
| Frontend build              | `npm run build`                                                       |
| Browser regression tests    | `npm run test:e2e` (starts the development server automatically)      |
| Android unit tests and Lint | Run `./gradlew :app:testDebugUnitTest :app:lintDebug` from `android/` |

In Windows PowerShell, use `.\gradlew.bat` instead of `./gradlew`.

To use a different public lyrics service, copy `.env.example` to `.env.local` in the repository root and set `VITE_METING_API_URL`. Restart the development server or rebuild the app. The client includes this value in its bundle, so it must not contain secrets. The [lyrics guide](lyrics.md#sources-and-configuration) describes the required API.

For signing and publishing an APK, see the [release guide](releasing.md).
