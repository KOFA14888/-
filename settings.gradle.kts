pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
        // Official Xposed API (compile-only stubs, real classes are provided by LSPosed at runtime)
        maven { url = uri("https://api.xposed.info/") }
    }
}

rootProject.name = "VirtualGyroscope"
include(":app")
