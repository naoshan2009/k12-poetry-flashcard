// ==================== CRYPTO MODULE ====================
// 使用 Web Crypto API 加密敏感数据（WebDAV密码、Azure API Key）

const Crypto = {
  _key: null,

  async _getKey() {
    if (this._key) return this._key;

    const salt = new TextEncoder().encode('k12-poetry-flashcard-salt');
    const material = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode('k12-poetry-2024'),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    this._key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );

    return this._key;
  },

  async encrypt(plaintext) {
    if (!plaintext) return '';
    const key = await this._getKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plaintext);
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    const combined = new Uint8Array(iv.length + ciphertext.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(ciphertext), iv.length);
    return btoa(String.fromCharCode(...combined));
  },

  async decrypt(encrypted) {
    if (!encrypted) return '';
    try {
      const key = await this._getKey();
      const data = Uint8Array.from(atob(encrypted), c => c.charCodeAt(0));
      const iv = data.slice(0, 12);
      const ciphertext = data.slice(12);
      const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
      return new TextDecoder().decode(decrypted);
    } catch (e) {
      return '';
    }
  },

  isEncrypted(value) {
    return value && typeof value === 'string' && value.startsWith('ENC:');
  },

  async saveEncrypted(key, value) {
    const encrypted = 'ENC:' + await this.encrypt(value);
    localStorage.setItem(key, encrypted);
  },

  async loadDecrypted(key) {
    const stored = localStorage.getItem(key);
    if (!this.isEncrypted(stored)) return stored || '';
    return await this.decrypt(stored.substring(4));
  }
};
