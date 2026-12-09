import json
from pathlib import Path

ROOT = Path(r"D:\桌面文件\作品集\PAT-Advanced-Coach")
PLUGIN_DATA = ROOT / "dsh-pat-coach" / "data"

problems = json.loads((PLUGIN_DATA / "pat_problems_179.json").read_text(encoding="utf-8"))
algo = json.loads((PLUGIN_DATA / "pat_algo_analysis.json").read_text(encoding="utf-8"))
eng = json.loads((PLUGIN_DATA / "pat_english_analysis.json").read_text(encoding="utf-8"))
pmap = {p["id"]: p for p in problems}

# Build exact 17-day x 8h/day personalized battle plan for user's diagnostic:
# English: 20/100 | Algo & Python3: 60/100 | Daily hours: 8.0h (136h total) | Target: 90~95+ (2026-12-26)
days_plan = [
    ("Day 01", "2026-12-09 (周三)", "阶段一：英语破冰 + 两大算法缺口补齐",
     "【生死句式1-3 + 数字字符串12词】精背 `in case of a tie` / `non-decreasing (<=)` / `exact None`，限时16分钟拆读 1001/1005/1035/1077 英文 Input/Output",
     "模板 01：PAT Python3 快读 (`sys.stdin.read().split()`)、栈深度 `30000` 与精确四舍五入底座",
     ["1001", "1005", "1006", "1008", "1035"],
     "跑通 DSH 左侧栏「PAT 甲级冲刺」沙箱，做到 20 分送分题从读英文到 AC 控制在 18 分钟以内"),
    ("Day 02", "2026-12-10 (周四)", "阶段一：英语破冰 + 两大算法缺口补齐",
     "【摸底错题 en_q1 靶向清零】彻底区分 `contiguous / consecutive`（连续子段）与 `subsequence`（可不连续子序列）+ 链表指针 `address / null(-1) / block` 12词",
     "【摸底短板①】模板 04：静态链表平铺一维数组 (`val/nxt [100005]`) + 从 `head` 遍历过滤孤立废节点",
     ["1032", "1052", "1074", "1097"],
     "彻底攻克静态链表！牢记 `while cur != -1` 收集有效节点后，用 `len(order)` 替代输入的总节点数 `N`"),
    ("Day 03", "2026-12-11 (周五)", "阶段一：英语破冰 + 两大算法缺口补齐",
     "【摸底错题 en_q4 树术语上篇】精背 `postorder / inorder / preorder / level-order / zigzag / invert / leaf / internal node` 14词 + 盲读 4 道树真题",
     "【摸底短板②】模板 07：二叉树后序+中序 / 前序+中序 `idx_map` O(1) 定位递归建树与 BFS 层序输出",
     ["1020", "1086", "1102", "1127"],
     "脱稿 8 分钟内盲敲出 `build(inL, inR, postL, postR)` 下标区间公式，零 Off-by-one 错误"),
    ("Day 04", "2026-12-12 (周六)", "阶段一：英语破冰 + 两大算法缺口补齐",
     "【摸底错题 en_q4 树术语下篇】精背 `lowest common ancestor (LCA) / depth / generation / pedigree / supply chain / root-to-leaf weight` 13词",
     "【摸底短板②进阶】多叉树静态邻接表 `children[u]` 层序/DFS 深度聚合 + 二叉树 LCA 哈希祖先定位",
     ["1004", "1053", "1079", "1094", "1151"],
     "完成近届静态链表+树真题检验：再补刷 `1165 Block Reversing` 与 `1178 File Path`"),
    ("Day 05", "2026-12-13 (周日)", "阶段一：英语破冰 + 两大算法缺口补齐",
     "【第一周英语验收测试】随机抽 4 道未看过的真题（1138/1144/1149/1152），严格限时 16 分钟只读不写，列出输入规模、破平局条件与特判词",
     "阶段一综合巩固：近届字符串/素数/静态链表混合拉练",
     ["1133", "1140", "1152", "1161", "1165"],
     "🔥 阶段一里程碑：PAT 英语审题力从 20 分拉升至 65+ 分，摸底暴露的静态链表与二叉树建树两大缺口全部清零！"),
    ("Day 06", "2026-12-14 (周一)", "阶段二：高频必考 50 分中坚题全贯通",
     "【集合与映射高频词】精背 `distinct / unique / pair / incompatible / missing / broken keyboard / case-insensitive` 12词",
     "模板 03：哈希表 `dict / set / Counter` 秒杀映射查找（PAT 第一大题仓，占全库 14.5%）",
     ["1041", "1050", "1084", "1120", "1149"],
     "体会 Python 字典/集合对 C++ 手写哈希的降维优势，平均每题编码时间压缩至 15 分钟内"),
    ("Day 07", "2026-12-15 (周二)", "阶段二：高频必考 50 分中坚题全贯通",
     "【摸底错题 en_q2 & en_q3 靶向清零】精读 `1012 / 1025 / 1062` 原题，练熟多级排序箭头标记法与奥运并列排名 `1, 1, 3, 4, 5` 英文表述",
     "模板 02：Python `key=lambda x: (-x.total, -x.virtue, x.id)` 元组多关键字排序与并列排名双变量法",
     ["1012", "1025", "1055", "1062", "1141"],
     "彻底杜绝漏看 `tie-breaker` 与排名编号写错导致痛失 10~15 分"),
    ("Day 08", "2026-12-16 (周三)", "阶段二：高频必考 50 分中坚题全贯通",
     "【特殊树高频术语】精背 `binary search tree (BST) / mirror image / complete binary tree (CBT) / min-heap / max-heap / percolate` 13词",
     "模板 08（上）：完全二叉树 `2*i / 2*i+1` 数组下标性质、BST 前序判别与中序填数、堆路径 DFS (`1155`)",
     ["1043", "1064", "1115", "1147", "1155"],
     "掌握 PAT 极高频的 CBT + Heap 组合考法，新增近届 `1171 Replacement Selection` 堆模拟"),
    ("Day 09", "2026-12-17 (周四)", "阶段二：高频必考 50 分中坚题全贯通",
     "【平衡树与红黑树题面精读】精读 `1066 Root of AVL Tree` 与 `1135 Is It A Red-Black Tree` 原题 5 条英文公理定义",
     "模板 08（下）：AVL 树 LL / RR / LR / RL 25行旋转模板 + 红黑树黑高与红父子递归校验",
     ["1066", "1123", "1135", "1171"],
     "拿下他人最怕、实则纯默写即满分的 30 分树结构压轴题！"),
    ("Day 10", "2026-12-18 (周五)", "阶段二：高频必考 50 分中坚题全贯通",
     "【贪心二分与边界英文】精背 `upper bound / at least / no more than / optimal / radix / capacity` + 复盘词库未掌握词",
     "模板 05：贪心排序 + 双指针滑动窗口 + Python `bisect_left / bisect_right` 二分查找",
     ["1010", "1044", "1070", "1085", "1173"],
     "串联摸底做对的 `1010 Radix` 二分上界经验，秒杀近届前缀和+二分题 `1173 How Many Ways to Buy a Piece of Land`"),
    ("Day 11", "2026-12-19 (周六)", "阶段三：图论与数学大数冲 95+ 攻坚",
     "【摸底错题 en_q4 图论术语全表】精背 `undirected / connected component / clique / maximal clique / Hamiltonian cycle / Eulerian / topological order / vertex coloring` 16词",
     "模板 10：并查集路径压缩 DSU + 近 8 年最爱的『给定序列判图性质（Clique/哈密顿/拓扑/染色）』稳拿 25 分套路",
     ["1013", "1107", "1122", "1142", "1146", "1154"],
     "🚨 【硬性死线】今晚 23:59 前确认 PAT 冬考官网报名缴费成功 + OMS 客户端 v2.1.3 双机位自检通过！"),
    ("Day 12", "2026-12-20 (周日)", "阶段三：图论与数学大数冲 95+ 攻坚",
     "【长题干图论快速建模】限时 5 分钟拆解 `1018 Public Bike Management` 与 `1087 All Roads Lead to Rome` 的双标尺权重词",
     "模板 09：堆优化 `heapq` Dijkstra 多标尺最短路 + `pre[v]` 前驱数组 + DFS 枚举所有最短路求非最优子结构标尺",
     ["1003", "1018", "1030", "1087", "1163"],
     "把你摸底 `py_q9` 已具备的图论优势转化为考场 30 分压轴题满分代码能力！"),
    ("Day 13", "2026-12-21 (周一)", "阶段三：图论与数学大数冲 95+ 攻坚",
     "【数学与逻辑推理英文】精背 `rational number / numerator / denominator / palindromic / factor / werewolf / equation` 12词",
     "模板 06 + 11 + 12：Python `fractions.Fraction` 有理数、任意精度大数、树状数组 BIT (`1057`) 与 DFS 剪枝回溯 (`1103/1148/1179`)",
     ["1007", "1057", "1088", "1103", "1148"],
     "建立 Python 独门大杀器库：别人写 90 行通分/大数加法，你 12 行零 Bug AC！"),
    ("Day 14", "2026-12-22 (周二)", "阶段四：全真 3h 限时套卷冲刺",
     "无词典全英文考场审题实战（开考前 15 分钟通读 4 题，圈出每题破平局与无解输出词）",
     "全真限时模考 #1（2022 真题套卷 `1164–1167`，严格 13:30–16:30 闭卷 180 分钟）+ 晚间逐题清零复盘",
     ["1164", "1165", "1166", "1167"],
     "目标模考分 >= 85 分；在 DSH 工作台打卡记录模考分与单题耗时"),
    ("Day 15", "2026-12-23 (周三)", "阶段四：全真 3h 限时套卷冲刺",
     "无词典全英文考场审题实战（训练遇陌生业务背景词直接跳过看数学符号定义）",
     "全真限时模考 #2（真题套卷 `1168–1171`，含树/堆模拟 `1171`，严格 13:30–16:30 闭卷 180 分钟）",
     ["1168", "1169", "1170", "1171"],
     "目标模考分 >= 88 分；检验卡常题是否第一时间用上一维平铺数组与 `sys.stdin.read()`"),
    ("Day 16", "2026-12-24 (周四)", "阶段四：全真 3h 限时套卷冲刺",
     "无词典全英文考场审题实战（重点演练压轴第 4 题前 20 分钟拿稳 20~25 分部分分策略）",
     "全真压轴模考 #3 & #4 精选（最新真题卷 `1176–1179` 全套 + `1175 Professional Ability Test` DAG+Dijkstra）",
     ["1175", "1176", "1177", "1178", "1179"],
     "目标模考分 >= 92 分（微软/浙大 Top30 黄金线）！全部 63 个核心高频词达成 100% 绿标掌握"),
    ("Day 17", "2026-12-25 (周五)", "阶段四：考前封板与稳态保温",
     "20 分钟通览 8 大生死句式速查表 + 特判词大小写清单 (`Impossible / None / NO / Error`)",
     "45 分钟空白编辑器脱稿盲敲 4 大核心底座（快读+静态链表+中后序建树+Dijkstra）+ 二刷历史错题",
     ["1020", "1074", "1151"],
     "22:30 前入睡！次日（12月26日 周六 13:30–16:30）从容出征 2026 PAT 冬季考试！"),
]

