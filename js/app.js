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
  _isReciting: false,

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
        this.showWelcomeInsights();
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
        <p style="font-size:11px;margin-top:8px">请确保通过 http://localhost:9877 访问</p>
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
    this.filters.stage = ALL;
    this.filters.genre = ALL;
    this.filters.dynasty = ALL;
    UI.setFilterTagState('stage', ALL);
    UI.setFilterTagState('genre', ALL);
    UI.setFilterTagState('dynasty', ALL);
    UI.updateFilterSummary(this.filters);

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

    const p = this.poems[this.currentIndex];
    const lines = p.c.split('\n').filter(l => l.trim());
    const esc = PoemFormatter.escapeHtml;
    const hintHtml = lines.map((line, i) => {
      const first = esc(line.charAt(0));
      const rest = esc(line.slice(1));
      return '<div class="recite-line" data-idx="' + i + '">' +
        '<span class="recite-char">' + first + '</span>' +
        '<span class="recite-hidden">' + rest + '</span>' +
        '</div>';
    }).join('');

    pt.innerHTML = '<div class="recite-body">' + hintHtml +
      '<div class="recite-actions">' +
      '<button class="recite-reveal-btn" id="reciteStartBtn" onclick="App.startRecite()">🎙 开始背诵</button>' +
      '<button class="recite-reveal-btn" onclick="App.revealAllLines()">揭示全部</button>' +
      '</div></div>';
    pt.scrollTop = 0;

    pt.onclick = (e) => {
      const line = e.target.closest('.recite-line');
      if (line && !this._isReciting) line.classList.toggle('revealed');
    };
  },

  hideReciteOverlay() {
    const pt = $('poemText');
    if (pt.dataset.reciteSaved) {
      pt.innerHTML = pt.dataset.reciteSaved;
      delete pt.dataset.reciteSaved;
      pt.scrollTop = 0;
    }
  },

  revealAllLines() {
    const pt = $('poemText');
    if (pt) pt.querySelectorAll('.recite-line').forEach(l => l.classList.add('revealed'));
  },

  startRecite() {
    if (this._isReciting) {
      this.stopRecite();
      return;
    }
    const p = this.poems[this.currentIndex];
    const original = p.c;
    const btn = $('reciteStartBtn');

    const ok = Speech.startReciteRecognition(({ final, interim, done }) => {
      const pt = $('poemText');
      if (!pt) return;

      if (done) {
        this._isReciting = false;
        if (btn) btn.textContent = '🎙 开始背诵';
        const result = Speech.compareRecite(original, final);
        this._showReciteResult(result);
        return;
      }

      if (interim) {
        const lines = pt.querySelectorAll('.recite-line');
        const norm = (t) => Speech.normalizeForCompare(t);
        const origChars = norm(original).split('');
        const recogNorm = norm(final + interim);
        let matchCount = 0;
        for (let i = 0; i < Math.min(origChars.length, recogNorm.length); i++) {
          if (origChars[i] === recogNorm[i]) matchCount++;
        }
        const progress = origChars.length > 0 ? matchCount / origChars.length : 0;
        const revealCount = Math.floor(progress * lines.length);
        lines.forEach((line, idx) => {
          if (idx < revealCount) line.classList.add('revealed');
        });
      }
    });

    if (ok) {
      this._isReciting = true;
      if (btn) btn.textContent = '⏹ 停止背诵';
    }
  },

  stopRecite() {
    this._isReciting = false;
    Speech.stopReciteRecognition();
    const btn = $('reciteStartBtn');
    if (btn) btn.textContent = '🎙 开始背诵';
  },

  _showReciteResult(result) {
    const pt = $('poemText');
    if (!pt) return;

    let html = '<div class="recite-result">';
    html += '<div class="recite-score">得分: <b>' + result.score + '%</b> (' + result.correct + '/' + result.total + ')</div>';
    html += '<div class="recite-detail">';
    result.details.forEach(d => {
      const cls = d.match ? 'correct' : 'wrong';
      html += '<span class="recite-char-result ' + cls + '">' + PoemFormatter.escapeHtml(d.char) + '</span>';
    });
    html += '</div>';
    html += '<div class="recite-actions">';
    html += '<button class="recite-reveal-btn" onclick="App.revealAllLines()">揭示全部</button>';
    html += '<button class="recite-reveal-btn" onclick="App.resetRecite()">重新背诵</button>';
    html += '</div></div>';

    pt.innerHTML = html;
    pt.scrollTop = 0;
  },

  resetRecite() {
    const pt = $('poemText');
    if (pt && pt.dataset.reciteSaved) {
      pt.innerHTML = pt.dataset.reciteSaved;
      this.showReciteOverlay();
    }
  },

  applyFilters() {
    const f = this.filters;
    const favM = this.favMode;
    const mistM = this.mistakeMode;
    const mistakes = this.mistakes;

    const filtered = [];
    for (let i = 0, len = this.allPoems.length; i < len; i++) {
      const p = this.allPoems[i];
      if (f.stage !== ALL && p.s !== f.stage) continue;
      if (f.genre !== ALL && p.g !== f.genre) continue;
      if (f.dynasty !== ALL && (Array.isArray(f.dynasty) ? !f.dynasty.includes(p.d) : p.d !== f.dynasty)) continue;
      if (favM && !isFavorite(p)) continue;
      if (mistM && !mistakes.has(`${p.t}|${p.a}`)) continue;
      filtered.push(p);
    }

    if (filtered.length === 0) {
      UI.hideElement('cardArea');
      UI.hideElement('btnArea');
      $('emptyMsg').classList.add('show');
      return;
    }

    UI.showElement('cardArea');
    UI.showElement('btnArea');
    $('emptyMsg').classList.remove('show');

    this.poems = SRS.sortQueueBySRS(filtered);
    if (this.randomMode) this.shuffle(this.poems);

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
    const stageLabel = STAGE_LABELS[p.s] || p.s;
    const genreLabel = GENRE_LABELS[p.g] || p.g;
    const sealChar = SEAL_MAP[p.g] || '诗';
    const srsStatus = SRS.getPoemStatus(p);

    const fields = [
      [$('poemTitle'), p.t],
      [$('poemAuthor'), p.a],
      [$('poemDynasty'), p.d],
      [$('poemGenreLabel'), genreLabel],
      [$('sealText'), sealChar],
      [$('stageBadge'), stageLabel !== '全部' ? stageLabel : p.s],
      [$('dynastyBadge'), p.d],
      [$('backTitle'), p.t],
    ];

    for (let i = 0, len = fields.length; i < len; i++) {
      const el = fields[i][0];
      if (el) el.textContent = fields[i][1];
    }

    const backAuthor = $('backAuthor');
    if (backAuthor) backAuthor.textContent = p.a + ' · ' + p.d;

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

    this._renderAnnotation(p);

    const badge = $('stageBadge');
    if (badge) badge.style.borderColor = srsStatus.color;

    const cd = $('reviewCountdown');
    if (cd) cd.textContent = this._getCountdownText(p);

    const inner = $('cardInner');
    if (inner) inner.classList.remove('flipped');

    this.isFlipped = false;
    this.hideReciteOverlay();
    this.updateFavBtn();

    const srsBtns = $('srsButtons');
    if (srsBtns) srsBtns.querySelectorAll('button').forEach(b => b.disabled = false);
  },

  _renderAnnotation(p) {
    const aw = $('annotationWrapper');
    const aout = $('annotationOuter');
    if (!aw) return;
    aw.innerHTML = UI.renderAnnotation(p) || '<div class="annotation-area"><div class="annotation-toggle">📖 审音与朗读</div><div class="annotation-content"><div class="ann-section"><div style="padding:8px 12px;font-size:11px;color:var(--ink-muted)">暂无审音与朗读信息</div></div></div></div>';
    if (aout) aout.style.display = '';
    aw.querySelectorAll('.annotation-content').forEach(el => el.classList.remove('show'));
    aw.onclick = (e) => {
      const area = e.target.closest('.annotation-area');
      if (!area) return;
      const content = area.querySelector('.annotation-content');
      if (content) content.classList.toggle('show');
    };
  },

  _getCountdownText(p) {
    const srsState = getPoemSRSState(p);
    if (srsState.interval === 0) return '';
    const now = Date.now();
    if (now >= srsState.nextReview) return '📖 待复习';
    const diff = srsState.nextReview - now;
    const mins = Math.ceil(diff / 60000);
    if (mins < 60) return '⏱ ' + mins + '分钟后复习';
    if (mins < 1440) return '⏱ ' + Math.ceil(mins / 60) + '小时后复习';
    return '⏱ ' + Math.ceil(mins / 1440) + '天后复习';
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
    const ratedPoem = this.poems[this.currentIndex];
    this.poems = SRS.processRating(this.poems, this.currentIndex, quality);
    
    updateStatsOnRate(ratedPoem, level);

    if (this.currentIndex >= this.poems.length) {
      this.showComplete();
      return;
    }

    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    this.showCard();
    saveProgress(this.poems, this.currentIndex, this.stats);
    
    // 自动同步
    if (typeof WebDAV !== 'undefined') {
      WebDAV.debouncedSync();
    }
  },

  showComplete() {
    const elapsed = this.studyStartTime ? Math.round((Date.now() - this.studyStartTime) / 1000) : 0;
    UI.showComplete(this.stats, elapsed);
    updateStudyTime(elapsed);
    const mastery = getMasteryRate(this.allPoems);
    const rate = mastery.learned > 0
      ? Math.round(mastery.mastered / mastery.total * 100)
      : Math.min(Math.round((this.stats.mastered || 0) / this.allPoems.length * 100), 100);
    updateDailyRate(rate);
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

  showWelcomeInsights() {
    const reviewCount = getTodayReviewCount();
    const stats = loadStats();
    const mastery = getMasteryRate(this.allPoems);
    const rate = mastery.learned > 0
      ? Math.round(mastery.mastered / mastery.total * 100)
      : Math.min(Math.round((stats.mastered || 0) / this.allPoems.length * 100), 100);
    setTxt('todayReviewCount', reviewCount);
    setTxt('streakCount', (stats.streak || 0) + '天');
    setTxt('masteryRate', rate + '%');
  },

  doSearch() {
    const si = $('searchInput');
    const q = si ? si.value.trim().toLowerCase() : '';
    if (!this.allPoems.length) return;

    this.searchQuery = q;

    if (!q) {
      this.applyFilters();
      return;
    }

    const matches = [];
    for (let i = 0, len = this.allPoems.length; i < len; i++) {
      const p = this.allPoems[i];
      if (p.t.toLowerCase().includes(q) || p.a.toLowerCase().includes(q) ||
          p.c.toLowerCase().includes(q) || (p.ann && p.ann.toLowerCase().includes(q))) {
        matches.push(p);
      }
    }

    if (!matches.length) {
      UI.showToast('未找到匹配的诗文');
      return;
    }

    this.poems = SRS.sortQueueBySRS(matches);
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

    const hb = $('homeBtn'); if (hb) hb.style.display = '';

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

  goHome() {
    Speech.stop();
    if (this.reciteMode) this.hideReciteOverlay();
    UI.hideElement('cardArea');
    UI.hideElement('btnArea');
    UI.hideComplete();
    const hb = $('homeBtn'); if (hb) hb.style.display = 'none';
    const fs = $('filterSummary'); if (fs) fs.classList.remove('on');
    const aout = $('annotationOuter'); if (aout) aout.style.display = 'none';
    this.showWelcomeInsights();
    const welcome = $('welcome'); if (welcome) welcome.style.display = 'flex';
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

  importOldHTML(file) {
    if (!file || file.size > 10 * 1024 * 1024) {
      UI.showToast('文件过大或无效（最大10MB）');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => UI.showToast('文件读取失败');
    reader.onload = e => {
      try {
        const htmlText = e.target.result;
        const imported = importOldHTML(htmlText);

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
            UI.showToast(`从旧版导入 ${imported.length} 篇，新增 ${added} 篇`);
          } else {
            UI.showToast('导入完成（全部已存在，无新增）');
          }
        } else {
          UI.showToast('未识别到有效的诗文数据');
        }
      } catch (err) {
        console.error('Old HTML parse error:', err);
        UI.showToast(`解析失败：${err.message}`);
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
  _touchSwiping: false,
  _touchDirection: null,

  bindTouch() {
    const card = $('cardContainer');
    if (!card) return;
    card.addEventListener('touchstart', (e) => {
      this._touchStartX = e.touches[0].clientX;
      this._touchStartY = e.touches[0].clientY;
      this._touchStartTime = Date.now();
      this._touchSwiping = false;
      this._touchDirection = null;
    }, { passive: true });

    card.addEventListener('touchmove', (e) => {
      const dx = e.touches[0].clientX - this._touchStartX;
      const dy = e.touches[0].clientY - this._touchStartY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (!this._touchDirection && (absDx > 15 || absDy > 15)) {
        this._touchDirection = absDx > absDy ? 'h' : 'v';
      }

      if (this._touchDirection === 'h' && absDx > 15) {
        this._touchSwiping = true;
        const inner = $('cardInner');
        if (inner && !this.isFlipped) {
          const clamp = Math.max(-120, Math.min(120, dx * 0.6));
          const rot = clamp * 0.15;
          inner.style.transition = 'none';
          inner.style.transform = 'translateX(' + clamp + 'px) rotateY(' + rot + 'deg)';
        }
      }
    }, { passive: true });

    card.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - this._touchStartX;
      const dy = e.changedTouches[0].clientY - this._touchStartY;
      const dt = Date.now() - this._touchStartTime;

      const inner = $('cardInner');
      if (inner) {
        inner.style.transition = '';
        inner.style.transform = '';
      }

      if (dt > 600) return;

      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (this._touchSwiping && absDx > 50 && absDx > absDy * 1.5) {
        if (dx > 0) {
          this.prevPoem();
        } else {
          this.nextPoem();
        }
      } else if (absDy > 50 && absDy > absDx * 1.5) {
        this.flipCard();
      } else if (absDx > 40 && absDy < 30 && !this._touchSwiping) {
        this.flipCard();
      }

      this._touchSwiping = false;
      this._touchDirection = null;
    }, { passive: true });
  },

  prevPoem() {
    if (!this.poems.length || this.currentIndex <= 0) return;
    this.currentIndex--;
    this.isFlipped = false;
    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    const c = $('cardContainer');
    if (c) { c.classList.remove('slide-left','slide-right'); void c.offsetWidth; c.classList.add('slide-right'); }
    this.showCard();
  },

  nextPoem() {
    if (!this.poems.length || this.currentIndex >= this.poems.length - 1) return;
    this.currentIndex++;
    this.isFlipped = false;
    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    const c = $('cardContainer');
    if (c) { c.classList.remove('slide-left','slide-right'); void c.offsetWidth; c.classList.add('slide-left'); }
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

      if (e.key === ' ') {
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
          const poem = this.poems[this.currentIndex];
          Speech.speak(poem.c, poem.g);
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
function goHome() { App.goHome(); }
function flipCard(e) { if(e&&e.target&&e.target.closest('.fav-btn,.annotation-toggle,.annotation-content'))return; App.flipCard(); }
function rateCard(level) { App.rateCard(level); }
function speakCurrent() {
  if (App.poems.length && App.currentIndex < App.poems.length) {
    const poem = App.poems[App.currentIndex];
    Speech.speak(poem.c, poem.g);
  }
}
function doSearch() { App.doSearch(); }
function clearSearch() {
  $('searchInput').value = '';
  App.searchQuery = '';
  $('searchInput').focus();
}
function importCSV(file) { App.importCSV(file); }

function exportData() {
  try {
    const json = exportAllData();
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(json, '古诗文记诵卡_备份_' + date + '.json', 'application/json');
    UI.showToast('✅ 备份已导出');
  } catch (e) {
    UI.showToast('导出失败: ' + e.message);
  }
}

function exportAnki() {
  try {
    const content = exportAnkiFormat(App.allPoems);
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(content, '古诗文记诵卡_Anki_' + date + '.txt', 'text/plain');
    UI.showToast('✅ Anki 格式已导出');
  } catch (e) {
    UI.showToast('导出失败: ' + e.message);
  }
}

function importData(file) {
  if (!file || file.size > 2 * 1024 * 1024) {
    UI.showToast('文件过大或无效');
    return;
  }
  const reader = new FileReader();
  reader.onerror = () => UI.showToast('文件读取失败');
  reader.onload = e => {
    try {
      const keys = importAllData(e.target.result);
      UI.showToast('✅ 已恢复: ' + keys.join('、'));
      setTimeout(() => location.reload(), 800);
    } catch (err) {
      UI.showToast('恢复失败: ' + err.message);
    }
  };
  reader.readAsText(file);
}

function showStats() {
  const stats = loadStats();
  const weakPoems = getWeakPoems(App.allPoems, 10);
  
  const timeStr = formatTime(stats.totalTime);
  setTxt('statsTotalTime', timeStr);
  setTxt('statsSessions', stats.sessions);
  setTxt('statsMastered', stats.mastered);
  setTxt('statsStreak', (stats.streak || 0) + '天');

  const mastery = getMasteryRate(App.allPoems);
  const rate = mastery.learned > 0
    ? Math.round(mastery.mastered / mastery.total * 100)
    : Math.min(Math.round((stats.mastered || 0) / App.allPoems.length * 100), 100);
  setTxt('statsMastery', rate + '%');
  
  const weakList = $('weakPoemsList');
  if (weakPoems.length === 0) {
    weakList.innerHTML = '<div style="text-align:center;color:var(--ink-muted);padding:20px;font-size:12px">暂无薄弱诗文</div>';
  } else {
    weakList.innerHTML = weakPoems.map(function(item) {
      return '<div class="weak-item">' +
        '<div><span class="weak-item-title">' + PoemFormatter.escapeHtml(item.poem.t) + '</span> <span class="weak-item-author">' + PoemFormatter.escapeHtml(item.poem.a) + '</span></div>' +
        '<span class="weak-item-count">掌握度: ' + item.repetitions + '/5</span>' +
        '</div>';
    }).join('');
  }

  renderHeatmap(stats);
  const mf = $('masteryFill');
  if (mf) mf.style.width = rate + '%';
  renderTrendChart(stats, rate);
  
  $('statsModal').classList.add('show');
}

function formatTime(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) return hours + '时' + mins + '分';
  if (mins > 0) return mins + '分' + secs + '秒';
  return secs + '秒';
}

function renderHeatmap(stats) {
  const heatmap = $('heatmapWrap');
  if (!heatmap) return;
  const studyDates = stats.studyDates || {};
  const today = new Date();
  let cells = '';
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const count = studyDates[key] || 0;
    const lvl = count === 0 ? '' : count <= 2 ? 'l1' : count <= 4 ? 'l2' : count <= 7 ? 'l3' : 'l4';
    cells += '<div class="heatmap-cell ' + lvl + '" title="' + key + ': ' + count + '次"></div>';
  }
  heatmap.innerHTML = cells;
}

function renderTrendChart(stats, rate) {
  const tc = $('trendChart');
  if (!tc) return;
  const dailyRates = stats.dailyRates || {};
  const today = new Date();
  const days = [];
  
  // Find the last known rate for interpolation
  let lastKnownRate = 0;
  
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const storedRate = dailyRates[key];
    
    if (storedRate !== undefined) {
      lastKnownRate = storedRate;
      days.push({ label: (d.getMonth() + 1) + '/' + d.getDate(), rate: storedRate, hasData: true });
    } else {
      // Use last known rate for days without data (flat line)
      days.push({ label: (d.getMonth() + 1) + '/' + d.getDate(), rate: lastKnownRate, hasData: false });
    }
  }
  
  // If no daily rates stored, fall back to estimation
  if (Object.keys(dailyRates).length === 0) {
    const studyDates = stats.studyDates || {};
    let cumRate = 0;
    const totalSessions = days.reduce((s, d) => s + (studyDates[d.label] || 0), 0);
    const step = totalSessions > 0 ? rate / totalSessions : 0;
    
    for (let i = 0; i < days.length; i++) {
      const d = days[i];
      const key = new Date(today);
      key.setDate(key.getDate() - (29 - i));
      const dateKey = key.toISOString().slice(0, 10);
      const count = studyDates[dateKey] || 0;
      if (count > 0) cumRate = Math.min(cumRate + count * step, rate);
      d.rate = Math.round(cumRate);
    }
  }

  const w = 280, h = 70, pad = 20;
  const points = days.map((d, i) => ({
    x: pad + (i / 29) * (w - pad * 2),
    y: h - pad - (d.rate / 100) * (h - pad * 2),
    label: d.label, rate: d.rate, hasData: d.hasData
  }));

  let pathD = 'M' + points[0].x.toFixed(1) + ',' + points[0].y.toFixed(1);
  for (let i = 1; i < points.length; i++) {
    pathD += ' L' + points[i].x.toFixed(1) + ',' + points[i].y.toFixed(1);
  }
  const areaD = pathD + ' L' + points[points.length - 1].x.toFixed(1) + ',' + (h - pad) + ' L' + points[0].x.toFixed(1) + ',' + (h - pad) + ' Z';

  let svg = '<svg viewBox="0 0 ' + w + ' ' + h + '">';
  svg += '<defs><linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--cinnabar)"/><stop offset="100%" stop-color="var(--cinnabar)" stop-opacity="0"/></linearGradient></defs>';
  svg += '<line x1="' + pad + '" y1="' + (h - pad) + '" x2="' + (w - pad) + '" y2="' + (h - pad) + '" class="trend-grid"/>';
  svg += '<line x1="' + pad + '" y1="' + pad + '" x2="' + pad + '" y2="' + (h - pad) + '" class="trend-grid"/>';
  svg += '<path d="' + areaD + '" class="trend-area"/>';
  svg += '<path d="' + pathD + '" class="trend-line"/>';
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.hasData) svg += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" class="trend-dot"/>';
  }
  svg += '<text x="' + pad + '" y="' + (h - 4) + '" class="trend-label">' + points[0].label + '</text>';
  svg += '<text x="' + (w - pad) + '" y="' + (h - 4) + '" class="trend-label" text-anchor="end">' + points[points.length - 1].label + '</text>';
  svg += '<text x="' + pad + '" y="' + (pad - 4) + '" class="trend-label">100%</text>';
  svg += '<text x="' + pad + '" y="' + (h / 2 + 4) + '" class="trend-label">50%</text>';
  svg += '</svg>';
  tc.innerHTML = svg;
}

