import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [policy, divider, symbols, styles, designDoc, app, settingsWorkspace, codeEditor, fileExplorer] = await Promise.all([
  readFile(new URL('../src/services/gestureSystem.ts', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/TabletSplitLayout.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/AndroidSymbolBar.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../src/index.css', import.meta.url), 'utf8'),
  readFile(new URL('../docs/WORKSPACE_DESIGN.md', import.meta.url), 'utf8'),
  readFile(new URL('../src/App.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/SettingsWorkspace.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/CodeEditor.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/FileExplorer.tsx', import.meta.url), 'utf8'),
]);

assert.match(policy, /claimPointerGesture/);
assert.match(policy, /ownsPointerGesture/);
assert.match(policy, /releasePointerGesture/);
assert.match(policy, /GESTURE_POLICY/);
assert.match(policy, /GESTURE_PRIORITY/);
assert.match(policy, /visibilitychange/);
assert.match(divider, /claimPointerGesture/);
assert.match(divider, /ownsPointerGesture/);
assert.match(divider, /releasePointerGesture/);
assert.match(divider, /activePointerIdRef\.current = null/);
assert.match(divider, /cancelActivePointer/);
assert.match(divider, /useEffect\(\(\) => \{/);
assert.match(symbols, /claimPointerGesture/);
assert.match(symbols, /ownsPointerGesture/);
assert.match(symbols, /releasePointerGesture/);
assert.match(symbols, /const gestureOwned = ownsPointerGesture/);
assert.match(symbols, /cancelActiveSwipe/);
assert.match(symbols, /React\.useEffect\(\(\) => \{/);
assert.doesNotMatch(symbols, /onPointerDown=\{handleTouchSafe/);
assert.match(symbols, /onClick=\{onUndo\}/);
assert.match(symbols, /onClick=\{onRedo\}/);
assert.doesNotMatch(fileExplorer, /onMouseDown=/);
assert.match(styles, /--dp-touch-target: 48px/);
assert.match(styles, /\.android-symbol-bar \{[\s\S]*?touch-action: pan-y/);
assert.match(policy, /minimumTouchTarget: 48/);
assert.match(styles, /--dp-motion-fast/);
assert.match(styles, /\.android-symbol-bar button \{\s*min-width: var\(--dp-touch-target\);\s*min-height: var\(--dp-touch-target\);/);
assert.match(styles, /\.dp-phone-nav-item\[aria-current="page"\] \{\s*color: var\(--ide-accent-text\);\s*background: transparent;/);
assert.doesNotMatch(styles, /\.dp-phone-nav-item\[aria-current="page"\]::before/);
assert.ok(styles.includes('.dp-nav-item,\n.dp-icon-button'));
assert.match(designDoc, /Gesture ownership and conflict arbitration/);
assert.match(designDoc, /Android-first/);
assert.match(app, /const isPhoneLayoutRef = useRef\(isPhoneLayout\)/);
assert.match(app, /if \(isPhoneLayoutRef\.current && mobileTabRef\.current !== 'editor'\)/, 'phone Back fallback must only return to the editor from a non-editor workspace');
assert.match(app, /if \(isPhoneLayoutRef\.current && mobileTabRef\.current !== 'editor'\) \{\s*mobileTabHistoryRef\.current = \[\];/, 'phone Back fallback must clear obsolete React history before returning to the editor');
assert.match(settingsWorkspace, /claimPointerGesture\(event\.pointerId, 'overlay'\)/);
assert.match(codeEditor, /handleSearchOverlayPointerDown/);
assert.match(codeEditor, /releaseSearchOverlayPointer/);
assert.match(codeEditor, /searchOverlayPointers\.forEach/);

console.log('DroidPy design, adaptive layout and gesture ownership checks passed.');
