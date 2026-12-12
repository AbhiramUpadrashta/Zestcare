plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "com.mrzestaro.zestcare"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.mrzestaro.zestcare"
        minSdk = 24
        targetSdk = 34
        versionCode = (System.getenv("ZC_VERSION_CODE") ?: "1").toInt()
        versionName = System.getenv("ZC_VERSION") ?: "1.0.0"
    }
    signingConfigs {
        create("release") {
            storeFile = file("../zestcare.jks")
            storePassword = System.getenv("ZC_KS_PASS") ?: ""
            keyAlias = "zestcare"
            keyPassword = System.getenv("ZC_KS_PASS") ?: ""
        }
    }
    buildTypes { release { isMinifyEnabled = false; signingConfig = signingConfigs.getByName("release") } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
}
