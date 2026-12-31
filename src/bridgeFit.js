export function bridgeFitScale(available, needed) {
  if (available <= 0 || needed <= 0) return 1;
  return Math.min(1, available / needed);
}
