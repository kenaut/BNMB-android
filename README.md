# BNMB-android · 变にまび 安卓版

日语动词活用训练应用「变にまび」的安卓版本。前端沿用 Web 版（React + Vite），外层是原生 WebView 壳，所有学习资源内置在 APK 中；除「版本更新」检查外完全离线。

## 功能

- 12 种活用形训练，支持选择题与输入题，按形态分批解锁
- 词库 597 词（JLPT N5–N1），含复合动词注音
- 学习页：动词三分类教程、活用速查表、内置配套视频
- 学习进度、连续天数等数据保存在本地 `localStorage`
- 数据管理页支持 JSON 导出 / 导入（安卓端通过系统「保存到文件」选择器完成）
- 设置页「版本更新」：GitHub 与 Gitee 双镜像源检查，展示更新日志并直接下载安装

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `src/` | Web 前端源码（页面、活用引擎、题库、持久化） |
| `video.mp4` | 学习页配套视频，构建时作为资源打进 APK |
| `android/` | Android 工程（Gradle + Java WebView 壳） |
| `android/app/src/main/assets/www/` | Web 构建产物（由 `npm run build` 生成） |
| `android/app/src/main/java/com/kenaut/bnmb/MainActivity.java` | WebView 容器、视频 Range 支持、文件导入 / 导出 |
| `android/app/src/main/java/com/kenaut/bnmb/UpdateManager.java` | 版本检查、APK 下载与签名校验 |
| `android/app/build.gradle.kts` | 版本号、SDK 与签名配置 |
| `docs/ANDROID_RELEASE.md` | 正式签名、Release 构建与发布流程 |
| `.github/workflows/android-release.yml` | GitHub Actions 自动构建 Release APK |
| `apks/` | 各版本 APK 归档 |
| `release/` | 发版暂存目录（APK 副本 + 元数据 + Release 说明），不入库 |

## 构建

环境要求：Node.js 18+、JDK 17+、Android SDK（compileSdk 36）。

```bash
# 1. 安装依赖并构建 Web 资源（输出到 android/app/src/main/assets/www）
npm install
npm run build

# 2. 调试包
cd android
./gradlew assembleDebug

# 3. 正式签名 Release 包（需先配置签名，见 docs/ANDROID_RELEASE.md）
./gradlew assembleRelease
```

`android/local.properties` 需指向本机 SDK，例如：

```properties
sdk.dir=/home/web/Android/Sdk
```

> 若本机 Gradle 全局缓存异常，可让本项目使用独立缓存目录：
> `GRADLE_USER_HOME=/home/web/repos/BNMB-android/.gradle-home ./gradlew assembleDebug`
> （该目录已加入 `.gitignore`）

签名参数优先读环境变量（`BNMB_KEYSTORE_PATH` / `BNMB_KEYSTORE_PASSWORD` / `BNMB_KEY_ALIAS` / `BNMB_KEY_PASSWORD`），
其次读本地 `android/keystore.properties`。两者都被 `.gitignore` 忽略，切勿提交。

## 覆盖升级

- `applicationId` 固定为 `com.kenaut.bnmb`，并使用同一签名证书
- 每次发版在 `android/app/build.gradle.kts` 中递增 `versionCode`
- 满足以上条件的新 APK 可直接覆盖安装旧版本，本地学习进度保留

0.3.0 为 debug 签名、0.3.1 切换为正式签名，两者无法互相覆盖，迁移步骤见
[docs/ANDROID_RELEASE.md](docs/ANDROID_RELEASE.md#7-030debug-签名--031正式签名迁移)。

## 版本记录

| 版本 | versionCode | 说明 |
| --- | --- | --- |
| v1.1.0 | 16 | 同步にま币经济系统、商城与补签挑战；新增语法句意开关；扩充语法题库与形辩/活用全量数据；补齐备份与云同步墓碑 |
| v1.0.1 | 15 | 修复 v0.9.0 / v1.0.0 应用内更新安装失败（FileProvider 未配置 `files/updates`）与缓存大小显示为空；含 v1.0.0 全部内容 |
| v1.0.0 | 14 | 新增活用语法模块与 N5～N1 语法运用教程；学习页拆分「分辨与变形 / 语法与运用」；底部导航调整（活用入底部、设置移入更多）；全局背景美化；新增 iOS 26 风格液态玻璃外观（默认关闭） |
| v0.9.0 | 13 | 新增做题提示与看答案、登录同步引导与页面切换动效；更新检查支持后台自动检查、自动缓存安装包、系统通知与「下次不要提示」；更新页可选镜像；启动图适配深色模式 |
| v0.8.0 | 12 | 同步形辩训练、排行榜周期榜与连胜日历；设置页改列表式；新增每日学习提醒；修复双启动图与更新日志 Markdown 渲染 |
| v0.7.1 | 11 | 内置思源宋体与清晰图标；修复训练启动与更新日志展示 |
| v0.7.0 | 10 | 同步网页端好友、排行榜、错题本与 XP 等练习功能；改进 API 直连与本地视频播放 |
| v0.6.0 | 9 | 同步网页端云账号与云同步；修复更新页深色模式 |
| v0.5.1 | 8 | 修复深色模式状态栏颜色；新增本地 TTS 与引擎不可用指引；图标重新生成 |
| v0.5.0 | 7 | 同步网页端主题、头像、语音与练习功能；新增原生启动图并更换应用图标 |
| v0.4.0 | 6 | 学习页活用速查表改为竖屏折叠列表；动词一览支持搜索筛选；设置页新增做题偏好 |
| v0.3.2 | 5 | 新增「版本更新」：GitHub + Gitee 双镜像检查更新、展示更新日志、下载并安装 |
| v0.3.1 | 4 | 切换正式签名（JKS，alias `bnmb`），新增原生备份导出；同签名的后续版本可直接覆盖升级 |
| v0.3.0 | 3 | 同步网页版新功能：闯关/自由双模式、自选变形专练、选择题「同词干 × 错误词尾」干扰项，新增设置页 |
| v0.2.0 | 2 | 同步网页版 597 词库与首页文案；学习页视频改为本地内置，WebView 支持视频 Range 拖动 |
| v0.1.0 | 1 | 首个安卓版本，完成 Web 版迁移与移动端尺寸适配 |

## 测试

```bash
npm test                              # 单元测试（369 项）
npm run preview -- --port 4173        # 本地预览构建产物
```

## 已知限制

- 0.3.0 → 0.3.1 因签名变更必须卸载重装，需先用迁移包导出备份（详见 `docs/ANDROID_RELEASE.md`）。
- 首次通过「版本更新」安装时，需在系统设置中允许本应用「安装未知应用」。