lines = []
lines.append("# 2026 PAT 甲级冬季考试 · 17天×8小时专属冲刺作战手册（Python 3 定制版）\n")
lines.append("> **考生摸底基线档案**  ")
lines.append("> - **PAT 英语规范审题力**：`20 / 100`（头号提分杠杆！非英语能力差，而是尚未熟悉 PAT 专用的破平局、连续子段与树图术语）  ")
lines.append("> - **算法与 Python 3 考场实战力**：`60 / 100`（底座扎实！快读/递归栈/舍入防坑、Dijkstra 多标尺最短路、二分大数均已过关，仅缺「静态链表废节点过滤」与「二叉树中后序递归建树」两块拼图）  ")
lines.append("> - **可投入工时**：`8 小时 / 天 × 17 天 = 136 小时`（`2026-12-09` 至 `2026-12-25`，考试日 `2026-12-26 13:30–16:30`）  ")
lines.append("> - **目标战果**：保底 **88 分**（超华为/阿里 85 分优录线），稳冲 **92~96+ 分**（微软/浙大复试 Top 30 黄金影响力段位），冲刺 **100 满分**！\n")

lines.append("## 一、 你的摸底试卷精准病理诊断（为什么你能 17 天冲上 90+？）\n")
lines.append("### 1. 你已经具备的三大核心优势（不必重复花冤枉时间）\n")
lines.append("- **Python 3 考场生存意识已就位（`py_q6` ✅）**：你已经清楚 `sys.stdin.read().split()` 快读、`sys.setrecursionlimit(30000)` 防爆栈以及规避 `round()` 银行家舍入。\n")
lines.append("- **高阶图论与二分思维已过关（`py_q9` ✅、`py_q10` ✅）**：很多考生最头疼的「Dijkstra 多标尺 vs 非最优子结构必须 Dijkstra+DFS 回溯」以及「`1010 Radix` 大进制二分上界」，你在摸底中全部一次答对！\n")
lines.append("- **格式化输出敏感度在线（`en_q5` ✅）**：静态链表 `%05d` 前导零补齐与 `-1` 特判你已掌握。\n")

