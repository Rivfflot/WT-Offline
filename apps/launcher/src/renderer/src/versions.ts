/**
 * Game versions against the versions the patches were verified on (multi-version adaptation:
 * the adaptation is chosen by the copy's version; without one for it, the nearest is used).
 */

/** Whether the patches were verified on this game version. */
export function isVerified(version: string | null, supported: readonly string[]): boolean {
  return version !== null && supported.includes(version);
}

/**
 * The adaptation used for a game version: the version itself when verified, otherwise the
 * newest verified version not above it, otherwise the oldest verified version.
 */
export function adaptationFor(version: string | null, supported: readonly string[]): string | null {
  const sorted = [...supported].sort(compareVersions);
  if (sorted.length === 0) return null;
  if (version === null) return sorted.at(-1) ?? null;
  const notAbove = sorted.filter((candidate) => compareVersions(candidate, version) <= 0);
  return notAbove.at(-1) ?? sorted[0] ?? null;
}

function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}
