// ==================== APP MODULE ====================

const App = {
  // 状态
  allPoems: [],
  poems: [],
  currentIndex: 0,
  stats: { again: 0, hard: 0, good: 0, easy: 0 },
  isFlipped: false,
  filters: { stage: ALL, genre: ALL, dynasty: ALL },

  // 初始化
  async init() {
    // 加载主题（尽早执行，避免闪烁）
    UI.loadTheme();

    // 加载收藏
    loadFavorites();

    // 加载诗文数据
    const loaded = await this.loadPoemsData();
    if (!loaded) return;

    // 隐藏加载页，显示应用
    $('loadingScreen').style.display = 'none';
    $('topBar').style.display = 'flex';
    $('progressWrap').style.display = 'block';

    // 更新计数
    $('poemCount').textContent = this.allPoems.length + '篇';
    $('welcomeCount').textContent = this.allPoems.length + '篇';

    // 初始化筛选
    UI.initDynastyFilters(this.allPoems);
    this.bindFilterTags();

    // 绑定收藏按钮
    $('favBtn').onclick = () => this.toggleFav();

    // 绑定注释展开
    $('cardBack').addEventListener('click', (e) => this.toggleAnnotation(e));

    // 初始化语音
    Speech.init();

    // 检查是否有保存的进度
    const saved = loadProgress();
    if (saved) {
      $('resumeBar').classList.add('show');
    } else {
      $('welcome').style.display = 'flex';
      UI.hideElement('cardArea');
      UI.hideElement('btnArea');
    }

    // 绑定键盘事件
    this.bindKeyboard();
  },

  // 加载诗文数据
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
        <p style="font-size:11px;margin-top:8px">请确保通过 http://localhost:8765 访问</p>
      `;
      return false;
    }
  },

  // 绑定筛选标签事件
  bindFilterTags() {
    document.querySelectorAll('.filter-tag').forEach(btn => {
      if (!btn.hasAttribute('data-bound')) {
        btn.setAttribute('data-bound', '1');
        btn.addEventListener('click', () => this.setFilter(btn.dataset.type, btn.dataset.v));
      }
    });
  },

  // 设置筛选
  setFilter(type, val) {
    this.filters[type] = val;
    UI.setFilterTagState(type, val);
    UI.updateFilterSummary(this.filters);
    this.applyFilters();
  },

  // 重置所有筛选
  resetAllFilters() {
    ['stage', 'genre', 'dynasty'].forEach(t => this.setFilter(t, ALL));
  },

  // 应用筛选
  applyFilters() {
    this.poems = this.allPoems.filter(p => {
      if (this.filters.stage !== ALL && p.s !== this.filters.stage) return false;
      if (this.filters.genre !== ALL && p.g !== this.filters.genre) return false;
      if (this.filters.dynasty !== ALL && p.d !== this.filters.dynasty) return false;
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

    // 根据SRS状态排序诗文
    this.poems = SRS.sortQueueBySRS(this.poems);

    this.currentIndex = 0;
    this.stats = { again: 0, hard: 0, good: 0, easy: 0 };
    this.isFlipped = false;
    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    this.showCard();
  },

  // 洗牌
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  },

  // 显示卡片
  showCard() {
    if (this.currentIndex >= this.poems.length) {
      this.showComplete();
      return;
    }

    const p = this.poems[this.currentIndex];
    $('poemTitle').textContent = p.t;
    $('poemAuthor').textContent = p.a;
    $('poemDynasty').textContent = p.d;
    $('poemGenreLabel').textContent = GENRE_LABELS[p.g] || p.g;
    $('sealText').textContent = SEAL_MAP[p.g] || '诗';

    const stageLabel = STAGE_LABELS[p.s];
    $('stageBadge').textContent = stageLabel && stageLabel !== '全部' ? stageLabel : p.s;
    $('dynastyBadge').textContent = p.d;

    $('backTitle').textContent = p.t;
    $('backAuthor').textContent = `${p.a} · ${p.d}`;
    $('poemText').innerHTML = PoemFormatter.format(p.c, p.g, p.t, {
      excl: p.excl,
      qsplit: p.qsplit,
      merge: p.merge
    });
    $('poemText').scrollTop = 0;
    $('annotationWrapper').innerHTML = UI.renderAnnotation(p);

    // 显示SRS状态
    const srsStatus = SRS.getPoemStatus(p);
    $('stageBadge').style.borderColor = srsStatus.color;

    $('cardInner').classList.remove('flipped');
    this.isFlipped = false;
    this.updateFavBtn();
    $('srsButtons').querySelectorAll('button').forEach(b => b.disabled = false);
  },

  // 翻转卡片
  flipCard() {
    if (!this.poems.length) return;
    Speech.stop();
    $('cardInner').classList.toggle('flipped');
    this.isFlipped = !this.isFlipped;
  },

  // 评分
  rateCard(level) {
    if (!this.poems.length || this.currentIndex >= this.poems.length) return;
    if (!this.isFlipped) {
      this.flipCard();
      return;
    }

    this.stats[level]++;

    // 使用SRS算法处理评分
    const quality = level === 'again' ? 0 : level === 'hard' ? 1 : level === 'good' ? 2 : 3;
    this.poems = SRS.processRating(this.poems, this.currentIndex, quality);

    if (this.currentIndex >= this.poems.length) {
      this.showComplete();
      return;
    }

    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    this.showCard();
    saveProgress(this.poems, this.currentIndex, this.stats);
  },

  // 显示完成页
  showComplete() {
    UI.showComplete(this.stats);
    clearProgress();
  },

  // 收藏切换
  toggleFav() {
    if (!this.poems.length || this.currentIndex >= this.poems.length) return;
    const p = this.poems[this.currentIndex];
    const added = toggleFavorite(p);
    saveFavorites();
    this.updateFavBtn();
    UI.showToast(added ? '⭐ 已收藏' : '已取消收藏');
  },

  // 更新收藏按钮
  updateFavBtn() {
    if (!this.poems.length || this.currentIndex >= this.poems.length) return;
    const p = this.poems[this.currentIndex];
    UI.updateFavBtn(p, isFavorite(p));
  },

  // 注释展开/收起
  toggleAnnotation(e) {
    const toggle = e.target.closest('.annotation-toggle');
    if (!toggle) return;
    const area = toggle.closest('.annotation-area');
    if (!area) return;
    const content = area.querySelector('.annotation-content');
    if (content) content.classList.toggle('show');
  },

  // 搜索
  doSearch() {
    const q = $('searchInput').value.trim().toLowerCase();
    if (!q || !this.allPoems.length) return;

    const matches = this.allPoems.filter(p =>
      p.t.includes(q) || p.a.includes(q) || p.c.includes(q)
    );

    if (!matches.length) {
      UI.showToast('未找到匹配的诗文');
      return;
    }

    this.poems = matches;
    // 根据SRS状态排序
    this.poems = SRS.sortQueueBySRS(this.poems);

    this.currentIndex = 0;
    this.stats = { again: 0, hard: 0, good: 0, easy: 0 };
    this.isFlipped = false;

    UI.hideComplete();
    UI.showElement('cardArea');
    UI.showElement('btnArea');
    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    this.showCard();
    saveProgress(this.poems, this.currentIndex, this.stats);
  },

  // 开始学习
  startLearning() {
    $('welcome').style.display = 'none';
    UI.hideComplete();
    UI.showElement('cardArea');
    UI.showElement('btnArea');
    $('filterSummary').classList.add('on');
    UI.updateFilterSummary(this.filters);
    this.applyFilters();
  },

  // 恢复进度
  resumeProgress() {
    const d = loadProgress();
    if (!d) {
      this.startLearning();
      return;
    }

    this.poems = d.poems;
    this.currentIndex = 0;
    this.stats = d.stats;
    $('resumeBar').classList.remove('show');
    $('welcome').style.display = 'none';
    UI.hideComplete();
    UI.showElement('cardArea');
    UI.showElement('btnArea');
    UI.updateProgress(this.currentIndex, this.poems.length, this.stats);
    this.showCard();
  },

  // 清除进度并重新开始
  clearAndStart() {
    clearProgress();
    $('resumeBar').classList.remove('show');
    this.startLearning();
  },

  // CSV导入
  importCSV(file) {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const lines = e.target.result.split('\n').filter(l => l.trim());
        const imported = [];

        for (const line of lines) {
          const cols = line.split(',').map(s => s.trim().replace(/^["']|["']$/g, ''));
          if (cols.length >= 2) {
            imported.push({
              t: cols[0], a: cols[1],
              g: cols[2] || 'wujue', d: cols[3] || '未知',
              s: cols[4] || 'primary',
              c: cols.slice(5).join(',').replace(/\\n/g, '\n') || cols.slice(2).join(',').replace(/\\n/g, '\n')
            });
          }
        }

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
            this.applyFilters();
            UI.showToast(`导入 ${imported.length} 篇，新增 ${added} 篇`);
          } else {
            UI.showToast('导入完成（全部已存在，无新增）');
          }
        } else {
          UI.showToast('未识别到有效数据');
        }
      } catch (err) {
        UI.showToast(`CSV解析失败：${err.message}`);
      }
    };
    reader.readAsText(file);
  },

  // 键盘事件
  bindKeyboard() {
    document.onkeydown = e => {
      if (e.ctrlKey && e.key === 'f') {
        e.preventDefault();
        UI.toggleSearch();
        return;
      }
      if (UI.searchVisible && e.key === 'Escape') {
        UI.toggleSearch();
        return;
      }
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

      if (e.key === ' ' || e.key === 'Space') {
        e.preventDefault();
        Speech.stop();
        this.flipCard();
      }
      if (e.key === 'r' || e.key === 'R') {
        if (this.poems.length && this.currentIndex < this.poems.length) {
          Speech.speak(this.poems[this.currentIndex].c);
        }
      }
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
function flipCard() { App.flipCard(); }
function rateCard(level) { App.rateCard(level); }
function speakCurrent() {
  if (App.poems.length && App.currentIndex < App.poems.length) {
    Speech.speak(App.poems[App.currentIndex].c);
  }
}
function doSearch() { App.doSearch(); }
function importCSV(file) { App.importCSV(file); }

// 初始化
(async function init() {
  await App.init();
})();
