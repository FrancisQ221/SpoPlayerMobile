const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
} = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

const PROGUARD_KEEP_BLOCK = `
# SpoPlayer: keep MediaSession -> RN bridge callable via reflection under R8
-keep class com.spoplayer.mobile.widgets.SpoPlayerWidgetsModule { *; }
-keep class com.spoplayer.mobile.widgets.SpoPlayerWidgetsModule$Companion { *; }
-keepclassmembers class expo.modules.audio.service.AudioControlsService { *; }
-keepclassmembers class expo.modules.audio.service.AudioMediaSessionCallback { *; }
`;

const GRADLE_PROPS_OVERRIDES = {
  "android.enableMinifyInReleaseBuilds": "true",
  "android.enableShrinkResourcesInReleaseBuilds": "true",
  "android.enablePngCrunchInReleaseBuilds": "true",
  "expo.gif.enabled": "false",
  "expo.webp.enabled": "true",
  "expo.webp.animated": "false",
  "expo.useLegacyPackaging": "true",
  "EX_DEV_CLIENT_NETWORK_INSPECTOR": "false",
};

function setGradleProp(props, key, value) {
  const existing = props.find((p) => p.type === "property" && p.key === key);
  if (existing) {
    existing.value = value;
  } else {
    props.push({ type: "property", key, value });
  }
}

const ABI_SPLITS_BLOCK = `
    // SpoPlayer: Generate per-ABI release APKs to cut download size by ~40-50%
    splits {
        abi {
            enable gradle.startParameter.taskNames.any { it.toLowerCase().contains("release") } && !gradle.startParameter.taskNames.any { it.toLowerCase().contains("bundle") }
            reset()
            include "arm64-v8a", "armeabi-v7a"
            universalApk false
        }
    }
`;

function withBuildOptimizations(config) {
  // 0. Prevent Android Auto Backup from uploading private offline audio cache (.spocache)
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app && app.$) {
      app.$["android:allowBackup"] = "false";
    }
    const activities = app?.activity || [];
    const main = activities.find((a) => a.$ && a.$["android:name"] === ".MainActivity");
    if (main && main.$) {
      main.$["android:windowSoftInputMode"] = "adjustResize";
    }
    return cfg;
  });

  // 1. Force shrinking, R8, compressed native libs, and strip unused GIF native decoder
  config = withGradleProperties(config, (cfg) => {
    for (const [key, value] of Object.entries(GRADLE_PROPS_OVERRIDES)) {
      setGradleProp(cfg.modResults, key, value);
    }
    return cfg;
  });

  // 2. Enable ABI split APKs in release builds (skipped for AAB/debug)
  config = withAppBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes("SpoPlayer: Generate per-ABI release APKs")) {
      const marker = "    signingConfigs {";
      if (contents.includes(marker)) {
        contents = contents.replace(marker, `${ABI_SPLITS_BLOCK}\n${marker}`);
      }
    }
    // Keep resource shrinking explicitly tied to the gradle property
    contents = contents.replace(
      /def enableShrinkResources = findProperty\('android\.enableShrinkResourcesInReleaseBuilds'\) \?: 'false'/,
      "def enableShrinkResources = findProperty('android.enableShrinkResourcesInReleaseBuilds') ?: 'true'",
    );
    // Ensure ABI version codes stay distinct if splits are enabled
    if (!contents.includes("abiCodes")) {
      const versionBlock = `def abiCodes = ["armeabi-v7a": 1, "arm64-v8a": 2]
android.applicationVariants.all { variant ->
    variant.outputs.each { output ->
        def abi = output.getFilter(com.android.build.OutputFile.ABI)
        if (abi != null && abiCodes.containsKey(abi)) {
            output.versionCodeOverride = abiCodes.get(abi) * 10000 + variant.versionCode
        }
    }
}`;
      contents = `${contents.trimEnd()}\n\n${versionBlock}\n`;
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  // 3. Keep widget/MediaSession reflection bridge intact under R8 minification
  config = withDangerousMod(config, [
    "android",
    (cfg) => {
      const proguardPath = path.join(
        cfg.modRequest.platformProjectRoot,
        "app",
        "proguard-rules.pro",
      );
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, "utf8");
        if (!current.includes("AudioMediaSessionCallback")) {
          const cleaned = current.replace(
            /# SpoPlayer: keep MediaSession -> RN bridge[\s\S]*?(?=\n#|\s*$)/,
            "",
          );
          fs.writeFileSync(proguardPath, `${cleaned.trimEnd()}\n${PROGUARD_KEEP_BLOCK}`, "utf8");
        }
      }
      return cfg;
    },
  ]);

  return config;
}

module.exports = withBuildOptimizations;
