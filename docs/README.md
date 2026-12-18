# Melodio documentation

| Document                             | Purpose                                                              |
| ------------------------------------ | -------------------------------------------------------------------- |
| [Project README](../README.md)       | Features, requirements, build and validation                         |
| [中文 README](chinese/README.md)     | 中文项目介绍与构建说明                                               |
| [Changelog](../CHANGELOG.md)         | Released changes and upgrade notes                                   |
| [Release guide](releasing.md)        | Maintainer checklist for versioning and publishing a release         |
| [Lyrics guide](lyrics.md)            | Lyrics settings, providers, caching, MediaSession and implementation |
| [Melodio-v1 protocol](melodio-v1.md) | Proposed music source discovery contract for custom backends         |
| [中文歌词指南](chinese/lyrics.md)    | 歌词使用、缓存管理、后台同步与排查                                   |
| [Agent instructions](../AGENTS.md)   | Repository working rules and contributor/automation references       |

Repository layout:

- `src/views/`: playback and settings screens.
- `src/utils/`: lyrics loading, cache management and native audio bridge.
- `src/stores/`: persisted settings and playback state.
- `android/app/src/main/java/com/skrepy/melodio/plugins/`: native playback, lyric repository and MediaSession integration.
- `tests/unit/` and `tests/e2e/`: frontend unit and browser regression tests.
- `android/app/src/test/`: native JVM tests.
- `docs/agents/`: engineering workflow and domain guidance referenced by `AGENTS.md`, separate from user documentation.

Design notes, product drafts, specifications, probe records, implementation plans and other local working documents are intentionally ignored and are not published with the repository. This index lists only the tracked documentation that is useful to users, contributors and maintainers.

Local configuration belongs in `.env.local`; copy the tracked `.env.example` as a starting point. Build output, dependency directories, test screenshots, coverage and logs are generated artifacts and are ignored as well.
