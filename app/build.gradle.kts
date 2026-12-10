plugins {
    id("com.android.application")
}

android {
    namespace = "com.kofa.glassschedule"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.kofa.glassschedule"
        minSdk = 26
        // 34, а не 35: на Android 15 с targetSdk 35 принудительно включается
        // edge-to-edge, и WebView уходит под статус-бар.
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
    }

    // Весь PWA (index.html, стили, скрипты, иконка) уходит в assets как есть
    sourceSets {
        getByName("main").assets.srcDir(rootProject.file("glass-schedule"))
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // Подпись отладочным ключом — APK можно просто установить (sideload)
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }
}

dependencies {
    // WebViewAssetLoader: отдаём локальные assets по https://appassets.androidplatform.net,
    // чтобы localStorage и остальные API работали как на обычном сайте.
    implementation("androidx.webkit:webkit:1.11.0")
}
