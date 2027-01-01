import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./latest-frame.awk', import.meta.url));

function latest(data) {
  return Number(execFileSync('awk', ['-f', script], { encoding: 'utf8', input: data }).trim());
}

test('returns zero for empty or incomplete frame data', () => {
  assert.equal(latest(''), 0);
  assert.equal(latest('Flags,FrameCompleted,\n0,9223372036854775807,,\n'), 0);
  assert.equal(latest('Flags,Other,\n0,456,\n'), 0);
});

test('keeps the newest completed frame across rows and CRLF profile sections', () => {
  assert.equal(latest('Flags,FrameCompleted,\n0,56789123456789,\n0,300,\n'), 56789123456789);
  assert.equal(
    latest(
      '---PROFILEDATA---\r\n' +
        'Flags,IntendedVsync,FrameCompleted,Other,\r\n' +
        '0,1,607,0,\r\n' +
        '---PROFILEDATA---\r\n' +
        'Flags,FrameCompleted\r\n' +
        '0,800\r\n'
    ),
    800
  );
  assert.equal(latest('Flags,FrameCompleted,\n0,,\n0,abc,\n0,123,\n'), 123);
});

test('ignores corrupt future FrameCompleted timestamps past the dump clock header', () => {
  assert.equal(
    latest(
      'Uptime: 108483 Realtime: 108483\r\n' +
        'Flags,FrameCompleted,\n' +
        '0,25774098749294,\n' +
        '0,106428607749,\n'
    ),
    106428607749
  );
  assert.equal(
    latest(
      'Uptime: 108483 Realtime: 124216\n' +
        'Flags,FrameCompleted,\n' +
        '0,122256904304,\n' +
        '0,125216000001,\n'
    ),
    122256904304
  );
});
