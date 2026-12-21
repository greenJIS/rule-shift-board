export function formatDuration(ms: number, opts?: { tenths?: boolean }): string {
  if (!Number.isFinite(ms) || ms < 0) return opts?.tenths ? '00:00.0' : '00:00';
  const clamped = Math.round(ms);

  if (opts?.tenths) {
    const totalTenths = Math.floor(clamped / 100);
    const tenths = totalTenths % 10;
    const totalSec = Math.floor(totalTenths / 10);
    const secs = totalSec % 60;
    const totalMins = Math.floor(totalSec / 60);
    const mins = totalMins % 60;
    const hours = Math.floor(totalMins / 60);
    if (hours > 0) {
      return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }

  const totalSec = Math.floor(clamped / 1000);
  const secs = totalSec % 60;
  const totalMins = Math.floor(totalSec / 60);
  const mins = totalMins % 60;
  const hours = Math.floor(totalMins / 60);
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
