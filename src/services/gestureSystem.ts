/**
 * DroidPy global pointer-gesture policy.
 *
 * A pointer may be owned by exactly one direct-manipulation surface at a time.
 * Components keep their own gesture state; this module only arbitrates ownership
 * so nested workspaces cannot process the same pointer as unrelated gestures.
 */
export type GestureOwner =
  | 'tablet-divider'
  | 'editor-symbol-strip'
  | 'editor-content'
  | 'terminal-content'
  | 'workspace-navigation'
  | 'overlay';

export type GestureAxis = 'horizontal' | 'vertical' | 'undetermined';

export const GESTURE_POLICY = Object.freeze({
  tapSlop: 8,
  axisLockSlop: 10,
  longPressDelayMs: 480,
  doubleTapDelayMs: 300,
  edgeBackWidth: 24,
  minimumTouchTarget: 48,
});

const GESTURE_PRIORITY: Record<GestureOwner, number> = {
  'workspace-navigation': 10,
  'terminal-content': 40,
  'editor-content': 40,
  'editor-symbol-strip': 70,
  'tablet-divider': 70,
  overlay: 100,
};

const pointerOwners = new Map<number, GestureOwner>();

/**
 * Claim a pointer using explicit priority. A higher-priority surface may preempt
 * a lower-priority one; a lower-priority surface can never steal an active gesture.
 */
export function claimPointerGesture(pointerId: number, owner: GestureOwner): boolean {
  const current = pointerOwners.get(pointerId);
  if (!current) {
    pointerOwners.set(pointerId, owner);
    return true;
  }
  if (current === owner) return true;
  if (GESTURE_PRIORITY[owner] <= GESTURE_PRIORITY[current]) return false;
  pointerOwners.set(pointerId, owner);
  return true;
}

export function ownsPointerGesture(pointerId: number, owner: GestureOwner): boolean {
  return pointerOwners.get(pointerId) === owner;
}

export function releasePointerGesture(pointerId: number, owner: GestureOwner): void {
  if (pointerOwners.get(pointerId) === owner) pointerOwners.delete(pointerId);
}

export function cancelPointerGesture(pointerId: number): void {
  pointerOwners.delete(pointerId);
}

export function cancelAllPointerGestures(): void {
  pointerOwners.clear();
}

/** Resolve directional intent only after the configured touch slop is crossed. */
export function resolveGestureAxis(
  deltaX: number,
  deltaY: number,
  threshold = GESTURE_POLICY.axisLockSlop,
): GestureAxis {
  const x = Math.abs(deltaX);
  const y = Math.abs(deltaY);
  if (Math.max(x, y) < threshold) return 'undetermined';
  if (x === y) return 'undetermined';
  return x > y ? 'horizontal' : 'vertical';
}


// Never retain a pointer claim after Android interrupts the WebView or the app
// moves to the background. Pointer-specific cancel/lost-capture handlers remain
// the normal cleanup path.
if (typeof window !== 'undefined') {
  window.addEventListener('blur', cancelAllPointerGestures);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') cancelAllPointerGestures();
  });
}
