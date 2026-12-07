plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.roborazzi)
}

android {
    namespace = "com.igobyharshy.gatekeeper"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.igobyharshy.gatekeeper"
        minSdk = 26
        targetSdk = 36
        versionCode = 37
        versionName = "Build 37"
    }

    // One permanent key, so a new build installs over the old one (settings, accessibility and the
    // device stay). CI decrypts app/signing/gatekeeper.keystore.enc with the GATEKEEPER_KEY_PASS secret;
    // without it (forks, local builds) Android's own debug key is used and updates need an uninstall.
    val keystoreFile = file("signing/gatekeeper.keystore")
    val keyPass = System.getenv("GATEKEEPER_KEY_PASS").orEmpty()
    val permanentKey = keystoreFile.exists() && keyPass.isNotEmpty()
    if (permanentKey) {
        signingConfigs {
            create("gatekeeper") {
                storeFile = keystoreFile
                storePassword = keyPass
                keyAlias = "gatekeeper"
                keyPassword = keyPass
            }
        }
    }

    buildTypes {
        debug {
            if (permanentKey) signingConfig = signingConfigs.getByName("gatekeeper")
        }
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
    }

    testOptions {
        unitTests {
            isIncludeAndroidResources = true
            all { it.systemProperty("robolectric.pixelCopyRenderMode", "hardware") }
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
        optIn.addAll(
            "androidx.compose.material3.ExperimentalMaterial3Api",
            "androidx.compose.material3.ExperimentalMaterial3ExpressiveApi",
            "androidx.compose.foundation.layout.ExperimentalLayoutApi",
        )
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.ui.text.google.fonts)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.extended)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.datastore.preferences)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
    debugImplementation(libs.androidx.compose.ui.tooling)
    debugImplementation(libs.androidx.compose.ui.test.manifest)

    testImplementation(platform(libs.androidx.compose.bom))
    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.androidx.compose.ui.test.junit4)
    testImplementation(libs.roborazzi)
    testImplementation(libs.roborazzi.compose)
    testImplementation(libs.roborazzi.junit.rule)
}
