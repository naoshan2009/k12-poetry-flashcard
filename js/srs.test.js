import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock globals that srs.js depends on
const mockStates = {};
vi.stubGlobal('loadSRSStates', () => ({ ...mockStates }));
vi.stubGlobal('getPoemSRSState', (poem) => {
  const key = `${poem.t}|${poem.a}`;
  return mockStates[key] || { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0 };
});
vi.stubGlobal('savePoemSRSState', (poem, state) => {
  const key = `${poem.t}|${poem.a}`;
  mockStates[key] = state;
});
vi.stubGlobal('UI', { showToast: vi.fn() });
vi.stubGlobal('getPoemSRSKey', (poem) => `${poem.t}|${poem.a}`);

// Import srs.js by evaluating it (it uses globals, not ESM exports)
import { readFileSync } from 'fs';
import { join } from 'path';

const srsCode = readFileSync(join(import.meta.dirname, 'srs.js'), 'utf-8');
const _srsTarget = {};
const fn = new Function('_srsTarget', 'loadSRSStates', 'getPoemSRSState', 'savePoemSRSState', 'UI', 'getPoemSRSKey',
  srsCode.replace('const SRS = {', '_srsTarget.SRS = {') + '\nreturn _srsTarget.SRS;');
fn(_srsTarget, globalThis.loadSRSStates, globalThis.getPoemSRSState, globalThis.savePoemSRSState, globalThis.UI, globalThis.getPoemSRSKey);
const SRS = _srsTarget.SRS;

const poem = (t, a) => ({ t, a });

describe('SRS.calculateNextReview', () => {
  const defaultState = { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0 };

  it('quality=0: 重置间隔，ease -0.2', () => {
    const before = Date.now();
    const result = SRS.calculateNextReview(0, { ...defaultState });
    const after = Date.now();
    expect(result.interval).toBe(0);
    expect(result.repetitions).toBe(0);
    expect(result.easeFactor).toBeCloseTo(2.3);
    expect(result.nextReview).toBeGreaterThanOrEqual(before);
    expect(result.nextReview).toBeLessThanOrEqual(after);
  });

  it('quality=0: ease 不低于 MIN_EASE (1.3)', () => {
    const result = SRS.calculateNextReview(0, { interval: 10, repetitions: 5, easeFactor: 1.35 });
    expect(result.easeFactor).toBe(1.3);
  });

  it('quality=1: 首次复习，间隔=1', () => {
    const result = SRS.calculateNextReview(1, { ...defaultState });
    expect(result.interval).toBe(1);
    expect(result.repetitions).toBe(0);
    expect(result.easeFactor).toBeCloseTo(2.35);
  });

  it('quality=1: 第二次复习，间隔=10', () => {
    const result = SRS.calculateNextReview(1, { interval: 1, repetitions: 1, easeFactor: 2.5 });
    expect(result.interval).toBe(10);
    expect(result.repetitions).toBe(1);
  });

  it('quality=1: 之后，间隔 ×1.2', () => {
    const result = SRS.calculateNextReview(1, { interval: 100, repetitions: 2, easeFactor: 2.5 });
    expect(result.interval).toBe(120);
  });

  it('quality=1: ease 不低于 MIN_EASE', () => {
    const result = SRS.calculateNextReview(1, { interval: 10, repetitions: 2, easeFactor: 1.35 });
    expect(result.easeFactor).toBe(1.3);
  });

  it('quality=2: 首次复习，间隔=1天', () => {
    const result = SRS.calculateNextReview(2, { ...defaultState });
    expect(result.interval).toBe(SRS.DAY);
    expect(result.repetitions).toBe(1);
    expect(result.easeFactor).toBe(2.5);
  });

  it('quality=2: 第二次复习，间隔=6天', () => {
    const result = SRS.calculateNextReview(2, { interval: SRS.DAY, repetitions: 1, easeFactor: 2.5 });
    expect(result.interval).toBe(6 * SRS.DAY);
    expect(result.repetitions).toBe(2);
  });

  it('quality=2: 之后，间隔 ×EF', () => {
    const result = SRS.calculateNextReview(2, { interval: 1000, repetitions: 3, easeFactor: 2.6 });
    expect(result.interval).toBe(Math.round(1000 * 2.6));
  });

  it('quality=3: 首次掌握，间隔=4天', () => {
    const result = SRS.calculateNextReview(3, { ...defaultState });
    expect(result.interval).toBe(4 * SRS.DAY);
    expect(result.repetitions).toBe(1);
    expect(result.easeFactor).toBeCloseTo(2.65);
  });

  it('quality=3: 第二次掌握，间隔=10天', () => {
    const result = SRS.calculateNextReview(3, { interval: 4 * SRS.DAY, repetitions: 1, easeFactor: 2.5 });
    expect(result.interval).toBe(10 * SRS.DAY);
    expect(result.repetitions).toBe(2);
  });

  it('quality=3: 之后，间隔 ×EF×1.3', () => {
    const result = SRS.calculateNextReview(3, { interval: 1000, repetitions: 3, easeFactor: 2.4 });
    expect(result.interval).toBe(Math.round(1000 * 2.4 * 1.3));
  });

  it('nextReview: quality=0 时 nextReview = now', () => {
    const before = Date.now();
    const result = SRS.calculateNextReview(0, { ...defaultState });
    const after = Date.now();
    expect(result.nextReview).toBeGreaterThanOrEqual(before);
    expect(result.nextReview).toBeLessThanOrEqual(after);
  });

  it('nextReview: quality>0 时 nextReview = now + interval*60000', () => {
    const before = Date.now();
    const result = SRS.calculateNextReview(2, { ...defaultState });
    const after = Date.now();
    const expected = before + SRS.DAY * 60000;
    expect(result.nextReview).toBeGreaterThanOrEqual(expected - 100);
    expect(result.nextReview).toBeLessThanOrEqual(after + SRS.DAY * 60000 + 100);
  });
});

