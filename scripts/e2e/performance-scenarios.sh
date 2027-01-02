#!/usr/bin/env bash
# Sourced by android-performance.sh after emulator setup.
any_failed=0

run_scenario() {
  local name="$1" title="$2" seed_command="$3" flow="$4"
  local driver result_file="scenario-$name.json"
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

  # GNU timeout owns a separate process group. A profiler abort can orphan Maestro.
  timeout --kill-after=30s 15m "${cmd[@]}" &
  local group=$! rc=0
  wait "$group" || rc=$?
  if (( rc != 0 )); then
    if kill -TERM -- "-$group" 2>/dev/null; then
      sleep 1
      kill -KILL -- "-$group" 2>/dev/null || true
    fi
    for driver in dev.mobile.maestro.test dev.mobile.maestro; do
      timeout 10 adb shell am force-stop "$driver" || true
    done
    timeout 10 adb shell atrace --async_stop >/dev/null 2>&1 || true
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
    if grep -Fq 'Unable to find Atrace output file' "$reports/logcat-$name.txt"; then
      error="${error:+$error; }Flashlight could not open the Atrace pipe"
      echo "::error::$name: $error"
    fi
    capture_failure "$name"
    any_failed=1
  fi
  record_scenario "$name" "$title" "$result_file" "$status" "$error"
  echo "::endgroup::"
}

run_scenario startup "Startup and onboarding" \
  "adb shell pm clear $app >/dev/null 2>&1 || true; adb shell cmd package set-home-activity $app >/dev/null 2>&1 || true" \
  scripts/e2e/performance/startup.yaml
# The seed leaves Learning on Home. Relaunching here changes PID while Flashlight
# holds trace_pipe, causing its replacement trace reader to abort.
run_scenario home-recovery "Home recovery stress" \
  "maestro --device $ANDROID_SERIAL test scripts/e2e/performance/seed-recovery.yaml" \
  .maestro/shared/resume-stress.yaml
run_scenario ui-tour "Home, apps, and settings tour" \
  "maestro --device $ANDROID_SERIAL test scripts/e2e/performance/seed-home.yaml" \
  scripts/e2e/performance/ui-tour.yaml
run_scenario arrange "Arrange mode" \
  "maestro --device $ANDROID_SERIAL test scripts/e2e/performance/seed-home.yaml" \
  scripts/e2e/performance/arrange.yaml
