import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildXlsx } from '../../src/utils/xlsxWriter';
import { MEMBER_SHEET_HEADER, memberSheetRows, sanitizeReport } from '../../src/services/roadmapReportService';

type Members = Parameters<typeof memberSheetRows>[0];

/** Reads a stored (uncompressed) zip and checks every entry's CRC. */
function unzip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const files = new Map<string, string>();
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const method = view.getUint16(at + 8, true);
    const crc = view.getUint32(at + 14, true);
    const size = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const extraLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 30, at + 30 + nameLength));
    const start = at + 30 + nameLength + extraLength;
    const data = bytes.subarray(start, start + size);
    if (method !== 0) throw new Error(`${name}: compressed`);
    if (crc32(data) !== crc) throw new Error(`${name}: bad CRC`);
    files.set(name, new TextDecoder().decode(data));
    at = start + size;
  }
  if (view.getUint32(at, true) !== 0x02014b50) throw new Error('no central directory');
  return files;
}

const unescapeXml = (text: string) =>
  text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

function columnIndex(ref: string): number {
  let index = 0;
  for (const ch of ref.replace(/\d+$/, '')) index = index * 26 + (ch.charCodeAt(0) - 64);
  return index - 1;
}

/** Cell values by row; numbers as numbers, text as text. */
function readSheet(xml: string): Array<Array<string | number | null>> {
  const rows: Array<Array<string | number | null>> = [];
  for (const [, rowNumber, body] of xml.matchAll(/<row r="(\d+)">(.*?)<\/row>/g)) {
    const row: Array<string | number | null> = [];
    for (const [, ref, attrs, inner] of body.matchAll(/<c r="([A-Z]+\d+)"([^>]*)>(.*?)<\/c>/g)) {
      const value = attrs.includes('t="inlineStr"')
        ? unescapeXml(inner.match(/<t[^>]*>(.*?)<\/t>/s)?.[1] ?? '')
        : Number(inner.match(/<v>(.*?)<\/v>/)?.[1]);
      row[columnIndex(ref)] = value;
    }
    rows[Number(rowNumber) - 1] = Array.from(row, (cell) => cell ?? null);
  }
  return rows;
}

const members = [
  {
    userId: '1',
    name: '=HYPERLINK("x")',
    updatedAt: '2026-12-06T10:00:00Z',
    note: { text: 'Chăm <b>& tốt', at: '' },
    report: sanitizeReport({
      total: 3,
      stages: {
        s1: { date: '2026-12-05', stars: 3, minutes: 12, test: [8, 10] },
        'kana-s1': { date: '2026-12-04', stars: 1, minutes: 3 },
      },
      lessons: {
        a: { title: 'Trợ từ', total: 3, correct: 2, best: 3, tries: 2, at: Date.UTC(2026, 11, 6), wrong: ['Câu 2', 'は vs が'] },
      },
    }),
  },
  { userId: '2', name: 'Lan', updatedAt: '', note: { text: '', at: '' }, report: sanitizeReport({}) },
] as unknown as Members;

describe('learner sheet export', async () => {
  const blob = buildXlsx('Học viên: [lớp]/1', memberSheetRows(members), [20, 10]);
  const files = unzip(new Uint8Array(await blob.arrayBuffer()));
  const sheet = files.get('xl/worksheets/sheet1.xml') ?? '';
  const rows = readSheet(sheet);

  it('is a valid package with the parts Excel needs', () => {
    for (const part of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml']) {
      expect(files.has(part)).toBe(true);
    }
    expect(files.get('xl/workbook.xml')).toContain('name="Học viên   lớp  1"');
  });

  it('writes text as text, never as a formula', () => {
    expect(rows[0]).toEqual(MEMBER_SHEET_HEADER);
    expect(rows[1][0]).toBe('=HYPERLINK("x")');
    expect(sheet).not.toContain('<f>');
  });

  it('has a summary row, a row per stage and a row per lesson', () => {
    expect(rows).toHaveLength(1 + 4 + 1);
    expect(rows[1][3]).toBe(1);
    expect(rows[1][4]).toBe(3);
    expect(rows[1][8]).toBe(15);
    expect(rows[1][11]).toBe('Chăm <b>& tốt');
    expect(rows[2][2]).toBe('Kana 1');
    expect(rows[3][2]).toBe('Màn 1');
    expect(rows[3][3]).toBe(8);
    expect(rows[3][9]).toBe('05/12/2026');
    expect(rows[4][2]).toBe('Trợ từ');
    expect(rows[4][5]).toBe(3);
    expect(rows[4][10]).toBe('Câu 2; は vs が');
    expect(rows[5][0]).toBe('Lan');
    expect(rows[5][3]).toBe(0);
  });
});
