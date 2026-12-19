# Melodio documentation

## Using the app

- [Project home](../README.md) / [中文首页](chinese/README.md): introduction and quick start.
- [User guide](usage.md) / [中文使用指南](chinese/usage.md): library, playback, online search, and backups.
- [Lyrics guide](lyrics.md) / [中文歌词指南](chinese/lyrics.md): providers, caching, background sync, and troubleshooting.
- [Changelog](../CHANGELOG.md): released changes and upgrade notes.

## Development

- [Development guide](development.md) / [中文开发指南](chinese/development.md): prerequisites, source builds, and checks.
- [Release guide](releasing.md): signing, versioning, and publishing.
- [Melodio-v1 protocol](melodio-v1.md): proposed music-source discovery contract for custom backends.
- [Source display-name rules](source-display-name.md): the multilingual input format and persistence rules for custom music-source names.
- [Agent instructions](../AGENTS.md): repository working rules.

Repository layout:

- `src/views/`: playback and settings screens.
- `src/utils/`: lyrics loading, cache management and native audio bridge.
- `src/stores/`: persisted settings and playback state.
- `android/app/src/main/java/com/skrepy/melodio/plugins/`: native playback, lyric repository and MediaSession integration.
- `tests/unit/` and `tests/e2e/`: frontend unit and browser regression tests.
- `android/app/src/test/`: native JVM tests.
- `docs/agents/`: workflow and domain guidance for agents, referenced by `AGENTS.md`.

Git ignores local working documents, including design notes, product drafts, specifications, probe records, and implementation plans. These are not published with the repository; the documentation linked here is tracked in Git.

Copy the tracked `.env.example` to `.env.local` for local configuration. Git also ignores build output, dependency directories, test screenshots, coverage reports, and logs.
