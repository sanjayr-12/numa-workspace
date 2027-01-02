#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"

[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]]
[[ -n ${RUNNER_TEMP:-} ]]

app="com.numaspace.launcher.dev"
api=35
image="system-images;android-$api;default;x86_64"
apk="${1:-$RUNNER_TEMP/numa.apk}"
[[ -f "$apk" ]] || { echo "Missing APK at $apk" >&2; exit 1; }

iterations="${PERF_ITERATIONS:-2}"
[[ "$iterations" =~ ^[1-9][0-9]*$ ]] || {
  echo 'PERF_ITERATIONS must be a positive integer.' >&2
  exit 1
}
(( iterations <= 10 )) || {
  echo 'PERF_ITERATIONS must be at most 10.' >&2
  exit 1
}

reports="$RUNNER_TEMP/reports"
mkdir -p "$reports"
scenarios_meta="$reports/scenarios.json"
cold_file="$reports/cold-start.json"
rm -f "$scenarios_meta" "$cold_file"
emulator_log="$RUNNER_TEMP/emulator.log"
emulator_pid=""

cleanup() {
  if [[ -n "$emulator_pid" ]] && kill -0 "$emulator_pid" 2>/dev/null; then
    kill "$emulator_pid" 2>/dev/null || true
  fi
  if [[ -f "$emulator_log" ]]; then
    cp "$emulator_log" "$reports/emulator.log" 2>/dev/null || true
  fi
}
trap cleanup EXIT

export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export ANDROID_SERIAL=emulator-5554
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/build-tools/35.0.0:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"
export ANDROID_USER_HOME="$RUNNER_TEMP/android-user"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
unset XDG_CONFIG_HOME
mkdir -p "$ANDROID_AVD_HOME"

record_scenario() {
  local name="$1" title="$2" file="$3" status="$4" error="${5:-}"
  PERF_SCENARIO_FILE="$scenarios_meta" PERF_NAME="$name" PERF_TITLE="$title" \
    PERF_FILE="$file" PERF_STATUS="$status" PERF_ERROR="$error" \
    node -e '
      const fs = require("node:fs");
      const file = process.env.PERF_SCENARIO_FILE;
      const list = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
      list.push({
        name: process.env.PERF_NAME,
        title: process.env.PERF_TITLE,
        file: process.env.PERF_FILE,
        status: process.env.PERF_STATUS,
        error: process.env.PERF_ERROR || null,
      });
      fs.writeFileSync(file, JSON.stringify(list));
    '
}

check_crashes() {
  local name="$1"
  adb logcat -b events -b crash -d -v brief > "$reports/logcat-$name.txt" || true
  if grep -E '(am_crash|am_anr|Process: |>>> ).*\bcom\.numaspace\.launcher\.dev\b' \
    "$reports/logcat-$name.txt" > "$reports/crash-$name.txt"; then
    return 1
  fi
}

capture_failure() {
  local name="$1"
  timeout 8 adb shell dumpsys gfxinfo "$app" framestats > "$reports/$name-frames.txt" || true
  adb exec-out screencap -p > "$reports/$name.png" || true
  adb shell uiautomator dump /sdcard/window.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/window.xml > "$reports/$name-ui.xml" 2>/dev/null || true
  adb logcat -d -v brief 2>/dev/null \
    | grep -E 'ReactNativeJS|AndroidRuntime|com\.numaspace\.launcher\.dev' \
    | tail -160 > "$reports/$name-app.log" || true
}

(yes | sdkmanager --licenses >/dev/null 2>&1) || true
sdkmanager "platform-tools" "emulator" "platforms;android-$api" "build-tools;35.0.0" "$image"

for tool in adb aapt aapt2 apksigner flashlight keytool maestro openssl; do
  command -v "$tool" >/dev/null || { echo "Missing $tool on PATH." >&2; exit 1; }
done

aapt dump badging "$apk" > "$RUNNER_TEMP/badging"
grep -Fq "package: name='$app'" "$RUNNER_TEMP/badging"
grep -Fq "native-code: 'x86_64'" "$RUNNER_TEMP/badging"
permissions=$(aapt dump permissions "$apk" | grep -oE 'android\.permission\.[A-Z_]+' | sort -u)
[[ "$permissions" == android.permission.INTERNET ]] || {
  echo "Unexpected permissions: $permissions"
  exit 1
}

[[ -e /dev/kvm ]] || { echo '::error::/dev/kvm is unavailable; the Android emulator needs KVM.'; exit 1; }
sudo chgrp "$(id -gn)" /dev/kvm
sudo chmod g+rw /dev/kvm
echo no | avdmanager create avd -n numa-perf -k "$image" -d pixel_6 --force
if [[ ! -f "$ANDROID_AVD_HOME/numa-perf.ini" ]]; then
  for candidate in "$HOME/.android/avd" "$HOME/.config/.android/avd" "$ANDROID_SDK_ROOT/.android/avd"; do
    if [[ -f "$candidate/numa-perf.ini" ]]; then
      export ANDROID_AVD_HOME="$candidate"
      break
    fi
  done
