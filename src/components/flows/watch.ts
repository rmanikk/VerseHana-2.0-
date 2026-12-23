// Bound credited progress by both the playback clock and foreground time.
// A loop reset, seek or delayed callback is not evidence of time watched.
export function watchedStep(delta: number, elapsed: number, playing: boolean) {
  if (
    !playing ||
    !(elapsed > 0 && elapsed <= 1 && delta > 0 && delta <= elapsed + 0.2)
  )
    return 0;
  return Math.min(delta, elapsed);
}
export function qualifies(seconds: number, duration: number | null) {
  return seconds >= Math.min(duration || 3, 3);
}
