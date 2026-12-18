// Prefix widths keep the full scrollbar even when most groups are unmounted.
export function chartOffsets(widths: number[]) {
  const offsets = [0];
  for (const width of widths) offsets.push(offsets[offsets.length - 1] + width);
  return offsets;
}

export function chartWindow(offsets: number[], left: number, width: number) {
  const count = offsets.length - 1;
  const buffer = 3;
  function groupAt(x: number) {
    let lo = 0, hi = count;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (offsets[mid + 1] <= x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  const start = Math.max(0, groupAt(left) - buffer);
  const end = Math.min(count, groupAt(left + width) + 1 + buffer);
  return { start, end, before: offsets[start], after: offsets[count] - offsets[end] };
}
