#!/usr/bin/env bash
set -euo pipefail

for tool in adb maestro flashlight; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. See docs/testing.md" >&2; exit 1; }
done
app=com.numaspace.launcher.dev
[[ $(adb devices | awk '$2 == "device" {n++} END {print n+0}') == 1 ]] || {
  echo 'Connect only the disposable emulator.' >&2
  exit 1
}
serial=$(adb get-serialno)
[[ $serial =~ ^emulator-[0-9]+$ ]] || { echo 'Select a disposable Android emulator.' >&2; exit 1; }
export ANDROID_SERIAL="$serial"
adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME |
  grep -Fq "$app/" || { echo 'Select Numa Space Dev as Home on the emulator first.' >&2; exit 1; }
adb shell pm path dev.numa.fixture | grep -q '^package:' || { echo 'Missing Aster Fixture.' >&2; exit 1; }
results=$(mktemp -d)/home.json
iterations="${PROFILE_ITERATIONS:-3}"
[[ "$iterations" =~ ^[1-9][0-9]*$ ]] || {
  echo 'PROFILE_ITERATIONS must be a positive integer.' >&2
  exit 1
}
echo "Flashlight report path: $results"
flashlight test --bundleId "$app" --iterationCount "$iterations" --maxRetries 0 \
  --testCommand "maestro --device $serial test .maestro/shared/profile-home.yaml" \
  --resultsFilePath "$results"
