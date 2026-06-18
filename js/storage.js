// ==================== STORAGE ====================
let saveTimer = null;

const saveProgress = (poems, currentIndex, stats) => {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      const data = {
        version: 2,
        poems: poems.slice(currentIndex),
        currentIndex: 0,
        stats,
        timestamp: Date.now()
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.warn('Failed to save progress:', e);
      if (e.name === 'QuotaExceededError') {
        UI.showToast('存储空间不足，进度未保存');
      }
    }
  }, 300);
};

const loadProgress = () => {
  try {
    const d = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (d && d.version === 2 && d.poems && d.poems.length > 0) return d;
  } catch (e) {
    console.warn('Failed to load progress:', e);
  }
  return null;
};

const clearProgress = () => {
  localStorage.removeItem(STORAGE_KEY);
};

// SRS状态存储 — 内存缓存 + 防抖写入
const SRS_STORAGE_KEY = 'k12_srs_states';
const SRS_SAVE_DELAY = 500;
let _srsCache = null;
let _srsSaveTimer = null;
let _srsDirty = false;

const loadSRSStates = () => {
  if (_srsCache) return _srsCache;
  try {
    const d = JSON.parse(localStorage.getItem(SRS_STORAGE_KEY));
    _srsCache = d && typeof d === 'object' ? d : {};
  } catch (e) {
    _srsCache = {};
  }
  return _srsCache;
};

const _flushSRSStates = () => {
  if (!_srsDirty || !_srsCache) return;
  try {
    localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(_srsCache));
    _srsDirty = false;
  } catch (e) {
    console.warn('Failed to save SRS states:', e);
    if (e.name === 'QuotaExceededError') {
      _srsCache = {};
      _srsDirty = false;
    }
  }
};

const saveSRSStates = (states) => {
  _srsCache = states;
  _srsDirty = true;
  if (_srsSaveTimer) clearTimeout(_srsSaveTimer);
  _srsSaveTimer = setTimeout(_flushSRSStates, SRS_SAVE_DELAY);
};

window.addEventListener('beforeunload', _flushSRSStates);

const getPoemSRSKey = (poem) => `${poem.t}|${poem.a}`;

const getPoemSRSState = (poem) => {
  const states = loadSRSStates();
  const key = getPoemSRSKey(poem);
  return states[key] || {
    interval: 0,
    repetitions: 0,
    easeFactor: 2.5,
    nextReview: 0
  };
};

const savePoemSRSState = (poem, state) => {
  const states = loadSRSStates();
  const key = getPoemSRSKey(poem);
  states[key] = state;
  saveSRSStates(states);
};

// 收藏系统
let favorites = new Set();

const loadFavorites = () => {
  try {
    const d = JSON.parse(localStorage.getItem(FAVORITES_KEY));
    if (Array.isArray(d)) favorites = new Set(d);
  } catch (e) {
    favorites = new Set();
  }
};

const saveFavorites = () => {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favorites]));
};

const toggleFavorite = (poem) => {
  const key = `${poem.t}|${poem.a}`;
  if (favorites.has(key)) {
    favorites.delete(key);
    return false;
  } else {
    favorites.add(key);
    return true;
  }
};

const isFavorite = (poem) => {
  const key = `${poem.t}|${poem.a}`;
  return favorites.has(key);
};

// 学习统计
const STATS_KEY = 'k12_stats';

const loadStats = () => {
  try {
    const d = JSON.parse(localStorage.getItem(STATS_KEY));
    if (d && typeof d === 'object') {
      return {
        totalTime: d.totalTime || 0,
        sessions: d.sessions || 0,
        mastered: d.mastered || 0,
        reviewed: d.reviewed || 0,
        weakPoems: d.weakPoems || {}
      };
    }
  } catch (e) {}
  return { totalTime: 0, sessions: 0, mastered: 0, reviewed: 0, weakPoems: {} };
};

const saveStats = (stats) => {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch (e) {
    console.warn('Failed to save stats:', e);
  }
};

const updateStatsOnRate = (poem, level) => {
  const stats = loadStats();
  stats.reviewed++;
  
  if (level === 'easy') {
    stats.mastered++;
  }
  
  if (level === 'again' || level === 'hard') {
    const key = `${poem.t}|${poem.a}`;
    stats.weakPoems[key] = (stats.weakPoems[key] || 0) + 1;
  }
  
  saveStats(stats);
};

const updateStudyTime = (seconds) => {
  const stats = loadStats();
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
  saveStats(stats);
};

const _readSRSFromStorage = () => {
  try {
    const d = JSON.parse(localStorage.getItem(SRS_STORAGE_KEY));
    return d && typeof d === 'object' ? d : {};
  } catch (e) {
    return {};
  }
};

const _getSRSData = () => {
  if (_srsCache && Object.keys(_srsCache).length > 0) return _srsCache;
  return _readSRSFromStorage();
};

const getTodayReviewCount = () => {
  const states = _getSRSData();
  const now = Date.now();
  let count = 0;
  for (const key in states) {
    const s = states[key];
    if (s.interval === 0 || now >= s.nextReview) count++;
  }
  return count;
};

const getMasteryRate = (allPoems) => {
  const states = _getSRSData();
  let mastered = 0;
  let learned = 0;
  for (const p of allPoems) {
    const key = `${p.t}|${p.a}`;
    const s = states[key];
    if (s) {
      learned++;
      if (s.repetitions >= 2) mastered++;
    }
  }
  return { mastered, learned, total: allPoems.length };
};

const getWeakPoems = (allPoems, limit) => {
  const stats = loadSRSStates();
  const weakList = [];
  
  allPoems.forEach(p => {
    const key = `${p.t}|${p.a}`;
    const state = stats[key];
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
};

// 数据备份与恢复
const exportAllData = () => {
  const data = {
    version: 1,
    exportDate: new Date().toISOString(),
    progress: localStorage.getItem(STORAGE_KEY),
    srsStates: localStorage.getItem(SRS_STORAGE_KEY),
    favorites: localStorage.getItem(FAVORITES_KEY),
    stats: localStorage.getItem(STATS_KEY),
    theme: localStorage.getItem('k12_theme')
  };
  return JSON.stringify(data, null, 2);
};

const importAllData = (jsonStr) => {
  const data = JSON.parse(jsonStr);
  if (!data || data.version !== 1) throw new Error('备份格式不兼容');

  const keys = [];
  if (data.progress) { localStorage.setItem(STORAGE_KEY, data.progress); keys.push('学习进度'); }
  if (data.srsStates) { localStorage.setItem(SRS_STORAGE_KEY, data.srsStates); keys.push('SRS状态'); }
  if (data.favorites) { localStorage.setItem(FAVORITES_KEY, data.favorites); keys.push('收藏'); }
  if (data.stats) { localStorage.setItem(STATS_KEY, data.stats); keys.push('统计'); }
  if (data.theme) { localStorage.setItem('k12_theme', data.theme); keys.push('主题'); }

  _srsCache = null;
  favorites = new Set();
  loadFavorites();

  return keys;
};

const downloadFile = (content, filename, type) => {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const exportAnkiFormat = (allPoems) => {
  const lines = allPoems.map(p => {
    const front = p.t + '（' + p.a + '）';
    const back = p.c.replace(/\n/g, '<br>') + '<br><br><small>' + (GENRE_LABELS[p.g] || p.g) + ' · ' + p.d + '</small>';
    return front + '\t' + back;
  });
  return lines.join('\n');
};
