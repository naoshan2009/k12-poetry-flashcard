# 全学段古诗文记诵卡

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

基于 SRS 间隔重复算法的古诗文学习 PWA。依据《义务教育语文课程标准（2022版）》和《普通高中语文课程标准（2017版2020修订）》，收录 1~12 年级新课标要求背诵的古诗文。

## 项目简介

这是一款专为中小学生设计的古诗文背诵工具，采用科学的间隔重复（SRS）算法帮助用户高效记忆。支持离线使用，可安装到手机/平板桌面，随时随地学习。

### 核心特性

- 📚 **228 篇诗文**：涵盖小学、初中、高中全部必背篇目
- 🧠 **SRS 间隔重复**：基于 SM-2 算法，智能安排复习计划
- 🎤 **语音朗读**：支持 TTS 朗读 + 背诵识别评分
- 🌙 **深色模式**：护眼设计，支持定时自动切换
- 📱 **离线可用**：Service Worker 缓存，无需网络即可使用

## 快速开始

### 方式一：直接访问

如果已有部署版本，直接在浏览器中打开即可。

### 方式二：本地运行

```bash
# 克隆项目
git clone https://github.com/naoshan2009/k12-poetry-flashcard.git
cd k12-poetry-flashcard

# 启动本地服务器
node _srv2.js
```

访问 http://localhost:9877

### 方式三：安装为 PWA

1. 在手机/电脑浏览器中打开应用
2. 点击浏览器菜单中的「添加到主屏幕」或「安装」
3. 即可像原生 App 一样使用

## 功能详解

### 核心学习

| 功能 | 说明 |
|------|------|
| 翻转卡片 | 正面：题目/作者/朝代/体裁；背面：全文 |
| SRS 评分 | 生疏(1) / 困难(2) / 熟悉(3) / 掌握(4) |
| 背诵模式 | 逐行首字提示，语音识别自动判分 |
| 收藏功能 | 标记重点篇目，单独复习 |
| 错题本 | 记录评分「生疏」的篇目 |

### 筛选与搜索

- **学段筛选**：小学 / 初中 / 高中
- **体裁筛选**：五绝/七绝/五律/七律/五古/七古/乐府/行/歌/词/曲/文
- **朝代筛选**：支持时间轴滑块选择朝代范围
- **全文搜索**：题目/作者/正文/注释，高亮匹配
- **随机打乱**：打乱学习顺序

### 语音功能

- **TTS 朗读**：标点映射 + 通假字替换 + 逐行高亮
- **暂停/继续**：三态切换（空闲→朗读→暂停）
- **语音背诵**：Web Speech API，逐字对比评分
- **Azure TTS**：可选配置微软语音，效果更自然

### 数据管理

- **进度保存**：自动保存学习进度，关闭再开可继续
- **学习统计**：时长/次数/掌握率/连续天数/热力图/趋势图
- **数据备份**：JSON 导出/导入（含全部数据）
- **坚果云同步**：通过 WebDAV 同步到坚果云
- **Anki 导出**：含审音标注，可直接导入 Anki
- **CSV 导入**：支持导入自定义诗文

### PWA 与主题

- **离线可用**：Service Worker 缓存全部静态资源
- **安装到桌面**：manifest.json 支持 PWA 安装
- **浅色/深色**：宣纸古风配色，CSS 变量系统
- **定时深色**：可设定时段自动切换（默认 18:00-7:00）

### 交互方式

- **键盘快捷键**：Space/1-4/R/Ctrl+F/方向键/Escape
- **触摸手势**：左右滑切换、上下滑翻转
- **无障碍**：ARIA 属性、焦点陷阱、屏幕阅读器

## 快捷键

| 按键 | 功能 |
|------|------|
| Space | 翻转卡片 |
| ← / → | 上一首 / 下一首 |
| 1 | 生疏 — 马上再复习 |
| 2 | 困难 — 稍后复习 |
| 3 | 熟悉 — 排到队尾 |
| 4 | 掌握 — 本轮移除 |
| R | 朗读当前诗文 |
| Ctrl+F | 搜索 |
| Escape | 关闭弹窗/搜索 |

## 数据格式

### poems.json 字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `t` | string | 诗题 |
| `a` | string | 作者 |
| `d` | string | 朝代 |
| `s` | string | 学段：`primary` / `junior` / `senior` |
| `g` | string | 体裁代码（见下表） |
| `c` | string | 全文（`\n` 分行） |
| `ann` | string | 审音与朗读标注（HTML 格式） |
| `qsplit` | boolean | 问号分割标记 |
| `excl` | boolean | 感叹号分割标记 |
| `merge` | boolean | 短句合并标记 |

### 体裁代码

| 代码 | 名称 | 代码 | 名称 |
|------|------|------|------|
| wujue | 五绝 | qijue | 七绝 |
| wulu | 五律 | qilu | 七律 |
| wugu | 五古 | qigu | 七古 |
| yuefu | 乐府 | xing | 行 |
| ge | 歌 | ci | 词 |
| qu | 曲 | guwen | 古文 |

### CSV 导入格式

```csv
诗题,作者,体裁代码,朝代,学段,全文
示例:静夜思,李白,wujue,唐,primary,床前明月光\n疑是地上霜\n举头望明月\n低头思故乡
```

