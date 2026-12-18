<div align="center">

<img src="../../android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.webp" alt="Melodio 应用图标" width="96" height="96" />

# Melodio

离线优先的 Android 音乐播放器。

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue?style=flat-square)](../../LICENSE)
![Android 7.0+](https://img.shields.io/badge/Android-7.0%2B-3DDC84?style=flat-square&logo=android&logoColor=white)
![Ionic Vue 8](https://img.shields.io/badge/Ionic_Vue-8-3880FF?style=flat-square&logo=ionic&logoColor=white)

[English](../../README.md) · [从源码构建](#从源码构建) · [歌词指南](lyrics.md) · [文档索引](../README.md)

如果 Melodio 对你有帮助，欢迎点个 Star ⭐，谢谢支持！

</div>

Melodio 可以扫描手机里的音频文件，用歌单整理歌曲，支持拼音搜索和后台播放。也可以通过内置搜索、官方后端或自定义兼容后端在线搜索、试听和下载音乐。

播放页提供封面、歌词、播放控制和队列管理，歌曲列表中也有常用操作。界面支持浅色、深色和自定义主题色。

## 开始听歌

支持 Android 7.0 及以上版本。安装后：

1. 允许应用访问音频，在首页菜单中选择「扫描曲库」。
2. 点击歌曲播放。长按可多选，再批量加入歌单、播放队列或扫描黑名单。
3. 打开播放页查看歌词，调整队列和播放速度。应用退到后台后，还能用通知栏、锁屏或耳机按键控制播放。

断网后仍可浏览本地曲库、播放音乐，已缓存的封面和歌词也能使用。在线搜索、下载，以及首次联网获取封面或歌词需要网络。

## 在线搜索

在首页或曲库搜索栏进入在线搜索，再到 **设置 → 曲库与搜索 → 搜索方式** 选择搜索运行的位置。三种模式分别保存自己的音乐源目录和启用状态。

- **内置搜索**通过 Chaquopy 在设备上直接运行固定版本的 `musicdl` 2.13.4，不需要部署后端或填写 API Key。随应用打包的配置中列出的音乐源都可以单独启用。咪咕和 5sing 已在实测的 arm64 Android 设备上通过搜索、下载和播放验证；其余音乐源仍属实验性适配，可能因上游接口变化而搜不到可用媒体。结果按来源陆续返回；某个来源失败时会跳过它，已收到的其他来源结果不会丢失。
- **官方后端**把官方目录中启用的来源直接交给 [Melodio 后端](https://github.com/Skrepy0/Melodio-Backend)，请求链路不检查来源在本地是否可用，也不做额外过滤。官方设置目录只列出后端支持的客户端名称，5sing 仅用于内置搜索，不会出现在官方目录。没有启用任何官方来源时，请求不携带 `music_client`，由后端按自身默认策略处理。
- **自定义后端**使用兼容后端的地址和 API 密钥连接自己的服务。默认要求 HTTPS，只有明确开启后才允许局域网明文 HTTP。密钥保存在 Android Keystore 中，不写入应用配置或导出数据。只有点击「获取后端音乐源」时才会请求远程目录；获取失败或响应不合法时，会保留原有列表和开关。也可以添加手工音乐源元数据，它只保存展示名称和图标，不会注册新的可执行适配器。

高级搜索设置可以调整每源歌曲数量上限（1～50 首）、单首歌曲搜索时长（1～60 秒）和搜索总时限（1～600 秒）。三项设置对内置、官方和自定义搜索都生效；时限越短，等待越少，但返回的结果也可能更少。已经收到歌曲后到达总时限，会静默停止并保留结果；只有完全没有收到歌曲时才显示超时。

## 从源码构建

构建前需要安装：

- Node.js 22 或以上版本及 npm。
- Android Studio、JDK 21。
- Android SDK Platform 36。项目最低支持 API 24，编译和目标 SDK 均为 API 36。
- 用于 Chaquopy 打包的 Python 3.11。Gradle 会依次尝试 `CHAQUOPY_BUILD_PYTHON`、Gradle 属性 `chaquopy.buildPython`、`uv python find 3.11` 和常见安装路径；自动查找失败时，请把 `CHAQUOPY_BUILD_PYTHON` 设置为 Python 3.11 可执行文件的路径。

在终端执行：

```bash
git clone https://github.com/Skrepy0/Melodio.git
cd Melodio
npm ci
npm run build
npx cap sync android
npm run android:open
```

等待 Android Studio 完成 Gradle 同步，选好设备或模拟器后运行。首次构建需要联网下载 JavaScript 和 Gradle 依赖；内置搜索所用的 Python 包（包括各受支持 ABI 的 Android 原生 wheel）已固定版本并放在项目的 `android/python-deps/wheelhouse` 中，由 Chaquopy 离线安装，不会从互联网下载 Python 包。

以后只改前端时，运行 `npm run android:dev` 即可构建前端、复制资源并打开 Android Studio。安装或更新 Capacitor 插件后，重新执行 `npx cap sync android`。

调试网页界面可以运行 `npm run dev`。本地扫描、原生后台播放和系统媒体控件需要在 Android 上验证。

## 功能

### 管理自己的曲库

- 扫描 FLAC、MP3、AAC、WAV、OGG 等常见格式，清理已移动或删除的歌曲条目。具体能否解码取决于设备。
- 创建、重命名或删除歌单，批量管理歌曲，也可以收藏到内置的「我喜欢的音乐」。
- 按歌名、歌手或专辑搜索，支持拼音和首字母匹配。歌曲可按标题、艺术家、添加时间、修改时间排序，也可以手动拖拽。
- 优先读取音频中的内嵌封面，找不到时再联网搜索并缓存。
- 不想出现在曲库中的歌曲，可以加入扫描黑名单。

### 播放与歌词

- 使用 Android MediaPlayer 和 MediaSession 实现后台播放，支持通知栏、锁屏及有线 / 蓝牙耳机的媒体按键。
- 向队列添加歌曲、设为下一首、移除歌曲或清空队列，长按拖拽可调整顺序。
- 支持顺序播放、单曲循环和打乱队列，也可以在播放设置中切换为随机播放模式。播放速度可在 0.5×～2.0× 间切换。
- 歌词随进度高亮、滚动，支持联网搜索、来源回退、自动重试和缓存管理。Android 原生层支持将当前歌词同步到系统媒体信息，显示效果取决于系统。
- 耳机或蓝牙断开、其他应用占用音频焦点时，自动暂停播放。

歌词来源、重试设置、缓存管理和锁屏显示的详细说明见[歌词指南](lyrics.md)。

### 在线音乐与日常设置

- 在线搜索既可以在设备上内置运行，也可以使用官方 [Melodio Backend](https://github.com/Skrepy0/Melodio-Backend) 或自定义兼容后端。音乐源配置和各内置来源的验证状态见[在线搜索](#在线搜索)。下载任务可以暂停，完成的任务会出现在下载记录中；能搜到哪些结果取决于所选模式和对应来源。
- 浅色 / 深色模式可以跟随系统，也可以手动选择。支持自定义主题色、简体中文和英文界面，状态栏与导航栏会适配主题，部分操作带有触觉反馈。
- 歌曲信息、歌单和设置等应用数据可以导出为 JSON，也能从备份恢复。恢复会覆盖对应的现有数据，操作前建议先备份。

备份不包含音频文件和 Android 原生歌词缓存。换手机时，记得另外复制音乐文件。

## 开发与验证

前端使用 Vue 3、TypeScript 和 Ionic Vue 8，通过 Vite 构建、Capacitor 8 连接 Android。状态管理用 Pinia，国际化用 vue-i18n，样式用 SCSS，图标用 Iconify。

原生播放插件使用 Java、MediaPlayer 和 MediaSessionCompat。内置搜索通过 Chaquopy 在 APK 中运行 Python 3.11 和 `musicdl` 2.13.4，所有已配置来源共用同一套调度和结果规范化流程。Chaquopy 的 pip 安装使用仓库内的 wheelhouse 并固定版本，不访问网络下载 Python 包。

在仓库根目录运行：

```bash
npm run lint
npx vue-tsc --noEmit
npm run test:unit -- --run
```

其他检查：

| 检查                    | 命令                                                                     |
| ----------------------- | ------------------------------------------------------------------------ |
| 前端构建                | `npm run build`                                                          |
| 浏览器回归测试          | `npm run test:e2e`（自动启动开发服务器）                                 |
| Android 单元测试与 Lint | 在 `android/` 目录运行 `./gradlew :app:testDebugUnitTest :app:lintDebug` |

Windows PowerShell 下，Gradle 命令使用 `.\gradlew.bat` 替代 `./gradlew`。

更换公共歌词服务时，将仓库根目录的 `.env.example` 复制为 `.env.local`，修改 `VITE_METING_API_URL`，再重启开发服务器或重新构建。这个配置会打包进客户端，不要在里面放密钥。接口协议见[歌词指南](lyrics.md#更换公共服务)。

## 文档与反馈

- [歌词指南](lyrics.md)：歌词设置、缓存、后台同步与常见问题。
- [文档索引](../README.md)：用户文档与开发入口。
- [Melodio-v1 协议](../melodio-v1.md)：自定义兼容后端的音乐源发现接口草案。
- [GitHub Issues](https://github.com/Skrepy0/Melodio/issues)：反馈问题或提出功能建议。播放有问题时，请附上 Android 版本、应用版本和复现步骤。

## 许可证

本项目采用 [Apache License 2.0](../../LICENSE)。
