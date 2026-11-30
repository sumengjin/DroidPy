export function formatDurationHMS(ms: number): string {
  const safeMs = Number.isFinite(ms) && ms > 0 ? ms : 0;
  // Keep sub-second executions measurable instead of rendering a misleading 00:00:00.\n  if (safeMs > 0 && safeMs < 1000) return `00:00:00.${String(Math.round(safeMs)).padStart(3, '0')}`;\n  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}
