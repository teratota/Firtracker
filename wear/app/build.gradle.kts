plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Même identifiant et même clé de signature que l'appli du téléphone : obligatoire pour que
// le Data Layer de Wear OS relie les deux applis.
val keystorePath = System.getenv("FITTRACKER_KEYSTORE") ?: "../../android/app/debug.keystore"

android {
    namespace = "com.fittracker.wear"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.fittracker.app"
        minSdk = 30
        targetSdk = 34
        versionCode = (System.getenv("WEAR_VERSION_CODE") ?: "1").toInt()
        versionName = System.getenv("WEAR_VERSION_NAME") ?: "1.0.0"
    }

    signingConfigs {
        create("shared") {
            storeFile = file(keystorePath)
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("shared")
        }
        debug {
            signingConfig = signingConfigs.getByName("shared")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.wear.compose:compose-material:1.4.0")
    implementation("androidx.wear.compose:compose-foundation:1.4.0")
    implementation("androidx.wear.compose:compose-navigation:1.4.0")
    implementation("com.google.android.gms:play-services-wearable:18.2.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")
}
