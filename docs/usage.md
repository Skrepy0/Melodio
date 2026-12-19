# Using Melodio

[Project home](../README.md) · [中文](chinese/usage.md)

Features described here reflect the current source code. Check the [changelog](../CHANGELOG.md) for changes included in your installed version.

## Start listening

Melodio runs on Android 7.0 or later. After installing the app:

1. Allow audio access, then choose "Scan Library" from the home screen menu.
2. Tap a song to play it. Long-press to select multiple songs and add them to a playlist, the queue, or scan exclusions.
3. Open the player to view lyrics, edit the queue, or change playback speed. Notification, lock-screen, and headset controls remain available while the app is in the background.

You can browse and play local music offline, including cached artwork and lyrics. Online search, downloads, and fetching uncached artwork or lyrics require a connection.

## Search online

Open online search from the home screen or the library search bar. In **Settings → Library & Search → Search method**, choose embedded search, the official backend, or a custom backend. Each mode saves its own source list and enabled sources.

### Embedded search

Chaquopy runs the pinned `musicdl` 2.13.4 runtime on your device. You do not need to deploy a backend or supply an API key, and you can enable any source in the bundled configuration.

Migu and FiveSing have passed search, full download, and playback tests on an arm64 Android device. Other sources are experimental and may return no usable media as upstream services change. Results appear as each source responds. If a source fails, the search skips it and keeps results from the others.

### Official backend

Enabled sources go directly to [Melodio Backend](https://github.com/Skrepy0/Melodio-Backend). The request does not check whether those sources are available locally or filter the selection. The settings list contains the backend's supported client names. FiveSing is available only in embedded search.

If you disable every official source, the request omits `music_client` and the backend uses its default.

### Custom backend

Enter your compatible backend's base URL and API key. Connections require HTTPS unless you explicitly allow plain HTTP on your LAN. Android Keystore stores the key, and configuration exports leave it out.

Press **Fetch sources** beside the list heading to open a candidate list, then select the sources to add. The **＋** button at the bottom right opens the source editor. Both entry points add to the same list: every source can be edited, removed, or toggled. New sources start enabled; fetching again preserves existing configurations and switches, including when the request fails. These entries store metadata and do not install executable adapters.

### Search limits

Advanced settings control the number of songs per source (1 to 50), search time per song (1 to 60 seconds), and total search time (1 to 600 seconds). These limits apply to all three modes. Lower limits reduce waiting but may return fewer results.

When the total time expires, the search stops and keeps any songs already received. A timeout message appears only if the search returned no songs.

## Features

### Manage your library

- Scan common formats such as FLAC, MP3, AAC, WAV, and OGG, and clean up entries for files that have been moved or deleted. Decoding support depends on the device.
- Create, rename, or delete playlists, manage songs in batches, and save favorites to the built-in "My Favorites" playlist.
- Search by title, artist, or album, including pinyin and initials. Sort songs by title, artist, date added, or date modified, or drag them into your preferred order.
- The app checks for embedded artwork first. If none is found, it searches online and caches a cover.
- Add songs to scan exclusions to keep them out of the library.

### Playback and lyrics

- Android MediaPlayer and MediaSession handle background playback, with notification, lock-screen, and wired or Bluetooth headset controls.
- Add songs to the queue, set a song to play next, remove songs, or clear the queue. Long-press and drag to reorder it.
- Play in sequence, repeat one song, or shuffle the queue. Playback settings also let you switch to a shuffle playback mode. Speed ranges from 0.5× to 2.0×.
- Lyrics scroll and highlight with playback. Online lookup supports provider fallback, automatic retries, and cache management. The native Android player can publish the current lyric to system media information; how it appears depends on the system.
- Playback pauses when headphones or Bluetooth disconnect, or when another app takes audio focus.

See the [lyrics guide](lyrics.md) for providers, retry settings, cache management, and lock-screen behavior.

### Online music and settings

- For embedded search, the official [Melodio Backend](https://github.com/Skrepy0/Melodio-Backend), or a custom backend, see [Search online](#search-online) for source settings and test status. Results depend on the mode and source. You can pause downloads and find completed tasks in download history.
- Light and dark modes can follow the system or be selected manually. Choose a custom accent color and use the interface in Simplified Chinese or English. Status and navigation bars follow the theme, and some actions provide haptic feedback.
- Export song information, playlists, settings, and other app data to JSON. You can restore a backup, but it overwrites the corresponding current data. Back up your current data first.

Backups do not include audio files or the native Android lyrics cache. Copy your music files separately when moving to another phone.
