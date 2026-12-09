# PAT Advanced Coach · PAT 甲级冲刺教练（Python 3 独立桌面版）

面向 **攀拓 PAT（Programming Ability Test）甲级考试** 的 **纯本地独立桌面应用（Python 3 + PyQt5）**。零浏览器、零网页端口依赖，双击 `PAT甲级冲刺教练.exe` 秒开原生桌面工作台，并支持 **系统托盘常驻** 与 **桌面置顶限时计时 & 高频词闪卡伴学小窗**。

内置全量爬取并结构化清洗的 **179 道官方甲级真题（`1001`–`1179`）**、**100% 中文题意与解题思路**、**100% AC 题解对照（含近届真题官方样例实测通过的 Python 3 解法）**、**12 大算法与数据结构定量分析 + 12 套 Python 3 考场防坑模板**、**63 个 PAT 英语高频核心术语 + 8 大生死规范句式**，以及支持 **每日打卡实时重算的自适应冲刺课表引擎**。

---

## 真实桌面端界面预览

### 1. 专属动态冲刺课表（四时段作息 + 摸底病理诊断 + 实时课表调节器）
![动态冲刺课表主界面](assets/desktop_plan_preview.png)

### 2. 179 道甲级真题库 + 内置带行号语法高亮的本地 Python 3 评测沙箱
![179真题与Python3评测沙箱](assets/desktop_plan_preview_sandbox.png)

---

## 核心桌面特性

1. **原生 Windows 独立桌面软件体验（零浏览器依赖）**
   - **双击即用**：根目录自带原生 Win32 无黑框启动器 **`PAT甲级冲刺教练.exe`**（配备多尺寸高清桌面图标 `assets/app.ico`）与系统托盘常驻菜单。
   - **桌面置顶伴学浮窗（Always-on-Top Mini HUD）**：在 PyCharm / VS Code / Pintia 刷题时可一键钉在屏幕右上角，内置 **考场单题/整卷倒计时器**（20分题 18min / 25分题 38min / 30分题 50min / 开场审题 15min / 3h 整卷 180min）与 **PAT 未掌握高频英语词闪卡速记**。
2. **每日打卡与实时自适应动态排课引擎**
   - 根据「算法 + 英语」双维度摸底诊断成绩、目标考试日期、每日可投入小时数与当前优先短板，自动按天生成 **黄金四时段训练课表**（英语审题破冰 → 模板盲敲 → 真题限时连刷 → 卡常排雷打卡）。
   - 每次勾选单词掌握、将题目设为 `Python 已 AC` 或提交「今日刷题打卡」，自动从后续日程剔除已掌握题目、递补薄弱高频题，并动态重算考场预期得分。
3. **179 道甲级全量真题库 + 本地 Python 3 沙箱评测器**
   - 支持按 **12 大算法模块**、**分值（20/25/30 分）**、**Python 适性分级（降维打击 55 题 / 快读稳过 103 题 / `<=200ms` 高危卡常 21 题 / 近届新题）** 组合筛选。
   - 右侧内置带行号、Python 语法高亮与自动缩进的代码编辑器，按 `Ctrl+Enter` 异步调用本机 Python 3 评测全部官方样例（精准区分 `AC` / `PE 格式错误` / `WA` / `TLE` / `NZEC`），并静态扫描 Python 考场 4 大隐患（裸 `input()` 超时、漏写 `sys.setrecursionlimit`、`round()` 银行家舍入、静态链表漏筛孤立废节点）。
4. **PAT 英语急救舱 & 12 套 Python 3 考场防坑模板库**
   - 基于全库 `36,567` 词统计（场均仅 `204` 词/题），提炼 **8 大生死规范句式**（多解破平局、单调性边界、奥运并列排名 `1,1,3`、精确无解字符串）与 **5 大领域高频核心术语**。
   - 内置 12 套针对 PAT 严格时限打磨的 Python 3 模板，一键复制到系统剪贴板或载入右侧沙箱实测。

---

## 快速启动

### 环境依赖
- **Python 3.10+**
- 安装唯一桌面 UI 依赖 `PyQt5`：
  ```bash
  pip install -r requirements.txt
  ```

### 启动方式
- **Windows 一键启动**：直接双击项目根目录下的 **`PAT甲级冲刺教练.exe`**（无命令行黑框，自动绑定任务栏图标与系统托盘）。
- **跨平台命令行启动**（Windows / macOS / Linux）：
  ```bash
  python desktop_app.py
  ```

---

## 仓库目录结构

```text
PAT-Advanced-Coach/
├── PAT甲级冲刺教练.exe                                    # Windows 原生无黑框桌面启动器
├── desktop_app.py                                         # Python + PyQt5 独立桌面应用主入口
├── requirements.txt                                       # 极简依赖清单 (PyQt5>=5.15.0)
├── pat_coach_desktop/
│   ├── engine.py                                          # 179真题语料加载、四时段自适应排课引擎、本地 Python3 评测器
│   ├── highlighter.py                                     # 带行号侧栏、自动缩进与语法高亮的 Python3 代码编辑器组件
│   ├── floating_hud.py                                    # 桌面置顶伴学小窗（考场限时计时器 + PAT 高频词闪卡）
│   └── main_window.py                                     # PyQt5 主工作台（5大核心视图 + 打卡弹窗 + 系统托盘常驻）
├── assets/
│   ├── app.ico                                            # 多尺寸高清桌面图标 (16px~256px)
│   ├── desktop_plan_preview.png                           # 动态冲刺课表真实桌面界面截图
│   └── desktop_plan_preview_sandbox.png                   # 179真题库与 Python3 评测沙箱真实截图
├── data/processed/
│   ├── pat_problems_179.json                              # 1001-1179 全量 179 题中英双语 + 样例 + AC 题解结构化数据
│   ├── pat_algo_analysis.json                             # 12 大算法模块统计数据与 12 套 Python 3 考场模板
│   ├── pat_english_analysis.json                          # 全库英语词频统计、高频词库与 8 大生死句式
│   └── pat_diagnostic.json                                # 10 题双维度精准摸底测试题库与预期成果预测矩阵
├── scripts/
│   ├── crawl_pat.py                                       # Pintia 官方甲级题库带退避限流爬虫
│   ├── build_corpus_and_analysis.py                       # 多源题解融合、Python3 样例自动核验与 NLP 统计流水线
│   ├── generate_personal_plan.py                          # 17天×8小时专属冲刺作战手册生成脚本
│   └── Launcher.cs                                        # Windows Win32 无黑框 .exe 启动器 C# 源码
├── 我的2026冬考17天x8小时_专属冲刺作战手册.md               # 针对英语20/算法60基线定制的逐日四时段作战计划
└── PAT甲级2026冬考_Python3冲刺全攻略与知识点总报告.md       # 全量算法与英语统计离线总报告
```

---

## License

MIT
