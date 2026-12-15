<div align="center">

<img src="android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.webp" alt="Melodio app icon" width="96" height="96" />

# Melodio

An offline-first music player for Android.

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue?style=flat-square)](LICENSE)
![Android 7.0+](https://img.shields.io/badge/Android-7.0%2B-3DDC84?style=flat-square&logo=android&logoColor=white)
![Ionic Vue 8](https://img.shields.io/badge/Ionic_Vue-8-3880FF?style=flat-square&logo=ionic&logoColor=white)

[中文](docs/chinese/README.md) · [Build from source](#build-from-source) · [Lyrics guide](docs/lyrics.md) · [Documentation](docs/README.md)

If you find Melodio useful, please give it a star ⭐. Thanks for your support!

</div>

Melodio scans audio files on your phone, organizes songs into playlists, and supports pinyin search and background playback. You can also search, stream, and download music through online services.

The player shows artwork and lyrics alongside playback controls and the queue. Common actions are also available from song lists. The interface supports light and dark modes with a custom accent color.

## Start listening

Melodio runs on Android 7.0 or later. After installing the app:

1. Allow audio access, then choose "Scan Library" from the home screen menu.
2. Tap a song to play it. Long-press to select multiple songs and add them to a playlist, the queue, or scan exclusions.
3. Open the player to view lyrics, edit the queue, or change playback speed. Notification, lock-screen, and headset controls remain available while the app is in the background.

You can browse and play local music offline, including cached artwork and lyrics. Online search, downloads, and fetching uncached artwork or lyrics require a connection.

## Build from source

Install these prerequisites:

- Node.js 22 or later and npm.
- Android Studio and JDK 21.
- Android SDK Platform 36. The minimum supported API level is 24; compile and target SDK levels are both 36.

Run in a terminal:

```bash
git clone https://github.com/Skrepy0/Melodio.git
cd Melodio
npm ci
npm run build
npx cap sync android
npm run android:open
```

Wait for Gradle sync to finish in Android Studio, select a device or emulator, and run the app. The first build needs a connection to download dependencies.

For later frontend changes, `npm run android:dev` builds the frontend, copies its assets, and opens Android Studio. Run `npx cap sync android` again after installing or updating Capacitor plugins.

Use `npm run dev` to work on the web interface. Library scanning, native background playback, and system media controls need to be checked on Android.

## Features

### Manage your library

- Scan common formats such as FLAC, MP3, AAC, WAV, and OGG, and clean up entries for files that have been moved or deleted. Decoding support depends on the device.
- Create, rename, or delete playlists, manage songs in batches, and save favorites to the built-in "My Favorites" playlist.
- Search by title, artist, or album, including pinyin and initials. Sort songs by title, artist, date added, or date modified, or drag them into your preferred order.
- Read embedded artwork first, then search online and cache a cover if none is found.
- Add songs to scan exclusions to keep them out of the library.

### Playback and lyrics

- Android MediaPlayer and MediaSession handle background playback, with notification, lock-screen, and wired or Bluetooth headset controls.
- Add songs to the queue, set a song to play next, remove songs, or clear the queue. Long-press and drag to reorder it.
- Play in sequence, repeat one song, or shuffle the queue. Playback settings also let you switch to a shuffle playback mode. Speed ranges from 0.5× to 2.0×.
- Lyrics scroll and highlight with playback. Online lookup supports provider fallback, automatic retries, and cache management. The native Android player can publish the current lyric to system media information; how it appears depends on the system.
- Playback pauses when headphones or Bluetooth disconnect, or when another app takes audio focus.

See the [lyrics guide](docs/lyrics.md) for providers, retry settings, cache management, and lock-screen behavior.

### Online music and settings

- Online search uses the `musicdl`-based [Melodio Backend](https://github.com/Skrepy0/Melodio-Backend) to search multiple sources and stream music. Downloads can be paused, and completed tasks appear in download history. Available results depend on the backend and each source.
- Light and dark modes can follow the system or be selected manually. Choose a custom accent color and use the interface in Simplified Chinese or English. Status and navigation bars follow the theme, and some actions provide haptic feedback.
- Export song information, playlists, settings, and other app data to JSON, or restore them from a backup. Restoring overwrites the corresponding current data, so make a backup first.

Backups do not include audio files or the native Android lyrics cache. Copy your music files separately when moving to another phone.

## Development and checks

The frontend uses Vue 3, TypeScript, and Ionic Vue 8, built with Vite and connected to Android through Capacitor 8. Pinia handles state, vue-i18n handles translations, SCSS provides styles, and Iconify supplies icons.

The native playback plugin uses Java, MediaPlayer, and MediaSessionCompat.

Run from the repository root:

```bash
npm run lint
npx vue-tsc --noEmit
npm run test:unit -- --run
```

Other checks:

| Check                       | Command                                                               |
| --------------------------- | --------------------------------------------------------------------- |
| Frontend build              | `npm run build`                                                       |
| Browser regression tests    | `npm run test:e2e` (starts the development server automatically)      |
| Android unit tests and Lint | Run `./gradlew :app:testDebugUnitTest :app:lintDebug` from `android/` |

In Windows PowerShell, use `.\gradlew.bat` instead of `./gradlew`.

To change the public lyrics service, copy `.env.example` to `.env.local` in the repository root and set `VITE_METING_API_URL`. Restart the development server or rebuild the app afterward. This value is bundled with the client, so do not put secrets in it. See the [lyrics guide](docs/lyrics.md#sources-and-configuration) for the API requirements.

## Documentation and feedback

- [Lyrics guide](docs/lyrics.md): settings, caching, background sync, and troubleshooting.
- [中文歌词指南](docs/chinese/lyrics.md): the lyrics guide in Chinese.
- [Documentation index](docs/README.md): user and developer documentation.
- [GitHub Issues](https://github.com/Skrepy0/Melodio/issues): report a bug or suggest a feature. For playback problems, include your Android version, app version, and steps to reproduce.

## License

Licensed under the [Apache License 2.0](LICENSE).
