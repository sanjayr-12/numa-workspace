# Design and UI rules

Read this before adding a visual element, animation, screen, or interaction. `AGENTS.md` is the contract; this doc is the detail.

The product is defined by restraint. Treat visual additions as regressions unless justified.

- **Motion budget: opacity only outside arrange mode.** No entrance animations, no staggered grids, no parallax. Press feedback is an opacity change. The exceptions are in arrange mode (Home and workspace folders: one shared native-driven shake rotation, stopped while dragging, plus the drag and settle motion of the item being rearranged and the items springing to make room) and the Home charging bolt (one Reanimated opacity pulse that runs only while charging and Home page 0 is visible and active). Do not extend motion to other screens or states.
- **No** badges, notification dots, widgets, dock, search bar on the home screen, gamification, streaks, celebratory toasts, or decorative illustrations.
- Colors and spacing come from `src/constants/theme.ts` (`Colors`, `Spacing`). **Never hardcode a hex value or a pixel spacing in a component** — add a token instead.
- Use `ThemedView` / `ThemedText` and `useTheme()` so light and dark mode work without per-screen logic.
- Typography is bundled Open Sans (`assets/fonts/`, OFL 1.1), available offline in Regular 400, Medium 500, SemiBold 600, and Bold 700. Use the `Fonts` tokens from `theme.ts`; `ThemedText` maps its types to weights and every `TextInput` uses `Fonts.regular`. The native clock reads the same embedded `OpenSans-SemiBold.ttf`. Do not add remote font links or per-screen font families.
- Text hierarchy is semantic and must hold in both themes: section labels use `ThemedText type="section"` (bold, primary text color, uppercase tracked, header accessibility role); row labels and actions use primary text; explanatory copy and option descriptions use `textSecondary`; reserve `textTertiary` for metadata, placeholders, and quiet empty states. Never style a section heading with `textTertiary`.
- Settings and Options are grouped cards, not a flat text column: use `SettingsSection` for each section card (`backgroundElement`, hairline `border`, `Radii.medium`) and `SettingsRow` for every option. Add new settings as rows inside the relevant card, pass `divider` on all but the last row, put controls or values in `trailing`, and use `onPress` for tappable rows (which renders the right arrow affordance). Do not stack standalone paragraphs or hand-rolled buttons between sections.
- **Every screen uses `<Screen>` and `<ScreenHeader>` from `src/components/screen.tsx`.** The status-bar inset is applied in exactly one place — never call `useSafeAreaInsets().top` in a screen, and never hand-roll a header. Per-screen header padding is what caused titles to collide with the phone's status bar. Bottom insets are still per-screen (scroll content or footer), because only the screen knows what sits at the bottom.
- Icons are rendered with `expo-image` (installed app icons from `file://` URIs, workspace folder icons from bundled monochrome PNG templates with `tintColor`). Do not add an icon-font dependency or colorful workspace icons.
- Every interactive element needs an `accessibilityLabel` and a minimum 44×44 touch target.
- Empty states are a single quiet line of text. Never a doodle.
