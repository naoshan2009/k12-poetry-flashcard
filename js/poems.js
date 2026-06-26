// ==================== POEM FORMATTER ====================

const PoemFormatter = {
  // HTML转义
  escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },

  // 问号分割（特殊处理）
  splitOnQuestion(s, title) {
    if (s.indexOf('？') <= 0) return [s];
    if (s.indexOf('何以解忧') !== 0) return [s];
    if (title.indexOf('拟') !== -1 && s.indexOf('复坐愁') <= 0) return [s];
    return s.split('？').filter(p => p.trim()).map((p, i, arr) =>
      p.trim() + (i < arr.length - 1 ? '？' : '')
    );
  },

  // 感叹号分割
  splitOnExcl(s) {
    if (s.indexOf('！') < 0) return [s];
    const ends = s.endsWith('！');
    const parts = s.split('！').filter(p => p.trim());
    return parts.map((p, i) => p.trim() + (i < parts.length - 1 || ends ? '！' : ''));
  },

  // 格式化诗文内容
  format(content, genre, title, flags = {}) {
    const h = this.escapeHtml;
    const lines = content.split('\n').filter(l => l.trim());
    if (!lines.length) return '';

    // 古文模式
    if (genre === 'guwen') {
      return `<div class="mode-prose">${lines.map(l => `<div class="pr">${h(l)}</div>`).join('')}</div>`;
    }

    // 词/曲模式
    if (genre === 'ci' || genre === 'qu') {
      return this.formatCiQu(lines);
    }

    // 使用数据中的格式标记
    const isExcl = flags.excl || false;
    const isQsplit = flags.qsplit || false;
    const isMerge = flags.merge || false;
    const sep = /\n/;

    // 绝句/律诗模式
    if (['wujue', 'qijue', 'wulu', 'qilu'].includes(genre)) {
      return this.formatPoetry(content, sep, isQsplit, isExcl, title);
    }

    // 乐府/歌行模式
    return this.formatYuefu(content, sep, isQsplit, isExcl, isMerge, title);
  },

  // 词/曲格式
  formatCiQu(lines) {
    const merged = this.mergeQuestionAnswer(lines);
    const half = Math.floor(merged.length / 2);
    let html = '<div class="mode-ciqu"><div class="ciq-line">';
    merged.forEach((line, i) => {
      if (i === half && half > 0) html += '<div class="ci-sep"></div>';
      if (i > 0 && i !== half) html += '<div class="ci-sep-inner"></div>';
      html += `<div class="ciq-seg">${this.escapeHtml(line.trim())}</div>`;
    });
    return html + '</div></div>';
  },

  // 绝句/律诗格式
  formatPoetry(content, sep, isQsplit, isExcl, title) {
    let sentences = content.split(sep)
      .filter(s => s.trim())
      .flatMap(s => isQsplit ? this.splitOnQuestion(s, title) : [s])
      .flatMap(s => isExcl ? this.splitOnExcl(s) : [s]);
    sentences = this.mergeQuestionAnswer(sentences);
    return `<div class="mode-poetry"><div class="pblk">${
      sentences.map(l => `<div class="pl">${this.escapeHtml(l)}</div>`).join('')
    }</div></div>`;
  },

  // 乐府/歌行格式
  formatYuefu(content, sep, isQsplit, isExcl, isMerge, title) {
    let rawlines = content.split(sep).filter(l => l.trim()).flatMap(s => {
      if (isQsplit) return this.splitOnQuestion(s, title);
      if (isMerge) return this.mergeShortSegments(s);
      return [s];
    }).flatMap(s => isExcl ? this.splitOnExcl(s) : [s]);
    rawlines = this.mergeQuestionAnswer(rawlines);
    return `<div class="mode-yuefu"><div class="pblk">${
      rawlines.map(l => `<div class="pl">${this.escapeHtml(l)}</div>`).join('')
    }</div></div>`;
  },

  // 合并短句（将进酒等）
  mergeShortSegments(s) {
    const parts = s.split('，').filter(x => x.trim());
    const merged = [];
    for (let i = 0; i < parts.length;) {
      const seg = parts[i].trim();
      if (seg.length <= 3 && i + 1 < parts.length && parts[i + 1].trim().length <= 3) {
        merged.push(seg + '，' + parts[i + 1].trim());
        i += 2;
      } else {
        merged.push(seg);
        i += 1;
      }
    }
    return merged;
  },

  // 合并自问自答（问句+答句在同一行，仅当合并后不超过15字）
  mergeQuestionAnswer(lines) {
    const merged = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i].trim();
      // 检查当前行以？结尾，下一行以。或！结尾
      if (/[？]$/.test(line) && i + 1 < lines.length) {
        const nextLine = lines[i + 1].trim();
        if (/[。！]$/.test(nextLine)) {
          // 计算合并后的字数（不含标点）
          const combined = line + nextLine;
          const charCount = combined.replace(/[，。！？、；：""''《》……]/g, '').length;
          // 只有合并后不超过15字才合并
          if (charCount <= 15) {
            merged.push(combined);
            i += 2;
            continue;
          }
        }
      }
      merged.push(line);
      i++;
    }
    return merged;
  }
};
