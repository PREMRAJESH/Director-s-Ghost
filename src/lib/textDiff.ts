export interface DiffLine {
  kind: 'unchanged' | 'added' | 'removed';
  text: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}

export interface TextDiffResult {
  lines: DiffLine[];
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
}

function splitNormalizedLines(text: string): string[] {
  if (!text) return [];
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
}

/**
 * Deterministic line-level LCS diff between baseText (A) and compareText (B).
 * Falls back cleanly to prefix/suffix + block diff if inputs exceed DP bounds.
 */
export function computeLineDiff(baseText: string, compareText: string): TextDiffResult {
  const a = splitNormalizedLines(baseText);
  const b = splitNormalizedLines(compareText);

  const m = a.length;
  const n = b.length;

  let prefix = 0;
  while (prefix < m && prefix < n && a[prefix] === b[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < m - prefix &&
    suffix < n - prefix &&
    a[m - 1 - suffix] === b[n - 1 - suffix]
  ) {
    suffix += 1;
  }

  const lines: DiffLine[] = [];
  for (let i = 0; i < prefix; i += 1) {
    lines.push({
      kind: 'unchanged',
      text: a[i]!,
      oldLineNumber: i + 1,
      newLineNumber: i + 1,
    });
  }

  const midA = a.slice(prefix, m - suffix);
  const midB = b.slice(prefix, n - suffix);

  if (midA.length * midB.length <= 250_000) {
    const dp: Int32Array[] = Array.from(
      { length: midA.length + 1 },
      () => new Int32Array(midB.length + 1)
    );

    for (let i = midA.length - 1; i >= 0; i -= 1) {
      const row = dp[i]!;
      const nextRow = dp[i + 1]!;
      for (let j = midB.length - 1; j >= 0; j -= 1) {
        if (midA[i] === midB[j]) {
          row[j] = 1 + nextRow[j + 1]!;
        } else {
          row[j] = Math.max(nextRow[j]!, row[j + 1]!);
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < midA.length || j < midB.length) {
      if (i < midA.length && j < midB.length && midA[i] === midB[j]) {
        lines.push({
          kind: 'unchanged',
          text: midA[i]!,
          oldLineNumber: prefix + i + 1,
          newLineNumber: prefix + j + 1,
        });
        i += 1;
        j += 1;
      } else if (
        j < midB.length &&
        (i === midA.length || dp[i]![j + 1]! >= dp[i + 1]![j]!)
      ) {
        lines.push({
          kind: 'added',
          text: midB[j]!,
          newLineNumber: prefix + j + 1,
        });
        j += 1;
      } else if (i < midA.length) {
        lines.push({
          kind: 'removed',
          text: midA[i]!,
          oldLineNumber: prefix + i + 1,
        });
        i += 1;
      }
    }
  } else {
    for (let i = 0; i < midA.length; i += 1) {
      lines.push({
        kind: 'removed',
        text: midA[i]!,
        oldLineNumber: prefix + i + 1,
      });
    }
    for (let j = 0; j < midB.length; j += 1) {
      lines.push({
        kind: 'added',
        text: midB[j]!,
        newLineNumber: prefix + j + 1,
      });
    }
  }

  for (let s = 0; s < suffix; s += 1) {
    const oldIdx = m - suffix + s;
    const newIdx = n - suffix + s;
    lines.push({
      kind: 'unchanged',
      text: a[oldIdx]!,
      oldLineNumber: oldIdx + 1,
      newLineNumber: newIdx + 1,
    });
  }

  let addedCount = 0;
  let removedCount = 0;
  let unchangedCount = 0;
  for (const l of lines) {
    if (l.kind === 'added') addedCount += 1;
    else if (l.kind === 'removed') removedCount += 1;
    else unchangedCount += 1;
  }

  return { lines, addedCount, removedCount, unchangedCount };
}
