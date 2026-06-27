// ==================== STORAGE ====================
const Store = {
  _saveTimer: null,
  _pendingSaveData: null,

  saveProgress(poems, currentIndex, stats) {
    this._pendingSaveData = { poems, currentIndex, stats };
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      if (!this._pendingSaveData) return;
      const { poems: p, currentIndex: ci, stats: s } = this._pendingSaveData;
      this._pendingSaveData = null;
      try {
        const data = {
          version: 2,
          poems: p.slice(ci),
          currentIndex: 0,
          stats: s,
          timestamp: Date.now()
        };
        localStorage.setItem(Const.STORAGE_KEY, JSON.stringify(data));
      } catch (e) {
        console.warn('Failed to save progress:', e);
        if (e.name === 'QuotaExceededError') {
          UI.showToast('存储空间不足，进度未保存');
        }
      }
    }, 300);
  },

  loadProgress() {
    try {
      const d = JSON.parse(localStorage.getItem(Const.STORAGE_KEY));
      if (d && d.version === 2 && d.poems && d.poems.length > 0) return d;
    } catch (e) {
      console.warn('Failed to load progress:', e);
    }
    return null;
  },

  clearProgress() {
    localStorage.removeItem(Const.STORAGE_KEY);
  },

  // SRS状态存储 — 内存缓存 + 防抖写入
  _srsCache: null,
  _srsSaveTimer: null,
  _srsDirty: false,

  loadSRSStates() {
    if (this._srsCache !== null) return this._srsCache;
    try {
      const d = JSON.parse(localStorage.getItem(SRS_STORAGE_KEY));
      this._srsCache = d && typeof d === 'object' ? d : {};
    } catch (e) {
      this._srsCache = {};
    }
    return this._srsCache;
  },

  _flushSRSStates() {
    if (!this._srsDirty || !this._srsCache) return;
    try {
      localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(this._srsCache));
      this._srsDirty = false;
    } catch (e) {
      console.warn('Failed to save SRS states:', e);
      if (e.name === 'QuotaExceededError' && this._srsCache) {
        const keys = Object.keys(this._srsCache);
        if (keys.length > 50) {
          const sorted = keys.sort((a, b) => {
            const sa = this._srsCache[a] || {};
            const sb = this._srsCache[b] || {};
            return (sa.nextReview || 0) - (sb.nextReview || 0);
          });
          const removeCount = Math.ceil(keys.length * 0.3);
          for (let i = 0; i < removeCount; i++) {
            delete this._srsCache[sorted[i]];
          }
          try {
            localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(this._srsCache));
            this._srsDirty = false;
          } catch (_) {
            this._srsCache = {};
            this._srsDirty = false;
          }
        } else {
          this._srsCache = {};
          this._srsDirty = false;
        }
      }
    }
  },

  saveSRSStates(states) {
    this._srsCache = states;
    this._srsDirty = true;
    if (this._srsSaveTimer) clearTimeout(this._srsSaveTimer);
    this._srsSaveTimer = setTimeout(() => this._flushSRSStates(), SRS_SAVE_DELAY);
  },

  getPoemSRSKey(poem) {
    return `${poem.t}|${poem.a}`;
  },

  getPoemSRSState(poem) {
    const states = this.loadSRSStates();
    const key = this.getPoemSRSKey(poem);
    return states[key] || {
      interval: 0,
      repetitions: 0,
      easeFactor: 2.5,
      nextReview: 0
    };
  },

  savePoemSRSState(poem, state) {
    const states = this.loadSRSStates();
    const key = this.getPoemSRSKey(poem);
    states[key] = state;
    this.saveSRSStates(states);
  },

  // 收藏系统
  _favorites: new Set(),

  loadFavorites() {
    try {
      const d = JSON.parse(localStorage.getItem(Const.FAVORITES_KEY));
      if (Array.isArray(d)) this._favorites = new Set(d);
    } catch (e) {
      this._favorites = new Set();
    }
  },

  saveFavorites() {
    localStorage.setItem(Const.FAVORITES_KEY, JSON.stringify([...this._favorites]));
  },

  toggleFavorite(poem) {
    const key = this.getPoemSRSKey(poem);
    if (this._favorites.has(key)) {
      this._favorites.delete(key);
      return false;
    } else {
      this._favorites.add(key);
      return true;
    }
  },

  isFavorite(poem) {
    const key = this.getPoemSRSKey(poem);
    return this._favorites.has(key);
  },

  // 学习统计
  loadStats() {
    try {
      const d = JSON.parse(localStorage.getItem(STATS_KEY));
      if (d && typeof d === 'object') {
        return {
          totalTime: d.totalTime || 0,
          sessions: d.sessions || 0,
          mastered: d.mastered || 0,
          reviewed: d.reviewed || 0,
          weakPoems: d.weakPoems || {},
          streak: d.streak || 0,
          studyDates: d.studyDates || {},
          dailyRates: d.dailyRates || {},
          lastStudyDate: d.lastStudyDate || null
        };
      }
    } catch (e) {}
    return { totalTime: 0, sessions: 0, mastered: 0, reviewed: 0, weakPoems: {}, streak: 0, studyDates: {}, dailyRates: {}, lastStudyDate: null };
  },

  saveStats(stats) {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch (e) {
      console.warn('Failed to save stats:', e);
    }
  },

  updateStatsOnRate(poem, level) {
    const stats = this.loadStats();
    stats.reviewed++;

    if (level === 'easy') {
      stats.mastered++;
    }

    if (level === 'again' || level === 'hard') {
      const key = this.getPoemSRSKey(poem);
      stats.weakPoems[key] = (stats.weakPoems[key] || 0) + 1;
    }

    this.saveStats(stats);
  },

  updateStudyTime(seconds) {
    const stats = this.loadStats();
    stats.totalTime += seconds;
    stats.sessions++;
    const today = new Date().toISOString().slice(0, 10);
    if (!stats.studyDates) stats.studyDates = {};
    stats.studyDates[today] = (stats.studyDates[today] || 0) + 1;
    if (!stats.lastStudyDate) {
      stats.streak = 1;
    } else if (stats.lastStudyDate === today) {
      // same day, no change
    } else {
      const last = new Date(stats.lastStudyDate);
      const now = new Date(today);
      const diff = Math.round((now - last) / 86400000);
      stats.streak = diff === 1 ? (stats.streak || 0) + 1 : 1;
    }
    stats.lastStudyDate = today;
    this.saveStats(stats);
  },

  updateDailyRate(rate) {
    const stats = this.loadStats();
    const today = new Date().toISOString().slice(0, 10);
    if (!stats.dailyRates) stats.dailyRates = {};
    stats.dailyRates[today] = rate;
    this.saveStats(stats);
  },

  getTodayReviewCount() {
    const states = this.loadSRSStates();
    const now = Date.now();
    let count = 0;
    for (const key in states) {
      const s = states[key];
      if (s.interval === 0 || now >= s.nextReview) count++;
    }
    return count;
  },

  getMasteryRate(allPoems) {
    const states = this.loadSRSStates();
    let mastered = 0;
    let learned = 0;
    for (const p of allPoems) {
      const key = this.getPoemSRSKey(p);
      const s = states[key];
      if (s) {
        learned++;
        if (s.repetitions >= 2) mastered++;
      }
    }
    return { mastered, learned, total: allPoems.length };
  },

  calcMasteryPercent(allPoems, fallbackMastered) {
    const mastery = this.getMasteryRate(allPoems);
    return mastery.learned > 0
      ? Math.round(mastery.mastered / mastery.total * 100)
      : Math.min(Math.round((fallbackMastered || 0) / allPoems.length * 100), 100);
  },

  getWeakPoems(allPoems, limit) {
    const states = this.loadSRSStates();
    const weakList = [];

    allPoems.forEach(p => {
      const key = this.getPoemSRSKey(p);
      const state = states[key];
      if (state && state.repetitions < 3) {
        weakList.push({
          poem: p,
          repetitions: state.repetitions,
          easeFactor: state.easeFactor
        });
      }
    });

    weakList.sort((a, b) => a.repetitions - b.repetitions || a.easeFactor - b.easeFactor);
    return weakList.slice(0, limit || 10);
  },

  // 数据备份与恢复
  exportAllData() {
    const data = {
      version: 1,
      exportDate: new Date().toISOString(),
      progress: localStorage.getItem(Const.STORAGE_KEY),
      srsStates: localStorage.getItem(SRS_STORAGE_KEY),
      favorites: localStorage.getItem(Const.FAVORITES_KEY),
      stats: localStorage.getItem(STATS_KEY),
      theme: localStorage.getItem('k12_theme')
    };
    return JSON.stringify(data, null, 2);
  },

  importAllData(jsonStr) {
    const data = JSON.parse(jsonStr);
    if (!data || data.version !== 1) throw new Error('备份格式不兼容');

    const keys = [];
    if (data.progress) { localStorage.setItem(Const.STORAGE_KEY, data.progress); keys.push('学习进度'); }
    if (data.srsStates) { localStorage.setItem(SRS_STORAGE_KEY, data.srsStates); keys.push('SRS状态'); }
    if (data.favorites) { localStorage.setItem(Const.FAVORITES_KEY, data.favorites); keys.push('收藏'); }
    if (data.stats) { localStorage.setItem(STATS_KEY, data.stats); keys.push('统计'); }
    if (data.theme) { localStorage.setItem('k12_theme', data.theme); keys.push('主题'); }

    this._srsCache = null;
    this._favorites = new Set();
    this.loadFavorites();

    return keys;
  },

  // 旧版单文件HTML数据导入
  importOldHTML(htmlText) {
    const poems = [];
    const taMatch = htmlText.match(/<textarea[^>]*id=["']poemData["'][^>]*>([\s\S]*?)<\/textarea>/i);
    if (taMatch) {
      const extracted = this._parseOldPoemData(taMatch[1]);
      poems.push(...extracted);
    }

    if (poems.length === 0) {
      const scriptMatches = htmlText.match(/<script[^>]*>([\s\S]*?)<\/script>/gi) || [];
      for (const scriptTag of scriptMatches) {
        const scriptContent = scriptTag.replace(/<\/?script[^>]*>/gi, '');
        const arrMatch = scriptContent.match(/(?:var|let|const)?\s*(?:poems|P)\s*=\s*\[([\s\S]*?)\]\s*;/);
        if (arrMatch) {
          const extracted = this._parseOldPoemData('[' + arrMatch[1] + ']');
          poems.push(...extracted);
          break;
        }
        const pushMatches = scriptContent.matchAll(/poems\.push\(\s*\{([^}]+)\}\s*\)/g);
        for (const pm of pushMatches) {
          const obj = this._parseOldPoemObj('{' + pm[1] + '}');
          if (obj && obj.t && obj.a) poems.push(obj);
        }
        if (poems.length > 0) break;
      }
    }

    if (poems.length === 0) {
      const extracted = this._parseOldPoemData(htmlText);
      poems.push(...extracted);
    }

    return poems;
  },

  _parseOldPoemData(text) {
    const poems = [];
    try {
      const arr = JSON.parse(text);
      if (Array.isArray(arr)) {
        for (const item of arr) {
          const p = this._normalizeOldPoem(item);
          if (p) poems.push(p);
        }
        return poems;
      }
    } catch (e) {}

    const objRegex = /\{[^{}]*t\s*:\s*(?:'[^']*'|"[^"]*")[^{}]*\}/g;
    let match;
    while ((match = objRegex.exec(text)) !== null) {
      const obj = this._parseOldPoemObj(match[0]);
      if (obj && obj.t && obj.a) poems.push(obj);
    }
    return poems;
  },

  _parseOldPoemObj(str) {
    const result = {};
    const propRegex = /(\w+)\s*:\s*(?:'([^']*?)'|"([^"]*?)"|([\w.]+))/g;
    let m;
    while ((m = propRegex.exec(str)) !== null) {
      const key = m[1];
      const val = m[2] || m[3] || m[4] || '';
      if (['t', 'a', 'g', 'd', 's', 'c', 'ann'].includes(key)) {
        result[key] = val;
      } else if (key === 'title') {
        result.t = val;
      } else if (key === 'author') {
        result.a = val;
      } else if (key === 'genre') {
        result.g = val;
      } else if (key === 'dynasty') {
        result.d = val;
      } else if (key === 'stage') {
        result.s = val;
      } else if (key === 'content') {
        result.c = val;
      } else if (key === 'qsplit' || key === 'excl' || key === 'merge') {
        result[key] = val === 'true' || val === true;
      }
    }
    return this._normalizeOldPoem(result);
  },

  _normalizeOldPoem(p) {
    if (!p) return null;
    const t = p.t || p.title || '';
    const a = p.a || p.author || '';
    if (!t || !a) return null;
    return {
      t, a,
      g: p.g || p.genre || 'wujue',
      d: p.d || p.dynasty || '未知',
      s: p.s || p.stage || 'primary',
      c: p.c || p.content || '',
      ann: p.ann || '',
      qsplit: p.qsplit === true,
      excl: p.excl === true,
      merge: p.merge === true
    };
  },

  downloadFile(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  exportAnkiFormat(allPoems) {
    const lines = allPoems.map(p => {
      const front = p.t + '（' + p.a + '）';
      let back = p.c.replace(/\n/g, '<br>');
      if (p.ann) {
        const annText = this.extractAnnotationText(p.ann);
        if (annText) {
          back += '<br><hr style="margin:8px 0;border:none;border-top:1px solid #ccc">' + annText;
        }
      }
      back += '<br><br><small>' + (Const.GENRE_LABELS[p.g] || p.g) + ' · ' + p.d + '</small>';
      return front + '\t' + back;
    });
    return lines.join('\n');
  },

  extractAnnotationText(annHtml) {
    if (!annHtml) return '';
    let html = annHtml.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const pronRegex = /<span class='ann-char'>([^<]+)<\/span><span class='ann-pinyin'>([^<]+)<\/span><span class='ann-note'>([^<]+)<\/span>/g;
    const pronNotes = [];
    let match;
    while ((match = pronRegex.exec(html)) !== null) {
      pronNotes.push(`<b>${match[1]}</b>(${match[2]}) ${match[3]}`);
    }
    const moodMatch = html.match(/<span class='mood'>([^<]+)<\/span>/);
    const speedMatch = html.match(/<span class='speed'>([^<]+)<\/span>/);
    const pauseMatch = html.match(/<span class='pause'>([^<]+)<\/span>/);
    const emphasisMatch = html.match(/<span class='emphasis'>([^<]+)<\/span>/);
    const readingTips = [];
    if (moodMatch) readingTips.push(`情感: ${moodMatch[1]}`);
    if (speedMatch) readingTips.push(`语速: ${speedMatch[1]}`);
    if (pauseMatch) readingTips.push(`停顿: ${pauseMatch[1]}`);
    if (emphasisMatch) readingTips.push(`重音: ${emphasisMatch[1]}`);
    const parts = [];
    if (pronNotes.length > 0) {
      parts.push('<div style="font-size:12px;margin-bottom:4px"><b>📝 审音标注</b><br>' + pronNotes.join('<br>') + '</div>');
    }
    if (readingTips.length > 0) {
      parts.push('<div style="font-size:12px"><b>🎤 朗读提示</b><br>' + readingTips.join(' | ') + '</div>');
    }
    return parts.join('');
  }
};

window.addEventListener('beforeunload', () => Store._flushSRSStates());
