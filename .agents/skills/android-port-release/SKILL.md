---
name: android-port-release
description: >-
  Use when porting ZzzStream web changes into the Android mobile and Android TV
  Capacitor apps, implementing smoothness/screen-fitting/in-app-update checks,
  or bumping versions and building signed Mobile and TV APKs.
---

# ZzzStream Android Mobile & TV Porting Workflow

## Step 1: Audit changes before editing
- Compare `git log` / `git diff` from the latest `v*` tag (Mobile) and `tv-v*` tag (TV) to `HEAD`.
- Present every web change and map whether it applies to Mobile, TV, or both — noting conflicts with `packaging/android/tv/assets/tv.css` and `tv.js`.
- Wait for explicit user confirmation before porting. Never guess missing baseline commits or signing keys.

## Step 2: Port faithfully
- Match web behavior, content, colors, and Vietnamese copy exactly.
- Do not add features, redesign, or refactor anything else outside:
  1. **Smoothness**: target 60fps, animate only `transform` and `opacity`, lazy-load and cache images, reduce heavy effects on weak/TV devices.
  2. **Screen fitting**:
     - Mobile: small phone through tablet, portrait & landscape, notches/safe-area insets, >=48dp touch targets, swipe gestures.
     - TV: 720p/1080p/4K, 5% overscan margin, full D-pad navigation with clear focus state, Back returns to previous screen, fullscreen player.
  3. **In-app update notice**:
     - On launch, compare installed `versionCode` with latest config separately for mobile and TV.
     - Show popup with version, short Vietnamese changelog, "Cập nhật ngay", and "Để sau".
     - Play in-app updates for Play Store installs; progress-bar APK download + Android installer for direct APK installs.
     - Must work with TV remote, must not interrupt playback, and fail silently to normal app launch.

## Step 3: Release & verify
- Check `packaging/release-version.mjs` and confirm `versionCode` / `versionName` bump.
- Check whether `ANDROID_KEYSTORE_*` signing secrets exist; never silently substitute a new debug key when the user asks to sign with an existing key.
- Build both APKs (`vn.zzzstream.mobile` and `vn.zzzstream.tv`), list all changes, provide a test checklist, and explicitly report anything untested (e.g., real TV remote, hardware 60fps, Play Store track, upgrade signing).