lines.append("### 2. 你的头号提分金矿：PAT 英语从 20 分 → 85+ 分只需 5 天！\n")
lines.append("全库 179 道甲级真题统计表明：**PAT 平均每题仅 204 个英文单词**，且高度重复。你在摸底中错掉的 4 道英语题，恰好对应 PAT 最核心的 **4 类固定靶子**：\n")
lines.append("1. **`en_q1` 序列术语混淆**：记住铁律——看到 **`contiguous` / `consecutive` / `substring`** = **必须连续**（双指针 / Kadane `O(N)`）；单写 **`subsequence`** = **可以跳着选**（DP）。\n")
lines.append("2. **`en_q2` 多解破平局与无解精确字符串**：永远在读题时用笔把 `If there is a tie / If the solution is not unique` 后面的第一、第二优先级标上 `① ②`，并把引号里的无解词（如 `\"None\"`、`\"Impossible\"`、`\"Not Unique\"`）原样抄在草稿纸右上角。\n")
lines.append("3. **`en_q3` 单调性与奥运并列排名**：`non-decreasing` = **非递减 `a[i] <= a[i+1]`（允许相等！）**；`strictly increasing` 才是 `<`。PAT 默认排名永远是 **`1, 1, 3, 4, 5`**（并列占名次，绝不是 `1, 1, 2`）。\n")
lines.append("4. **`en_q4` 树与图专有名词**：`complete binary tree`（完全二叉树）、`min-heap`（小顶堆）、`clique / maximal clique`（团 / 极大团）、`articulation point`（割点：删掉后连通分量变多）。总共只有 **63 个核心高频词**，已在你的 DSH 插件「PAT 英语急救舱」全部配好真题映射卡！\n")

