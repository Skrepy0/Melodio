<div align="center">

# Melodio

离线优先的 Android 音乐播放器。

<img src="../../android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.webp" alt="Melodio 应用图标" width="96" height="96" />

[English](../../README.md) · [文档索引](../README.md) · [更新日志](../../CHANGELOG.md)

</div>

Melodio 可以播放手机里的音乐，用歌单整理歌曲，支持同步歌词和后台播放。也可以通过内置搜索或兼容后端在线搜索、试听和下载音乐。

## 主要功能

- 扫描本地曲库，管理歌单和收藏，支持拼音搜索。
- 后台播放、队列管理、同步歌词及耳机按键控制。
- 内置在线搜索，也可使用官方后端或自定义兼容后端。
- 浅色 / 深色主题、自定义主题色，支持简体中文和英文。

本地音乐可以离线播放，在线搜索和下载需要网络。内置搜索的咪咕和 5sing 已在设备上测试，其余来源仍处于实验阶段，能否使用取决于上游服务。

## 开始使用

从 [GitHub Releases](https://github.com/Skrepy0/Melodio/releases) 下载 APK，安装到 Android 7.0 及以上设备。允许应用访问音频后，在首页菜单选择「扫描曲库」，再点击歌曲播放。

在线搜索、播放选项和备份说明见[使用指南](usage.md)。

## 从源码构建

需要 Node.js 22+、Android Studio、JDK 21、Android SDK 36 和 Python 3.11。

```bash
git clone https://github.com/Skrepy0/Melodio.git
cd Melodio
npm ci --legacy-peer-deps
npm run build
npx cap sync android
npm run android:open
```

在 Android Studio 中运行应用。环境配置、Python 查找方式和检查命令见[开发指南](development.md)。

## 反馈与许可证

通过 [GitHub Issues](https://github.com/Skrepy0/Melodio/issues) 反馈问题或建议。报告问题时请附上 Android 版本、应用版本和复现步骤。

本项目采用 [Apache License 2.0](../../LICENSE)。
