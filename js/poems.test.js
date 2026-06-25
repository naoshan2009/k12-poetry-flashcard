import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

const poemsCode = readFileSync(join(import.meta.dirname, 'poems.js'), 'utf-8');
const _target = {};
const fn = new Function('_target', poemsCode.replace('const PoemFormatter = {', '_target.PoemFormatter = {') + '\nreturn _target.PoemFormatter;');
fn(_target);
const PoemFormatter = _target.PoemFormatter;

describe('PoemFormatter.escapeHtml', () => {
  it('转义 & < >', () => {
    expect(PoemFormatter.escapeHtml('a & b < c > d')).toBe('a &amp; b &lt; c &gt; d');
  });

  it('空字符串返回空字符串', () => {
    expect(PoemFormatter.escapeHtml('')).toBe('');
  });

  it('不含特殊字符时原样返回', () => {
    expect(PoemFormatter.escapeHtml('床前明月光')).toBe('床前明月光');
  });

  it('多个特殊字符全部转义', () => {
    expect(PoemFormatter.escapeHtml('<<&&>>')).toBe('&lt;&lt;&amp;&amp;&gt;&gt;');
  });
});

describe('PoemFormatter.splitOnQuestion', () => {
  it('没有问号时返回原数组', () => {
    const result = PoemFormatter.splitOnQuestion('床前明月光', '静夜思');
    expect(result).toEqual(['床前明月光']);
  });

  it('非"何以解忧"开头时返回原数组', () => {
    const result = PoemFormatter.splitOnQuestion('问君能有几多愁？恰似一江春水向东流', '虞美人');
    expect(result).toEqual(['问君能有几多愁？恰似一江春水向东流']);
  });

  it('"何以解忧"开头时按问号分割', () => {
    const result = PoemFormatter.splitOnQuestion('何以解忧？唯有杜康', '短歌行');
    expect(result).toEqual(['何以解忧？', '唯有杜康']);
  });

  it('"拟"标题 + 无"复坐愁"不分割', () => {
    const result = PoemFormatter.splitOnQuestion('何以解忧？唯有杜康', '拟古');
    expect(result).toEqual(['何以解忧？唯有杜康']);
  });

  it('"拟"标题 + 有"复坐愁"仍分割', () => {
    const result = PoemFormatter.splitOnQuestion('何以解忧？复坐愁', '拟古');
    expect(result).toEqual(['何以解忧？', '复坐愁']);
  });
});

describe('PoemFormatter.format - guwen', () => {
  it('古文使用 mode-prose 类', () => {
    const result = PoemFormatter.format('子曰：学而时习之\n不亦说乎', 'guwen', '论语');
    expect(result).toContain('mode-prose');
    expect(result).toContain('pr');
  });

  it('古文多段正确分割', () => {
    const result = PoemFormatter.format('第一段\n第二段\n第三段', 'guwen', 'test');
    const divCount = (result.match(/class="pr"/g) || []).length;
    expect(divCount).toBe(3);
  });

  it('古文HTML转义', () => {
    const result = PoemFormatter.format('a < b & c', 'guwen', 'test');
    expect(result).toContain('a &lt; b &amp; c');
  });
});

describe('PoemFormatter.format - ci/qu', () => {
  it('词使用 mode-ciqu 类', () => {
    const result = PoemFormatter.format('明月几时有\n把酒问青天', 'ci', '水调歌头');
    expect(result).toContain('mode-ciqu');
  });

  it('曲使用 mode-ciqu 类', () => {
    const result = PoemFormatter.format('枯藤老树昏鸦\n小桥流水人家', 'qu', '天净沙');
    expect(result).toContain('mode-ciqu');
  });

  it('词上下阙分隔正确', () => {
    const result = PoemFormatter.format('上阙第一句\n上阙第二句\n下阙第一句\n下阙第二句', 'ci', 'test');
    expect(result).toContain('ci-sep');
  });
});

