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
  saveStats(stats);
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
