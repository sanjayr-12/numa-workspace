#!/usr/bin/env bash
set -euo pipefail

[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]]
app=com.numaspace.launcher.dev
image="system-images;android-$1;default;x86_64"
export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export ANDROID_SERIAL=emulator-5554
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/build-tools/35.0.0:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"
export ANDROID_USER_HOME="$RUNNER_TEMP/android-user"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
unset XDG_CONFIG_HOME
mkdir -p "$ANDROID_AVD_HOME" "$RUNNER_TEMP/reports"
apk="$RUNNER_TEMP/numa.apk"
reports="$RUNNER_TEMP/reports"

(yes | sdkmanager --licenses >/dev/null 2>&1) || true
sdkmanager "platform-tools" "emulator" "platforms;android-35" "build-tools;35.0.0" "$image"
aapt dump badging "$apk" > "$RUNNER_TEMP/badging"
grep -Fq "package: name='$app'" "$RUNNER_TEMP/badging"
grep -Fq "native-code: 'x86_64'" "$RUNNER_TEMP/badging"
permissions=$(aapt dump permissions "$apk" | grep -oE 'android\.permission\.[A-Z_]+' | sort -u)
[[ "$permissions" == android.permission.INTERNET ]] || { echo "Unexpected permissions: $permissions"; exit 1; }

# Give the disposable AOSP device one known social app and WEB_SEARCH handler.
aapt2 link -I "$ANDROID_HOME/platforms/android-35/android.jar" --manifest scripts/e2e/fixture.xml -o "$RUNNER_TEMP/fixture.apk"
fixture_password="$(openssl rand -hex 12)"
keytool -genkeypair -keystore "$RUNNER_TEMP/fixture.jks" -storepass "$fixture_password" -keypass "$fixture_password" \
  -alias fixture -keyalg RSA -dname CN=Fixture -validity 1
apksigner sign --ks "$RUNNER_TEMP/fixture.jks" --ks-pass "pass:$fixture_password" "$RUNNER_TEMP/fixture.apk"

[[ -e /dev/kvm ]] || { echo '::error::/dev/kvm is unavailable; the Android emulator needs KVM.'; exit 1; }
sudo chgrp "$(id -gn)" /dev/kvm
sudo chmod g+rw /dev/kvm
echo no | avdmanager create avd -n numa -k "$image" -d pixel_6 --force
if [[ ! -f "$ANDROID_AVD_HOME/numa.ini" ]]; then
  for candidate in "$HOME/.android/avd" "$HOME/.config/.android/avd" "$ANDROID_SDK_ROOT/.android/avd"; do
    if [[ -f "$candidate/numa.ini" ]]; then
      export ANDROID_AVD_HOME="$candidate"
      break
    fi
  done
fi
if [[ ! -f "$ANDROID_AVD_HOME/numa.ini" ]]; then
  echo "::error::avdmanager did not create numa.ini under $ANDROID_AVD_HOME."
  find "$HOME" "$RUNNER_TEMP" -maxdepth 5 -name 'numa.ini' -print 2>/dev/null || true
  exit 1
fi
emulator -avd numa -port 5554 -no-window -no-snapshot -no-audio -no-boot-anim \
  -gpu swiftshader -accel on -camera-back none -camera-front none > "$RUNNER_TEMP/emulator.log" 2>&1 &
emulator_pid=$!
trap 'kill "$emulator_pid" 2>/dev/null || true' EXIT
booted=0
deadline=$((SECONDS + 240))
while (( SECONDS < deadline )); do
  if ! kill -0 "$emulator_pid" 2>/dev/null; then
    cp "$RUNNER_TEMP/emulator.log" "$reports/emulator.log"
    tail -60 "$RUNNER_TEMP/emulator.log"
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
  cp "$RUNNER_TEMP/emulator.log" "$reports/emulator.log"
  tail -60 "$RUNNER_TEMP/emulator.log"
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
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
for scale in window_animation transition_animation animator_duration; do
  adb shell settings put global "${scale}_scale" 0
done
if adb shell pm path com.android.quicksearchbox | grep -q package; then
  adb shell pm disable-user --user 0 com.android.quicksearchbox
fi
adb install "$RUNNER_TEMP/fixture.apk"
adb install "$apk"
adb logcat -b events -b crash -c

check_crashes() {
  adb logcat -b events -b crash -d -v brief > "$RUNNER_TEMP/logcat" || exit 1
  if grep -E '(am_crash|am_anr|Process: |>>> ).*\bcom\.numaspace\.launcher\.dev\b' "$RUNNER_TEMP/logcat" > "$reports/crashes.txt"; then
    grep -E 'AndroidRuntime.*(Exception|Error|RNGestureHandlerRootView|at (com\.swmansion|com\.numaspace|com\.facebook))' "$RUNNER_TEMP/logcat" >> "$reports/crashes.txt" || true
    cat "$reports/crashes.txt"
    return 1
  fi
}

