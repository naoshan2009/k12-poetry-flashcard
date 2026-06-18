// ==================== SPEECH MODULE ====================

const Speech = {
  state: 0,
  btn: null,
  _lines: [],
  _lineIdx: 0,
  _highlightTimer: null,

  init() {
    this.btn = $('speakBtn');
    if (window.speechSynthesis) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {};
    }
  },

  REPLACEMENTS: [
    [/不亦说乎/g, '不亦悦乎'], [/诲女/g, '诲汝'], [/谓女/g, '谓汝'],
    [/便要还家/g, '便邀还家'], [/属予/g, '嘱予'], [/不辟/g, '不避'], [/辟患/g, '避患'],
    [/曾益/g, '增益'], [/槁暴/g, '槁曝'], [/矜寡/g, '鳏寡'], [/景从/g, '影从'], [/合从/g, '合纵'],
    [/([二三四五六七八九]十)有/g, '$1又'], [/乡为/g, '向为'], [/被绮绣/g, '披绮绣'],
    [/生非异/g, '性非异'], [/知明/g, '智明'], [/内自虚/g, '纳自虚'], [/亡以/g, '无以'], [/知者不/g, '智者不'],
    [/风吹草低见/g, '风吹草低现'], [/突兀见此屋/g, '突兀现此屋'],
    [/说怿女美/g, '悦怿汝美'], [/匪女之为美/g, '非汝之为美'],
    [/玉盘珍羞直/g, '玉盘珍馐值'], [/充炭直/g, '充炭值'],
    [/对镜帖花黄/g, '对镜贴花黄'], [/不知饴阿谁/g, '不知贻阿谁'],
    [/晓驾炭车辗/g, '晓驾炭车碾'], [/脚著谢公屐/g, '脚着谢公屐'],
    [/契阔谈讌/g, '契阔谈宴'], [/与子同泽/g, '与子同襗'],
    [/荡胸生曾云/g, '荡胸生层云'], [/可怜楼上月裴回/g, '可怜楼上月徘徊'],
    [/裴回/g, '徘徊'], [/火伴/g, '伙伴'],
    [/爱而不见/g, '薆而不现'], [/焜黄华叶衰/g, '焜黄花叶衰'],
    [/朝如青丝/g, '招如青丝'], [/朝露/g, '招露'], [/朝暮/g, '招暮'], [/今朝/g, '今招'],
    [/朝辞/g, '招辞'], [/朝雨/g, '招雨'], [/朝发/g, '招发'],
    [/(\S)不亦说乎/g, '$1不亦悦乎']
  ],

  preprocessText(text) {
    let t = text;
    t = t.replace(/[。！？]/g, '. ');
    t = t.replace(/[，、；：]/g, ', ');
    t = t.replace(/[""]/g, ' ').replace(/[""]/g, ' ');
    t = t.replace(/[《》'']/g, ' ').replace(/——/g, ', ').replace(/[—―]/g, ' ');
    t = t.replace(/[……\n]/g, '. ');
    this.REPLACEMENTS.forEach(([re, to]) => { t = t.replace(re, to); });
    return t;
  },

  speak(text) {
    if (!window.speechSynthesis) return;

    if (this.state === 2) {
      window.speechSynthesis.resume();
      this.state = 1;
      if (this.btn) this.btn.textContent = '⏸ 暂停';
      return;
    }

    if (this.state === 1) {
      window.speechSynthesis.pause();
      this.state = 2;
      if (this.btn) this.btn.textContent = '▶ 继续';
      return;
    }

    window.speechSynthesis.cancel();
    this._clearHighlight();

    this._lines = text.split('\n').filter(l => l.trim());
    if (this._lines.length <= 1) {
      this._speakSingle(text);
      return;
    }

    this._lineIdx = 0;
    this._speakNextLine();
  },

  _speakSingle(text) {
    const processedText = this.preprocessText(text);
    const utterance = new SpeechSynthesisUtterance(processedText);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.85;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const chineseVoice = voices.find(v => v.lang.startsWith('zh'));
    if (chineseVoice) utterance.voice = chineseVoice;

    utterance.onend = utterance.onerror = () => {
      this.state = 0;
      if (this.btn) this.btn.textContent = '🔊 朗读 (R)';
    };

    this.state = 1;
    if (this.btn) this.btn.textContent = '⏸ 暂停';
    window.speechSynthesis.speak(utterance);
  },

  _speakNextLine() {
    if (this._lineIdx >= this._lines.length) {
      this.state = 0;
      this._clearHighlight();
      if (this.btn) this.btn.textContent = '🔊 朗读 (R)';
      return;
    }

    this._highlightLine(this._lineIdx);

    const line = this._lines[this._lineIdx];
    const processedText = this.preprocessText(line);
    const utterance = new SpeechSynthesisUtterance(processedText);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.85;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const chineseVoice = voices.find(v => v.lang.startsWith('zh'));
    if (chineseVoice) utterance.voice = chineseVoice;

    utterance.onend = utterance.onerror = () => {
      this._lineIdx++;
      this._highlightTimer = setTimeout(() => this._speakNextLine(), 300);
    };

    this.state = 1;
    if (this.btn) this.btn.textContent = '⏸ 暂停';
    window.speechSynthesis.speak(utterance);
  },

  _highlightLine(idx) {
    this._clearHighlight();
    const pt = $('poemText');
    if (!pt) return;
    const lines = pt.querySelectorAll('.pl, .ciq-seg, .pr');
    if (lines[idx]) {
      lines[idx].classList.add('speak-highlight', 'speak-highlight-pulse');
      lines[idx].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  },

  _clearHighlight() {
    if (this._highlightTimer) { clearTimeout(this._highlightTimer); this._highlightTimer = null; }
    document.querySelectorAll('.speak-highlight').forEach(el => el.classList.remove('speak-highlight', 'speak-highlight-pulse'));
  },

  stop() {
    if (this.state) {
      window.speechSynthesis.cancel();
      this.state = 0;
      this._clearHighlight();
      if (this.btn) this.btn.textContent = '🔊 朗读 (R)';
    }
  }
};
