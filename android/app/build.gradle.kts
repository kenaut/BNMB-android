import com.android.build.gradle.api.ApkVariantOutput
import java.io.FileInputStream
import java.util.Properties

plugins {
    id("com.android.application")
}

// 正式签名信息：优先读环境变量（CI 用），其次读本地 keystore.properties（已被 .gitignore 忽略）
val keystoreProperties = Properties()
val keystorePropertiesFile = rootProject.file("keystore.properties")
if (keystorePropertiesFile.exists()) {
    FileInputStream(keystorePropertiesFile).use { keystoreProperties.load(it) }
}

fun signingValue(propertyKey: String, envKey: String): String? =
    System.getenv(envKey)?.takeIf { it.isNotBlank() }
        ?: keystoreProperties.getProperty(propertyKey)?.takeIf { it.isNotBlank() }

val releaseStoreFile = signingValue("storeFile", "BNMB_KEYSTORE_PATH")
val releaseStorePassword = signingValue("storePassword", "BNMB_KEYSTORE_PASSWORD")
val releaseKeyAlias = signingValue("keyAlias", "BNMB_KEY_ALIAS")
val releaseKeyPassword = signingValue("keyPassword", "BNMB_KEY_PASSWORD")
val hasReleaseSigning = !releaseStoreFile.isNullOrBlank() &&
    !releaseStorePassword.isNullOrBlank() &&
    !releaseKeyAlias.isNullOrBlank() &&
    !releaseKeyPassword.isNullOrBlank()

// Beta 测试包专用版本：与正式版独立（随机生成），便于多版本并存测试；正式版不受影响
// 版本号刻意低于当前正式版（0.9.0），用于实测后台检查、更新弹窗与缓存安装流程
val betaVersionCode = 947320
val betaVersionName = "0.7.9-beta.320"

android {
    namespace = "com.kenaut.bnmb"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.kenaut.bnmb"
        minSdk = 24
        targetSdk = 34
        versionCode = 13
        versionName = "0.9.0"
        manifestPlaceholders["appLabel"] = "变にまび"
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                // storeFile 支持绝对路径；相对路径以 android/ 为基准
                storeFile = rootProject.file(releaseStoreFile!!)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // 未配置签名时产出 app-release-unsigned.apk，Debug 构建不受影响
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
        // 测试包：与正式版共存（独立包名 + 应用名），复用正式签名，可直接安装；不发版
        create("beta") {
            initWith(getByName("release"))
            applicationIdSuffix = ".beta"
            manifestPlaceholders["appLabel"] = "变にまび Beta"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

// 正式版输出文件名按历史模板：BNMB_android-v<versionName>.apk
android.applicationVariants.all {
    if (buildType.name == "release") {
        outputs.all {
            (this as ApkVariantOutput).outputFileName = "BNMB_android-v${versionName}.apk"
        }
    }
}

// 仅对 beta 变体覆盖版本号（正式版 versionCode=12 / versionName=0.8.0 保持不变）
androidComponents {
    onVariants(selector().withBuildType("beta")) { variant ->
        variant.outputs.forEach { output ->
            output.versionCode.set(betaVersionCode)
            output.versionName.set(betaVersionName)
        }
    }
}

dependencies {
    // 以 https 虚拟域名托管本地 assets，避免 file:// 下 ES Module/localStorage 的兼容问题
    implementation("androidx.webkit:webkit:1.12.1")
    // FileProvider：把下载好的更新包以 content:// 交给系统安装器
    implementation("androidx.core:core:1.13.1")
}
