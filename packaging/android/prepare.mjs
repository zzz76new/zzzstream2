import { access, appendFile, copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { releaseVersion } from '../release-version.mjs';

const targetArg = process.argv.find((arg) => arg.startsWith('--target='))?.slice('--target='.length);
const target = (targetArg || process.env.BUILD_TARGET || 'mobile').toLowerCase();
if (target !== 'mobile' && target !== 'tv') {
  throw new Error(`Invalid target "${target}". Use --target=mobile or --target=tv`);
}

const profiles = {
  mobile: {
    appId: 'vn.zzzstream.mobile',
    appName: 'ZzzStream Mobile',
    manifest: 'AndroidManifest.mobile.xml',
    includeBanner: false,
    appendUserAgent: 'ZzzStreamMobile',
  },
  tv: {
    appId: 'vn.zzzstream.tv',
    appName: 'ZzzStream TV',
    manifest: 'AndroidManifest.tv.xml',
    includeBanner: true,
    appendUserAgent: 'ZzzStreamTV Android TV Leanback',
  },
};
const profile = profiles[target];

const root = new URL('./', import.meta.url);
const native = new URL('android/app/src/main/', root);
const version = releaseVersion();
const versionedUserAgent = target === 'tv'
  ? `ZzzStreamTV/${version.name} Android TV Leanback ZzzNativeUpdater`
  : `ZzzStreamMobile/${version.name} ZzzNativeUpdater`;

function cap(...args) {
  const cli = fileURLToPath(new URL('node_modules/@capacitor/cli/bin/capacitor', root));
  const result = spawnSync(process.execPath, [cli, ...args], { cwd: fileURLToPath(root), stdio: 'inherit' });
  if (result.error || result.status !== 0) throw result.error ?? new Error(`Capacitor ${args.join(' ')} failed`);
}

if (!await access(new URL('android/gradlew', root)).then(() => true, () => false)) cap('add', 'android');
cap('sync', 'android');

await copyFile(new URL(profile.manifest, root), new URL('AndroidManifest.xml', native));
await mkdir(new URL('res/drawable-nodpi/', native), { recursive: true });
await copyFile(new URL('../../app/icon.png', root), new URL('res/drawable-nodpi/zzzstream_icon.png', native));
if (profile.includeBanner) {
  await mkdir(new URL('res/drawable-xhdpi/', native), { recursive: true });
  await copyFile(new URL('tv-banner.png', root), new URL('res/drawable-xhdpi/zzzstream_tv_banner.png', native));
  // Capacitor regenerates this file on every sync, including when switching back to mobile.
  await appendFile(new URL('android/app/capacitor.build.gradle', root), "\napply from: '../../tv/tv.gradle'\n");

  // Remove legacy Capacitor default splash drawables and light base theme so no old splash can ever flash on TV.
  const resDir = new URL('res/', native);
  const resEntries = await readdir(resDir, { withFileTypes: true });
  for (const entry of resEntries) {
    if (entry.isDirectory() && entry.name.startsWith('drawable')) {
      await rm(new URL(`${entry.name}/splash.png`, resDir), { force: true });
    }
  }
  await writeFile(
    new URL('res/values/styles.xml', native),
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="android:windowBackground">#000000</item>
        <item name="android:colorBackground">#000000</item>
        <item name="colorPrimary">#000000</item>
        <item name="colorPrimaryDark">#000000</item>
        <item name="colorAccent">#e50914</item>
    </style>
    <style name="AppTheme.NoActionBar" parent="AppTheme">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
    </style>
    <style name="AppTheme.NoActionBarLaunch" parent="AppTheme">
        <item name="android:windowBackground">#000000</item>
    </style>
</resources>
`,
    'utf8',
  );
}

// Ensure FileProvider can expose downloaded update APKs from internal cacheDir/updates/.
const filePathsXml = new URL('res/xml/file_paths.xml', native);
if (await access(filePathsXml).then(() => true, () => false)) {
  const xml = await readFile(filePathsXml, 'utf8');
  if (!xml.includes('path="updates/"')) {
    const updatedXml = xml.replace('</paths>', '    <cache-path name="zzz_updates" path="updates/" />\n</paths>');
    await writeFile(filePathsXml, updatedXml, 'utf8');
  }
} else {
  await mkdir(new URL('res/xml/', native), { recursive: true });
  await writeFile(
    filePathsXml,
    '<?xml version="1.0" encoding="utf-8"?>\n<paths>\n    <cache-path name="zzz_updates" path="updates/" />\n</paths>\n',
    'utf8',
  );
}

// Keep distinct package IDs and display names so Mobile and TV APKs never collide.
const stringsFile = new URL('res/values/strings.xml', native);
const stringsRaw = await readFile(stringsFile, 'utf8');
const updatedStrings = stringsRaw
  .replace(/<string name="app_name">[^<]*<\/string>/, `<string name="app_name">${profile.appName}</string>`)
  .replace(/<string name="title_activity_main">[^<]*<\/string>/, `<string name="title_activity_main">${profile.appName}</string>`)
  .replace(/<string name="package_name">[^<]*<\/string>/, `<string name="package_name">${profile.appId}</string>`)
  .replace(/<string name="custom_url_scheme">[^<]*<\/string>/, `<string name="custom_url_scheme">${profile.appId}</string>`);
await writeFile(stringsFile, updatedStrings, 'utf8');

const gradle = new URL('android/app/build.gradle', root);
const original = await readFile(gradle, 'utf8');
const appIdPattern = /\bapplicationId\s+['"][^'"]+['"]/;
const code = /\bversionCode\s*(?:=\s*)?\d+/;
const name = /\bversionName\s*(?:=\s*)?['"][^'"]+['"]/;
if (!appIdPattern.test(original) || !code.test(original) || !name.test(original)) {
  throw new Error('Unexpected Capacitor Gradle template; application ID and version not applied');
}
const updatedGradle = original
  .replace(appIdPattern, `applicationId "${profile.appId}"`)
  .replace(code, `versionCode = ${version.code}`)
  .replace(name, `versionName = "${version.name}"`);
await writeFile(gradle, updatedGradle, 'utf8');

// Write matching appId, appName and reliable WebView appendUserAgent (keeping server.url clean without query params).
const generatedConfig = new URL('assets/capacitor.config.json', native);
if (await access(generatedConfig).then(() => true, () => false)) {
  const cfg = JSON.parse(await readFile(generatedConfig, 'utf8'));
  cfg.appId = profile.appId;
  cfg.appName = profile.appName;
  cfg.server = { ...(cfg.server ?? {}), url: 'https://zzzstream.vercel.app' };
  cfg.android = { ...(cfg.android ?? {}), appendUserAgent: versionedUserAgent };
  await writeFile(generatedConfig, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
}

// Copy shared native APK updater and write MainActivity (cookies, caching, launch update check).
const javaDir = new URL('java/vn/zzzstream/app/', native);
await mkdir(javaDir, { recursive: true });
await copyFile(new URL('shared/java/AppUpdateManager.java', root), new URL('AppUpdateManager.java', javaDir));

const mainActivity = new URL('MainActivity.java', javaDir);
const customMainActivity = `package vn.zzzstream.app;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity implements AppUpdateManager.Host {
    private AppUpdateManager appUpdateManager;
    private final ActivityResultLauncher<Intent> unknownSourcesLauncher = registerForActivityResult(
        new ActivityResultContracts.StartActivityForResult(), result -> {
            if (appUpdateManager != null) appUpdateManager.onUnknownSourcesResult();
        });

    protected String updatePlatform() {
        return "mobile";
    }

    @Override
    public boolean canShowUpdatePopup() {
        return !isFinishing() && !isDestroyed();
    }

    @Override
    public void requestUnknownSourcesPermission(Intent intent) {
        unknownSourcesLauncher.launch(intent);
    }

    @Override
    public WebView getAppWebView() {
        return this.bridge != null ? this.bridge.getWebView() : null;
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        WebView view = getAppWebView();
        if (view != null) {
            cookieManager.setAcceptThirdPartyCookies(view, true);
            WebSettings settings = view.getSettings();
            settings.setDomStorageEnabled(true);
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        }
        appUpdateManager = new AppUpdateManager(this, this, updatePlatform());
        appUpdateManager.checkOnLaunch();
    }

    @Override
    public void onPause() {
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    public void onStop() {
        CookieManager.getInstance().flush();
        super.onStop();
    }

    @Override
    public void onDestroy() {
        if (appUpdateManager != null) appUpdateManager.destroy();
        super.onDestroy();
    }
}
`;
await writeFile(mainActivity, customMainActivity, 'utf8');

console.log(`Prepared ${profile.appName} (${profile.appId}) v${version.name} (${version.code})`);
