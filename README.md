# PAT 甲级冲刺教练 Studio v3.1（Electron + React 19 + Neural TTS 语音朗读 + 智能词典插件）

专为 **Python 3 选手** 冲刺 **PAT 甲级（Advanced Level，1001–1179 全 179 题）** 打造的现代原生桌面工作台。采用 **Electron 35 + React 19 + TypeScript + Tailwind CSS v4 + CodeMirror 6** 构建，并内置 **Microsoft Edge Neural TTS 神经网络英语语音引擎** 与 **12,004 词离线 PAT 智能划词词典插件**。

![今日 3 步闯关首页](assets/desktop_plan_preview.png)

![PAT 智能词典插件与神经网络英文题干朗读](assets/desktop_plan_preview_dict.png)

![CodeMirror 6 分栏 Python 3 评测沙箱](assets/desktop_plan_preview_sandbox.png)

---

## 核心特性

### 1. Microsoft Neural TTS 神经网络英语朗读 & 12,004 词 PAT 智能词典插件（v3.1 新增）
- **4 款真人级神经网络语音模型**：集成 `edge-tts` 深度神经网络声学引擎，支持 **Jenny（美音清晰女声）**、**Andrew（美音自然男声）**、**Sonia（英音标准女声）**、**Aria（美音轻快女声）** 及 `0.8x / 1.0x / 1.2x` 语速调节；合成音频按 SHA-1 自动持久化至本地磁盘缓存（二次播放零延迟，断网时自动无缝降级至系统离线 TTS）。
- **官方英文原题分段伴读**：在沙箱「2. 官方英文原题」页支持 **「🔊 朗读英文全文」**、**「仅读 Input/Output 规范」** 以及鼠标悬停单段 **「读此段」**，朗读中的段落实时高亮跟随。
- **全局鼠标双击 / 划词即查浮窗 + `Ctrl + D` 词典抽屉**：
  - 内置 **12,004 条离线计算机/四六级/托福 GRE 词条**（对 179 道 PAT 真题全部英文词汇离线直查覆盖率达 **95.2%**，支持不规则变形词根自动还原，罕见词自动回退在线词典）。
  - 鼠标双击或划选英文题干中的任意单词/短语，即刻弹出音标、神经网络发音、**PAT 甲级考场算法专属排雷提示**、多词性中文释义及 **179 道真题原句例句**，并支持一键收藏至 **「⭐ 我的生词本」** 或中英双向检索。

### 2. 打开即用、零认知负担的「今日 3 步闯关首页」
- **第 1 步 · 语音闪卡闯关（6 个今日高频词 + 1 个生死句式）**：切换闪卡时自动调用神经网络模型发音磨耳朵，支持键盘快捷键（`Space` 翻面、`← / →` 切词）。
- **第 2 步 · 今日 Python 3 保命模板**：CodeMirror 6 语法高亮展示考场防坑模板（`sys.stdin.read().split()` 快读、`sys.setrecursionlimit(30000)` 防爆栈、平铺一维静态链表、中后序建树、多标尺 Dijkstra 等 12 套）。
- **第 3 步 · 按从易到难排好顺序的 4 道真题**：每题均配有纯中文题意提炼、建议耗时与 Python 3 适性标签；全部官方样例通过（`AC`）后自动引导进入下一题。

### 3. CodeMirror 6 分栏 Python 3 评测 IDE 沙箱 + 置顶伴学浮窗
- **专业代码编辑体验**：基于 **CodeMirror 6 (`@codemirror/lang-python` + One Dark)**，支持 `Ctrl + Enter` 一键运行官方测试样例对比，并静态扫描裸 `input()`、`round()` 银行家舍入及未解锁递归栈等隐患。
- **桌面置顶计时 & 闪卡浮窗（Always-on-Top HUD）**：一键开启置顶倒计时与带神经网络发音按钮的迷你背词卡。

---

## 技术栈

| 层级 | 选型 |
|---|---|
| 桌面宿主与窗口管理 | **Electron 35**（无边框沉浸式 `titleBarOverlay` + 系统托盘 + 置顶伴学子窗口 + `contextBridge` 安全 IPC） |
| 前端界面与状态 | **React 19 + TypeScript 5.8 + Vite 6 + Tailwind CSS v4 + Lucide Icons** |
| 代码编辑器内核 | **CodeMirror 6** (`@codemirror/lang-python` + `@codemirror/theme-one-dark`) |
| 神经网络语音与词典引擎 | **Microsoft Edge Neural TTS (`edge-tts` 常驻守护进程 + 本地 MP3 缓存) + 12,004 词离线 PAT 词典语料库** |
| 本地评测与自适应引擎 | **Node.js `PatCoachEngine` + 本机 Python 3 隔离评测沙箱** |

---

## 快速启动

### 方式一：Windows 直接双击运行（本机已构建好）
直接双击项目根目录下的 **`PAT甲级冲刺教练.exe`**（或 `启动PAT冲刺助手.bat`），零命令行黑框秒开桌面工作台。

### 方式二：克隆仓库从源码启动
环境要求：**Node.js >= 20**、**pnpm** 以及 **Python 3.9+**（安装 `pip install edge-tts` 即可启用神经网络语音）。

```bash
git clone https://github.com/nanayadove/pat-advanced-coach.git
cd pat-advanced-coach
pip install edge-tts
pnpm install
pnpm start
```

---

## 仓库配套攻略文档
- [`我的2026冬考17天x8小时_专属冲刺作战手册.md`](我的2026冬考17天x8小时_专属冲刺作战手册.md)：针对「英语审题 20/100 + 算法与 Python3 60/100 + 每日 8 小时」量身定制的 17 天四时段作战计划。
- [`PAT甲级2026冬考_Python3冲刺全攻略与知识点总报告.md`](PAT甲级2026冬考_Python3冲刺全攻略与知识点总报告.md)：179 道甲级真题 12 大算法模块定量统计、Python 3 适性分级与 8 大生死规范英文句式全表。
