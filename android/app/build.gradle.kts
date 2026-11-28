plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "org.droidpy.app"
    compileSdk = 34

    defaultConfig {
        applicationId = "org.droidpy.app"
        minSdk = 24
        targetSdk = 28
        versionCode = System.getenv("DROIDPY_VERSION_CODE")?.toIntOrNull() ?: 1002034
        versionName = System.getenv("DROIDPY_VERSION_NAME")?.takeIf { it.isNotBlank() } ?: "1.2.34"
        ndk {
            abiFilters += listOf("arm64-v8a")
        }
    }

    signingConfigs {
        create("droidpy") {
            val customPath = System.getenv("DROIDPY_KEYSTORE_FILE")?.takeIf { it.isNotBlank() }
            val ksFile = if (customPath != null) file(customPath) else file("droidpy-debug.p12")
            if (ksFile.exists()) {
                storeFile = ksFile
                storePassword = System.getenv("DROIDPY_STORE_PASSWORD")?.takeIf { it.isNotBlank() } ?: "android"
                keyAlias = System.getenv("DROIDPY_KEY_ALIAS")?.takeIf { it.isNotBlank() } ?: "androiddebugkey"
                keyPassword = System.getenv("DROIDPY_KEY_PASSWORD")?.takeIf { it.isNotBlank() } ?: "android"
            }
        }
    }

    buildTypes {
        getByName("debug") {
            applicationIdSuffix = ".beta"
            val cfg = signingConfigs.findByName("droidpy")
            if (cfg?.storeFile?.exists() == true) signingConfig = cfg
        }
        getByName("release") {
            isMinifyEnabled = false
            val cfg = signingConfigs.findByName("droidpy")
            if (cfg?.storeFile?.exists() == true) signingConfig = cfg
        }
    }

    lint {
        disable += "ExpiredTargetSdkVersion"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    androidResources {
        noCompress += listOf("zip")
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.11.0")
}
