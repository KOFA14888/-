plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.kofa.virtualgyro"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.kofa.virtualgyro"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildFeatures {
        viewBinding = true
    }

    buildTypes {
        release {
            // No obfuscation on purpose: the Xposed entry class must keep its name,
            // and hidden-API reflection relies on framework member names.
            isMinifyEnabled = false
            // Signed with the auto-generated debug keystore so the APK can simply be sideloaded.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")

    // Used inside the hooked app processes to lift hidden-API restrictions (framework fields / constructors)
    implementation("org.lsposed.hiddenapibypass:hiddenapibypass:4.3")

    // Xposed API stubs: compile only, provided by LSPosed at runtime
    compileOnly("de.robv.android.xposed:api:82")
}