describe('SRS.time units', () => {
  it('时间单位常量正确', () => {
    expect(SRS.MINUTE).toBe(1);
    expect(SRS.HOUR).toBe(60);
    expect(SRS.DAY).toBe(1440);
    expect(SRS.WEEK).toBe(10080);
  });
});

describe('SRS.DEFAULT_STATE', () => {
  it('默认状态正确', () => {
    expect(SRS.DEFAULT_STATE).toEqual({
      interval: 0,
      repetitions: 0,
      easeFactor: 2.5,
      nextReview: 0
    });
  });
});

describe('SRS.sortQueueBySRS', () => {
  beforeEach(() => {
    Object.keys(mockStates).forEach(k => delete mockStates[k]);
  });

  it('空队列返回空数组', () => {
    expect(SRS.sortQueueBySRS([])).toEqual([]);
  });

  it('新学(interval=0)排最前', () => {
    const a = poem('A', 'author');
    const b = poem('B', 'author');
    mockStates['A|author'] = { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0 };
    mockStates['B|author'] = { interval: 100, repetitions: 1, easeFactor: 2.5, nextReview: Date.now() + 100000 };
    const result = SRS.sortQueueBySRS([b, a]);
    expect(result[0].t).toBe('A');
  });

  it('待复习(overdue)排在新学之后', () => {
    const a = poem('A', 'author');
    const b = poem('B', 'author');
    const c = poem('C', 'author');
    mockStates['A|author'] = { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0 };
    mockStates['B|author'] = { interval: 100, repetitions: 1, easeFactor: 2.5, nextReview: Date.now() - 1000 };
    mockStates['C|author'] = { interval: 100, repetitions: 1, easeFactor: 2.5, nextReview: Date.now() + 100000 };
    const result = SRS.sortQueueBySRS([c, b, a]);
    expect(result[0].t).toBe('A');
    expect(result[1].t).toBe('B');
  });

  it('待复习按 nextReview 升序排列', () => {
    const a = poem('A', 'author');
    const b = poem('B', 'author');
    mockStates['A|author'] = { interval: 100, repetitions: 1, easeFactor: 2.5, nextReview: Date.now() - 2000 };
    mockStates['B|author'] = { interval: 100, repetitions: 1, easeFactor: 2.5, nextReview: Date.now() - 1000 };
    const result = SRS.sortQueueBySRS([b, a]);
    expect(result[0].t).toBe('A');
    expect(result[1].t).toBe('B');
  });

  it('未到期(fresh)排最后，组内保持原始顺序', () => {
    const a = poem('A', 'author');
    const b = poem('B', 'author');
    const c = poem('C', 'author');
    mockStates['A|author'] = { interval: 100, repetitions: 1, easeFactor: 2.5, nextReview: Date.now() - 1000 };
    mockStates['B|author'] = { interval: 100, repetitions: 1, easeFactor: 2.5, nextReview: Date.now() + 100000 };
    mockStates['C|author'] = { interval: 100, repetitions: 1, easeFactor: 2.5, nextReview: Date.now() + 200000 };
    const result = SRS.sortQueueBySRS([c, b, a]);
    expect(result[0].t).toBe('A');
    expect(result[1].t).toBe('C');
    expect(result[2].t).toBe('B');
  });

  it('无 SRS 记录的诗文视为新学', () => {
    const a = poem('A', 'author');
    const result = SRS.sortQueueBySRS([a]);
    expect(result[0].t).toBe('A');
  });
});

