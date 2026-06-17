// ==================== CONSTANTS ====================
const STORAGE_KEY = 'k12_poems_v1';
const FAVORITES_KEY = 'k12_favorites';
const ALL = 'all';

const GENRE_LABELS = {
  wujue:'五绝', qijue:'七绝', wulu:'五律', qilu:'七律',
  wugu:'五古', qigu:'七古', yuefu:'乐府', xing:'行', ge:'歌', ci:'词', qu:'曲', guwen:'古文'
};

const STAGE_LABELS = { all:'全部', primary:'小学', junior:'初中', senior:'高中' };

const SEAL_MAP = {
  wujue:'五', qijue:'七', wulu:'五', qilu:'七',
  wugu:'古', qigu:'古', yuefu:'乐', xing:'行',
  ge:'歌', ci:'词', qu:'曲', guwen:'文'
};

const $ = id => document.getElementById(id);

const setTxt = (id, val) => { const el = $(id); if (el) el.textContent = val; };
const setHTML = (id, val) => { const el = $(id); if (el) el.innerHTML = val; };
const show = id => { const el = $(id); if (el) el.style.display = 'flex'; };
const hide = id => { const el = $(id); if (el) el.style.display = 'none'; };
