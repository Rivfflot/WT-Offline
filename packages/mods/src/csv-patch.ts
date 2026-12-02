/**
 * Incremental semicolon-separated localization CSV merger for `lang.vromfs.bin` (`*.csv.patch.csv`).
 *
 * Keeps the stock file's column layout and quoting conventions while merging matching row keys
 * (column 0) and appending new entries from each enabled mod in load order.
 */

export function mergeLocalizationCsv(baseCsv: string, patchCsv: string): string {
  const hasBom = baseCsv.startsWith('\uFEFF');
  const newline = baseCsv.includes('\r\n') ? '\r\n' : '\n';
  const cleanBase = hasBom ? baseCsv.slice(1) : baseCsv;
  const cleanPatch = patchCsv.startsWith('\uFEFF') ? patchCsv.slice(1) : patchCsv;

  const baseLines = splitCsvLines(cleanBase);
  const patchLines = splitCsvLines(cleanPatch);
  if (baseLines.length === 0 || patchLines.length <= 1) return baseCsv;

  const baseHeader = parseSemicolonRow(baseLines[0]!);
  const patchHeader = parseSemicolonRow(patchLines[0]!);
  const baseColIndex = new Map<string, number>();
  baseHeader.forEach((name, idx) => baseColIndex.set(name.trim(), idx));

  const colMapping: Array<{ readonly patchIdx: number; readonly baseIdx: number }> = [];
  for (let pIdx = 1; pIdx < patchHeader.length; pIdx += 1) {
    const colName = patchHeader[pIdx]!.trim();
    const bIdx = baseColIndex.get(colName);
    if (bIdx !== undefined) colMapping.push({ patchIdx: pIdx, baseIdx: bIdx });
  }
  if (colMapping.length === 0) return baseCsv;

  // Map existing key -> line index in baseLines for fast in-place updates.
  const rowIndexByKey = new Map<string, number>();
  for (let i = 1; i < baseLines.length; i += 1) {
    const line = baseLines[i]!;
    if (!line.trim()) continue;
    const key = firstField(line);
    if (key) rowIndexByKey.set(key, i);
  }

  const outLines = [...baseLines];
  const trailingBlank = outLines.length > 0 && outLines[outLines.length - 1] === '';
  if (trailingBlank) outLines.pop();

  for (let i = 1; i < patchLines.length; i += 1) {
    const line = patchLines[i]!;
    if (!line.trim()) continue;
    const patchCols = parseSemicolonRow(line);
    const key = patchCols[0] ?? '';
    if (!key) continue;

    const existingIdx = rowIndexByKey.get(key);
    if (existingIdx !== undefined) {
      const merged = parseSemicolonRow(outLines[existingIdx]!);
      while (merged.length < baseHeader.length) merged.push('');
      for (const { patchIdx, baseIdx } of colMapping) {
        const replacement = patchCols[patchIdx];
        if (replacement !== undefined && replacement !== '') merged[baseIdx] = replacement;
      }
      outLines[existingIdx] = formatSemicolonRow(merged);
    } else {
      const created = new Array<string>(baseHeader.length).fill('');
      created[0] = key;
      for (const { patchIdx, baseIdx } of colMapping) {
        const val = patchCols[patchIdx];
        if (val !== undefined) created[baseIdx] = val;
      }
      rowIndexByKey.set(key, outLines.length);
      outLines.push(formatSemicolonRow(created));
    }
  }

  const result = outLines.join(newline) + (trailingBlank ? newline : '');
  return hasBom ? `\uFEFF${result}` : result;
}

function splitCsvLines(text: string): string[] {
  // Handle quoted fields that may span multiple lines.
  const lines: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '""';
        i += 1;
      } else {
        inQuotes = !inQuotes;
        current += ch;
      }
      continue;
    }
    if (!inQuotes && (ch === '\n' || (ch === '\r' && text[i + 1] === '\n'))) {
      lines.push(current);
      current = '';
      if (ch === '\r') i += 1;
      continue;
    }
    current += ch;
  }
  lines.push(current);
  return lines;
}

function parseSemicolonRow(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ';' && !inQuotes) {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function firstField(line: string): string {
  if (line.startsWith('"')) {
    const cols = parseSemicolonRow(line);
    return cols[0] ?? '';
  }
  const semi = line.indexOf(';');
  return semi >= 0 ? line.slice(0, semi) : line;
}

function formatSemicolonRow(fields: readonly string[]): string {
  return fields.map((field) => `"${field.replaceAll('"', '""')}"`).join(';');
}
