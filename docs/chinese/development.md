# Melodio 开发指南

[项目首页](README.md) · [English](../development.md)

## 从源码构建

构建前需要安装：

- Node.js 22 或以上版本及 npm。
- Android Studio、JDK 21。
- Android SDK Platform 36。项目最低支持 API 24，编译和目标 SDK 均为 API 36。
- 用于 Chaquopy 打包的 Python 3.11。Gradle 依次检查 `CHAQUOPY_BUILD_PYTHON`、Gradle 属性 `chaquopy.buildPython`、`uv python find 3.11` 和常见安装路径。如果找不到 Python，把 `CHAQUOPY_BUILD_PYTHON` 设为 Python 3.11 可执行文件的路径。

在终端执行：

```bash
git clone https://github.com/Skrepy0/Melodio.git
cd Melodio
npm ci --legacy-peer-deps
npm run build
npx cap sync android
npm run android:open
```

安装命令与 CI 一致，因为 MediaStore 插件声明的是 Capacitor 6 的 peer 依赖，项目使用的是 Capacitor 8。

等待 Android Studio 完成 Gradle 同步，选择设备或模拟器后运行应用。首次构建需要联网下载 JavaScript 和 Gradle 依赖。Chaquopy 从仓库的 `android/python-deps/wheelhouse` 离线安装固定版本的 Python 包，其中包含各受支持 ABI 的 Android 原生 wheel。

后续只改前端时，运行 `npm run android:dev` 会构建前端、复制资源并打开 Android Studio。安装或更新 Capacitor 插件后，重新执行 `npx cap sync android`。

调试网页界面可以运行 `npm run dev`。本地扫描、原生后台播放和系统媒体控件需要在 Android 上验证。

## 开发与验证

前端使用 Vue 3、TypeScript 和 Ionic Vue 8，通过 Vite 构建、Capacitor 8 连接 Android。状态管理用 Pinia，国际化用 vue-i18n，样式用 SCSS，图标用 Iconify。

原生播放插件使用 Java、MediaPlayer 和 MediaSessionCompat。Chaquopy 在 APK 中运行 Python 3.11 和 `musicdl` 2.13.4，用于内置搜索。所有已配置来源共用同一套调度和结果规范化代码。构建时从仓库内的 wheelhouse 安装固定版本的 Python 包，不需要联网下载这些包。

在仓库根目录运行：

```bash
npm run lint
npx vue-tsc --noEmit
npm run test:unit -- --run
npm run test:release
```

其他检查：

| 检查                    | 命令                                                                     |
| ----------------------- | ------------------------------------------------------------------------ |
| 前端构建                | `npm run build`                                                          |
| 浏览器回归测试          | `npm run test:e2e`（自动启动开发服务器）                                 |
| Android 单元测试与 Lint | 在 `android/` 目录运行 `./gradlew :app:testDebugUnitTest :app:lintDebug` |

Windows PowerShell 下，Gradle 命令使用 `.\gradlew.bat` 替代 `./gradlew`。

更换公共歌词服务时，将仓库根目录的 `.env.example` 复制为 `.env.local`，修改 `VITE_METING_API_URL`，然后重启开发服务器或重新构建。这个值会打包进客户端，不能包含密钥。接口要求见[歌词指南](lyrics.md#更换公共服务)。

签名和发布 APK 的步骤见[发布指南](../releasing.md)。
