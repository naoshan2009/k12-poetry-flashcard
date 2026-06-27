// ==================== CONSTANTS ====================
const Const = {
  STORAGE_KEY: 'k12_poems_v1',
  FAVORITES_KEY: 'k12_favorites',
  ALL: 'all',

  GENRE_LABELS: {
    wujue:'五绝', qijue:'七绝', wulu:'五律', qilu:'七律',
    wugu:'五古', qigu:'七古', yuefu:'乐府', xing:'行', ge:'歌', ci:'词', qu:'曲', guwen:'古文'
  },

  STAGE_LABELS: { all:'全部', primary:'小学', junior:'初中', senior:'高中' },

  SEAL_MAP: {
    wujue:'五', qijue:'七', wulu:'五', qilu:'七',
    wugu:'古', qigu:'古', yuefu:'乐', xing:'行',
    ge:'歌', ci:'词', qu:'曲', guwen:'文'
  },

  $(id) { return document.getElementById(id); },
  setTxt(id, val) { const el = this.$(id); if (el) el.textContent = val; },
  setHTML(id, val) { const el = this.$(id); if (el) el.innerHTML = val; },
  show(id) { const el = this.$(id); if (el) el.style.display = 'flex'; },
  hide(id) { const el = this.$(id); if (el) el.style.display = 'none'; }
};

// Backward-compatible aliases
const $ = id => Const.$(id);
const setTxt = (id, val) => Const.setTxt(id, val);
const setHTML = (id, val) => Const.setHTML(id, val);
const show = id => Const.show(id);
const hide = id => Const.hide(id);
