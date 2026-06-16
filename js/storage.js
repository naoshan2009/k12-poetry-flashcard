// ==================== STORAGE ====================
// 进度持久化
let saveTimer = null;

const saveProgress = (poems, currentIndex, stats) => {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 2,
        poems: poems.slice(currentIndex),
        currentIndex: 0,
        stats,
        timestamp: Date.now()
      }));
    } catch (e) {
      console.warn('Failed to save progress:', e);
    }
    saveTimer = null;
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

// SRS状态存储
const SRS_STORAGE_KEY = 'k12_srs_states';

const loadSRSStates = () => {
  try {
    const d = JSON.parse(localStorage.getItem(SRS_STORAGE_KEY));
    return d && typeof d === 'object' ? d : {};
  } catch (e) {
    return {};
  }
};

const saveSRSStates = (states) => {
  try {
    localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(states));
  } catch (e) {
    console.warn('Failed to save SRS states:', e);
  }
};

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
  } catch (e) {}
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
