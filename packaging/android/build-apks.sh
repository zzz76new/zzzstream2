#!/usr/bin/env bash
set -euo pipefail

assets="$(realpath -m ../../release-assets)"
mkdir -p "$assets"
log="$(mktemp)"
keystore="$(mktemp)"
trap 'rm -f "$log" "$keystore"' EXIT

gradle_args=(assembleDebug)
variant=debug
if [[ -n "${KEYSTORE_B64:-}${KEYSTORE_PASS:-}${KEY_ALIAS:-}${KEY_PASS:-}" ]]; then
  : "${KEYSTORE_B64:?}" "${KEYSTORE_PASS:?}" "${KEY_ALIAS:?}" "${KEY_PASS:?}"
  printf '%s' "$KEYSTORE_B64" | base64 --decode > "$keystore"
  gradle_args=(
    assembleRelease
    "-Pandroid.injected.signing.store.file=$keystore"
    "-Pandroid.injected.signing.store.password=$KEYSTORE_PASS"
    "-Pandroid.injected.signing.key.alias=$KEY_ALIAS"
    "-Pandroid.injected.signing.key.password=$KEY_PASS"
  )
  variant=release
else
  echo "::warning::Android signing secrets are absent. This run uses the runner's debug key."
fi

build_apk() {
  local target="$1" app_id="$2" suffix="$3" delay apk aapt manifest
  echo "::group::Build $target APK"
  node prepare.mjs "--target=$target"
  chmod +x android/gradlew

  # The two builds reuse the same dependency cache. Retry Maven Central rate limits only.
  for delay in 15 45 0; do
    if (cd android && ./gradlew "${gradle_args[@]}") 2>&1 | tee "$log"; then
      break
    fi
    if [[ "$delay" == 0 ]] || ! grep -Eq 'repo\.maven\.apache\.org|repo1\.maven\.org' "$log" ||
      ! grep -q 'status code 429' "$log"; then
      return 1
    fi
    echo "Maven Central rate-limited Gradle; retrying in ${delay}s."
    sleep "$delay"
  done

  apk="android/app/build/outputs/apk/$variant/app-$variant.apk"
  aapt="$(find "$ANDROID_HOME/build-tools" -name aapt -type f | sort -V | tail -n 1)"
  manifest="$("$aapt" dump badging "$apk")"
  if ! grep -Fq "package: name='$app_id' " <<< "$manifest"; then
    echo "Unexpected application ID in $apk; expected $app_id."
    return 1
  fi
  cp "$apk" "$assets/ZzzStream-$RELEASE_TAG-$suffix.apk"
  echo "::endgroup::"
}

build_apk mobile vn.zzzstream.mobile Mobile-DienThoai
build_apk tv vn.zzzstream.tv AndroidTV-Tivi
