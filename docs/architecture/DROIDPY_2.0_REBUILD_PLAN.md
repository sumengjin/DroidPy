# DroidPy 2.0 — Native Workspace Rebuild

> Status: approved direction and implementation baseline
> Working branch: `droidpy-2.0/native-compose`
> Safety branch: `backup/pre-droidpy-2.0-2026-12-02`
> Reference UI: release tag `v1.2.42`

## Product decision

DroidPy 2.0 rebuilds the Android application shell and visible workspace as a coherent Kotlin + Jetpack Compose application. This is not a visual patch series and not a rewrite of the Python runtime.

The main workspace must return to the clear, compact working model established by DroidPy 1.2.42. The reference is its information architecture and task flow: a single recognizable workspace, stable navigation, editor and terminal as the primary work surfaces, and supporting files/browser/settings/logs as predictable destinations. Later experimental layouts are not the design authority.

Before implementation of each screen, inspect the exact `v1.2.42` implementation and its associated components/styles. Rebuild the behavior natively; do not blindly copy old React markup or CSS.

## Non-negotiable preservation boundary

Keep and regression-test:
- Embedded Termux / ARM64 Python runtime, process lifecycle, PTY/stdin and native bridge.
- Termux official APT and PyPI package flows, wheel/ABI checks, package backup/restore.
- Existing user scripts, project folders, editor history, settings, backups and external storage references.
- Crawler browser's independent WebView, cookies, session, headers, user-agent and storage behavior.
- Package IDs, signing identity/keys, upgrade compatibility, CI signing verification and artifact workflow.
- Frostwork integration work and the separate Frostwork repository; do not assume it is safe to remove or replace.

No migration may clear, rename, silently transform, or take exclusive ownership of existing user data without a validated compatibility adapter and recovery path.

## Architecture

### 1. App shell and navigation

Compose becomes the sole owner of the Android-visible app shell, top-level navigation, overlays, window insets and workspace layout. React must no longer mirror navigation state or decide the Android app's visible root.

Use one navigation state source (StateFlow/reducer) and one adaptive window state:
- Compact phone and tablet portrait: one primary destination at a time.
- Expanded tablet landscape: editor and terminal/output split workspace with a persistent, draggable divider.
- Rotation, multi-window resizing, Back, overlays and IME must preserve active file, editor selection/scroll, terminal process/output and split ratio.
- Back behavior is predictable: close the top overlay, then return within the current destination, then leave the app. Do not add global swipe-to-switch gestures.

### 2. Unified design system

One token source controls all screens:
- Theme color roles and contrast-aware foregrounds.
- Typography, icon sizes, spacing, touch targets and shape.
- Surface opacity and background composition.
- Elevation/overlay hierarchy, motion and focus states.
- Status/navigation bar appearance and WindowInsets handling.

All Android buttons are icon/text controls without decorative button frames or filled backgrounds unless a genuine state requires one. Editor and terminal surfaces use the same theme and workspace-opacity policy. The 3D realistic background remains visible through the translucent workspace; text and icons remain legible through adaptive contrast, not per-button background patches.

### 3. Primary workspace

The 1.2.42 working model is the product reference. Re-establish a stable hierarchy:
- Editor and terminal are the two primary work surfaces.
- Run/stop and pause/resume controls have consistent position, dimensions and state semantics.
- Copy, logs and clear actions have one shared order, icon language and sizing.
- File, browser, examples and settings are supporting destinations, not competing toolbars.
- Phone and tablet use the same components and visual rules; only adaptive layout changes.

### 4. Native feature modules

Migrate one vertical slice at a time:
1. App shell, navigation, theme/background and system bars.
2. Primary workspace frame and adaptive editor/terminal split.
3. Terminal presentation/input over the existing native Termux bridge.
4. Files, examples and safe storage repository.
5. Settings and persisted preferences.
6. Editor surface and editing capabilities.
7. Search/replace, logs, browser entry, updater and remaining dialogs.

The editor is a first-class engineering project. Do not claim parity using a bare BasicTextField. Prototype and test syntax highlighting, large files, selection, IME, undo/redo, indentation, completion, diagnostics and search/replace before retiring the current editor implementation.

The crawler browser may remain an isolated WebView because it is an actual browser feature. It must not own the app shell or workspace navigation.

## Implementation gates

For every module:
1. Inventory the 1.2.42 behavior, current implementation, settings/data keys and side effects.
2. Define typed Kotlin state/repository contracts before UI wiring.
3. Implement the native screen using shared components and tokens.
4. Add unit/UI tests for behavior, state restoration, failure recovery and localization.
5. Run Python/frontend checks, Kotlin tests, ARM64 Debug APK build and signature verification.
6. Verify on phone and tablet where device behavior matters: portrait/landscape, IME, Back, touch, drag/cancel, background/foreground and accessibility.
7. Remove the corresponding old Android Web UI only after parity and regression gates pass.

CI success does not count as physical-device acceptance. Report those separately.

## Release and repository safety

- Keep the current migration work and the known-good build history intact.
- Work only on `droidpy-2.0/native-compose` for the rebuild until explicitly redirected.
- Keep `backup/pre-droidpy-2.0-2026-12-02` unchanged as the pre-rebuild recovery point.
- Do not merge PRs, publish Releases, rotate signing keys, change package IDs or overwrite the stable line without explicit authorization.
- Build debug/test artifacts as needed; clearly label them as such.

## First implementation milestone

Create a Compose-owned app shell that can render the main workspace without mounting the React application WebView. Keep the legacy UI available as a temporary rollback path while the new shell is validated. The crawler WebView remains a separately mounted feature.

Acceptance:
- Main workspace root is Compose, not React WebView.
- Top-level navigation is driven only by Kotlin state.
- System bars and WindowInsets are handled once at the root.
- Theme/background/opacity/foreground contrast are sourced from shared tokens.
- Existing Termux bridge and user data are untouched.
- Debug APK CI and signature checks pass.
