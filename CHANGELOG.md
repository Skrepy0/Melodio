# Changelog

Each release uses its matching `## [version]` section as the GitHub Release body.
Move completed entries from Unreleased into a version section before tagging.

## [Unreleased]

### ✨ Changelog

- Add "Follow System" as an option in the language settings
- Prevent enhanced LRC word-level timestamps from leaking into playback page and notification bar lyrics (@ikunabc)

## [0.1.4] - 2026-12-19

### ✨ Changelog

- Improve download management with confirmed cancellation, cancelled-history records, and clearer active-task actions; show the current-playback indicator in online search results.
- Add "Play next", "Move up", and "Move down" to each song's playback queue menu, keeping the current track and playback position when moving songs.
- Show the total duration beside the playback queue song count.
- Fix "Play next" being ignored in shuffle playback, including consecutive requests, duplicate songs, and queue reordering.
- Fix playback queue actions selecting the wrong occurrence of a repeated song.
- Render update release notes as Markdown while blocking active HTML and remote images.
- Check for app updates through public GitHub Release assets without using the GitHub API.
- Cache validated update checks and respect rate-limit retry deadlines; do not report every HTTP 403 as excessive requests.
- Stream embedded Android search concurrently with musicdl 2.13.4: return songs as each arrives, skip failed sources, and allow all configured sources to be selected (only Migu and FiveSing are device-verified for media).
- Apply the advanced search limits (songs per source, per-song allowance, total timeout) consistently to embedded, official and custom search; embedded requests are bounded per source.
- Stop streaming searches quietly when the total time limit is reached after songs have arrived; show a timeout only when no songs were returned, and keep sources that already delivered results successful even if a later upstream request times out.
- Secure custom backend secrets and improve search cancellation, partial results, and error handling.
- Publish the proposed Melodio-v1 source discovery contract in `docs/melodio-v1.md`.

## [0.1.3] - 2026-12-16

### ✨ Changelog

- Fixed a bug where playback focus caused missed pauses
- Fixed UI scrolling issues on the playback screen
- Added random mode toggle
- Optimized cover image re-decoding, invalid network requests, leftover timeout tasks, and music library traversal
- Optimized lyrics callbacks, periodic WebView progress updates, and periodic MediaSession updates to reduce background power consumption
- Added in-app checking of GitHub Release updates, APK download, and invoking the system installer
- CI verification and a signed APK release workflow based on version tags
- Unified the displayed app version with the Android version; release notes are maintained in CHANGELOG.md

## [0.1.2]

### ✨ Changelog

- Added "loop queue" — the queue wraps around automatically or stops when it ends
- Added wallpaper upload and a setting to change the interface background
- Added custom playlist covers, with support for uploading an image or picking one from the playlist's songs
- Added a cover cache to reduce the number of online cover lookups
- Automatically resumes playback on app launch (continues playing when connected)
- Added drag-to-reorder support for playlists and song lists

🔧 Improvements

- Refactored the UI and refined the interface style
- Unified native and web cover-fetching logic
- Covers are now extracted lazily on the native side and cached to disk; scanning the library no longer reads every cover up front, greatly speeding up scans
- Improved storage: covers, playlist covers, and wallpapers are now stored as files instead of base64 in localStorage; legacy data is automatically migrated and cleaned up on first launch

🐛 Fixes

- Fixed UI bugs (including drag-to-reorder, playlist cover settings, and missing covers in song lists)
- Fixed the cover display issue in the MediaSession notification
- Fixed playback bugs and song progress persistence
- Fixed `content://` album-art URIs failing to load in the WebView (`Unable to open asset URL`)
- Fixed crashes when switching tracks after the WebView was destroyed, and fixed playback restoration
- Fixed memory leaks

## [0.1.0]

### ✨ Changelog

- Added online music search and download functionality, with configurable music sources and request settings.
- Simplified data storage structure while maintaining import compatibility with older export formats.
- Optimized play queue updates and cover art retrieval logic.
- Improved WebView lifecycle management and fixed a crash vulnerability.
- Fixed memory leak issues.
- Fixed bugs related to playback data handling.
- Fixed a bug where changing playback speed would alter the playback state.
- Fixed an issue where WebView content could extend below the status bar.
- Fixed the issue of not saving the currently playing song before exit.
- Fixed display issues with the song card UI.
- Added theme color settings.

## [0.0.4]

### ✨ Changelog

- Fixed the issue where the status bar color on ColorOS systems would not properly adapt to theme changes.
- Added a song playback rate adjustment feature.
- Optimized code structure.
- Added the functionality to request permissions immediately upon app launch.
- Fixed the bug where some items in the SelectableItem component might not render correctly in selection mode.
- Fixed the bug where the player occasionally failed to play and had unstable loading during track switching, and optimized custom player plugins.
- Fixed the bug where multiple action bars could be opened simultaneously.
- Fixed the bug where the play queue would not auto-scroll during dragging.
- Fixed the bug where pause on focus loss occasionally failed to work.
- Fixed bugs related to exported file naming.

## [0.0.3]

### ✨ Changelog

- Fixed a bug where playlist switching would not update immediately.
- Organized and categorized settings items.
- Added data backup and import functionality.
- Added auto-pause when losing audio focus.

## [0.0.2]

### 🚀 New Features

- **Blacklist**: Songs added to the blacklist will be automatically excluded during library scanning.

### 🐛 Bug Fixes

- Fixed an issue where song information would update incorrectly when switching from a playing custom playlist back to the full song list.
- Fixed an issue where adding a song to favorites from the playback queue would not work.
- Added missing language translation entries.

## [0.0.1]

A clean local music player with playlist management, queue ordering, Pinyin search, dark mode, and more.

**Supports Android 7.0 (API 24) and above.**

---

## ✨ Features

- 🎵 **Local Music Scan** – Automatically scan audio files on your device, extract metadata (title, artist, album, cover)
- ▶️ **Playback Control** – Play/Pause, Previous/Next, seek bar, repeat one / sequential playback
- 📋 **Play Queue** – Drag to reorder, clear confirmation, shuffle (only shuffles from the current song onward)
- 📁 **Playlist Management** – Default "Favorites" list, create/rename/delete custom playlists, batch add songs
- 🔍 **Pinyin Search** – Supports Chinese Pinyin (full/initial) fuzzy matching (optional)
- 🌓 **Dark Mode** – Follow system or manually switch, full UI adapted to dark theme
- 🌐 **Internationalization** – Simplified Chinese / English switchable
- ⚙️ **Utilities** – Auto-pause on device disconnect, auto‑clean invalid songs, background playback support
- 📱 **Android Platform** – Built with Capacitor, foreground service, lock screen controls (Media Session)

## 🐛 Feedback

Please report issues or suggestions via [Issues](https://github.com/Skrepy0/Melodio/issues).