function hideStats() {
  $('statsModal').classList.remove('show');
}

// WebDAV同步功能
function showWebDAVSettings() {
  const modal = $('webdavModal');
  if (!modal) {
    console.error('webdavModal not found');
    return;
  }
  const config = WebDAV.config;
  $('webdavServer').value = config.server;
  $('webdavUsername').value = config.username;
  $('webdavPassword').value = config.password;
  $('webdavFolder').value = config.folder;
  $('webdavTestResult').textContent = '';
  $('webdavAutoSync').checked = WebDAV.autoSync.enabled;
  modal.classList.add('show');
}

function hideWebDAVSettings() {
  $('webdavModal').classList.remove('show');
}

function saveWebDAVSettings() {
  const config = {
    server: $('webdavServer').value.trim(),
    username: $('webdavUsername').value.trim(),
    password: $('webdavPassword').value.trim(),
    folder: $('webdavFolder').value.trim()  // 可选，留空则保存到根目录
  };
  
  WebDAV.saveConfig(config);
  UI.showToast('✅ 设置已保存');
  updateWebDAVStatus();
}

function toggleAutoSync(enabled) {
  WebDAV.autoSync.save(enabled);
  UI.showToast(enabled ? '✅ 自动同步已开启' : '自动同步已关闭');
}