lines.append("### 3. 算法仅需补齐的两块拼图（Day 2 ~ Day 4 集中歼灭）\n")
lines.append("1. **短板①（`py_q7` ❌）：静态链表孤立废节点过滤**：PAT 给的 `N` 个节点里经常混有根本不在 `head` 链表上的废节点！必须先 `cur = head; while cur != -1` 顺藤摸瓜收集真实链表 `order`，后续翻转/去重全部基于 `len(order)` 而非 `N`，并用一维平铺数组 `val = [0]*100005; nxt = [-1]*100005` 稳过 150ms 时限。\n")
lines.append("2. **短板②（`py_q8` ❌）：二叉树中序+后序/前序递归建树**：后序最后一个元素 `post[postR]` 必为根，在 `in_pos` 哈希表中 `O(1)` 查出根在中序的位置 `k`，左子树节点数 `left_len = k - inL`，左子树后序区间就是 `[postL, postL + left_len - 1]`，右子树后序区间就是 `[postL + left_len, postR - 1]`。Day 3 手敲 4 道题即可形成肌肉记忆！\n")

lines.append("---\n## 二、 每日 8 小时黄金四时段作息法（136 小时高效分配）\n")
lines.append("| 时段 | 建议时间 | 时长 | 核心训练动作 | 严守纪律 |\n")
lines.append("|---|---|---|---|---|\n")
lines.append("| **时段 1 · 英语审题急救舱** | 09:00 – 11:00 | **2.0 小时** | 前 45 分钟在 DSH 插件背诵当日模块核心词+句式；后 75 分钟**只读不写**拆解 4 道英文原题，手写《三要素卡》（数据规模 / 破平局顺序 / 无解输出格式）再核对中文题意 | **严禁开翻译软件**！逼迫眼睛习惯直接抓 `Input/Output Specification` |\n")
lines.append("| **时段 2 · 核心模板理解与盲敲** | 13:30 – 16:00 | **2.4 小时** | 精研当日算法模块的 Python 3 防坑模板，理解原理后**关掉参考代码，在空白编辑器 15 分钟内脱稿盲敲一遍** | 模板不盲敲等于没学；考场上没时间推导边界 |\n")
lines.append("| **时段 3 · Python 3 真题限时连刷** | 16:15 – 18:45 | **2.5 小时** | 按考场标准独立刷完当日 4~5 道真题（在 DSH 插件沙箱 `Ctrl+Enter` 跑通全部官方样例 + 排查静态风险告警） | **单题卡壳满 35 分钟立即停止死磕**！看中文思路与 AC 题解理解后，关掉题解自己重写 |\n")
lines.append("| **时段 4 · 卡常排雷复盘与打卡** | 20:00 – 21:06 | **1.1 小时** | 复查当日代码常数（快读/递归栈/平铺数组）、勾选今日已掌握英语词、点击插件右上角「今日打卡 / 实时调计划」动态更新明日课表 | 每天闭环打卡，系统会自动剔除已 AC 题并递补薄弱题 |\n")

