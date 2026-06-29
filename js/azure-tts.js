// ==================== AZURE TTS MODULE ====================

const AzureTTS = {
  // 配置
  config: {
    enabled: false,
    apiKey: '',
    region: 'eastasia',  // 东亚地区（中国用户）
    voiceName: 'zh-CN-XiaoxiaoNeural',  // 晓晓（自然）
    rate: '+0%',  // 语速调整
    pitch: '+0Hz'  // 音调调整
  },

  // 可用语音列表
  voices: [
    { name: 'zh-CN-XiaoxiaoNeural', label: '晓晓（女声，自然）', gender: 'Female' },
    { name: 'zh-CN-YunxiNeural', label: '云希（男声，自然）', gender: 'Male' },
    { name: 'zh-CN-YunyangNeural', label: '云扬（男声，新闻）', gender: 'Male' },
    { name: 'zh-CN-XiaoyiNeural', label: '晓艺（女声，活泼）', gender: 'Female' },
    { name: 'zh-CN-YunjianNeural', label: '云健（男声，体育）', gender: 'Male' },
    { name: 'zh-CN-XiaochenNeural', label: '晓辰（女声，温柔）', gender: 'Female' },
    { name: 'zh-CN-XiaohanNeural', label: '晓涵（女声，温暖）', gender: 'Female' },
    { name: 'zh-CN-XiaomengNeural', label: '晓梦（女声，可爱）', gender: 'Female' }
  ],

  // 初始化
  async init() {
    const saved = localStorage.getItem('k12_azure_tts');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        this.config = { ...this.config, ...parsed };
        this.config.apiKey = await Crypto.loadDecrypted('k12_azure_apikey') || this.config.apiKey;
      } catch (e) {}
    }
  },

  // 保存配置
  async saveConfig(config) {
    this.config = { ...this.config, ...config };
    if (config.apiKey !== undefined) {
      await Crypto.saveEncrypted('k12_azure_apikey', config.apiKey);
    }
    const toStore = { ...this.config };
    delete toStore.apiKey;
    localStorage.setItem('k12_azure_tts', JSON.stringify(toStore));
  },

  // 检查是否已配置
  isConfigured() {
    return this.config.enabled && this.config.apiKey;
  },

  // 获取语音参数（根据诗文类型）
  getVoiceParams(genre) {
    const params = {
      wujue: { rate: '-15%', pitch: '+10%' },
      qijue: { rate: '-15%', pitch: '+10%' },
      wulu: { rate: '-20%', pitch: '+5%' },
      qilu: { rate: '-20%', pitch: '+5%' },
      wugu: { rate: '-25%', pitch: '+0%' },
      qigu: { rate: '-25%', pitch: '+0%' },
      yuefu: { rate: '-20%', pitch: '+5%' },
      xing: { rate: '-20%', pitch: '+5%' },
      ge: { rate: '-20%', pitch: '+5%' },
      ci: { rate: '-18%', pitch: '+8%' },
      qu: { rate: '-18%', pitch: '+8%' },
      guwen: { rate: '-30%', pitch: '+0%' }
    };
    return params[genre] || { rate: '-20%', pitch: '+5%' };
  },

  // 朗读文本
  async speak(text, genre, onEnd) {
    if (!this.isConfigured()) {
      return false;
    }

    try {
      // 构建SSML
      const params = this.getVoiceParams(genre);
      const ssml = this.buildSSML(text, params);

      // 调用Azure API
      const response = await fetch(
        `https://${this.config.region}.tts.speech.microsoft.com/cognitiveservices/v1`,
        {
          method: 'POST',
          headers: {
            'Ocp-Apim-Subscription-Key': this.config.apiKey,
            'Content-Type': 'application/ssml+xml',
            'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3'
          },
          body: ssml
        }
      );

      if (!response.ok) {
        console.error('Azure TTS error:', response.status);
        return false;
      }

      // 获取音频数据
      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        URL.revokeObjectURL(audioUrl);
        if (onEnd) onEnd();
      };

      audio.onerror = (e) => {
        console.error('Audio playback error:', e);
        URL.revokeObjectURL(audioUrl);
        if (onEnd) onEnd();
      };

      audio.play();
      return true;
    } catch (e) {
      console.error('Azure TTS error:', e);
      return false;
    }
  },

  // 构建SSML
  buildSSML(text, params) {
    // 预处理文本
    let processedText = text
      .replace(/[。！？]/g, '. ')
      .replace(/[，、；：]/g, ', ')
      .replace(/[……]/g, '...')
      .replace(/\n/g, '... ')
      .replace(/[""《》''—―]/g, ' ')
      .replace(/——/g, ', ');

    // 通假字替换
    const replacements = [
      [/不亦说乎/g, '不亦悦乎'], [/诲女/g, '诲汝'], [/谓女/g, '谓汝'],
      [/便要还家/g, '便邀还家'], [/属予/g, '嘱予'], [/不辟/g, '不避'],
      [/曾益/g, '增益'], [/槁暴/g, '槁曝'], [/矜寡/g, '鳏寡'],
      [/景从/g, '影从'], [/合从/g, '合纵'], [/乡为/g, '向为'],
      [/生非异/g, '性非异'], [/知明/g, '智明'], [/内自虚/g, '纳自虚'],
      [/亡以/g, '无以'], [/知者不/g, '智者不'],
      [/风吹草低见/g, '风吹草低现'], [/突兀见此屋/g, '突兀现此屋']
    ];
    for (const [pattern, replacement] of replacements) {
      processedText = processedText.replace(pattern, replacement);
    }

    // 构建SSML
    return `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='zh-CN'>
      <voice name='${this.config.voiceName}'>
        <prosody rate='${params.rate}' pitch='${params.pitch}'>
          ${this.escapeXml(processedText)}
        </prosody>
      </voice>
    </speak>`;
  },

  // XML转义
  escapeXml(text) {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  },

  // 测试连接
  async testConnection() {
    if (!this.config.apiKey) {
      return { success: false, message: '请先配置API Key' };
    }

    try {
      const testText = '你好，这是测试。';
      const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='zh-CN'>
        <voice name='${this.config.voiceName}'>
          <prosody rate='-20%' pitch='+5%'>
            ${this.escapeXml(testText)}
          </prosody>
        </voice>
      </speak>`;

      const response = await fetch(
        `https://${this.config.region}.tts.speech.microsoft.com/cognitiveservices/v1`,
        {
          method: 'POST',
          headers: {
            'Ocp-Apim-Subscription-Key': this.config.apiKey,
            'Content-Type': 'application/ssml+xml',
            'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3'
          },
          body: ssml
        }
      );

      if (response.ok) {
        return { success: true, message: '连接成功' };
      } else {
        const error = await response.text();
        return { success: false, message: `连接失败: ${response.status}` };
      }
    } catch (e) {
      return { success: false, message: `连接失败: ${e.message}` };
    }
  }
};

// 初始化（由 app.js 调用）
// AzureTTS.init() 现在是 async，需要 await
