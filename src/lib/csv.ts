type Cell = string | number | boolean | null | undefined;

/** Quote a CSV field per RFC 4180 (double quotes when it contains ,"\n or \r). */
function quote(value: Cell): string {
  const s = value == null ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Build a CSV document from headers and rows. Prefixed with a UTF-8 BOM so
 * Excel opens accented text correctly. Uses CRLF line endings (RFC 4180).
 */
export function buildCsv(headers: string[], rows: Cell[][]): string {
  const lines = [headers, ...rows].map((r) => r.map(quote).join(','));
  return `﻿${lines.join('\r\n')}\r\n`;
}

/** A Response that downloads `csv` as `filename`. */
export function csvResponse(csv: string, filename: string): Response {
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
