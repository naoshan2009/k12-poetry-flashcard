import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

// Load storage.js and extract functions
const storageCode = readFileSync(join(import.meta.dirname, 'storage.js'), 'utf-8');

// Mock globals - replace window.addEventListener with a no-op
const patchedCode = storageCode.replace(/window\.addEventListener/g, 'globalThis._noop');
const mockGlobals = { _noop: () => {} };

// Create a function to evaluate the storage code with mocks
const evalStorage = new Function('localStorage', 'UI', 'document', 'Const', 'SRS_STORAGE_KEY', 'SRS_SAVE_DELAY', 'STATS_KEY', 'globalThis',
  patchedCode + '\nreturn Store;');

const Store = evalStorage(
  {}, { showToast: () => {} }, { addEventListener: () => {} },
  { STORAGE_KEY: 'k12_poems_v1', FAVORITES_KEY: 'k12_favorites', ALL: 'all', GENRE_LABELS: {}, STAGE_LABELS: {}, SEAL_MAP: {} },
  'k12_srs_states', 500, 'k12_stats', mockGlobals
);

const importOldHTML = Store.importOldHTML.bind(Store);
const _parseOldPoemData = Store._parseOldPoemData.bind(Store);
const _parseOldPoemObj = Store._parseOldPoemObj.bind(Store);
const _normalizeOldPoem = Store._normalizeOldPoem.bind(Store);

describe('importOldHTML', () => {
  it('从textarea提取诗文数据', () => {
    const html = `
      <html>
      <body>
      <textarea id="poemData">
      [{t:'静夜思',a:'李白',g:'wujue',d:'唐',s:'primary',c:'床前明月光\n疑是地上霜'}]
      </textarea>
      </body>
      </html>
    `;
    const result = importOldHTML(html);
    expect(result.length).toBe(1);
    expect(result[0].t).toBe('静夜思');
    expect(result[0].a).toBe('李白');
    expect(result[0].g).toBe('wujue');
  });

  it('从script标签提取poems数组', () => {
    const html = `
      <html>
      <script>
      var poems = [
        {t:'春晓',a:'孟浩然',g:'wujue',d:'唐',s:'primary',c:'春眠不觉晓'},
        {t:'登鹳雀楼',a:'王之涣',g:'wujue',d:'唐',s:'primary',c:'白日依山尽'}
      ];
      </script>
      </html>
    `;
    const result = importOldHTML(html);
    expect(result.length).toBe(2);
    expect(result[0].t).toBe('春晓');
    expect(result[1].t).toBe('登鹳雀楼');
  });

  it('从poems.push()模式提取', () => {
    const html = `
      <html>
      <script>
      var poems = [];
      poems.push({t:'咏鹅',a:'骆宾王',g:'wujue',d:'唐',s:'primary',c:'鹅鹅鹅'});
      poems.push({t:'风',a:'李峤',g:'wujue',d:'唐',s:'primary',c:'解落三秋叶'});
      </script>
      </html>
    `;
    const result = importOldHTML(html);
    expect(result.length).toBe(2);
    expect(result[0].t).toBe('咏鹅');
    expect(result[1].t).toBe('风');
  });

  it('从内联JS对象直接提取', () => {
    const text = `{t:'江南',a:'汉乐府',g:'yuefu',d:'汉',s:'primary',c:'江南可采莲'},{t:'长歌行',a:'汉乐府',g:'xing',d:'汉',s:'primary',c:'青青园中葵'}`;
    const result = importOldHTML(text);
    expect(result.length).toBe(2);
    expect(result[0].t).toBe('江南');
    expect(result[1].t).toBe('长歌行');
  });

  it('处理空HTML返回空数组', () => {
    const result = importOldHTML('<html><body></body></html>');
    expect(result).toEqual([]);
  });

  it('处理双引号格式', () => {
    const html = `
      <script>
      var poems = [
        {t:"静夜思",a:"李白",g:"wujue",d:"唐",s:"primary",c:"床前明月光"}
      ];
      </script>
    `;
    const result = importOldHTML(html);
    expect(result.length).toBe(1);
    expect(result[0].t).toBe('静夜思');
  });

  it('从const P=[...]格式提取（旧版诗词曲）', () => {
    const html = `
      <script>
      const P=[{t:'江南',a:'汉乐府',g:'yuefu',d:'汉',s:'primary',c:'江南可采莲'},{t:'长歌行',a:'汉乐府',g:'xing',d:'汉',s:'primary',c:'青青园中葵'}];
      </script>
    `;
    const result = importOldHTML(html);
    expect(result.length).toBe(2);
    expect(result[0].t).toBe('江南');
    expect(result[1].t).toBe('长歌行');
  });

  it('从const P=[...]格式提取（旧版古文）', () => {
    const html = `
      <script>
      const P=[{t:'师说',a:'韩愈',g:'guwen',d:'唐',s:'senior',c:'古之学者必有师'}];
      </script>
    `;
    const result = importOldHTML(html);
    expect(result.length).toBe(1);
    expect(result[0].t).toBe('师说');
    expect(result[0].g).toBe('guwen');
  });
});