## SRS 学习逻辑

基于 SM-2 算法实现间隔重复：

| 评分 | 质量分 | ease 变化 | 间隔变化 | 队列位置 |
|------|--------|-----------|----------|----------|
| 生疏 | 0 | -0.2 | 重置为 0 | 第 2 位 |
| 困难 | 1 | -0.15 | ×1.2 | 1/3 处 |
| 熟悉 | 2 | 不变 | ×EF | 队尾 |
| 掌握 | 3 | +0.15 | ×EF×1.3 | 移除本轮 |

每轮完成后显示统计，可重新开始或切换筛选。

## 技术架构

### 项目结构

```
记诵卡-重构版/
├── index.html              # 主页面
├── manifest.json           # PWA 清单
├── service-worker.js       # Service Worker（离线缓存）
├── poems.json              # 诗文数据（228篇）
├── package.json            # 项目配置
├── css/
│   ├── fonts.css           # Noto Serif SC 字体子集（WOFF2 内联）
│   └── styles.css          # 样式（浅色/深色双主题）
├── fonts/
│   └── NotoSerifSC-Regular.woff2  # 字体文件
├── js/
│   ├── constants.js        # 常量与工具函数
│   ├── crypto.js           # 敏感数据加密（AES-GCM）
│   ├── storage.js          # 本地存储模块
│   ├── srs.js              # SM-2 间隔重复算法
│   ├── poems.js            # 诗文排版格式化
│   ├── ui.js               # UI 模块
│   ├── speech.js           # 语音模块（TTS + 背诵识别）
│   ├── webdav.js           # 坚果云 WebDAV 同步
│   ├── azure-tts.js        # Azure TTS 集成
│   └── app.js              # 主应用逻辑
├── docs/
│   ├── 开发总结.md          # 开发经验记录
│   └── annotation.md       # 审音与朗读标注
└── data/
    └── K12古诗词_学习卡导入.csv  # 完整数据集
```

### 技术栈

- **前端**：原生 HTML/CSS/JS（无框架依赖）
- **算法**：SM-2 间隔重复算法
- **语音**：Web Speech API + Azure Cognitive Services
- **存储**：localStorage + WebDAV（坚果云）
- **PWA**：Service Worker + manifest.json

### 核心技术点

- **排版引擎**：自动区分诗词（居中）/ 词曲（上下阙分隔）/ 乐府（左对齐）/ 古文（首行缩进 + 两端对齐）
- **字体优化**：Noto Serif SC 子集（3132 字），WOFF2 格式内联 CSS，完全离线可用
- **离线策略**：Service Worker stale-while-revalidate，全量缓存静态资源
- **存储方案**：localStorage + 防抖写入 + 配额溢出处理

## 开发指南

### 环境要求

- Node.js 14+（仅用于本地服务器）
- 现代浏览器（Chrome/Firefox/Safari/Edge）

### 本地开发

```bash
# 安装依赖（可选，仅用于测试）
npm install

# 启动开发服务器
node _srv2.js

# 运行测试
npm test
```

### 版本管理

更新 Service Worker 缓存版本号（基于文件修改时间自动计算）：

```bash
npm run version
```

### 部署

本项目为纯静态文件，可直接部署到任意静态托管服务：

- **Cloudflare Pages**：连接 GitHub 仓库，自动部署（推荐）
- **GitHub Pages**：推送到 `gh-pages` 分支
- **Vercel/Netlify**：直接连接仓库部署
- **自建服务器**：将文件放到 Web 服务器根目录

## 常见问题

### Q: 数据会丢失吗？

A: 学习进度保存在浏览器 localStorage 中。建议定期使用「导出备份」功能保存数据。

### Q: 支持哪些浏览器？

A: 支持 Chrome 60+、Firefox 55+、Safari 11+、Edge 79+。iOS Safari 完整支持。

### Q: 如何同步多设备数据？

A: 可使用坚果云 WebDAV 同步功能，或手动导出/导入 JSON 备份文件。

### Q: 如何导入自定义诗文？

A: 支持两种方式：
1. 在首页点击「导入自定义 CSV」
2. 在统计弹窗中导入 CSV 文件

CSV 格式：`诗题,作者,体裁代码,朝代,学段,全文`

### Q: 语音朗读不工作？

A: 语音功能需要：
1. 浏览器支持 Web Speech API
2. 允许浏览器访问麦克风（背诵功能）
3. 可选配置 Azure TTS 获得更好效果

## 相关资源

- [新课标古诗文篇目](http://www.moe.gov.cn/)
- [SM-2 算法](https://supermemo.com/en/archives1990-2015/english/ol/sm2)
- [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API)
- [Azure Speech Services](https://azure.microsoft.com/zh-cn/services/cognitive-services/speech-services/)

## 许可证

MIT License - 详见 [LICENSE](LICENSE) 文件

## 致谢

- 诗文数据来源：教育部《义务教育语文课程标准（2022版）》《普通高中语文课程标准（2017版2020修订）》
- 字体：[Noto Serif SC](https://github.com/notofonts/noto-cjk)（Google Noto 字体系列）
- 算法：SuperMemo SM-2 间隔重复算法
