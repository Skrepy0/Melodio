<div align="center">

# Melodio

An offline-first music player for Android.

<img src="android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.webp" alt="Melodio app icon" width="96" height="96" />

[中文](docs/chinese/README.md) · [Documentation](docs/README.md) · [Changelog](CHANGELOG.md)

</div>

Melodio plays music stored on your phone, with playlists, synced lyrics, and background playback. You can also search, stream, and download music using embedded search or a compatible backend.

## Highlights

- Local library scanning, playlists, favorites, and pinyin search.
- Background playback with queue management, lyrics, and headset controls.
- On-device online search, an official backend, or your own compatible backend.
- Light and dark themes, custom accent colors, and Chinese / English interfaces.

Local music works offline. Online search and downloads need a connection, and source availability varies. Migu and FiveSing have been tested on a device; other embedded sources remain experimental.

## Get started

Install the APK from [GitHub Releases](https://github.com/Skrepy0/Melodio/releases) on Android 7.0 or later. Allow audio access, choose **Scan Library** from the home screen menu, and tap a song to play.

See the [user guide](docs/usage.md) for online search, playback options, and backups.

## Build from source

To build the app, install Node.js 22+, Android Studio, JDK 21, Android SDK 36, and Python 3.11.

```bash
git clone https://github.com/Skrepy0/Melodio.git
cd Melodio
npm ci --legacy-peer-deps
npm run build
npx cap sync android
npm run android:open
```

Run the app from Android Studio. See the [development guide](docs/development.md) for environment setup, Python detection, and checks.

## Feedback and license

Report bugs or suggest features through [GitHub Issues](https://github.com/Skrepy0/Melodio/issues). Include your Android version, app version, and steps to reproduce.

Licensed under the [Apache License 2.0](LICENSE).