// 暴露诊断函数到全局
window.diagnoseWebDAV = () => WebDAV.diagnose();

async function testWebDAVConnection() {
  const resultEl = $('webdavTestResult');
  resultEl.textContent = '测试连接中...';
  resultEl.style.color = 'var(--ink-muted)';
  
  // 先保存配置
  const config = {
    server: $('webdavServer').value.trim(),
    username: $('webdavUsername').value.trim(),
    password: $('webdavPassword').value.trim(),
    folder: $('webdavFolder').value.trim()  // 可选，留空则保存到根目录
  };
  WebDAV.saveConfig(config);
  
  try {
    const success = await WebDAV.testConnection();
    if (success) {
      resultEl.textContent = '✅ 连接成功';
      resultEl.style.color = 'var(--jade)';
    } else {
      resultEl.innerHTML = '❌ 连接失败<br><small>请检查：1.用户名(邮箱) 2.应用密码 3.网络连接</small>';
      resultEl.style.color = 'var(--cinnabar)';
    }
  } catch (e) {
    resultEl.innerHTML = '❌ 连接异常<br><small>' + (e.message || '未知错误') + '</small>';
    resultEl.style.color = 'var(--cinnabar)';
  }
}

async function webdavSyncUpload() {
  if (!WebDAV.isConfigured()) {
    UI.showToast('请先配置坚果云同步');
    showWebDAVSettings();
    return;
  }
  
  UI.showToast('正在上传...');
  const success = await WebDAV.syncUpload();
  if (success) {
    UI.showToast('✅ 上传成功');
    updateWebDAVStatus();
  } else {
    UI.showToast('❌ 上传失败');
  }
}

