import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The hosted runner uses GNU timeout's process group to contain Flashlight and Maestro.
const linuxTest = process.platform === 'linux' ? test : test.skip;

linuxTest('profiles seeded Home without restarting it and isolates a profiler abort', () => {
  const dir = mkdtempSync(join(tmpdir(), 'numa-perf-'));
  try {
    const stub = (name, script) =>
      writeFileSync(join(dir, name), '#!/bin/bash\nset -eu\n' + script, { mode: 0o700 });
    stub('adb', 'echo "$*" >> "$reports/adb.log"');
    stub(
      'flashlight',
      `
      while (( $# )); do
        case "$1" in
          --testCommand) flow="$2" ;;
          --beforeEachCommand) seed="$2" ;;
        esac
        shift
      done
      echo "measure $flow"
      if [[ "$seed" == *seed-recovery.yaml ]]; then
        (trap 'touch "$reports/stopped"; exit 0' TERM
         touch "$reports/running"
         sleep 15) >/dev/null 2>&1 &
        until [[ -f "$reports/running" ]]; do sleep 0.01; done
        exit 134
      fi
      if [[ "$seed" == *seed-home.yaml ]]; then
        test -f "$reports/stopped"
        grep -q 'force-stop dev.mobile.maestro$' "$reports/adb.log"
        grep -q 'atrace --async_stop' "$reports/adb.log"
      fi
    `
    );
    const output = execFileSync(
      'bash',
      [
        '-euc',
        `
      app=com.numaspace.launcher.dev
      iterations=3
      ANDROID_SERIAL=emulator-5554
      check_crashes() { echo 'Unable to find Atrace output file' > "$reports/logcat-$1.txt"; }
      capture_failure() { echo "capture $1"; }
      record_scenario() { echo "result $1 $4 $5"; }
      source scripts/e2e/performance-scenarios.sh
      test "$any_failed" = 1
    `,
      ],
      {
        encoding: 'utf8',
        timeout: 10000,
        env: { ...process.env, reports: dir, PATH: dir + ':' + process.env.PATH },
      }
    );
    assert.ok(
      output.includes(
        'measure maestro --device emulator-5554 test .maestro/shared/resume-stress.yaml'
      )
    );
    assert.ok(output.includes('capture home-recovery'));
    assert.ok(output.includes('Flashlight could not open the Atrace pipe'));
    assert.deepEqual(output.match(/result \S+ \S+/g), [
      'result startup passed',
      'result home-recovery failed',
      'result ui-tour passed',
      'result arrange passed',
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
