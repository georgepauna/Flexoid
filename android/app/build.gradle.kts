import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The page the shell shows is built by `npm run build:preview` into dist-preview/ and goes into the APK as its
// first copy: what runs before any update has been fetched, and offline.
val site = rootProject.layout.projectDirectory.dir("../dist-preview")
val siteAssets = layout.buildDirectory.dir("site-assets")
val syncSite = tasks.register<Sync>("syncSite") {
    from(site)
    into(siteAssets.map { it.dir("site") })
}

// The app's permanent key, which is never in git: android/build_apk.sh says where its folder is (`-PkeyFolder=…`). Without
// it a debug build gets the machine's own debug key, and a release build is not signed.
val keyFolder = (findProperty("keyFolder") as String?)?.let { file(it) }
val key = Properties().apply { keyFolder?.resolve("signing.properties")?.inputStream()?.use { load(it) } }

android {
    namespace = "dev.flexoid.preview"
    compileSdk = 34

    defaultConfig {
        applicationId = "dev.flexoid.preview"
        minSdk = 26
        targetSdk = 34
        versionCode = 3
        versionName = "0.3"
        // where the latest build of the page is published (the `preview` workflow)
        buildConfigField("String", "SITE", "\"https://georgepauna.github.io/Flexoid/preview/\"")
    }
    if (keyFolder != null) {
        signingConfigs.create("permanent") {
            storeFile = keyFolder.resolve(key.getProperty("storeFile"))
            storeType = "pkcs12"
            storePassword = key.getProperty("storePassword")
            keyAlias = key.getProperty("keyAlias")
            keyPassword = key.getProperty("storePassword")
        }
        buildTypes.configureEach { signingConfig = signingConfigs["permanent"] }
    }
    buildFeatures { buildConfig = true }
    sourceSets["main"].assets.srcDir(siteAssets)
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

tasks.named("preBuild") { dependsOn(syncSite) }