fi
if [[ ! -f "$ANDROID_AVD_HOME/numa-perf.ini" ]]; then
  echo '::error::avdmanager did not create numa-perf.ini.'
  find "$HOME" "$RUNNER_TEMP" -maxdepth 5 -name 'numa-perf.ini' -print 2>/dev/null || true
  exit 1
fi

emulator -avd numa-perf -port 5554 -no-window -no-snapshot -no-audio -no-boot-anim \
  -gpu swiftshader -accel on -camera-back none -camera-front none > "$emulator_log" 2>&1 &
emulator_pid=$!
booted=0
deadline=$((SECONDS + 240))
while (( SECONDS < deadline )); do
  if ! kill -0 "$emulator_pid" 2>/dev/null; then
    cp "$emulator_log" "$reports/emulator.log" 2>/dev/null || true
    tail -60 "$emulator_log"
    echo '::error::Android emulator exited before boot.'
    exit 1
  fi
  if [[ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]]; then
    booted=1
    break
  fi
  sleep 2
done
if [[ "$booted" != 1 ]]; then
  cp "$emulator_log" "$reports/emulator.log" 2>/dev/null || true
  tail -60 "$emulator_log"
  echo '::error::Timed out waiting for the Android emulator to boot.'
  exit 1
fi

adb shell settings put global hide_error_dialogs 1
adb shell settings put system screen_off_timeout 600000
adb shell settings put secure lockscreen.disabled 1 || true
adb shell svc power stayon true || true
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard || true
adb shell input keyevent 82
adb shell cmd connectivity airplane-mode enable || true
adb shell svc wifi disable || true
adb shell svc data disable || true
for scale in window_animation transition_animation animator_duration; do
  adb shell settings put global "${scale}_scale" 1
done
if adb shell pm path com.android.quicksearchbox | grep -q package; then
  adb shell pm disable-user --user 0 com.android.quicksearchbox
fi

fixture_password="$(openssl rand -hex 12)"
keytool -genkeypair -keystore "$RUNNER_TEMP/performance-fixture.jks" \
  -storepass "$fixture_password" -keypass "$fixture_password" \
  -alias fixture -keyalg RSA -dname CN=Fixture -validity 1

install_fixture() {
  local manifest="$1" output="$2"
  aapt2 link -I "$ANDROID_HOME/platforms/android-$api/android.jar" --manifest "$manifest" -o "$output"
  apksigner sign --ks "$RUNNER_TEMP/performance-fixture.jks" \
    --ks-pass "pass:$fixture_password" "$output"
  adb install "$output" >/dev/null
}

install_fixture scripts/e2e/fixture.xml "$RUNNER_TEMP/fixture-aster.apk"
while IFS='|' read -r package label category; do
  [[ -n "$package" ]] || continue
  slug="${package##*.}"
  manifest="$RUNNER_TEMP/fixture-$slug.xml"
  sed -e "s|__PACKAGE__|$package|g" \
    -e "s|__LABEL__|$label|g" \
    -e "s|__CATEGORY__|$category|g" \
    scripts/e2e/performance-fixture.xml > "$manifest"
  install_fixture "$manifest" "$RUNNER_TEMP/fixture-$slug.apk"
done <<'FIXTURES'
dev.numa.perf.birch|Birch Fixture|social
dev.numa.perf.cedar|Cedar Fixture|social
dev.numa.perf.dock|Dock Fixture|productivity
dev.numa.perf.ember|Ember Fixture|productivity
dev.numa.perf.flux|Flux Fixture|productivity
dev.numa.perf.grove|Grove Fixture|audio
dev.numa.perf.hymn|Hymn Fixture|audio
dev.numa.perf.ivy|Ivy Fixture|video
dev.numa.perf.juniper|Juniper Fixture|game
FIXTURES

adb install "$apk" >/dev/null
adb shell cmd package set-home-activity "$app"
adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME \
  | grep -Fq "$app/" || { echo '::error::Could not select Numa Space Dev as Home.'; exit 1; }
adb logcat -b events -b crash -c || true

