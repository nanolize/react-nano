// @flow
const staticInitiators = new Set(['css', 'script', 'font', 'img', 'image', 'input', 'link']);

// Mbps. Averages the throughput of up to eleven static resources from the resource timing
// buffer, counting requests that overlap one as part of it; else the Network Information
// downlink; else 5.
export default function estimateBandwidth(): number {
  if (typeof performance.getEntriesByType === 'function') {
    const entries = performance.getEntriesByType('resource');
    let count = 0;
    let bits = 0;
    for (let i = 0; i < entries.length && count <= 10; i++) {
      const entry: any = entries[i];
      if (!entry.transferSize || !entry.duration || !staticInitiators.has(entry.initiatorType)) {
        continue;
      }
      const end = entry.responseEnd;
      let overlapping = 0;
      let j = i + 1;
      for (; j < entries.length; j++) {
        const other: any = entries[j];
        const start = other.startTime;
        if (start > end) {
          break;
        }
        if (other.transferSize && staticInitiators.has(other.initiatorType)) {
          const otherEnd = other.responseEnd;
          overlapping += other.transferSize * (otherEnd < end ? 1 : (end - start) / (otherEnd - start));
        }
      }
      i = j - 1;
      bits += ((entry.transferSize + overlapping) * 8) / (entry.duration / 1000);
      count++;
    }
    if (count > 0) {
      return bits / count / 1e6;
    }
  }
  const connection = (navigator as any).connection;
  if (connection && typeof connection.downlink === 'number') {
    return connection.downlink;
  }
  return 5;
}