async function webdavSyncDownload() {
  if (!WebDAV.isConfigured()) {
    UI.showToast('请先配置坚果云同步');
    showWebDAVSettings();
    return;
  }

  UI.showToast('正在获取文件列表...');
  const files = await WebDAV.listFiles();

  if (files.length === 0) {
    UI.showToast('云端没有备份文件');
    return;
  }

  // 按文件名倒序排列（最新的在前）
  files.sort((a, b) => b.name.localeCompare(a.name));

  // 如果只有一个文件，直接下载
  if (files.length === 1) {
    await doWebDAVDownload(files[0].name);
    return;
  }

  // 多个文件时弹出选择框
  const listHtml = files.map((f, i) => {
    const date = f.lastModified ? new Date(f.lastModified).toLocaleString('zh-CN') : '';
    return `<div class="webdav-file-item" onclick="doWebDAVDownload('${f.name.replace(/'/g, "\\'")}')" style="padding:8px;border:1px solid var(--paper-dark);border-radius:4px;cursor:pointer;margin-bottom:4px;font-size:12px">
      <div style="font-weight:500">${f.name}</div>
      ${date ? `<div style="color:var(--ink-muted);font-size:10px">${date}</div>` : ''}
    </div>`;
  }).join('');

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay show';
  overlay.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
    <h3 style="margin-top:0;font-size:13px">📥 选择备份文件</h3>
    <div style="max-height:300px;overflow-y:auto">${listHtml}</div>
    <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">取消</button>
  </div>`;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
}

async function doWebDAVDownload(filename) {
  // 关闭选择弹窗
  const overlay = document.querySelector('.modal-overlay.show');
  if (overlay) overlay.remove();

  UI.showToast('正在下载: ' + filename);
  const keys = await WebDAV.syncDownload(filename);
  if (keys) {
    UI.showToast('✅ 下载成功，正在刷新...');
    setTimeout(() => location.reload(), 800);
  } else {
    UI.showToast('❌ 下载失败');
  }
}

function updateWebDAVStatus() {
  const lastSync = WebDAV.getLastSyncTime();
  const infoEl = $('webdavLastSync');
  
  if (WebDAV.isConfigured()) {
    if (lastSync) {
      const date = new Date(lastSync);
      infoEl.textContent = '已配置 | 上次同步: ' + date.toLocaleString('zh-CN');
    } else {
      infoEl.textContent = '已配置 | 尚未同步';
    }
  } else {
    infoEl.textContent = '未配置';
  }
}

// 注册同步状态回调
WebDAV.onSyncStatus((status) => {
  const infoEl = $('webdavLastSync');
  if (!infoEl) return;
  
  switch (status) {
    case 'uploading':
      infoEl.textContent = '同步中...';
      infoEl.style.color = 'var(--gold)';
      break;
    case 'success':
      const now = new Date();
      infoEl.textContent = '已配置 | 上次同步: ' + now.toLocaleString('zh-CN');
      infoEl.style.color = '';
      break;
    case 'error':
      infoEl.textContent = '同步失败，请检查网络';
      infoEl.style.color = 'var(--cinnabar)';
      break;
  }
});

// Azure TTS设置
function showAzureTTSSettings() {
  const config = AzureTTS.config;
  $('azureTTSEnabled').checked = config.enabled;
  $('azureTTSApiKey').value = config.apiKey;
  $('azureTTSRegion').value = config.region;
  $('azureTTSVoice').value = config.voiceName;
  $('azureTTSResult').textContent = '';
  $('azureTTSModal').classList.add('show');
}

function hideAzureTTSSettings() {
  $('azureTTSModal').classList.remove('show');
}

function saveAzureTTSSettings() {
  const config = {
    enabled: $('azureTTSEnabled').checked,
    apiKey: $('azureTTSApiKey').value.trim(),
    region: $('azureTTSRegion').value,
    voiceName: $('azureTTSVoice').value
  };
  
  AzureTTS.saveConfig(config);
  UI.showToast('✅ 设置已保存');
}

async function testAzureTTSConnection() {
  const resultEl = $('azureTTSResult');
  resultEl.textContent = '测试连接中...';
  resultEl.style.color = 'var(--ink-muted)';
  
  // 先保存配置
  const config = {
    enabled: $('azureTTSEnabled').checked,
    apiKey: $('azureTTSApiKey').value.trim(),
    region: $('azureTTSRegion').value,
    voiceName: $('azureTTSVoice').value
  };
  AzureTTS.saveConfig(config);
  
  const result = await AzureTTS.testConnection();
  if (result.success) {
    resultEl.textContent = '✅ ' + result.message;
    resultEl.style.color = 'var(--jade)';
  } else {
    resultEl.textContent = '❌ ' + result.message;
    resultEl.style.color = 'var(--cinnabar)';
  }
}

(async function init() {
  await App.init();
  updateWebDAVStatus();
})();
