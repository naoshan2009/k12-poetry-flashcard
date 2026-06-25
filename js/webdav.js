// ==================== WEBDAV SYNC MODULE ====================

const WebDAV = {
  // 配置
  config: {
    server: 'https://dav.jianguoyun.com/dav/',
    username: '',
    password: '',
    folder: '/记诵卡/'
  },

  // 初始化
  init() {
    const saved = localStorage.getItem('k12_webdav_config');
    if (saved) {
      try {
        this.config = { ...this.config, ...JSON.parse(saved) };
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

  // 测试连接
  async testConnection() {
    try {
      const response = await fetch(this.config.server, {
        method: 'PROPFIND',
        headers: {
          'Authorization': this.getAuthHeader(),
          'Depth': '0'
        }
      });
      return response.status === 207 || response.status === 200;
    } catch (e) {
      console.error('WebDAV connection test failed:', e);
      return false;
    }
  },

  // 创建文件夹
  async createFolder() {
    try {
      const folderUrl = this.config.server + this.config.folder;
      const response = await fetch(folderUrl, {
        method: 'MKCOL',
        headers: {
          'Authorization': this.getAuthHeader()
        }
      });
      return response.status === 201 || response.status === 405; // 405 = already exists
    } catch (e) {
      console.error('Create folder failed:', e);
      return false;
    }
  },

  // 上传文件
  async upload(filename, content) {
    try {
      const url = this.config.server + this.config.folder + filename;
      const response = await fetch(url, {
        method: 'PUT',
        headers: {
          'Authorization': this.getAuthHeader(),
          'Content-Type': 'application/json'
        },
        body: content
      });
      return response.status === 201 || response.status === 204;
    } catch (e) {
      console.error('Upload failed:', e);
      return false;
    }
  },

  // 下载文件
  async download(filename) {
    try {
      const url = this.config.server + this.config.folder + filename;
      const response = await fetch(url, {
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
      const url = this.config.server + this.config.folder;
      const response = await fetch(url, {
        method: 'PROPFIND',
        headers: {
          'Authorization': this.getAuthHeader(),
          'Depth': '1'
        }
      });
      
      if (!response.ok) return [];
      
      const text = await response.text();
      const files = [];
      const hrefRegex = /<d:href>([^<]+)<\/d:href>/g;
      const lastModifiedRegex = /<d:getlastmodified>([^<]+)<\/d:getlastmodified>/g;
      
      let hrefMatch, timeMatch;
      const hrefs = [];
      const times = [];
      
      while ((hrefMatch = hrefRegex.exec(text)) !== null) {
        hrefs.push(hrefMatch[1]);
      }
      while ((timeMatch = lastModifiedRegex.exec(text)) !== null) {
        times.push(timeMatch[1]);
      }
      
      for (let i = 0; i < hrefs.length; i++) {
        const href = hrefs[i];
        if (href.endsWith('.json')) {
          const filename = href.split('/').pop();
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

  // 同步上传（导出数据到WebDAV）
  async syncUpload() {
    try {
      // 确保文件夹存在
      await this.createFolder();
      
      // 导出当前数据
      const data = exportAllData();
      const date = new Date().toISOString().slice(0, 10);
      const filename = 'k12_poems_backup_' + date + '.json';
      
      // 上传
      const success = await this.upload(filename, data);
      if (success) {
        // 保存同步时间
        localStorage.setItem('k12_webdav_last_sync', new Date().toISOString());
      }
      return success;
    } catch (e) {
      console.error('Sync upload failed:', e);
      return false;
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
      
      // 确保文件夹存在
      await this.createFolder();
      
      // 导出当前数据
      const data = exportAllData();
      const date = new Date().toISOString().slice(0, 10);
      const filename = 'k12_poems_backup_' + date + '.json';
      
      // 上传
      const success = await this.upload(filename, data);
      if (success) {
        localStorage.setItem('k12_webdav_last_sync', new Date().toISOString());
        this._notifySyncStatus('success');
      } else {
        this._notifySyncStatus('error');
      }
      return success;
    } catch (e) {
      console.error('Sync upload failed:', e);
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
      const url = this.config.server + this.config.folder + filename;
      
      // 使用sendBeacon确保页面关闭时也能发送
      const blob = new Blob([data], { type: 'application/json' });
      const auth = this.getAuthHeader();
      
      // sendBeacon不支持自定义header，使用fetch + keepalive
      fetch(url, {
        method: 'PUT',
        headers: {
          'Authorization': auth,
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
