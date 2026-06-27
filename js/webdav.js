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
  init() {
    const saved = localStorage.getItem('k12_webdav_config');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // 合并配置，但 folder 字段如果为空字符串则保留空
        this.config.server = parsed.server || this.config.server;
        this.config.username = parsed.username || this.config.username;
        this.config.password = parsed.password || this.config.password;
        if ('folder' in parsed) {
          this.config.folder = parsed.folder;
        }
      } catch (e) {}
    }
  },

  // 保存配置
  saveConfig(config) {
    this.config = { ...this.config, ...config };
    localStorage.setItem('k12_webdav_config', JSON.stringify(this.config));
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

  // 获取根目录下的上传URL（坚果云会自动处理路径）
  _rootUploadUrl(filename) {
    // 坚果云的 WebDAV 根目录就是用户根，直接用服务器地址+文件名
    const target = this.config.server + filename;
    if (this.useProxy) {
      return '/webdav-proxy/' + target;
    }
    return target;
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
        const keys = importAllData(content);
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
      const data = exportAllData();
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
      const data = exportAllData();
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
  }
};

// 初始化
WebDAV.init();
WebDAV.autoSync.load();
WebDAV.autoSync.start();

// 页面关闭时可靠同步
window.addEventListener('beforeunload', () => {
  WebDAV.syncOnClose();
});