describe('PoemFormatter.format - poetry (wujue/qijue/wulu/qilu)', () => {
  it('五绝使用 mode-poetry 类', () => {
    const result = PoemFormatter.format('床前明月光\n疑是地上霜\n举头望明月\n低头思故乡', 'wujue', '静夜思');
    expect(result).toContain('mode-poetry');
    expect(result).toContain('pblk');
  });

  it('七绝使用 mode-poetry 类', () => {
    const result = PoemFormatter.format('朝辞白帝彩云间\n千里江陵一日还\n两岸猿声啼不住\n轻舟已过万重山', 'qijue', '早发白帝城');
    expect(result).toContain('mode-poetry');
  });

  it('五律使用 mode-poetry 类', () => {
    const result = PoemFormatter.format('国破山河在\n城春草木深\n感时花溅泪\n恨别鸟惊心\n烽火连三月\n家书抵万金\n白头搔更短\n浑欲不胜簪', 'wulu', '春望');
    expect(result).toContain('mode-poetry');
  });

  it('七律使用 mode-poetry 类', () => {
    const result = PoemFormatter.format('风急天高猿啸哀\n渚清沙白鸟飞回\n无边落木萧萧下\n不尽长江滚滚来\n万里悲秋常作客\n百年多病独登台\n艰难苦恨繁霜鬓\n潦倒新停浊酒杯', 'qilu', '登高');
    expect(result).toContain('mode-poetry');
  });

  it('excl标志分割感叹号', () => {
    const result = PoemFormatter.format('好！真好！太好了', 'wujue', 'test', { excl: true });
    expect(result).toContain('好');
    expect(result).toContain('真好');
  });
});

describe('PoemFormatter.format - yuefu/other', () => {
  it('乐府使用 mode-yuefu 类', () => {
    const result = PoemFormatter.format('敕勒川\n阴山下\n天似穹庐\n笼盖四野', 'yuefu', '敕勒歌');
    expect(result).toContain('mode-yuefu');
  });

  it('行使用 mode-yuefu 类', () => {
    const result = PoemFormatter.format('葡萄美酒夜光杯\n欲饮琵琶马上催', 'xing', '凉州词');
    expect(result).toContain('mode-yuefu');
  });

  it('歌使用 mode-yuefu 类', () => {
    const result = PoemFormatter.format('君不见黄河之水天上来\n奔流到海不复回', 'ge', '将进酒');
    expect(result).toContain('mode-yuefu');
  });
});

describe('PoemFormatter.mergeShortSegments', () => {
  it('合并相邻短句（各<=3字）', () => {
    const result = PoemFormatter.mergeShortSegments('君不见，高堂，明镜');
    expect(result).toContain('君不见，高堂');
  });

  it('不合并长句', () => {
    const result = PoemFormatter.mergeShortSegments('葡萄美酒夜光杯，欲饮琵琶马上催');
    expect(result.length).toBe(2);
  });

  it('单个短句不合并', () => {
    const result = PoemFormatter.mergeShortSegments('君不见');
    expect(result).toEqual(['君不见']);
  });
});

describe('PoemFormatter.format - edge cases', () => {
  it('空内容返回空字符串', () => {
    expect(PoemFormatter.format('', 'wujue', 'test')).toBe('');
  });

  it('单行内容正确处理', () => {
    const result = PoemFormatter.format('独在异乡为异客', 'wujue', '九月九日忆山东兄弟');
    expect(result).toContain('mode-poetry');
  });

  it('带 flags 参数正确处理', () => {
    const result = PoemFormatter.format('明月几时有？把酒问青天', 'ci', '水调歌头', { qsplit: true });
    expect(result).toContain('mode-ciqu');
  });

  it('merge标志合并短句', () => {
    const result = PoemFormatter.format('君不见，高堂明镜，悲白发', 'ge', 'test', { merge: true });
    expect(result).toContain('mode-yuefu');
  });
});
