import { describe, expect, it } from 'vitest';
import {
  asStrings,
  mergeDeviceData,
  sanitizeDeviceData,
  stableJson,
  type DeviceData,
} from '../../src/services/deviceSyncMerge';

const data = (partial: Partial<DeviceData> = {}): DeviceData => ({
  ...sanitizeDeviceData({}),
  ...partial,
});

const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;

/** Hai máy khác nhau, mọi mốc thời gian đều phân biệt. Mảng đã sắp xếp như đầu ra khi gộp. */
const phone = data({
  boss: { s1: { accuracyPct: 60 }, s2: { accuracyPct: 90 } },
  understood: ['a', 'b'],
  skipped: ['x'],
  activity: { [day(1)]: ['vocab'], [day(2)]: ['kanji'] },
  metrics: { [day(1)]: { vocabIds: ['1'], kanjiIds: [], grammarIds: ['g1'] } },
  kanji: ['水', '火'],
  kanjiMarks: { 火: { on: true, at: 10 }, 水: { on: true, at: 40 } },
  prefs: { level: 'N4', N5: 'mimi' },
  prefMarks: { level: 50, N5: 5 },
  highScores: { match: 100 },
  ui: { theme: { value: 'dark', at: 30 } },
});

const laptop = data({
  boss: { s1: { accuracyPct: 80 } },
  understood: ['b', 'c'],
  skipped: ['y'],
  activity: { [day(1)]: ['grammar'] },
  metrics: { [day(1)]: { vocabIds: ['2'], kanjiIds: ['k1'], grammarIds: ['g1'] } },
  kanji: ['木'],
  kanjiMarks: { 火: { on: false, at: 20 }, 水: { on: false, at: 15 } },
  prefs: { level: 'N3', N5: 'minna' },
  prefMarks: { level: 20, N5: 90 },
  highScores: { match: 70, speed: 12 },
  ui: { theme: { value: 'light', at: 35 } },
});

describe('sanitizeDeviceData', () => {
  it.each([null, undefined, 'abc', 42, []])('đầu vào %j cho ra dữ liệu rỗng', (raw) => {
    expect(sanitizeDeviceData(raw)).toEqual({
      boss: {},
      understood: [],
      skipped: [],
      activity: {},
      metrics: {},
      kanji: [],
      kanjiMarks: {},
      prefs: {},
      prefMarks: {},
      highScores: {},
      ui: {},
    });
  });

  it('bỏ các mục sai kiểu, giữ các mục đúng', () => {
    const clean = sanitizeDeviceData({
      boss: { ok: { accuracyPct: 5, extra: 1 }, bad: { accuracyPct: '5' }, none: null },
      understood: ['a', '', 3, null],
      activity: { [day(1)]: ['vocab', 7], [day(2)]: 'vocab' },
      metrics: { [day(1)]: { vocabIds: ['1', 2] }, [day(2)]: 5 },
      kanjiMarks: { a: { on: true, at: 1 }, b: { on: 'yes', at: 1 }, c: { on: true } },
      prefs: { level: 'N3', N5: 1 },
      prefMarks: { level: 1, N5: '1' },
      highScores: { match: 3, speed: 'x' },
      ui: { a: { value: false, at: 1 }, b: { at: 1 }, c: { value: 1 } },
    });
    expect(clean.boss).toEqual({ ok: { accuracyPct: 5, extra: 1 } });
    expect(clean.understood).toEqual(['a']);
    expect(clean.activity).toEqual({ [day(1)]: ['vocab'] });
    expect(clean.metrics).toEqual({ [day(1)]: { vocabIds: ['1'], kanjiIds: [], grammarIds: [] } });
    expect(clean.kanjiMarks).toEqual({ a: { on: true, at: 1 } });
    expect(clean.prefs).toEqual({ level: 'N3' });
    expect(clean.prefMarks).toEqual({ level: 1 });
    expect(clean.highScores).toEqual({ match: 3 });
    expect(clean.ui).toEqual({ a: { value: false, at: 1 } });
  });

  it('asStrings trả mảng rỗng khi không phải mảng', () => {
    expect(asStrings({ 0: 'a' })).toEqual([]);
  });
});