launch_activity="$(sed -n "s/^launchable-activity: name='\([^']*\)'.*/\1/p" "$RUNNER_TEMP/badging" | head -n 1)"
launch_component=""
if [[ -n "$launch_activity" ]]; then
  case "$launch_activity" in
    */*) launch_component="$launch_activity" ;;
    *) launch_component="$app/$launch_activity" ;;
  esac
else
  echo '::warning::Could not determine launchable activity for cold-start timing.'
fi

cold_samples=()
if maestro --device "$ANDROID_SERIAL" test scripts/e2e/performance/seed-home.yaml \
  > "$reports/cold-start-seed.log" 2>&1; then
  if [[ -n "$launch_component" ]]; then
    for _ in 1 2 3 4 5; do
      adb shell am force-stop "$app" >/dev/null 2>&1 || true
      sleep 1
      start_output=$(adb shell am start -W -n "$launch_component" 2>/dev/null || true)
      total=$(printf '%s\n' "$start_output" | tr -d '\r' \
        | sed -n 's/^TotalTime: \([0-9][0-9]*\)$/\1/p' | tail -n 1)
      if [[ "$total" =~ ^[0-9]+$ ]]; then
        cold_samples+=("$total")
      fi
      sleep 1
    done
    if (( ${#cold_samples[@]} == 0 )); then
      echo '::warning::No cold-start samples were collected.'
    fi
  fi
else
  echo '::warning::Unable to seed Home for cold-start timing.'
  tail -40 "$reports/cold-start-seed.log" || true
fi
if (( ${#cold_samples[@]} > 0 )); then
  PERF_COLD_FILE="$cold_file" PERF_COLD_VALUES="${cold_samples[*]}" node -e '
    const fs = require("node:fs");
    const values = process.env.PERF_COLD_VALUES.split(/\s+/).filter(Boolean).map(Number);
    fs.writeFileSync(process.env.PERF_COLD_FILE, JSON.stringify(values));
  '
else
  printf '[]\n' > "$cold_file"
fi

any_failed=0

run_scenario() {
  local name="$1" title="$2" seed_command="$3" flow="$4"
  local result_file="scenario-$name.json"
  local status="passed" error=""
  echo "::group::Performance scenario: $name"
  adb logcat -b events -b crash -c >/dev/null 2>&1 || true
  local cmd=(
    flashlight test
    --bundleId "$app"
    --iterationCount "$iterations"
    --maxRetries 0
    --resultsTitle "$title"
    --resultsFilePath "$reports/$result_file"
    --testCommand "maestro --device $ANDROID_SERIAL test $flow"
  )
  if [[ -n "$seed_command" ]]; then
    cmd+=(--beforeEachCommand "$seed_command")
  fi

  set +e
  timeout --kill-after=30s 15m "${cmd[@]}"
  local rc=$?
  set -e
  if (( rc != 0 )); then
    status="failed"
    if (( rc == 124 )); then
      error="Flashlight test timed out"
    else
      error="Flashlight test exited with code $rc"
    fi
  fi

  if ! check_crashes "$name"; then
    status="failed"
    error="${error:+$error; }app crash or ANR detected"
    cat "$reports/crash-$name.txt" || true
  fi

  if [[ "$status" != "passed" ]]; then
    capture_failure "$name"
    any_failed=1
  fi
  record_scenario "$name" "$title" "$result_file" "$status" "$error"
  echo "::endgroup::"
}

run_scenario startup "Startup and onboarding" \
  "adb shell pm clear $app >/dev/null 2>&1 || true; adb shell cmd package set-home-activity $app >/dev/null 2>&1 || true" \
  scripts/e2e/performance/startup.yaml
run_scenario home-recovery "Home recovery stress" \
  "maestro --device $ANDROID_SERIAL test scripts/e2e/performance/seed-recovery.yaml" \
  .maestro/shared/profile-home.yaml
run_scenario ui-tour "Home, apps, and settings tour" \
  "maestro --device $ANDROID_SERIAL test scripts/e2e/performance/seed-home.yaml" \
  scripts/e2e/performance/ui-tour.yaml
run_scenario arrange "Arrange mode" \
  "maestro --device $ANDROID_SERIAL test scripts/e2e/performance/seed-home.yaml" \
  scripts/e2e/performance/arrange.yaml

PERF_METADATA_OUT="$reports/run-metadata.json" \
  PERF_SCENARIOS="$scenarios_meta" \
  PERF_COLD_FILE="$cold_file" \
  node -e '
    const fs = require("node:fs");
    const scenarios = fs.existsSync(process.env.PERF_SCENARIOS)
      ? JSON.parse(fs.readFileSync(process.env.PERF_SCENARIOS, "utf8"))
      : [];
    const samples = fs.existsSync(process.env.PERF_COLD_FILE)
      ? JSON.parse(fs.readFileSync(process.env.PERF_COLD_FILE, "utf8"))
      : [];
    fs.writeFileSync(process.env.PERF_METADATA_OUT, JSON.stringify({
      device: {
        name: "GitHub Actions AOSP API 35 emulator",
        api: 35,
        gpu: "SwiftShader",
        refreshRate: 60,
      },
      scenarios,
      coldStart: { samplesMs: samples },
    }));
  '

node scripts/e2e/summarize-performance.mjs \
  --input "$reports" \
  --metadata "$reports/run-metadata.json" \
  --output "$reports/summary.json" \
  --markdown "$reports/summary.md"

shopt -s nullglob
result_files=("$reports"/scenario-*.json)
shopt -u nullglob
if (( ${#result_files[@]} > 0 )); then
  if ! flashlight report "${result_files[@]}" -o "$reports/html" > "$reports/flashlight-report.log" 2>&1; then
    echo '::warning::Flashlight static HTML report generation failed.'
    tail -40 "$reports/flashlight-report.log" || true
  fi
fi

if ! PERF_SUMMARY_FILE="$reports/summary.json" node -e '
  const fs = require("node:fs");
  process.exit(JSON.parse(fs.readFileSync(process.env.PERF_SUMMARY_FILE, "utf8")).ok ? 0 : 1);
'; then
  any_failed=1
fi

if (( any_failed != 0 )); then
  exit 1
fi