capture_flow_failure() {
  local slug="${1//\//-}"
  timeout 8 adb shell dumpsys gfxinfo "$app" framestats > "$reports/$slug-frames.txt" || true
  adb exec-out screencap -p > "$reports/$slug.png" || true
  adb shell uiautomator dump /sdcard/window.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/window.xml > "$reports/$slug-ui.xml" 2>/dev/null || true
  {
    adb shell dumpsys window windows 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' || true
    adb shell dumpsys power 2>/dev/null | grep -E 'mWakefulness=|Display Power' || true
  } > "$reports/$slug-state.txt" || true
  adb logcat -d -v brief 2>/dev/null \
    | grep -E 'ReactNativeJS|AndroidRuntime|com\.numaspace\.launcher\.dev' \
    | tail -120 > "$reports/$slug-app.log" || true
}

run_flow() {
  local result=0
  adb shell input keyevent KEYCODE_WAKEUP || true
  adb shell wm dismiss-keyguard || true
  timeout 5m maestro --device "$ANDROID_SERIAL" test --format JUNIT --output "$reports/$1.xml" ".maestro/$1.yaml" || result=$?
  if [[ $SUITE == historical-crash ]]; then
    if check_crashes || (( result == 0 || result == 124 )); then
      echo '::error::Expected the historical startup flow to fail with an app crash'
      exit 1
    fi
    grep -F 'Tried to access a non-existent registry' "$reports/crashes.txt"
    grep -F 'RNGestureHandlerRootView.onAttachedToWindow' "$reports/crashes.txt"
    echo 'Confirmed the historical Gesture Handler crash'
    return
  fi
  check_crashes
  if (( result != 0 )); then
    capture_flow_failure "$1"
  fi
  (( result == 0 ))
  adb shell pidof "$app"
}

mkdir -p "$reports"/{smoke,regression,shared}
if [[ $SUITE == historical-crash ]]; then
  run_flow shared/historical
  exit 0
fi
run_flow smoke/startup
run_flow smoke/navigation
adb shell dumpsys activity activities > "$RUNNER_TEMP/activities"
grep -E '(ResumedActivity|topResumedActivity).*dev\.numa\.fixture/' "$RUNNER_TEMP/activities"

run_flow smoke/return

# A changed accessibility tree alone does not prove Android drew another frame.
launcher_frames() {
  timeout 10 adb shell dumpsys gfxinfo "$app" framestats > "$reports/$1-frames.txt"
  awk -f scripts/e2e/latest-frame.awk "$reports/$1-frames.txt"
}

before=$(launcher_frames before-touch)
run_flow smoke/resumed-touch
after=$(launcher_frames after-touch)
echo "Resumed-touch frame timestamps: $before -> $after"
if (( after == 0 )); then
  echo '::error::No completed launcher frames reported by Android gfxinfo'
  exit 1
elif (( after <= before )); then
  echo '::error::No new launcher frame while opening and closing the workspace editor after resume'
  exit 1
fi

if [[ $SUITE == full ]]; then
  for flow in .maestro/regression/*.yaml; do
    run_flow "regression/$(basename "$flow" .yaml)"
  done
  run_flow shared/packages
  adb uninstall dev.numa.fixture
  run_flow shared/removed
  adb install "$RUNNER_TEMP/fixture.apk"
  run_flow shared/restored
  adb shell cmd package set-home-activity "$app"
  adb shell am start -W -a android.settings.SETTINGS
  adb shell input keyevent HOME
  run_flow shared/launcher
  run_flow shared/learning
  launcher_pid=$(adb shell pidof "$app")
  run_flow shared/leave-folder
  adb shell dumpsys activity activities > "$RUNNER_TEMP/activities"
  grep -E '(ResumedActivity|topResumedActivity).*dev\.numa\.fixture/' "$RUNNER_TEMP/activities"
  adb shell input keyevent HOME
  run_flow shared/home-return
  adb shell input keyevent KEYCODE_SLEEP
  timeout 10 bash -c 'until adb shell dumpsys power | grep -q "mWakefulness=Asleep"; do sleep 0.2; done'
  run_flow shared/resume-stress
  [[ $(adb shell pidof "$app") == "$launcher_pid" ]] || {
    echo '::error::Launcher restarted during warm recovery checks'
    exit 1
  }
fi
