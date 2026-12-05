export function formatDurationHMS(ms: number): string {
  const safeMs = Number.isFinite(ms) && ms > 0 ? ms : 0;
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const twoDigits = (value: number) => String(value).padStart(2, '0');

  if (hours > 0) {
    return [hours, minutes, seconds].map(twoDigits).join(':');
  }
  if (minutes > 0) {
    return [minutes, seconds].map(twoDigits).join(':');
  }
  return twoDigits(seconds);
}
