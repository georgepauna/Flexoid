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

android {
    namespace = "dev.flexoid.preview"
    compileSdk = 34

    defaultConfig {
        applicationId = "dev.flexoid.preview"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "0.1"
        // where the latest build of the page is published (the `preview` workflow)
        buildConfigField("String", "SITE", "\"https://georgepauna.github.io/Flexoid/preview/\"")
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
