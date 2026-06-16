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
    const btn = $('themeToggle');
    if (btn) btn.textContent = this.isDark ? '☀️' : '🌙';
  },

  // Toast提示
  toastTimer: null,

  showToast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
  },

  // 筛选面板
  filterPanelOpen: false,

  toggleFilterPanel() {
    this.filterPanelOpen = !this.filterPanelOpen;
    $('filterPanel').classList.toggle('on', this.filterPanelOpen);
    $('filterToggle').textContent = this.filterPanelOpen ? '收起 ▲' : '筛选 ▲';
  },

  // 更新筛选摘要
  updateFilterSummary(filters) {
    $('filterSummaryText').innerHTML =
      `<b>学段</b> ${STAGE_LABELS[filters.stage] || filters.stage}` +
      ` · <b>体裁</b> ${GENRE_LABELS[filters.genre] || filters.genre}` +
      ` · <b>朝代</b> ${filters.dynasty === ALL ? '全部' : filters.dynasty}`;
  },

  // 设置筛选标签状态
  setFilterTagState(type, value) {
    document.querySelectorAll(`[data-type="${type}"]`).forEach(b => {
      b.classList.toggle('on', b.dataset.v === value);
    });
  },

  // 显示/隐藏元素
  showElement(id) {
    const el = $(id);
    if (el) el.style.display = 'flex';
  },

  hideElement(id) {
    const el = $(id);
    if (el) el.style.display = 'none';
  },

  // 更新进度条
  updateProgress(currentIndex, total, stats) {
    const remaining = total - currentIndex;
    const pct = total > 0 ? Math.round(currentIndex / total * 100) : 0;
    $('remainText').textContent = remaining;
    $('totalText').textContent = total;
    $('percentText').textContent = `${pct}%`;
    $('progressFill').style.width = `${pct}%`;
    $('cntAgain').textContent = stats.again;
    $('cntHard').textContent = stats.hard;
    $('cntGood').textContent = stats.good;
    $('cntEasy').textContent = stats.easy;
  },

  // 显示完成页
  showComplete(stats) {
    this.hideElement('cardArea');
    this.hideElement('btnArea');
    $('completeScreen').classList.add('show');
    $('finalAgain').textContent = stats.again;
    $('finalHard').textContent = stats.hard;
    $('finalGood').textContent = stats.good;
    $('finalEasy').textContent = stats.easy;
  },

  // 隐藏完成页
  hideComplete() {
    $('completeScreen').classList.remove('show');
  },

  // 搜索面板
  searchVisible: false,

  toggleSearch() {
    this.searchVisible = !this.searchVisible;
    $('searchWrap').classList.toggle('show', this.searchVisible);
    if (this.searchVisible) $('searchInput').focus();
  },

  // 帮助弹窗
  showHelp() {
    $('helpModal').classList.add('show');
  },

  hideHelp() {
    $('helpModal').classList.remove('show');
  },

  // 更新收藏按钮状态
  updateFavBtn(poem, isFav) {
    const btn = $('favBtn');
    if (isFav) {
      btn.classList.add('starred');
      btn.textContent = '⭐ 已收藏';
    } else {
      btn.classList.remove('starred');
      btn.textContent = '☆ 收藏';
    }
  },

  // 初始化朝代筛选标签
  initDynastyFilters(allPoems) {
    const dyns = [...new Set(allPoems.map(p => p.d))].sort();
    const container = $('dynastyTags');
    container.innerHTML = `<button class="filter-tag on" data-type="dynasty" data-v="${ALL}">全部</button>`;
    dyns.forEach(d => {
      const btn = document.createElement('button');
      btn.className = 'filter-tag';
      btn.dataset.type = 'dynasty';
      btn.dataset.v = d;
      btn.textContent = d;
      container.appendChild(btn);
    });
  },

  // 渲染注释（支持JSON和HTML两种格式）
  renderAnnotation(poem) {
    // 优先使用JSON格式
    if (poem.annotations) {
      return this.renderJsonAnnotation(poem.annotations);
    }
    // 回退到HTML格式
    if (poem.ann) {
      return poem.ann.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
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
    } else {
      html += `<div class="ann-section">`;
      html += `<div class="ann-section-title">📝 审音标注</div>`;
      html += `<div style="color:var(--ink-muted);font-size:11px">无特殊读音标注</div>`;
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
        html += `<div class="langdu-note">${annotations.reading.notes}</div>`;
      }
      html += `</div>`;
    } else {
      html += `<div class="ann-section">`;
      html += `<div class="ann-section-title">🎤 朗读提示</div>`;
      html += `</div>`;
    }

    return html ? `<div class="annotation-area"><div class="annotation-toggle">📖 审音与朗读</div><div class="annotation-content">${html}</div></div>` : '';
  }
};