describe('SRS.processRating', () => {
  beforeEach(() => {
    Object.keys(mockStates).forEach(k => delete mockStates[k]);
  });

  it('quality=0: 诗文保留在当前位', () => {
    const a = poem('A', 'author');
    const b = poem('B', 'author');
    const queue = [a, b];
    const result = SRS.processRating(queue, 0, 0);
    expect(result[0].t).toBe('A');
    expect(result.length).toBe(2);
  });

  it('quality=1: 诗文移到队列 1/3 处', () => {
    const poems = Array.from({ length: 6 }, (_, i) => poem(String(i), 'author'));
    const queue = [...poems];
    const result = SRS.processRating(queue, 0, 1);
    expect(result[0].t).toBe('1');
    expect(result.length).toBe(6);
  });

  it('quality=2: 诗文移到队尾', () => {
    const a = poem('A', 'author');
    const b = poem('B', 'author');
    const queue = [a, b];
    const result = SRS.processRating(queue, 0, 2);
    expect(result[result.length - 1].t).toBe('A');
  });

  it('quality=3: 诗文从队列移除', () => {
    const a = poem('A', 'author');
    const b = poem('B', 'author');
    const queue = [a, b];
    const result = SRS.processRating(queue, 0, 3);
    expect(result.find(p => p.t === 'A')).toBeUndefined();
    expect(result.length).toBe(1);
  });

  it('空队列不报错', () => {
    const result = SRS.processRating([], 0, 2);
    expect(result).toEqual([]);
  });

  it('currentIndex 越界不报错', () => {
    const a = poem('A', 'author');
    const result = SRS.processRating([a], 5, 2);
    expect(result.length).toBe(1);
  });

  it('评分后 SRS 状态被保存', () => {
    const a = poem('A', 'author');
    SRS.processRating([a], 0, 2);
    expect(mockStates['A|author']).toBeDefined();
    expect(mockStates['A|author'].repetitions).toBe(1);
  });
});

describe('SRS.getPoemStatus', () => {
  beforeEach(() => {
    Object.keys(mockStates).forEach(k => delete mockStates[k]);
  });

  it('无记录 → new', () => {
    const a = poem('A', 'author');
    expect(SRS.getPoemStatus(a).status).toBe('new');
  });

  it('interval=0 → new', () => {
    const a = poem('A', 'author');
    mockStates['A|author'] = { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0 };
    expect(SRS.getPoemStatus(a).status).toBe('new');
  });

  it('nextReview 已过 → overdue', () => {
    const a = poem('A', 'author');
    mockStates['A|author'] = { interval: 100, repetitions: 1, easeFactor: 2.5, nextReview: Date.now() - 1000 };
    expect(SRS.getPoemStatus(a).status).toBe('overdue');
  });

  it('nextReview 未到且 repetitions>=5 → mastered', () => {
    const a = poem('A', 'author');
    mockStates['A|author'] = { interval: 1000, repetitions: 5, easeFactor: 2.5, nextReview: Date.now() + 100000 };
    expect(SRS.getPoemStatus(a).status).toBe('mastered');
  });

  it('nextReview 未到且 repetitions<5 → learning', () => {
    const a = poem('A', 'author');
    mockStates['A|author'] = { interval: 1000, repetitions: 3, easeFactor: 2.5, nextReview: Date.now() + 100000 };
    expect(SRS.getPoemStatus(a).status).toBe('learning');
  });
});

describe('SRS status constants', () => {
  it('状态对象结构正确', () => {
    expect(SRS.STATUS_NEW).toEqual({ status: 'new', label: '新学', color: '#4a6fa5' });
    expect(SRS.STATUS_OVERDUE).toEqual({ status: 'overdue', label: '待复习', color: '#c0392b' });
    expect(SRS.STATUS_MASTERED).toEqual({ status: 'mastered', label: '已掌握', color: '#4a8c5c' });
    expect(SRS.STATUS_LEARNING).toEqual({ status: 'learning', label: '学习中', color: '#d4a017' });
  });
});