describe('_parseOldPoemObj', () => {
  it('解析JS对象字面量（单引号）', () => {
    const result = _parseOldPoemObj("{t:'静夜思',a:'李白',g:'wujue',d:'唐',s:'primary',c:'床前明月光'}");
    expect(result.t).toBe('静夜思');
    expect(result.a).toBe('李白');
    expect(result.g).toBe('wujue');
  });

  it('解析带布尔值的字段', () => {
    const result = _parseOldPoemObj("{t:'test',a:'author',qsplit:true,excl:false}");
    expect(result.qsplit).toBe(true);
    expect(result.excl).toBe(false);
  });

  it('处理未知字段名映射', () => {
    const result = _parseOldPoemObj("{title:'静夜思',author:'李白',genre:'wujue',dynasty:'唐',stage:'primary',content:'床前明月光'}");
    expect(result.t).toBe('静夜思');
    expect(result.a).toBe('李白');
    expect(result.g).toBe('wujue');
    expect(result.d).toBe('唐');
    expect(result.c).toBe('床前明月光');
  });
});

describe('_normalizeOldPoem', () => {
  it('标准化诗文对象', () => {
    const result = _normalizeOldPoem({ t: '静夜思', a: '李白', g: 'wujue', d: '唐', s: 'primary', c: '床前明月光' });
    expect(result).toEqual({
      t: '静夜思', a: '李白', g: 'wujue', d: '唐', s: 'primary', c: '床前明月光',
      ann: '', qsplit: false, excl: false, merge: false
    });
  });

  it('缺少必填字段返回null', () => {
    expect(_normalizeOldPoem(null)).toBeNull();
    expect(_normalizeOldPoem({})).toBeNull();
    expect(_normalizeOldPoem({ t: '静夜思' })).toBeNull();
    expect(_normalizeOldPoem({ a: '李白' })).toBeNull();
  });

  it('使用默认值填充缺失字段', () => {
    const result = _normalizeOldPoem({ t: '静夜思', a: '李白' });
    expect(result.g).toBe('wujue');
    expect(result.d).toBe('未知');
    expect(result.s).toBe('primary');
    expect(result.c).toBe('');
    expect(result.ann).toBe('');
  });
});

describe('_parseOldPoemData', () => {
  it('解析JSON数组', () => {
    const text = '[{"t":"静夜思","a":"李白","g":"wujue","d":"唐","s":"primary","c":"床前明月光"}]';
    const result = _parseOldPoemData(text);
    expect(result.length).toBe(1);
    expect(result[0].t).toBe('静夜思');
  });

  it('解析JS对象字面量', () => {
    const text = "{t:'静夜思',a:'李白',g:'wujue',d:'唐',s:'primary',c:'床前明月光'}";
    const result = _parseOldPoemData(text);
    expect(result.length).toBe(1);
    expect(result[0].t).toBe('静夜思');
  });

  it('多个JS对象', () => {
    const text = "{t:'静夜思',a:'李白'},{t:'春晓',a:'孟浩然'}";
    const result = _parseOldPoemData(text);
    expect(result.length).toBe(2);
  });
});
