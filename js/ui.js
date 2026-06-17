// ==================== UI MODULE ====================

const UI = {
  // 深色模式
  isDark: false,

  loadTheme() {
    const saved = localStorage.getItem('k12_theme');
    if (saved === 'dark') {
      this.isDark = true;
    } else if (saved === 'light') {
      this.isDark = false;
    } else {
      this.isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    this.applyTheme();
  },

  toggleTheme() {
    this.isDark = !this.isDark;
    this.applyTheme();
    localStorage.setItem('k12_theme', this.isDark ? 'dark' : 'light');
  },

  applyTheme() {
    document.documentElement.classList.toggle('dark', this.isDark);
    setTxt('themeToggle', this.isDark ? '☀️' : '🌙');
  },

  toastTimer: null,

  showToast(msg) {
    const t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
  },

  filterPanelOpen: false,
  _filterAutoTimer: null,

  toggleFilterPanel() {
    this.filterPanelOpen = !this.filterPanelOpen;
    const panel = $('filterPanel');
    const toggle = $('filterToggle');
    if (panel) panel.classList.toggle('on', this.filterPanelOpen);
    if (toggle) {
      toggle.classList.toggle('on', this.filterPanelOpen);
      toggle.textContent = this.filterPanelOpen ? '收起' : '筛选';
    }
    clearTimeout(this._filterAutoTimer);
    if (this.filterPanelOpen) {
      this._filterAutoTimer = setTimeout(() => this.toggleFilterPanel(), 10000);
    }
  },

  updateFilterSummary(filters) {
    const parts = [
      `<b>学段</b> ${STAGE_LABELS[filters.stage] || filters.stage}`,
      `<b>体裁</b> ${GENRE_LABELS[filters.genre] || filters.genre}`,
      `<b>朝代</b> ${filters.dynasty === ALL ? '全部' : filters.dynasty}`
    ];
    if (App.favMode) parts.push('<b>收藏</b> 仅收藏');
    if (App.mistakeMode) parts.push('<b>错题</b> ' + App.mistakes.size + '篇');
    setHTML('filterSummaryText', parts.join(' · '));
  },

  setFilterTagState(type, value) {
    document.querySelectorAll(`[data-type="${type}"]`).forEach(b => {
      const isActive = b.dataset.v === value;
      b.classList.toggle('on', isActive);
      b.setAttribute('aria-checked', String(isActive));
    });
  },

  showElement(id) { show(id); },
  hideElement(id) { hide(id); },

  updateProgress(currentIndex, total, stats) {
    const remaining = total - currentIndex;
    const pct = total > 0 ? Math.round(currentIndex / total * 100) : 0;

    setTxt('remainText', remaining);
    setTxt('totalText', total);
    setTxt('percentText', `${pct}%`);
    setTxt('cntAgain', stats.again);
    setTxt('cntHard', stats.hard);
    setTxt('cntGood', stats.good);
    setTxt('cntEasy', stats.easy);

    const fill = $('progressFill');
    if (fill) fill.style.width = `${pct}%`;
  },

  showComplete(stats, elapsed) {
    this.hideElement('cardArea');
    this.hideElement('btnArea');

    const cs = $('completeScreen');
    if (cs) cs.classList.add('show');

    setTxt('finalAgain', stats.again);
    setTxt('finalHard', stats.hard);
    setTxt('finalGood', stats.good);
    setTxt('finalEasy', stats.easy);

    const mins = Math.floor(elapsed / 60);
    const secs = elapsed % 60;
    setTxt('studyTime', mins > 0 ? `${mins}分${secs}秒` : `${secs}秒`);
  },

  // 隐藏完成页
  hideComplete() {
    $('completeScreen').classList.remove('show');
  },

  searchVisible: false,

  toggleSearch() {
    this.searchVisible = !this.searchVisible;
    const sw = $('searchWrap');
    if (sw) sw.classList.toggle('show', this.searchVisible);

    const si = $('searchInput');
    if (this.searchVisible) {
      if (si) si.focus();
    } else {
      if (si) si.value = '';
      App.searchQuery = '';
    }
  },

  _searchDebounceTimer: null,

  updateSearchClear() {
    const btn = $('searchClear');
    const si = $('searchInput');
    if (btn) btn.classList.toggle('visible', !!si.value);
    clearTimeout(this._searchDebounceTimer);
    this._searchDebounceTimer = setTimeout(() => App.doSearch(), 300);
  },

  _prevFocus: null,

  showHelp() {
    this._prevFocus = document.activeElement;
    const modal = $('helpModal');
    if (modal) {
      modal.classList.add('show');
      const closeBtn = modal.querySelector('.modal-close');
      if (closeBtn) closeBtn.focus();
    }
    this._trapFocus('helpModal');
  },

  hideHelp() {
    const modal = $('helpModal');
    if (modal) modal.classList.remove('show');
    this._removeFocusTrap('helpModal');
    if (this._prevFocus) {
      this._prevFocus.focus();
      this._prevFocus = null;
    }
  },

  _trapFocus(modalId) {
    const overlay = $(modalId);
    if (!overlay) return;

    overlay._focusHandler = (e) => {
      if (e.key !== 'Tab') return;
      const focusable = overlay.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    overlay.addEventListener('keydown', overlay._focusHandler);
  },

  _removeFocusTrap(modalId) {
    const overlay = $(modalId);
    if (overlay && overlay._focusHandler) {
      overlay.removeEventListener('keydown', overlay._focusHandler);
      overlay._focusHandler = null;
    }
  },

  updateFavBtn(poem, isFav) {
    const btn = $('favBtn');
    if (!btn) return;
    if (isFav) {
      btn.classList.add('starred');
      btn.textContent = '⭐ 已收藏';
    } else {
      btn.classList.remove('starred');
      btn.textContent = '☆ 收藏';
    }
  },

  initDynastyFilters(allPoems) {
    const container = $('dynastyTags');
    if (!container) return;

    const dyns = [...new Set(allPoems.map(p => p.d))].sort();
    container.innerHTML = `<button class="filter-tag on" data-type="dynasty" data-v="${ALL}" role="radio" aria-checked="true">全部</button>`;

    dyns.forEach(d => {
      const btn = document.createElement('button');
      btn.className = 'filter-tag';
      btn.dataset.type = 'dynasty';
      btn.dataset.v = d;
      btn.textContent = d;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', 'false');
      container.appendChild(btn);
    });
  },

  // 渲染注释（支持JSON和HTML两种格式）
  renderAnnotation(poem) {
    // 优先使用有实际内容的HTML格式
    if (poem.ann) {
      return poem.ann.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    }
    // 回退到JSON格式（仅当有实际数据时）
    if (poem.annotations && (
      (poem.annotations.pronunciation && poem.annotations.pronunciation.length > 0) ||
      poem.annotations.reading
    )) {
      return this.renderJsonAnnotation(poem.annotations);
    }
    return '';
  },

  // 渲染JSON格式注释
  renderJsonAnnotation(annotations) {
    let html = '';

    // 审音标注
    if (annotations.pronunciation && annotations.pronunciation.length > 0) {
      html += `<div class="ann-section">`;
      html += `<div class="ann-section-title">📝 审音标注</div>`;
      annotations.pronunciation.forEach(item => {
        html += `<div class="ann-item">`;
        html += `<div class="ann-char">${item.char}</div>`;
        html += `<div class="ann-pinyin">${item.pinyin}</div>`;
        html += `<div class="ann-note">${item.note}</div>`;
        html += `</div>`;
      });
      html += `</div>`;
    }

    // 朗读提示
    if (annotations.reading) {
      html += `<div class="ann-section">`;
      html += `<div class="ann-section-title">🎤 朗读提示</div>`;
      html += `<div class="langdu-header">`;
      if (annotations.reading.mood) {
        html += `<span class="mood">${annotations.reading.mood}</span> `;
      }
      if (annotations.reading.speed) {
        html += `<span class="speed">${annotations.reading.speed}</span>`;
      }
      html += `</div>`;
      if (annotations.reading.text) {
        html += `<div class="langdu-text">${annotations.reading.text}</div>`;
      }
      if (annotations.reading.notes) {
        html += `<div class="ann-explain">${annotations.reading.notes}</div>`;
      }
      html += `</div>`;
    }

    return html ? `<div class="annotation-area"><div class="annotation-toggle">📖 审音与朗读</div><div class="annotation-content">${html}</div></div>` : '';
  }
};