lines.append("---\n## 三、 17 天（12月9日 — 12月25日）逐日作战总表（共覆盖 75 道高价值核心真题）\n")
for day_no, date_s, phase, en_t, tpl_t, pids, goal in days_plan:
    p_desc = " / ".join(f"`{pid}` {pmap[pid]['title']} ({pmap[pid]['score']}分)" for pid in pids if pid in pmap)
    lines.append(f"### {day_no} · {date_s} ｜ {phase}\n")
    lines.append(f"- **上午 2.0h（英语破冰）**：{en_t}")
    lines.append(f"- **下午上 2.4h（模板盲敲）**：{tpl_t}")
    lines.append(f"- **下午下 2.5h（真题实战）**：{p_desc}")
    lines.append(f"- **晚间 1.1h（验收目标）**：{goal}\n")

lines.append("---\n## 四、 12月26日（周六 13:30–16:30）考场 180 分钟拿 92+ 分铁律\n")
lines.append("1. **13:30–13:45（黄金前 15 分钟）**：不敲一行代码（除了先把 8 行 Python 快读与 `setrecursionlimit(30000)` 底座贴好），快速通读 4 道题的 `Input/Output` 与 `Sample`，标出哪题是模拟/哈希、哪题是树、哪题是图。\n")
lines.append("2. **13:45–14:10（第 1 题 20 分）**：稳扎稳打一次 AC，注意 `N=0 / N=1` 边界与末尾标点。\n")
lines.append("3. **14:10–15:25（第 2、3 题 25+25 分）**：两道中坚题（通常为树/堆/排序/哈希/静态链表/图性质判定），每题控制在 35~40 分钟，**15:25 前拿到 70 分基本盘**！\n")
lines.append("4. **15:25–16:15（第 4 题 30 分压轴）**：能写正解直接冲 100 分；若遇复杂回溯或卡常图论，**先用 20 分钟写出 `O(N^2)` 暴力/BFS/特判骗取 18~24 分测试点分**（总分瞬间来到 **88~94 分**！），再用剩余时间优化满分。\n")
lines.append("5. **16:15–16:30（封卷排雷 15 分钟）**：逐题核查：① 是否残留调试 `print`；② 无解字符串大小写与句号；③ 静态链表是否 `%05d` 且 `-1` 未补零；④ 是否用了 `sys.stdin.read()` 快读。\n")

out_file = ROOT / "我的2026冬考17天x8小时_专属冲刺作战手册.md"
out_file.write_text("\n".join(lines), encoding="utf-8")
print("Generated personalized plan:", out_file, "size:", out_file.stat().st_size)
