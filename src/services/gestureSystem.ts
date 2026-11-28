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
  minimumTouchTarget: 44,
});

const pointerOwners = new Map<number, GestureOwner>();

/** Claim a pointer for one gesture surface. Never silently steal ownership. */
export function claimPointerGesture(pointerId: number, owner: GestureOwner): boolean {
  if (pointerOwners.has(pointerId)) return pointerOwners.get(pointerId) === owner;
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
