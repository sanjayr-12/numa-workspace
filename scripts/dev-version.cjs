#!/usr/bin/env node
const { readFileSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');

const root = resolve(__dirname, '..');
const profilesPath = join(root, 'app.profiles.json');
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const MAX_ANDROID_VERSION_CODE = 2_100_000_000;
const DEV_VERSION_PATTERN = /^(\d{1,2})\.(\d{1,2})\.(\d{2})\.(\d{2})(\d{2})$/;

function formatDevVersion(now = new Date()) {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const month = ist.getUTCMonth() + 1;
  const day = ist.getUTCDate();
  const year = String(ist.getUTCFullYear() % 100).padStart(2, '0');
  const hour = String(ist.getUTCHours()).padStart(2, '0');
  const minute = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${month}.${day}.${year}.${hour}${minute}`;
}

function parseDevVersion(version) {
  const match = DEV_VERSION_PATTERN.exec(version);
  if (!match) {
    throw new Error(`Invalid dev version "${version}"; expected M.D.YY.HHMM in IST.`);
  }
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const date = new Date(Date.UTC(2000 + year, month - 1, day, hour, minute));
  if (
    date.getUTCFullYear() !== 2000 + year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    date.getUTCHours() !== hour ||
    date.getUTCMinutes() !== minute
  ) {
    throw new Error(`Invalid dev version "${version}"; expected a real M.D.YY.HHMM IST time.`);
  }
  return { month, day, year, hour, minute };
}

function deriveDevVersionCode(version) {
  const { month, day, year, hour, minute } = parseDevVersion(version);
  const code = (((year * 12 + (month - 1)) * 31 + (day - 1)) * 24 + hour) * 60 + minute;
  if (code > MAX_ANDROID_VERSION_CODE) {
    throw new Error(`Dev version "${version}" produces an Android versionCode above the limit.`);
  }
  return code;
}

function updateDevProfile(version, path = profilesPath) {
  parseDevVersion(version);
  deriveDevVersionCode(version);
  const profiles = JSON.parse(readFileSync(path, 'utf8'));
  profiles.dev.version = version;
  writeFileSync(path, `${JSON.stringify(profiles, null, 2)}\n`);
  return version;
}

function main(argv = process.argv.slice(2)) {
  const [command, argument] = argv;
  if (!command) {
    console.log(formatDevVersion());
    return;
  }
  if (command === '--write') {
    console.log(updateDevProfile(formatDevVersion()));
    return;
  }
  if (command === '--set') {
    if (!argument) {
      throw new Error('--set requires a dev version.');
    }
    console.log(updateDevProfile(argument));
    return;
  }
  if (command === '--version-code') {
    if (!argument) {
      throw new Error('--version-code requires a dev version.');
    }
    console.log(deriveDevVersionCode(argument));
    return;
  }
  throw new Error(
    `Unknown dev-version command "${command}". Use --write, --set, or --version-code.`
  );
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

module.exports = {
  DEV_VERSION_PATTERN,
  deriveDevVersionCode,
  formatDevVersion,
  parseDevVersion,
  updateDevProfile,
};
