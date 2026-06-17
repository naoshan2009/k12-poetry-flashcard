// ==================== APP MODULE ====================

const App = {
  allPoems: [],
  poems: [],
  currentIndex: 0,
  stats: { again: 0, hard: 0, good: 0, easy: 0 },
  studyStartTime: 0,
  isFlipped: false,
  filters: { stage: ALL, genre: ALL, dynasty: ALL },
  favMode: false,
  randomMode: false,
  mistakeMode: false,
  reciteMode: false,
  mistakes: new Set(),

  async init() {
    UI.loadTheme();
    loadFavorites();

    const loaded = await this.loadPoemsData();
    if (!loaded) return;

    try {
      $('loadingScreen').style.display = 'none';
      $('topBar').style.display = 'flex';
      $('progressWrap').style.display = 'block';
      const aoutInit = $('annotationOuter'); if (aoutInit) aoutInit.style.display = 'none';

      $('poemCount').textContent = this.allPoems.length + '篇';
      $('welcomeCount').textContent = this.allPoems.length + '篇';

      UI.initDynastyFilters(this.allPoems);
      this.bindAllFilterTags();
      this.initDynastyTimeline();

      $('favBtn').onclick = () => this.toggleFav();

      // annotation handled outside card - no cardBack listener needed

      Speech.init();
      this.bindTouch();

      const saved = loadProgress();
      if (saved) {
        $('resumeBar').classList.add('show');
      } else {
        $('welcome').style.display = 'flex';
        const aoutW = $('annotationOuter'); if (aoutW) aoutW.style.display = 'none';
        UI.hideElement('cardArea');
        UI.hideElement('btnArea');
      }

      this.bindKeyboard();
    } catch (e) {
      console.error('App init error:', e);
      UI.showToast('初始化失败，请刷新页面');
    }
  },

  async loadPoemsData() {
    try {
      const resp = await fetch('poems.json');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      this.allPoems = await resp.json();
      return true;
    } catch (e) {
      $('loadingScreen').innerHTML = `
        <div style="font-size:40px;margin-bottom:12px">❌</div>
        <p>无法加载诗文数据</p>
        <p style="font-size:11px;margin-top:8px">错误: ${e.message}</p>
        <p style="font-size:11px;margin-top:8px">请确保通过 http://localhost:9876 访问</p>
      `;
      return false;
    }
  },

  bindAllFilterTags() {
    document.querySelectorAll('.filter-tag').forEach(btn => {
      if (btn.hasAttribute('data-bound')) return;
      btn.setAttribute('data-bound', '1');
      btn.addEventListener('click', () => this.setFilter(btn.dataset.type, btn.dataset.v));
    });
  },

  setFilter(type, val) {
    this.filters[type] = val;
    UI.setFilterTagState(type, val);
    UI.updateFilterSummary(this.filters);
    this.applyFilters();
  },

  resetAllFilters() {
    ['stage', 'genre', 'dynasty'].forEach(t => this.setFilter(t, ALL));
    const ts = $('timelineStart'); const te = $('timelineEnd'); if (ts) ts.value = 0; if (te) te.value = 11;
    if (ts) ts.dispatchEvent(new Event('input'));

    if (this.reciteMode) this.hideReciteOverlay();

    const modes = ['favMode', 'randomMode', 'mistakeMode', 'reciteMode'];
    const btnIds = ['favModeBtn', 'randomModeBtn', 'mistakeModeBtn', 'reciteModeBtn'];
    modes.forEach((m, i) => {
      this[m] = false;
      $(btnIds[i]).classList.remove('on');
    });

    this.searchQuery = '';
    this.mistakes.clear();
  },

  toggleFavMode() {
    this.favMode = !this.favMode;
    $('favModeBtn').classList.toggle('on', this.favMode);
    this.applyFilters();
  },

  toggleMistakeMode() {
    this.mistakeMode = !this.mistakeMode;
    $('mistakeModeBtn').classList.toggle('on', this.mistakeMode);
    this.applyFilters();
  },

  toggleRandomMode() {
    this.randomMode = !this.randomMode;
    $('randomModeBtn').classList.toggle('on', this.randomMode);
    this.applyFilters();
  },

  toggleReciteMode() {
    this.reciteMode = !this.reciteMode;
    $('reciteModeBtn').classList.toggle('on', this.reciteMode);
    if (this.reciteMode) {
      this.showReciteOverlay();
    } else {
      this.hideReciteOverlay();
    }
  },

  showReciteOverlay() {
    if (!this.poems.length || this.currentIndex >= this.poems.length) return;
    const pt = $('poemText');
    if (pt.dataset.reciteSaved) return;
    pt.dataset.reciteSaved = pt.innerHTML;
    pt.innerHTML = '<div class="recite-hint" onclick="App.revealPoem()"><div class="recite-hint-icon">🧠</div><div class="recite-hint-text">先默背，再点击揭示</div></div>';
    pt.scrollTop = 0;
  },

  hideReciteOverlay() {
    const pt = $('poemText');
    if (pt.dataset.reciteSaved) {
      pt.innerHTML = pt.dataset.reciteSaved;
      delete pt.dataset.reciteSaved;
      pt.scrollTop = 0;
    }
  },

  revealPoem() {
    this.hideReciteOverlay();
  },

  applyFilters() {
    this.poems = this.allPoems.filter(p => {
      if (this.filters.stage !== ALL && p.s !== this.filters.stage) return false;
      if (this.filters.genre !== ALL && p.g !== this.filters.genre) return false;
      if (this.filters.dynasty !== ALL && (Array.isArray(this.filters.dynasty) ? !this.filters.dynasty.includes(p.d) : p.d !== this.filters.dynasty)) return false;
      if (this.favMode && !isFavorite(p)) return false;
      if (this.mistakeMode && !this.mistakes.has(`${p.t}|${p.a}`)) return false;
      return true;
    });

    if (this.poems.length === 0) {
      UI.hideElement('cardArea');
      UI.hideElement('btnArea');
      $('emptyMsg').classList.add('show');
      return;
    }

    UI.showElement('cardArea');
    UI.showElement('btnArea');
    $('emptyMsg').classList.remove('show');

    this.poems = SRS.sortQueueBySRS(this.poems);

    if (this.randomMode) {
      this.shuffle(this.poems);
    }

    this.currentIndex = 0;
    this.stats = { again: 0, hard: 0, good: 0, easy: 0 };
    this.isFlipped = false;
    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    this.showCard();
  },

  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  },

  showCard() {
    if (this.currentIndex >= this.poems.length) {
      this.showComplete();
      return;
    }

    const p = this.poems[this.currentIndex];
    const stageLabel = STAGE_LABELS[p.s];

    const fields = [
      [$('poemTitle'), 'textContent', p.t],
      [$('poemAuthor'), 'textContent', p.a],
      [$('poemDynasty'), 'textContent', p.d],
      [$('poemGenreLabel'), 'textContent', GENRE_LABELS[p.g] || p.g],
      [$('sealText'), 'textContent', SEAL_MAP[p.g] || '诗'],
      [$('stageBadge'), 'textContent', stageLabel && stageLabel !== '全部' ? stageLabel : p.s],
      [$('dynastyBadge'), 'textContent', p.d],
      [$('backTitle'), 'textContent', p.t],
      [$('backAuthor'), 'textContent', `${p.a} · ${p.d}`]
    ];

    for (const [el, prop, val] of fields) {
      if (el) el[prop] = val;
    }

    let poemHtml = PoemFormatter.format(p.c, p.g, p.t, {
      excl: p.excl,
      qsplit: p.qsplit,
      merge: p.merge
    });

    if (this.searchQuery) {
      const re = new RegExp(`(${this.searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
      poemHtml = poemHtml.replace(/>([^<]+)</g, (match, text) =>
        '>' + text.replace(re, '<mark class="search-hl">$1</mark>') + '<'
      );
    }

    const pt = $('poemText');
    if (pt) {
      pt.innerHTML = poemHtml;
      pt.scrollTop = 0;
    }

    const aw = $('annotationWrapper');
    const aout = $('annotationOuter');
    if (aw) {
      aw.innerHTML = UI.renderAnnotation(p) || '<div class="annotation-area"><div class="annotation-toggle">📖 审音与朗读</div><div class="annotation-content"><div class="ann-section"><div style="padding:8px 12px;font-size:11px;color:var(--ink-muted)">暂无审音与朗读信息</div></div></div></div>';
      if (aout) aout.style.display = '';
      aw.querySelectorAll('.annotation-content').forEach(el => el.classList.remove('show'));
      aw.onclick = (e) => {
        const t = e.target;
        const area = t.closest('.annotation-area');
        if (!area) return;
        const content = area.querySelector('.annotation-content');
        if (content) content.classList.toggle('show');
      };
    }

    const badge = $('stageBadge');
    if (badge) {
      const srsStatus = SRS.getPoemStatus(p);
      badge.style.borderColor = srsStatus.color;
    }

    const inner = $('cardInner');
    if (inner) inner.classList.remove('flipped');

    this.isFlipped = false;
    this.hideReciteOverlay();
    this.updateFavBtn();

    const srsBtns = $('srsButtons');
    if (srsBtns) srsBtns.querySelectorAll('button').forEach(b => b.disabled = false);
  },

  flipCard() {
    if (!this.poems.length) return;
    Speech.stop();
    $('cardInner').classList.toggle('flipped');
    this.isFlipped = !this.isFlipped;
    const announcer = $('cardAnnouncer');
    if (announcer) {
      announcer.textContent = this.isFlipped ? '显示诗文全文' : '显示诗题';
    }
    if (this.isFlipped && this.reciteMode) {
      this.showReciteOverlay();
    } else {
      this.hideReciteOverlay();
    }
  },

  rateCard(level) {
    if (!this.poems.length || this.currentIndex >= this.poems.length) return;
    if (!this.isFlipped) {
      this.flipCard();
      return;
    }

    this.stats[level]++;

    if (level === 'again' || level === 'hard') {
      const p = this.poems[this.currentIndex];
      this.mistakes.add(`${p.t}|${p.a}`);
    }

    const quality = level === 'again' ? 0 : level === 'hard' ? 1 : level === 'good' ? 2 : 3;
    this.poems = SRS.processRating(this.poems, this.currentIndex, quality);
    
    // Update cumulative statistics
    updateStatsOnRate(this.poems[this.currentIndex] || this.poems[0], level);

    if (this.currentIndex >= this.poems.length) {
      this.showComplete();
      return;
    }

    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    this.showCard();
    saveProgress(this.poems, this.currentIndex, this.stats);
  },

  showComplete() {
    const elapsed = this.studyStartTime ? Math.round((Date.now() - this.studyStartTime) / 1000) : 0;
    UI.showComplete(this.stats, elapsed);
    updateStudyTime(elapsed);
    clearProgress();
  },

  toggleFav() {
    if (!this.poems.length || this.currentIndex >= this.poems.length) return;
    const p = this.poems[this.currentIndex];
    const added = toggleFavorite(p);
    saveFavorites();
    this.updateFavBtn();
    UI.showToast(added ? '⭐ 已收藏' : '已取消收藏');
  },

  updateFavBtn() {
    if (!this.poems.length || this.currentIndex >= this.poems.length) return;
    const p = this.poems[this.currentIndex];
    UI.updateFavBtn(p, isFavorite(p));
  },

  toggleAnnotation(e) {
    const area = e.target.closest('.annotation-area');
    if (!area) return;
    const content = area.querySelector('.annotation-content');
    if (content) content.classList.toggle('show');
  },

  searchQuery: '',

  doSearch() {
    const si = $('searchInput');
    const q = si ? si.value.trim().toLowerCase() : '';
    if (!this.allPoems.length) return;

    if (!q) {
      this.searchQuery = '';
      this.applyFilters();
      return;
    }

    this.searchQuery = q;

    const matches = this.allPoems.filter(p =>
      p.t.toLowerCase().includes(q) || p.a.toLowerCase().includes(q) || p.c.toLowerCase().includes(q)
    );

    if (!matches.length) {
      UI.showToast('未找到匹配的诗文');
      return;
    }

    this.poems = matches;
    this.poems = SRS.sortQueueBySRS(this.poems);
    if (this.randomMode) this.shuffle(this.poems);

    this.currentIndex = 0;
    this.stats = { again: 0, hard: 0, good: 0, easy: 0 };
    this.isFlipped = false;

    UI.hideComplete();
    UI.showElement('cardArea');
    UI.showElement('btnArea');
    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    this.showCard();
    saveProgress(this.poems, this.currentIndex, this.stats);
    UI.showToast(`找到 ${matches.length} 篇`);
  },

  startLearning() {
    const welcome = $('welcome');
    if (welcome) welcome.style.display = 'none';
    const aoutS = $('annotationOuter'); if (aoutS) aoutS.style.display = 'none';

    UI.hideComplete();
    UI.showElement('cardArea');
    UI.showElement('btnArea');

    const fs = $('filterSummary');
    if (fs) fs.classList.add('on');

    this.studyStartTime = Date.now();
    UI.updateFilterSummary(this.filters);
    this.applyFilters();
  },

  resumeProgress() {
    const d = loadProgress();
    if (!d) {
      this.startLearning();
      return;
    }

    this.poems = d.poems;
    this.currentIndex = 0;
    this.stats = d.stats;

    const rb = $('resumeBar');
    if (rb) rb.classList.remove('show');

    const welcome = $('welcome');
    if (welcome) welcome.style.display = 'none';

    UI.hideComplete();
    UI.showElement('cardArea');
    UI.showElement('btnArea');
    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    this.showCard();
  },

  clearAndStart() {
    clearProgress();
    const rb = $('resumeBar');
    if (rb) rb.classList.remove('show');
    this.resetAllFilters();
    this.startLearning();
  },

  importCSV(file) {
    if (!file || file.size > 5 * 1024 * 1024) {
      UI.showToast('文件过大或无效（最大5MB）');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => UI.showToast('文件读取失败');
    reader.onload = e => {
      try {
        const text = e.target.result;
        const imported = this._parseCSV(text);

        if (imported.length > 0) {
          const existing = new Set(this.allPoems.map(p => `${p.t}|${p.a}`));
          let added = 0;

          for (const p of imported) {
            if (!existing.has(`${p.t}|${p.a}`)) {
              this.allPoems.push(p);
              existing.add(`${p.t}|${p.a}`);
              added++;
            }
          }

          if (added > 0) {
            $('poemCount').textContent = `${this.allPoems.length}篇`;
            $('welcomeCount').textContent = `${this.allPoems.length}篇`;
            UI.initDynastyFilters(this.allPoems);
            this.bindAllFilterTags();
            this.applyFilters();
            UI.showToast(`导入 ${imported.length} 篇，新增 ${added} 篇`);
          } else {
            UI.showToast('导入完成（全部已存在，无新增）');
          }
        } else {
          UI.showToast('未识别到有效数据');
        }
      } catch (err) {
        console.error('CSV parse error:', err);
        UI.showToast(`CSV解析失败：${err.message}`);
      }
    };
    reader.readAsText(file);
  },

  _parseCSV(text) {
    const lines = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') {
        if (inQuotes && text[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === '\n' && !inQuotes) {
        if (current.trim()) lines.push(current);
        current = '';
      } else if (ch === '\r' && !inQuotes) {
        // skip CR
      } else {
        current += ch;
      }
    }
    if (current.trim()) lines.push(current);

    const imported = [];
    for (const line of lines) {
      const cols = this._parseCSVLine(line);
      if (cols.length >= 2 && cols[0] && cols[1]) {
        imported.push({
          t: cols[0], a: cols[1],
          g: cols[2] || 'wujue', d: cols[3] || '未知',
          s: cols[4] || 'primary',
          c: cols.slice(5).join(',') || cols.slice(2).join(',')
        });
      }
    }
    return imported;
  },

  _parseCSVLine(line) {
    const cols = [];
    let field = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQ = !inQ;
        }
      } else if (ch === ',' && !inQ) {
        cols.push(field.trim());
        field = '';
      } else {
        field += ch;
      }
    }
    cols.push(field.trim());
    return cols;
  },

  _touchStartX: 0,
  _touchStartY: 0,
  _touchStartTime: 0,

  bindTouch() {
    const card = $('cardContainer');
    if (!card) return;
    card.addEventListener('touchstart', (e) => {
      this._touchStartX = e.touches[0].clientX;
      this._touchStartY = e.touches[0].clientY;
      this._touchStartTime = Date.now();
    }, { passive: true });
    card.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - this._touchStartX;
      const dy = e.changedTouches[0].clientY - this._touchStartY;
      const dt = Date.now() - this._touchStartTime;
      if (dt > 500) return;

      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (absDx > 60 && absDx > absDy * 1.5) {
        if (dx > 0) {
          this.prevPoem();
        } else {
          this.nextPoem();
        }
      } else if (absDy > 50 && absDy > absDx * 1.5) {
        this.flipCard();
      } else if (absDx > 40 && absDy < 30) {
        this.flipCard();
      }
    }, { passive: true });
  },

  prevPoem() {
    if (!this.poems.length || this.currentIndex <= 0) return;
    this.currentIndex--;
    this.isFlipped = false;
    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    this.showCard();
  },

  nextPoem() {
    if (!this.poems.length || this.currentIndex >= this.poems.length - 1) return;
    this.currentIndex++;
    this.isFlipped = false;
    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    this.showCard();
  },


  // Dynasty timeline
  DYNASTY_ORDER: ['先秦','汉','汉魏','西晋','魏晋','唐','南唐','宋','元','明','清','历代'],

  initDynastyTimeline() {
    const labels = $('timelineLabels');
    if (!labels) return;
    labels.innerHTML = this.DYNASTY_ORDER.map((d, i) =>
      '<span data-idx="' + i + '" title="' + d + '">' + d + '</span>'
    ).join('');

    const start = $('timelineStart');
    const end = $('timelineEnd');
    const range = $('timelineRange');
    const hint = $('timelineHint');

    const update = () => {
      let si = parseInt(start.value);
      let ei = parseInt(end.value);
      if (si > ei) { const t = si; si = ei; ei = t; start.value = si; end.value = ei; }

      const pctL = (si / 11) * 100;
      const pctR = (ei / 11) * 100;
      range.style.left = pctL + '%';
      range.style.width = (pctR - pctL) + '%';

      labels.querySelectorAll('span').forEach(s => {
        const idx = parseInt(s.dataset.idx);
        s.classList.toggle('active', idx >= si && idx <= ei);
      });

      const ds = this.DYNASTY_ORDER.slice(si, ei + 1);
      hint.textContent = si === 0 && ei === 11 ? '全部朝代' : ds.join(' · ');

      this.filters.dynasty = si === 0 && ei === 11 ? ALL : ds;
      UI.setFilterTagState('dynasty', this.filters.dynasty);
      UI.updateFilterSummary(this.filters);
      this.applyFilters();
    };

    start.addEventListener('input', update);
    end.addEventListener('input', update);
    update();
  },

    bindKeyboard() {
    document.onkeydown = e => {
      if (e.ctrlKey && e.key === 'f') {
        e.preventDefault();
        UI.toggleSearch();
        return;
      }
      if (e.key === 'Escape') {
        if ($('helpModal').classList.contains('show')) {
          UI.hideHelp();
          return;
        }
        if (UI.searchVisible) {
          UI.toggleSearch();
          return;
        }
      }
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

      if (e.key === ' ' || e.key === 'Space') {
        e.preventDefault();
        Speech.stop();
        this.flipCard();
      }
      if (e.key === 'Enter' && e.target.id === 'cardContainer') {
        e.preventDefault();
        Speech.stop();
        this.flipCard();
      }
      if (e.key === 'r' || e.key === 'R') {
        if (this.poems.length && this.currentIndex < this.poems.length) {
          Speech.speak(this.poems[this.currentIndex].c);
        }
      }
      if (e.key === 'ArrowLeft') { e.preventDefault(); this.prevPoem(); }
      if (e.key === 'ArrowRight') { e.preventDefault(); this.nextPoem(); }

      if (e.key === '1') this.rateCard('again');
      if (e.key === '2') this.rateCard('hard');
      if (e.key === '3') this.rateCard('good');
      if (e.key === '4') this.rateCard('easy');
    };
  }
};

// 全局函数映射（用于HTML onclick）
function toggleSearch() { UI.toggleSearch(); }
function showHelp() { UI.showHelp(); }
function hideHelp() { UI.hideHelp(); }
function toggleFilterPanel() { UI.toggleFilterPanel(); }
function resetAllFilters() { App.resetAllFilters(); }
function startLearning() { App.startLearning(); }
function resumeProgress() { App.resumeProgress(); }
function clearAndStart() { App.clearAndStart(); }
function flipCard(e) { if(e&&e.target&&e.target.closest('.fav-btn,.annotation-toggle,.annotation-content,.util-btn,button'))return; App.flipCard(); }
function rateCard(level) { App.rateCard(level); }
function speakCurrent() {
  if (App.poems.length && App.currentIndex < App.poems.length) {
    Speech.speak(App.poems[App.currentIndex].c);
  }
}
function doSearch() { App.doSearch(); }
function clearSearch() {
  $('searchInput').value = '';
  App.searchQuery = '';
  $('searchInput').focus();
}
function importCSV(file) { App.importCSV(file); }

function showStats() {
  const stats = loadStats();
  const weakPoems = getWeakPoems(App.allPoems, 10);
  
  // Format time
  const hours = Math.floor(stats.totalTime / 3600);
  const mins = Math.floor((stats.totalTime % 3600) / 60);
  const timeStr = hours > 0 ? hours + '时' + mins + '分' : mins + '分';
  
  setTxt('statsTotalTime', timeStr);
  setTxt('statsSessions', stats.sessions);
  setTxt('statsMastered', stats.mastered);
  setTxt('statsReviewed', stats.reviewed);
  
  // Render weak poems
  const weakList = $('weakPoemsList');
  if (weakPoems.length === 0) {
    weakList.innerHTML = '<div style="text-align:center;color:var(--ink-muted);padding:20px;font-size:12px">暂无薄弱诗文</div>';
  } else {
    weakList.innerHTML = weakPoems.map(function(item) {
      return '<div class="weak-item">' +
        '<div><span class="weak-item-title">' + item.poem.t + '</span> <span class="weak-item-author">' + item.poem.a + '</span></div>' +
        '<span class="weak-item-count">掌握度: ' + item.repetitions + '/5</span>' +
        '</div>';
    }).join('');
  }
  
  $('statsModal').classList.add('show');
}

function hideStats() {
  $('statsModal').classList.remove('show');
}

(async function init() {
  await App.init();
})();