describe('mergeDeviceData: từng quy tắc', () => {
  const merged = mergeDeviceData(phone, laptop);

  it('boss: giữ lần có độ chính xác cao hơn, không mất ải chỉ có ở một máy', () => {
    expect(merged.boss).toEqual({ s1: { accuracyPct: 80 }, s2: { accuracyPct: 90 } });
  });

  it('boss: bằng điểm thì giữ bản trên máy này', () => {
    const local = data({ boss: { s: { accuracyPct: 50, from: 'local' } } });
    const remote = data({ boss: { s: { accuracyPct: 50, from: 'remote' } } });
    expect(mergeDeviceData(local, remote).boss.s.from).toBe('local');
  });

  it('đã hiểu / đã bỏ qua: hợp hai tập, không trùng', () => {
    expect(merged.understood).toEqual(['a', 'b', 'c']);
    expect(merged.skipped).toEqual(['x', 'y']);
  });

  it('hoạt động và số liệu theo ngày: hợp theo từng ngày', () => {
    expect(merged.activity).toEqual({ [day(1)]: ['grammar', 'vocab'], [day(2)]: ['kanji'] });
    expect(merged.metrics[day(1)]).toEqual({ vocabIds: ['1', '2'], kanjiIds: ['k1'], grammarIds: ['g1'] });
  });

  it('chỉ giữ 14 ngày gần nhất', () => {
    const activity = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [day(i + 1), ['vocab']]));
    const later = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [day(i + 11), ['kanji']]));
    const keys = Object.keys(mergeDeviceData(data({ activity }), data({ activity: later })).activity);
    expect(keys).toHaveLength(14);
    expect(keys[0]).toBe(day(7));
    expect(keys.at(-1)).toBe(day(20));
  });

  it('kanji: đánh dấu mới nhất thắng, bỏ dấu thì gỡ khỏi danh sách', () => {
    expect(merged.kanjiMarks).toEqual({ 火: { on: false, at: 20 }, 水: { on: true, at: 40 } });
    expect(merged.kanji).toEqual(['木', '水'].sort());
  });

  it('kanji: dấu "bật" được thêm vào danh sách dù máy chưa có chữ đó', () => {
    const remote = data({ kanjiMarks: { 金: { on: true, at: 1 } } });
    expect(mergeDeviceData(data(), remote).kanji).toEqual(['金']);
  });

  it('cài đặt: lựa chọn chọn sau thắng', () => {
    expect(merged.prefs).toEqual({ level: 'N4', N5: 'minna' });
    expect(merged.prefMarks).toEqual({ level: 50, N5: 90 });
  });

  it('cài đặt không có mốc thời gian: bản trên tài khoản thắng', () => {
    const result = mergeDeviceData(data({ prefs: { level: 'N4' } }), data({ prefs: { level: 'N3' } }));
    expect(result.prefs.level).toBe('N3');
  });

  it('điểm cao: lấy số lớn hơn', () => {
    expect(merged.highScores).toEqual({ match: 100, speed: 12 });
  });

  it('giao diện: chọn sau thắng, hòa thì bản trên tài khoản', () => {
    expect(merged.ui.theme).toEqual({ value: 'light', at: 35 });
    const local = data({ ui: { theme: { value: 'dark', at: 1 } } });
    const remote = data({ ui: { theme: { value: 'light', at: 1 } } });
    expect(mergeDeviceData(local, remote).ui.theme.value).toBe('light');
  });
});

describe('mergeDeviceData: tính chất', () => {
  it('gộp với dữ liệu rỗng giữ nguyên', () => {
    expect(mergeDeviceData(phone, data())).toEqual(phone);
    expect(mergeDeviceData(data(), phone)).toEqual(phone);
  });

  it('gộp a với chính a ra a', () => {
    expect(mergeDeviceData(phone, phone)).toEqual(phone);
    expect(mergeDeviceData(laptop, laptop)).toEqual(laptop);
  });

  it('gộp lại lần nữa cho cùng kết quả', () => {
    const once = mergeDeviceData(phone, laptop);
    expect(mergeDeviceData(once, laptop)).toEqual(once);
    expect(mergeDeviceData(once, phone)).toEqual(once);
  });

  it('đổi thứ tự hai máy không đổi kết quả khi không có trường hợp hòa', () => {
    expect(stableJson(mergeDeviceData(phone, laptop))).toBe(stableJson(mergeDeviceData(laptop, phone)));
  });

  it('không sửa dữ liệu đầu vào', () => {
    const before = stableJson([phone, laptop]);
    mergeDeviceData(phone, laptop);
    expect(stableJson([phone, laptop])).toBe(before);
  });
});

describe('stableJson', () => {
  it('không phụ thuộc thứ tự khóa và bỏ giá trị undefined', () => {
    expect(stableJson({ b: 1, a: [{ d: undefined, c: null }] })).toBe('{"a":[{"c":null}],"b":1}');
    expect(stableJson(undefined)).toBe('null');
  });
});
