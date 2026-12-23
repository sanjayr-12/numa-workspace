# Changelog

## 1.15.2 — 2026-12-23

### Fixed

- Prevent truncated or blank cached app icons with atomic, locked icon writes.

### Performance

- Reduce Home mount work by caching the localized date formatter and skipping the duplicate initial refresh.

## 1.15.1 — 2026-12-23

### Fixed

- Start app launch animations from the tapped row by scaling the source bounds to screen pixels.
- Keep long app lists fully scrollable with accurate scrollbars by relying on FlatList virtualization instead of page slicing.

### Performance

- Speed up app scans by skipping duplicate packages before resolving app labels.

## 1.15.0 — 2026-12-22

### Added

- View the current version's release notes in a changelog sheet from Settings.
- Show a localized weekday, day and month below the Home clock, with a separate tap target to open the calendar.

### Fixed

- Retry failed GitHub update checks with a short foreground backoff instead of hiding updates for an hour.

## 1.14.1 — 2026-12-20

### Fixed

- Keep Android conversation bubbles visible over Home while preserving the launcher's status-bar-free look.

## 1.14.0 — 2026-12-20

### Added

- Add apps to Home or any workspace directly from the app options sheet.

### Fixed

- Fix removing pinned app shortcuts from Home and workspace folders.

## 1.13.0 — 2026-12-19

### Added

- Pin app shortcuts as separate Home or workspace items and rearrange them with apps.

### Fixed

- Clear the All Apps search after opening an app or leaving the launcher.
- Show download and restart progress when applying an OTA update, and ignore repeat restart taps.

## 1.12.0 — 2026-12-19

### Added

- Show the running app version in Settings, sourced from the release version in package.json.
- Open All Apps directly by default, with the math-question friction available as an opt-in Setting.
- Group Settings and Options into distinct section cards with clear row dividers and controls.

### Fixed

- Improve Settings, Options, and sheet typography hierarchy so section titles stay clearly visible.

## 1.11.0 — 2026-12-18

### Added

- Use Open Sans across the app with bundled offline font files.

### Fixed

- Keep the last known app list visible after a restart instead of showing empty workspaces while packages load.

## 1.10.0 — 2026-12-17

### Added

- Show a smooth charging indicator beside the Home battery percentage.

### Fixed

- Match the Android bottom navigation bar background to the app surface.
- Fix Home becoming unresponsive after opening a workspace.

## 1.9.1 — 2026-12-16

### Fixed

- Refresh the launcher when a screen appears and ignore taps that arrive before it draws. Pressing Android Home now closes an open workspace folder.

## 1.9.0 — 2026-12-16

### Added

- Sort Home workspaces separately from Home apps from the Home sort sheet.
- Show the battery percentage in the Home header.

### Fixed

- Keep the native status bar hidden when returning to the launcher or closing dialogs.
- Keep the app picker's Add/Done action in the top header so the keyboard never hides it.

## 1.8.1 — 2026-12-14

### Fixed

- Ensure devices running the 1.8.0 preview build can install this update without uninstalling.

## 1.7.1 — 2026-12-14

### Fixed

- Keep a single pin in its original position on Home or in a workspace when saving the app picker while an app is uninstalled.

### Performance

- Show onboarding and an empty Home sooner. Reduce icon loading during quick scrolls and repeated update checks when returning to Home.

## 1.7.0 — 2026-12-14

### Added

- Add a Settings option to disable the All Apps math gate, guarded by the challenge.

### Performance

- Speed up app launching, Home rendering, and cold-start work.

## 1.6.1 — 2026-12-13

### Fixed

- Keep the launcher open when BACK is pressed on Home instead of finishing the activity.
- Hide the native status bar so the launcher top stays clean.

## 1.6.0 — 2026-12-13

### Added

- Open the default phone app's home from the Phone shortcut instead of the dialer keypad.

### Fixed

- Remove uninstalled apps from Home and workspaces instead of showing their package name.
