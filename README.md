# PAT Advanced Coach (`dsh-pat-coach`)

> **PAT 甲级（Programming Ability Test · Advanced Level）全量 179 道真题语料分析、Python 3 考场实战沙箱与每日动态冲刺计划 — DeepSeek Harness 桌面端内置插件**

[![PAT Problems](https://img.shields.io/badge/PAT_Advanced-179%2F179_Problems-2563eb)](#)
[![Language](https://img.shields.io/badge/Target_Language-Python_3-16a34a)](#)
[![Host](https://img.shields.io/badge/DeepSeek_Harness-Desktop_Plugin-7c3aed)](#)
[![License](https://img.shields.io/badge/License-MIT-0f172a)](#)

本项目面向备战 **PAT（攀拓）计算机程序设计能力考试甲级**（尤其是习惯使用 **Python 3** 作答的考生），提供从 **全量题库爬取 → 算法与英语双维度定量分析 → 精准摸底诊断 → 每日动态自适应计划 → 本地 Python 3 样例评测沙箱** 的完整闭环。

核心形态为 **DeepSeek Harness 桌面端原生内置插件 (`dsh-pat-coach`)**，无需启动外部网页或浏览器，直接在桌面客户端左侧栏点击 **「PAT 甲级冲刺」** 即可全屏刷题、背词、打卡，也可在任意 AI 对话中直接用自然语言让 Agent 读取进度、运行评测与实时调整每日课表。

---

## 核心特性

1. **100% 官方全量真题与多源题解语料（`1001` – `1179`，共 179 题）**
   - 完整覆盖 Pintia 官方 PAT (Advanced Level) Practice 全部 **179 道英文原题**（含时限、内存限制、历史提交/通过率、官方输入输出样例及图例修复）。
   - 100% 配备**中文题意提炼**、**核心算法思路**、**Python 3 考场适性分级**（🐍 降维打击 55 题 / ⚡ 快读稳过 103 题 / ⚠️ `<=200ms` 高危卡常 21 题）及 **AC 题解对照**（含经官方样例实测通过的 Python 3 标程与精简 C++ 双解对照）。
2. **12 大算法与数据结构全景统计 + 12 套 Python 3 考场防坑模板**
   - 针对 Python 选手在 PAT 中的真实痛点（`input()` 超时、默认递归栈 `1000` 触发 `NZEC` 非零返回、`round()` 银行家舍入、静态链表孤立废节点与 `150ms` 时限），提炼 12 套考场即用模板。
3. **PAT 英语 36,567 词全量 NLP 统计：63 个高频核心词 + 8 大生死规范句式**
   - 统计揭示 PAT 甲级平均每题仅 **204 词**。按「输出格式与破平局、树与二叉树、图论与连通网络、序列链表与排序排名、数学进制与有理数」五大领域构建交互式闪卡词库，点击掌握实时更新审题预测分。
4. **双维度摸底测试与每日四时段动态冲刺引擎**
   - 10 道真题级排雷测试（5 题 PAT 英语审题 + 5 题算法与 Python 3 实战），精准定位薄弱项。
   - 支持自定义目标考试日、每日投入时长（按四时段自动切分：英语破冰 / 模板盲敲 / 真题连刷 / 卡常复盘）与当前卡点；每日打卡后自动剔除已 AC 题目并递补高频未刷题。
5. **本地 Python 3 样例评测沙箱 + 4 个 AI Agent 联动工具**
   - 内置代码编辑器支持 `Ctrl+Enter` 一键跑完官方全部样例（精确区分 `AC` / `PE 格式错误` / `WA` / `TLE` / `NZEC` 并扫描 Python 卡常隐患）。
   - 向 DeepSeek Harness Agent 注册 `pat_coach_status`、`pat_coach_checkin`、`pat_coach_get_problem`、`pat_coach_run_python` 四个工具，支持对话式督学与实时改计划。

---

## 目录结构

```text
PAT-Advanced-Coach/
├── dsh-pat-coach/                                  # DeepSeek Harness 桌面端内置插件包（主形态）
│   ├── package.json                                # DSH 插件清单与导出契约
│   ├── cordis.patch.yml                            # Cordis 插件激活补丁
│   ├── icon.svg                                    # 36x36 原生双主题矢量图标
│   ├── index.js                                    # Host 插件后端：本地路由 + 4 个 Agent Tools + 系统提示词注入
│   ├── client.js                                   # Client 插件前端：React 原生侧边栏工作台（自适应明暗主题）
│   ├── lib/core.js                                 # 自适应计划引擎、语料加载与本地 Python 3 评测沙箱核心
│   ├── locale/                                     # 中英双语插件元数据 (zh.json / en.json)
│   └── data/                                       # 内置 179 题全量结构化语料库
├── scripts/                                        # 数据爬取、语料清洗与报告生成脚本
│   ├── crawl_pat.py                                # Pintia 官方 API 全量爬虫（带 429 退避限流）
│   ├── build_corpus_and_analysis.py                # 多源题解融合、算法分类、英语词频统计与样例自动化验证
│   ├── chinese_notes_1148_1179.py                  # 近届最新真题 (1147-1179) 中文题意与算法精析
│   ├── python_templates_and_benchmarks.py          # 12 套 Python3 PAT 考场防坑模板与实测标程
│   ├── export_handbook.py                          # 全量知识点总报告导出脚本
│   └── generate_personal_plan.py                   # 17天×8小时专属冲刺作战手册生成脚本
├── data/processed/                                 # 构建产出的 JSON 数据集备份
├── server.mjs & public/                            # 可选独立本地 Web 备用入口（无 DSH 环境时可用 node server.mjs 启动）
├── PAT甲级2026冬考_Python3冲刺全攻略与知识点总报告.md
└── 我的2026冬考17天x8小时_专属冲刺作战手册.md
```

---

## 安装与使用指南

### 方式一：安装为 DeepSeek Harness 桌面端内置插件（推荐）

1. 克隆本仓库到本地：
   ```bash
   git clone https://github.com/nanayadove/pat-advanced-coach.git
   ```
2. 在 DeepSeek Harness 对话中发送：
   > 请使用 `plugin_manager` 安装本地插件目录 `<你的克隆路径>/dsh-pat-coach`
   
   或在「设置 → 插件」中启用 **PAT 甲级冲刺工作台 (`dsh-pat-coach`)**。
3. 点击客户端左侧导航栏新增的 **「PAT 甲级冲刺」** 图标即可进入全屏工作台；所有刷题记录、草稿代码、已掌握词汇与打卡日志会自动持久化保存在 `~/.dsh/pat-advanced-coach/user_progress.json`。

### 方式二：独立本地运行（无需外部依赖，仅需 Node.js >= 20 与 Python 3）

如果你在其他电脑上临时没有安装 DeepSeek Harness，也可直接运行内置零依赖服务：

```bash
node server.mjs
# 访问 http://127.0.0.1:5488
```

### 重新运行爬虫与语料分析流水线

```bash
python scripts/crawl_pat.py
python scripts/build_corpus_and_analysis.py
python scripts/export_handbook.py
```

---

## 致谢与题解参考来源

- 官方题库来源：[Pintia (PTA) — PAT (Advanced Level) Practice](https://pintia.cn/problem-sets/994805342720868352/exam/problems/type/7)
- 开源参考对照题解库致谢：`jinzcdev/pintia-solutions`、`liuchuo/PAT`、`nwulqx/PAT-1`、`jerrykcode/PAT-Practise`、`DoraYihong/PAT-A-Python3`。

## License

MIT
