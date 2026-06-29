// ==================== WEBDAV SYNC MODULE ====================

const WebDAV = {
  // 配置
  config: {
    server: 'https://dav.jianguoyun.com/dav/',
    username: '',
    password: '',
    folder: '/记诵卡/'
  },

  // 判断是否使用代理（本地开发时走代理绕过CORS）
  get useProxy() {
    return location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  },

  // 获取实际请求URL
  _url(path) {
    // 如果 folder 为空，直接上传到服务器根目录
    const basePath = this.config.folder ? this.config.folder : '';
    const target = this.config.server + basePath + path;
    if (this.useProxy) {
      return '/webdav-proxy/' + target;
    }
    return target;
  },

  // 获取根目录URL（用于测试连接）
  _rootUrl() {
    const target = this.config.server;
    if (this.useProxy) {
      return '/webdav-proxy/' + target;
    }
    return target;
  },

  // 诊断：列出根目录内容，找出正确的文件路径
  async diagnose() {
    try {
      const url = this._rootUrl();
      console.log('[WebDAV Diagnose] PROPFIND root:', url);
      const response = await fetch(url, {
        method: 'PROPFIND',
        headers: {
          'Authorization': this.getAuthHeader(),
          'Depth': '1'
        }
      });
      const text = await response.text();
      console.log('[WebDAV Diagnose] Root contents:\n', text);
      
      // 提取所有 href
      const hrefs = [];
      const re = /<(?:d:)?href>([^<]+)<\/(?:d:)?href>/g;
      let m;
      while ((m = re.exec(text)) !== null) {
        hrefs.push(decodeURIComponent(m[1]));
      }
      console.log('[WebDAV Diagnose] Found paths:', hrefs);
      return hrefs;
    } catch (e) {
      console.error('[WebDAV Diagnose] Error:', e);
      return [];
    }
  },

  // 初始化
  async init() {
    const saved = localStorage.getItem('k12_webdav_config');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        this.config.server = parsed.server || this.config.server;
        this.config.username = parsed.username || this.config.username;
        this.config.password = await Crypto.loadDecrypted('k12_webdav_pwd') || parsed.password || this.config.password;
        if ('folder' in parsed) {
          this.config.folder = parsed.folder;
        }
      } catch (e) {}
    }
  },

  // 保存配置
  async saveConfig(config) {
    this.config = { ...this.config, ...config };
    if (config.password !== undefined) {
      await Crypto.saveEncrypted('k12_webdav_pwd', config.password);
    }
    const toStore = { ...this.config };
    delete toStore.password;
    localStorage.setItem('k12_webdav_config', JSON.stringify(toStore));
  },

  // 检查是否已配置
  isConfigured() {
    return this.config.username && this.config.password;
  },

  // 生成认证头
  getAuthHeader() {
    const auth = btoa(this.config.username + ':' + this.config.password);
    return 'Basic ' + auth;
  },

  // 测试连接（测试根目录，不测试子文件夹）
  async testConnection() {
    try {
      // 测试根目录连接，走代理绕过CORS
      const url = this._rootUrl();
      console.log('[WebDAV] Testing connection to:', url);
      const response = await fetch(url, {
        method: 'PROPFIND',
        headers: {
          'Authorization': this.getAuthHeader(),
          'Depth': '0'
        }
      });
      console.log('[WebDAV] Response status:', response.status);
      if (!response.ok && response.status !== 207) {
        const text = await response.text().catch(() => '');
        console.error('[WebDAV] Error response:', text.substring(0, 200));
      }
      return response.status === 207 || response.status === 200;
    } catch (e) {
      console.error('[WebDAV] Connection test failed:', e.message || e);
      return false;
    }
  },

  // 检查文件夹是否存在
  async folderExists() {
    try {
      const url = this._url('');
      const response = await fetch(url, {
        method: 'PROPFIND',
        headers: {
          'Authorization': this.getAuthHeader(),
          'Depth': '0'
        }
      });
      return response.status === 207 || response.status === 200;
    } catch (e) {
      return false;
    }
  },

  // 创建文件夹
  async createFolder() {
    try {
      const url = this._url('');
      console.log('[WebDAV] Creating folder:', url);
      const response = await fetch(url, {
        method: 'MKCOL',
        headers: {
          'Authorization': this.getAuthHeader()
        }
      });
      console.log('[WebDAV] MKCOL response:', response.status);
      // 201=创建成功, 405=已存在, 207=多状态(某些服务器)
      return response.status === 201 || response.status === 405 || response.status === 207;
    } catch (e) {
      console.error('[WebDAV] Create folder failed:', e.message || e);
      return false;
    }
  },

  // 获取上传URL（子文件夹不存在时回退到根目录）
  _uploadUrl(filename) {
    return this._url(filename);
  },

  // 上传文件
  async upload(filename, content) {
    try {
      const url = this._url(filename);
      console.log('[WebDAV] Uploading to:', url);
      console.log('[WebDAV] Content size:', content.length, 'bytes');
      const response = await fetch(url, {
        method: 'PUT',
        headers: {
          'Authorization': this.getAuthHeader(),
          'Content-Type': 'application/json; charset=utf-8'
        },
        body: content
      });
      console.log('[WebDAV] PUT response:', response.status);
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        console.error('[WebDAV] Upload error:', text.substring(0, 300));
      }
      return response.status === 201 || response.status === 204 || response.status === 200;
    } catch (e) {
      console.error('[WebDAV] Upload failed:', e.message || e);
      return false;
    }
  },

  // 下载文件
  async download(filename) {
    try {
      const response = await fetch(this._url(filename), {
        method: 'GET',
        headers: {
          'Authorization': this.getAuthHeader()
        }
      });
      if (response.ok) {
        return await response.text();
      }
      return null;
    } catch (e) {
      console.error('Download failed:', e);
      return null;
    }
  },

  // 获取文件列表
  async listFiles() {
    try {
      const folderUrl = this._url('');
      const response = await fetch(folderUrl, {
        method: 'PROPFIND',
        headers: {
          'Authorization': this.getAuthHeader(),
          'Depth': '1'
        }
      });

      if (!response.ok) return [];

      const text = await response.text();
      const files = [];
      // 兼容 d: 和无命名空间前缀的响应
      const hrefRegex = /<(?:d:)?href>([^<]+)<\/(?:d:)?href>/g;
      const lastModifiedRegex = /<(?:d:)?getlastmodified>([^<]+)<\/(?:d:)?getlastmodified>/g;

      const hrefs = [];
      const times = [];
      let m;

      while ((m = hrefRegex.exec(text)) !== null) {
        hrefs.push(m[1]);
      }
      while ((m = lastModifiedRegex.exec(text)) !== null) {
        times.push(m[1]);
      }

      for (let i = 0; i < hrefs.length; i++) {
        const href = hrefs[i];
        if (href.endsWith('.json')) {
          const filename = decodeURIComponent(href.split('/').pop());
          files.push({
            name: filename,
            path: href,
            lastModified: times[i] || ''
          });
        }
      }

      return files;
    } catch (e) {
      console.error('List files failed:', e);
      return [];
    }
  },

  // 同步下载（从WebDAV导入数据）
  async syncDownload(filename) {
    try {
      const content = await this.download(filename);
      if (content) {
        const keys = Store.importAllData(content);
        return keys;
      }
      return null;
    } catch (e) {
      console.error('Sync download failed:', e);
      return null;
    }
  },

  // 获取最后同步时间
  getLastSyncTime() {
    return localStorage.getItem('k12_webdav_last_sync') || null;
  },

  // 自动同步设置
  autoSync: {
    enabled: false,
    interval: null,
    intervalMs: 5 * 60 * 1000, // 5分钟

    load() {
      const saved = localStorage.getItem('k12_webdav_autosync');
      if (saved === 'true') {
        this.enabled = true;
      }
    },

    save(enabled) {
      this.enabled = enabled;
      localStorage.setItem('k12_webdav_autosync', enabled);
      if (enabled) {
        this.start();
      } else {
        this.stop();
      }
    },

    start() {
      this.stop();
      if (this.enabled && WebDAV.isConfigured()) {
        this.interval = setInterval(() => {
          if (document.visibilityState === 'visible') {
            WebDAV.syncUpload();
          }
        }, this.intervalMs);
      }
    },

    stop() {
      if (this.interval) {
        clearInterval(this.interval);
        this.interval = null;
      }
    }
  },

  // 延迟同步（防抖）
  _syncTimer: null,
  _isSyncing: false,
  _syncCallbacks: [],

  debouncedSync() {
    if (!this.autoSync.enabled || !this.isConfigured()) return;
    if (this._syncTimer) clearTimeout(this._syncTimer);
    this._syncTimer = setTimeout(() => {
      this.syncUpload();
    }, 2000);
  },

  // 注册同步状态回调
  onSyncStatus(callback) {
    this._syncCallbacks.push(callback);
  },

  // 通知同步状态变化
  _notifySyncStatus(status) {
    this._syncCallbacks.forEach(cb => cb(status));
  },

  // 同步上传（带状态通知）
  async syncUpload() {
    if (this._isSyncing) return false;
    
    try {
      this._isSyncing = true;
      this._notifySyncStatus('uploading');
      
      console.log('[WebDAV] Starting sync upload...');
      
      // 导出当前数据
      const data = Store.exportAllData();
      const date = new Date().toISOString().slice(0, 10);
      const filename = 'k12_poems_backup_' + date + '.json';
      console.log('[WebDAV] Filename:', filename);

      // 确保文件夹存在
      await this.createFolder();

      // 上传
      const success = await this.upload(filename, data);
      console.log('[WebDAV] Upload result:', success);
      
      if (success) {
        localStorage.setItem('k12_webdav_last_sync', new Date().toISOString());
        this._notifySyncStatus('success');
      } else {
        this._notifySyncStatus('error');
      }
      return success;
    } catch (e) {
      console.error('[WebDAV] Sync upload failed:', e.message || e);
      this._notifySyncStatus('error');
      return false;
    } finally {
      this._isSyncing = false;
    }
  },

  // 页面关闭时可靠上传（使用sendBeacon）
  syncOnClose() {
    if (!this.autoSync.enabled || !this.isConfigured()) return;

    try {
      const data = Store.exportAllData();
      const date = new Date().toISOString().slice(0, 10);
      const filename = 'k12_poems_backup_' + date + '.json';

      // 使用fetch + keepalive确保页面关闭时也能发送
      fetch(this._url(filename), {
        method: 'PUT',
        headers: {
          'Authorization': this.getAuthHeader(),
          'Content-Type': 'application/json'
        },
        body: data,
        keepalive: true
      }).catch(() => {});

      localStorage.setItem('k12_webdav_last_sync', new Date().toISOString());
    } catch (e) {
      console.error('Sync on close failed:', e);
    }
  },

  // UI functions
  showSettings() {
    const modal = $('webdavModal');
    if (!modal) return;
    const config = this.config;
    $('webdavServer').value = config.server;
    $('webdavUsername').value = config.username;
    $('webdavPassword').value = config.password;
    $('webdavFolder').value = config.folder;
    $('webdavTestResult').textContent = '';
    $('webdavAutoSync').checked = this.autoSync.enabled;
    modal.classList.add('show');
  },

  hideSettings() {
    $('webdavModal').classList.remove('show');
  },

  async saveSettings() {
    const config = {
      server: $('webdavServer').value.trim(),
      username: $('webdavUsername').value.trim(),
      password: $('webdavPassword').value.trim(),
      folder: $('webdavFolder').value.trim() || '/记诵卡/'
    };
    await this.saveConfig(config);
    UI.showToast('✅ 设置已保存');
    this.updateStatus();
  },

  toggleAutoSync(enabled) {
    this.autoSync.save(enabled);
    UI.showToast(enabled ? '✅ 自动同步已开启' : '自动同步已关闭');
  },

  async testConnectionUI() {
    const resultEl = $('webdavTestResult');
    resultEl.textContent = '测试连接中...';
    resultEl.style.color = 'var(--ink-muted)';
    const config = {
      server: $('webdavServer').value.trim(),
      username: $('webdavUsername').value.trim(),
      password: $('webdavPassword').value.trim(),
      folder: $('webdavFolder').value.trim() || '/记诵卡/'
    };
    await this.saveConfig(config);
    try {
      const success = await this.testConnection();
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
  },

  async syncUploadUI() {
    if (!this.isConfigured()) {
      UI.showToast('请先配置坚果云同步');
      this.showSettings();
      return;
    }
    UI.showToast('正在上传...');
    const success = await this.syncUpload();
    if (success) {
      UI.showToast('✅ 上传成功');
      this.updateStatus();
    } else {
      UI.showToast('❌ 上传失败');
    }
  },

  async syncDownloadUI() {
    if (!this.isConfigured()) {
      UI.showToast('请先配置坚果云同步');
      this.showSettings();
      return;
    }
    UI.showToast('正在获取文件列表...');
    const files = await this.listFiles();
    if (files.length === 0) {
      UI.showToast('云端没有备份文件');
      return;
    }
    files.sort((a, b) => b.name.localeCompare(a.name));
    if (files.length === 1) {
      await this._doDownload(files[0].name);
      return;
    }
    const listHtml = files.map((f) => {
      const date = f.lastModified ? new Date(f.lastModified).toLocaleString('zh-CN') : '';
      return `<div class="webdav-file-item" onclick="WebDAV._doDownload('${f.name.replace(/'/g, "\\'")}')" style="padding:8px;border:1px solid var(--paper-dark);border-radius:4px;cursor:pointer;margin-bottom:4px;font-size:12px">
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
  },

  async _doDownload(filename) {
    const overlay = document.querySelector('.modal-overlay.show');
    if (overlay) overlay.remove();
    UI.showToast('正在下载: ' + filename);
    const keys = await this.syncDownload(filename);
    if (keys) {
      UI.showToast('✅ 下载成功，正在刷新...');
      setTimeout(() => location.reload(), 800);
    } else {
      UI.showToast('❌ 下载失败');
    }
  },

  updateStatus() {
    const lastSync = this.getLastSyncTime();
    const infoEl = $('webdavLastSync');
    if (this.isConfigured()) {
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
};

// 初始化（由 app.js 调用）
// WebDAV.init() 现在是 async，需要 await

// 页面关闭时可靠同步
window.addEventListener('beforeunload', () => {
  WebDAV.syncOnClose();
});
