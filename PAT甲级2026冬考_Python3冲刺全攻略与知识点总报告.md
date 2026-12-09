# PAT 甲级 2026 冬季考试 · Python 3 冲刺全攻略与 179 真题语料总报告

- **考试时间**：2026 年 12 月 26 日（周六）13:30–16:30（共 180 分钟，4 道全英文编程题：20 + 25 + 25 + 30 = 100 分）
- **报名截止**：2026 年 12 月 19 日 23:59（官网 https://www.patest.cn ，线上考需提前完成 OMS 客户端 v2.1.3 双机位自测）
- **有影响力的成绩门槛**：**85+ 分**（阿里/华为等名企优录、百度免笔试线）｜**90~95+ 分 / Top 30**（微软亚洲研究院、浙大计算机复试高含金量黄金线）｜**100 满分 / Top 10-15**（腾讯/Google 直通面试王牌线）
- **本地全栈辅助 App 地址**：http://127.0.0.1:5488 （日常双击 `启动PAT冲刺助手.bat` 即可打开）

## 一、179 道甲级真题（1001–1179）算法与数据结构定量分析

> 每场 PAT 甲级固定 3 小时 4 道英文编程题（20 + 25 + 25 + 30 = 100 分）。近 8 套真题（1148~1179）呈现极强规律：Q1(20分) 必为素数/数位/字符串/简单贪心模拟（Python 15分钟稳拿）；Q2(25分) 为哈希集合/多级排序/静态链表/滑动窗口；Q3(25分) 高度集中于『图性质校验（TSP/着色/极大团/防诈并查集）』或『二叉树视图/目录树』；Q4(30分) 为『二叉树建树+LCA/英文陈述判断/笛卡尔树/堆与置换选择/DAG多标尺最短路/DFS配平』。

| 算法与数据结构模块 | 主考点题数 (占比) | 分值分布 (20/25/30) | 平均通过率 | Python3 适性 (降维/快读/卡常) | 核心必刷题号 |
|---|---:|---|---:|---|---|
| **哈希表与集合映射** | 26 (14.5%) | 9 / 15 / 2 | 36.3% | 🐍7 / ⚡16 / ⚠️3 | 1141, 1145, 1149, 1153, 1157, 1169 |
| **数学、素数、进制与大数分数** | 22 (12.3%) | 18 / 3 / 1 | 34.0% | 🐍17 / ⚡4 / ⚠️1 | 1156, 1168, 1176, 1049, 1009, 1024 |
| **模拟与字符串处理** | 19 (10.6%) | 14 / 5 / 0 | 34.1% | 🐍11 / ⚡6 / ⚠️2 | 1140, 1148, 1164, 1006, 1060, 1082 |
| **贪心、二分与双指针** | 18 (10.1%) | 2 / 15 / 1 | 31.8% | 🐍1 / ⚡11 / ⚠️6 | 1173, 1152, 1172, 1038, 1010, 1029 |
| **二叉树与多叉树遍历建树** | 18 (10.1%) | 0 / 12 / 6 | 43.6% | 🐍0 / ⚡17 / ⚠️1 | 1151, 1159, 1162, 1174, 1178, 1004 |
| **图论：连通性、并查集与性质判定** | 17 (9.5%) | 0 / 13 / 4 | 35.9% | 🐍9 / ⚡8 / ⚠️0 | 1142, 1150, 1154, 1158, 1166, 1170 |
| **排序与多关键字统计** | 15 (8.4%) | 2 / 11 / 2 | 32.0% | 🐍6 / ⚡5 / ⚠️4 | 1026, 1080, 1002, 1012, 1017, 1025 |
| **BST、AVL、完全二叉树与堆** | 15 (8.4%) | 0 / 5 / 10 | 38.8% | 🐍0 / ⚡15 / ⚠️0 | 1143, 1147, 1155, 1167, 1171, 1177 |
| **静态链表与线性结构** | 10 (5.6%) | 0 / 9 / 1 | 33.2% | 🐍2 / ⚡6 / ⚠️2 | 1161, 1165, 1014, 1032, 1051, 1052 |
| **图论：最短路与拓扑排序** | 9 (5.0%) | 0 / 2 / 7 | 33.0% | 🐍0 / ⚡9 / ⚠️0 | 1163, 1175, 1146, 1018, 1030, 1072 |
| **搜索回溯与剪枝 (DFS/BFS)** | 5 (2.8%) | 1 / 0 / 4 | 26.8% | 🐍0 / ⚡5 / ⚠️0 | 1179, 1160, 1091, 1103, 1131 |
| **动态规划与树状数组高阶结构** | 5 (2.8%) | 0 / 2 / 3 | 28.6% | 🐍2 / ⚡1 / ⚠️2 | 1045, 1057, 1068, 1007, 1040 |

## 二、PAT 甲级英语语料定量分析（36,567 词全库统计）

> 全套 179 道甲级真题共 36,567 个英文单词，平均每题仅 204 词，整场 4 道题合计约 817 词（相当于大学英语四级 2.5 篇阅读的长度，且句式高度模板化）。PAT 英语根本不需要背六级/考研生僻文学词汇——掌握下面提炼的 5 大类 59 个核心高频词与 8 大生死规范句式，就能把 4 题总读题时间压进 15~18 分钟内！

### 8 大生死规范句式与 Python 3 代码直译表

| 英文高频原句模式 | 中文精准含义 | Python 3 代码映射 | 典型真题 |
|---|---|---|---|
| `In case of a tie, output the one with the smallest / largest [X] / in ascending alphabetical order of [Y].` | 若出现并列（平局），输出 [X] 最小/最大的那个，或按 [Y] 的字典序升序输出。 | Python 排序直接写成元组 key=lambda item: (-item.primary, item.x, item.y)，一次 sort 搞定多层破平局！ | 1153 |
| `All the numbers in a line must be separated by a space, and there must be no extra space at the end of the line.` | 同行数字用单个空格分隔，且行末绝不能有多余空格。 | 严禁用 print(x, end=' ')！永远用 ' '.join(map(str, ans)) 输出整行。 | 1003 |
| `The address of a node is a 5-digit nonnegative integer, and NULL is represented by -1.` | 节点地址是 5 位非负整数，空指针用 -1 表示。 | 非空地址输出必须用 f'{addr:05d}' 补足 5 位前导零（如 00010），而 -1 必须原样输出 '-1'（不能输出 -0001）！ | 1074 |
| `A continuous / contiguous subsequence vs. A subsequence` | 连续子序列（即连续子数组/子串） vs. 子序列（元素保持相对顺序但无需连续） | 有 continuous/contiguous 用双指针或 Kadane O(N)；无修饰词的 subsequence 是 DP 或贪心子序列匹配！ | 1007 / 1177 |
| `If such a [X] is not unique, output the smallest / leftmost one. If no solution exists, print [Exact String].` | 若解不唯一，输出最小/最靠左的一个；若无解，输出指定字符串（如 No Solution / Impossible / 404 / None）。 | 务必直接从原题复制粘贴无解字符串（注意大小写与末尾英文句号 `.`，如 `Okay.`、`Area X is OK.` 有句号，而 `No Solution` 无句号）！ | 1166 / 1175 |
| `inserting the keys one by one into an initially empty [AVL tree / heap / BST]` | 将键值逐个插入一棵初始为空的 [AVL树 / 堆 / 二叉搜索树]。 | 对堆而言，必须逐个 push + sift_up O(N log N)，绝不能直接读完数组调 heapq.heapify()（自底向上建堆结果不同）！ | 1066 / 1123 |
| `accurate up to 2 decimal places / rounded to the nearest integer` | 精确到小数点后 2 位 / 四舍五入到最近整数。 | 在 Python 中严禁用 round(2.5)（等于 2）！输出两位小数前加 +1e-8 或用 Decimal(ROUND_HALF_UP)，取整用 int(x + 0.5)。 | 1009 / 1141 |
| `The vertices / cities / goods are numbered from 0 to N-1 (or from 1 to N).` | 顶点编号从 0 到 N-1（或从 1 到 N）。 | PAT 同场考试 4 道题经常混用 0-indexed 和 1-indexed！建图/开数组一律开到 N + 5，审清终点循环边界。 | 1150 / 1154 |

### 5 大领域高频核心词汇清单（含真题词频）

#### 输入输出与格式铁律词（读错直接 0 分/扣分）（16 词）
- **specification**（真题出现 358 次，例题 1001, 1002, 1003）：规范说明（Input/Output Specification） —— *盯紧其中的格式、小数位数、无解输出词！*
- **respectively**（真题出现 45 次，例题 1002, 1003, 1009）：分别地、依次对应地 —— *如 N and M ... respectively，严格按顺序对应变量，切勿把 N、M 读反！*
- **guaranteed**（真题出现 68 次，例题 1003, 1006, 1016）：题目保证（It is guaranteed that...） —— *极其重要！看到 guaranteed distinct / no cycle / in int range 代表无需考虑该边界，直接省掉冗余特判！*
- **distinct**（真题出现 48 次，例题 1011, 1020, 1022）：互不相同的、无重复的 —— *二叉树建树看到 distinct integers 才能直接用值作 dict 的 key（pos[val]）！*
- **separated**（真题出现 132 次，例题 1001, 1003, 1004）：由……分隔（separated by a space） —— *PAT 铁律：行末绝不允许有多余空格（no extra space at the end of a line）！*
- **occupies**（真题出现 27 次，例题 1002, 1005, 1007）：占据（each occupies a line） —— *提示输入/输出是按每行一条还是单行空格分隔。*
- **tie**（真题出现 12 次，例题 1011, 1062, 1075）：平局、并列（In case of a tie...） —— *第二/第三标尺的灵魂词！紧跟其后的就是破平局优先级（如 smallest ID / lexicographically）。*
- **unique**（真题出现 55 次，例题 1007, 1010, 1018）：唯一的（if the solution is not unique） —— *紧跟在 not unique 后面的半句就是多解取舍规则，漏看必丢最后一个测试点！*
- **ascending**（真题出现 14 次，例题 1089, 1095, 1098）：升序的（从小到大） —— *对应 Python sort() 默认升序；注意看是否严格递增。*
- **descending**（真题出现 2 次，例题 1114, 1137）：降序的（从大到小） —— *对应 Python sort(reverse=True) 或 key 中取负号 -score。*
- **non-decreasing**（真题出现 8 次，例题 1028, 1055, 1069）：非递减的（a[i] <= a[i+1]，允许相等！） —— *高频陷阱！non-decreasing 是 <=，increasing 是严格 <！*
- **non-increasing**（真题出现 16 次，例题 1053, 1055, 1062）：非递增的（a[i] >= a[i+1]，允许相等！） —— *常见于堆路径、链表或序列单调性判定。*
- **lexicographically**（真题出现 1 次，例题 1071）：按字典序（alphabetically 同义） —— *注意：字符串字典序 '10' < '2'，而数值序列字典序 (2,) < (10,)！看清比较对象！*
- **rounded**（真题出现 4 次，例题 1026, 1109, 1125）：四舍五入（rounded to 2 decimal places / integer） —— *Python 严禁用 round()！必须加 + 0.5（或 + 1e-8 防浮点误差）四舍五入！*
- **leading**（真题出现 2 次，例题 1152）：前导的（leading zeroes，如 00023） —— *5位静态链表地址必须补前导零 %05d；而普通整数或多项式输出通常要求去掉前导零。*
- **case-insensitive**（真题出现 506 次，例题 ）：大小写不敏感的（忽略大小写） —— *读入后立刻统一 .lower() 处理（如 1071 Speech Patterns）。*

#### 树、堆与层次结构核心词（14 词）
- **traversal**（真题出现 38 次，例题 1020, 1043, 1064）：遍历（tree traversal sequence） —— *常搭配 inorder / preorder / postorder / level-order 出现。*
- **inorder**（真题出现 17 次，例题 1020, 1086, 1119）：中序遍历（左 → 根 → 右） —— *BST 和笛卡尔树（Cartesian Tree）的中序遍历必然是原有序/原序列！*
- **preorder**（真题出现 13 次，例题 1043, 1119, 1135）：前序/先序遍历（根 → 左 → 右） —— *pre[0] 必为当前子树根节点。*
- **postorder**（真题出现 16 次，例题 1020, 1043, 1086）：后序遍历（左 → 右 → 根） —— *post[-1] 必为当前子树根节点。*
- **level-order**（真题出现 6 次，例题 1102, 1123, 1127）：层序遍历（广度优先逐层从左到右） —— *在 Python 中固定用 collections.deque 实现 BFS。*
- **ancestor**（真题出现 4 次，例题 1143, 1151）：祖先节点（lowest common ancestor = LCA） —— *注意 PAT 定义：节点本身也可以是自己的祖先（U is an ancestor of V）！*
- **descendant**（真题出现 3 次，例题 1143, 1151, 1135）：后代/子孙节点 —— *计算某代人数（pedigree tree）常考每层节点数最大值。*
- **leaf**（真题出现 9 次，例题 1004, 1053, 1135）：叶节点（复数 leaves：没有子节点的节点） —— *注意 root 若孤立无孩子，它同时也是 leaf！*
- **sibling**（真题出现 1 次，例题 1159）：兄弟节点（siblings：拥有同一个父节点） —— *1159 树结构英文陈述判断必考：parent[a] == parent[b] and a != b。*
- **internal**（真题出现 4 次，例题 1171）：内部节点（internal node / non-leaf node） —— *至少有一个孩子的节点。*
- **complete**（真题出现 13 次，例题 1064, 1110, 1123）：完全的（complete binary tree 完全二叉树） —— *可用 1..N 连续数组表示，i 的孩子必为 2i 和 2i+1，层序遍历遇空洞后再有节点即非完全！*
- **full**（真题出现 6 次，例题 1014, 1018, 1075）：满/完满（PAT 1159 中 full tree 指每个节点 0 或 2 个孩子） —— *注意区分国外教材 full binary tree（度为0或2）与国内完美二叉树，PAT 题面会给明确定义！*
- **self-balancing**（真题出现 2 次，例题 1066, 1123）：自平衡的（AVL tree） —— *任意节点左右子树高度差绝对值不超过 1。*
- **heap**（真题出现 32 次，例题 1098, 1147, 1155）：堆（max-heap 大顶堆 / min-heap 小顶堆） —— *完全二叉树 + 父子键值单调关系。*

#### 图论、网络与性质判定词（10 词）
- **vertex**（真题出现 53 次，例题 1018, 1122, 1126）：顶点（复数 vertices，常与 node 混用） —— *先看顶点编号是 0 ~ N-1 还是 1 ~ N，还是 3~4 位字符串编号（如城市名 ROM）！*
- **edge**（真题出现 27 次，例题 1018, 1053, 1122）：边（undirected 无向边 / directed 有向边） —— *无向边务必双向建边 adj[u].append(v); adj[v].append(u)！*
- **adjacent**（真题出现 9 次，例题 1021, 1052, 1089）：相邻的（sharing a common edge / neighboring） —— *顶点着色（coloring）与极大团（clique）核心条件。*
- **connected**（真题出现 11 次，例题 1003, 1013, 1021）：连通的（connected components 连通分量） —— *问需要修几条路使全图连通（1013）：答案等于 连通分量数 - 1！*
- **cycle**（真题出现 21 次，例题 1150, 1046, 1052）：环 / 回路（simple cycle 简单回路） —— *1150 TSP 区分 TS simple cycle（无重复中间点）与 TS cycle（中途绕弯重复访问）。*
- **acyclic**（真题出现 1 次，例题 1021）：无环的（DAG = directed acyclic graph） —— *拓扑排序判环（入度为 0 剥离点数 == N 则无环）。*
- **clique**（真题出现 11 次，例题 1142）：团（两两直接相连的顶点子集；maximal clique 极大团） —— *1142 / 1166 必考：先验子集内两两有边，再验集合外无人与集合内所有人都有边。*
- **coloring**（真题出现 8 次，例题 1154）：着色（proper k-coloring 合法 k 着色） —— *相邻顶点异色，且注意 k-coloring 在 1154 是统计用了几种颜色，在 1170 需核对是否恰用 K 种！*
- **prerequisite**（真题出现 6 次，例题 1175）：前置条件 / 先修课（1175 PAT 科目依赖） —— *看到 prerequisite 立刻反应『有向边 A -> B + 拓扑排序』！*
- **source**（真题出现 7 次，例题 1111, 1163）：源点 / 起点（destination 终点 / 目的地） —— *单源最短路 Dijkstra 的起止点。*

#### 数论、序列、哈希与算法术语（11 词）
- **contiguous**（真题出现 2 次，例题 1173）：连续紧邻的（contiguous pieces / subsequence） —— *生死词！contiguous / continuous subsequence 是『连续子数组』（双指针/Kadane），单写 subsequence 是『可不连续子序列』！*
- **consecutive**（真题出现 11 次，例题 1005, 1096, 1104）：连续的（consecutive digits / factors 连续因子） —— *如 1096 Consecutive Factors、1152 连续 K 位数字。*
- **subsequence**（真题出现 14 次，例题 1007, 1085, 1104）：子序列（注意看前面有没有 continuous / contiguous 修饰！） —— *1007 有 continuous 指连续子段；1177 明确对比 substring（连续）与 subsequence（不连续）。*
- **substring**（真题出现 6 次，例题 1177, 1093, 1168）：子串（必然连续！） —— *Python 字符串切片 s[l:r] 即子串。*
- **radix**（真题出现 9 次，例题 1010, 1015, 1027）：基数 / 进制（复数 radices，如 binary/octal/decimal） —— *1010 Radix 二分进制题核心词；未知进制没有 36 的上限！*
- **prime**（真题出现 39 次，例题 1015, 1059, 1078）：素数 / 质数（composite 合数；sexy prime 相差6的素数） —— *牢记 0、1 既非素数也非合数，2 是唯一偶素数。*
- **palindrome**（真题出现 1 次，例题 1136）：回文（palindromic number 回文数） —— *Python 判回文仅需一行：s == s[::-1]！*
- **polynomial**（真题出现 6 次，例题 1002, 1009）：多项式（exponent 指数，coefficient 系数，nonzero terms 非零项） —— *1002 / 1009 多项式加乘：注意系数抵消为 0.0 的项绝不能计入非零项个数，也不能输出！*
- **rational**（真题出现 6 次，例题 1081, 1088）：有理数 / 分数（numerator 分子，denominator 分母） —— *1081 / 1088 用 Python fractions.Fraction 直接封神。*
- **quadratic**（真题出现 2 次，例题 1078, 1145）：二次的（quadratic probing 平方探测法） —— *哈希冲突探测：(key + step*step) % TSize。*
- **capacity**（真题出现 9 次，例题 1014, 1018, 1033）：容量（buffer / tank / station capacity） —— *背包、油箱（1033）、自行车站容量（1018，完美状态为 C_max / 2）或内部内存大小（1171）。*

#### 高频场景伪装词（读懂即剥掉故事外壳）（8 词）
- **emergency**（真题出现 2 次，例题 1003）：紧急救援（1003：壳子=城市救援队，内核=无向图最短路条数+最大点权和） —— *看到 rescue teams + roads = 点权 + 边权 Dijkstra。*
- **toll**（真题出现 2 次，例题 1016）：过路费 / 话费账单（1016 Phone Bills / 1111 路费） —— *分段计费模拟：统一算『从月初 00:00:00 到当前时刻的累计费用』相减最稳，绝不跨天出错！*
- **bicycle**（真题出现 1 次，例题 ）：公共自行车调度（1018 PBMC：最短路 + 沿途补车带回单向累积模拟） —— *注意借还车具有先后方向性，必须 Dijkstra + DFS 枚举所有最短路径。*
- **waiting**（真题出现 9 次，例题 1014, 1017, 1026）：银行/黄线排队（1014 / 1017 / 1026：多窗口事件模拟） —— *注意看是『17:00 前开始服务即可完成』还是『17:00 后到达不予受理』！*
- **registration**（真题出现 5 次，例题 1025, 1153）：准考证 / 注册信息（1153 PAT 准考证解码） —— *定长字符串按固定下标切片 + 多类报表聚合排序。*
- **telefraud**（真题出现 1 次，例题 1158）：电信诈骗团伙检测（1158：有向边时长聚合 + 并查集分团伙） —— *注意同一对通话人多条记录要先累加总时长再判 <= 5 分钟！*
- **alumni**（真题出现 9 次，例题 1157）：校友（单数 alumnus，复数 alumni；1157 校庆身份证统计） —— *本质就是两个字符串集合求交集 + 切片 s[6:14] 比最小出生日期。*
- **voucher**（真题出现 3 次，例题 1175）：代金券（1175：DAG 最短路中的第二标尺『最大代金券累加和』） —— *第一标尺最小花费/分数，第二标尺最大收益。*

## 三、12 套 PAT 甲级 Python 3 考场实战防坑模板

### 模板 01：PAT Python3 万能快读 / 递归栈解锁 / 四舍五入防坑底座
- **适用场景**：所有 PAT 甲级题目开场必粘底座（尤其 N >= 10^4 或时限 <= 250ms 的题目）
- ⚠️ PAT 中 input() 循环读 10^5 行耗时约 180~260ms，遇到 200ms 时限直接 TLE；改用 sys.stdin.read().split() 仅需 ~25ms。
- ⚠️ Python 默认递归深度仅 1000，遇到退化为单链的 BST/DFS（N=1000~10000）会在 PTA 报『非零返回 (NZEC)』，必须 sys.setrecursionlimit(30000)。
- ⚠️ Python 内置 round(2.5) == 2 是『四舍六入五成双（银行家舍入）』，PAT 要求标准四舍五入必须用 int(x + 0.5)（正数）或 Decimal！
```python
import sys

# 1. 解锁递归栈，防止树/图 DFS 退化为链时报「非零返回 (NZEC)」
sys.setrecursionlimit(30000)

# 2. PAT 标准四舍五入（切勿使用内置 round(2.5)==2！）
def pat_round(x: float, ndigits: int = 0):
    factor = 10 ** ndigits
    if x >= 0:
        val = int(x * factor + 0.5 + 1e-12) / factor
    else:
        val = -int(-x * factor + 0.5 + 1e-12) / factor
    return int(val) if ndigits == 0 else val

def solve():
    # 3A. 纯空白分隔数据：一次性全量词法切分 + 迭代器（最快！）
    tokens = iter(sys.stdin.read().split())
    # 用法：n = int(next(tokens)); s = next(tokens)
    
    # 3B. 若含整行带空格字符串（如 1178 缩进目录、1077 公共后缀），改用：
    # lines = sys.stdin.read().splitlines()
    
    out = []
    # 将每行输出先 append 到 out，最后统一写出，严格无行末多余空格！
    sys.stdout.write("\n".join(out) + ("\n" if out else ""))

if __name__ == "__main__":
    solve()
```

### 模板 02：多级优先级排序与并列排名（Rank Tie-Breaking）
- **适用场景**：成绩单/奥运榜单/考场排名（如 1012, 1016, 1025, 1028, 1055, 1080, 1141, 1153）
- ⚠️ 同分并列排名切勿写作 r = i + 1：若前两名并列第 1，第三名应是第 3 名（1, 1, 3），而不是第 2 名！
- ⚠️ 涉及加权总分取整后再排名（如 1141 单位加权分取整）务必看清是『累加浮点最后取整』还是『每项取整后累加』。
```python
import sys

def solve_ranking(records):
    # records: [(id_str, total_score, sub_score), ...]
    # Python 元组排序：总分降序 (-x[1])，单项降序 (-x[2])，ID 字典序升序 (x[0])
    records.sort(key=lambda x: (-x[1], -x[2], x[0]))
    
    out = []
    prev_score = None
    rank = 0
    for idx, (uid, score, sub) in enumerate(records):
        if score != prev_score:
            rank = idx + 1
            prev_score = score
        out.append(f"{rank} {uid} {score}")
    return "\n".join(out)
```

### 模板 03：哈希集合映射与平方探测法（Quadratic Probing）
- **适用场景**：危险品查重/校友交集/两数之和/开放寻址哈希表（如 1048, 1050, 1078, 1145, 1149, 1157）
- ⚠️ 手写哈希表题（1078, 1145）：若表长 MSize 不是素数，必须先向上找到 >= MSize 的最小素数（注意 1 不是素数，最小素数是 2！）。
- ⚠️ PAT 的 Quadratic Probing 通常明确写 (with positive increments only)，即 step 从 0 枚举到 TSize-1：(key + step*step) % TSize。
```python
def next_prime(n: int) -> int:
    if n <= 2:
        return 2
    if n % 2 == 0:
        n += 1
    while True:
        is_p = True
        r = int(n ** 0.5)
        for d in range(3, r + 1, 2):
            if n % d == 0:
                is_p = False
                break
        if is_p:
            return n
        n += 2

def quadratic_insert(table, tsize, key):
    for step in range(tsize):
        pos = (key + step * step) % tsize
        if table[pos] is None:
            table[pos] = key
            return pos
    return -1  # 无法插入
```

### 模板 04：PAT 静态链表（%05d 平铺数组 + 废节点过滤万能法）
- **适用场景**：所有 5 位地址静态链表题（如 1032, 1052, 1074, 1097, 1133, 1161, 1165）
- ⚠️ 生死铁律 1：输入给出的 N 个节点中经常混有『不在头指针链表上的孤立废节点』！必须从 head 顺着 nxt 走一遍收集真实链表，绝不能直接对输入的 N 个节点计数或排序！
- ⚠️ 生死铁律 2：Python 处理 10^5 静态链表严禁创建 class Node 或 dict 存 10^5 个对象（必超时）；直接开长度为 100005 的平铺 list：val = [0]*100005, nxt = [-1]*100005！
- ⚠️ 生死铁律 3：头地址 head 可能直接输入为 -1（空链表），且非 -1 地址输出必须格式化为 f'{addr:05d}'，唯独末尾 -1 不能补零！
```python
import sys

def solve_static_linked_list():
    it = iter(sys.stdin.read().split())
    head = int(next(it))
    n = int(next(it))
    k = int(next(it))

    val = [0] * 100005
    nxt = [-1] * 100005
    for _ in range(n):
        addr = int(next(it))
        val[addr] = int(next(it))
        nxt[addr] = int(next(it))

    # 第一步：顺藤摸瓜提取有效节点地址序列（自动过滤孤立废节点！）
    chain = []
    cur = head
    while cur != -1:
        chain.append(cur)
        cur = nxt[cur]

    if not chain:
        print("-1")
        return

    # 第二步：用 Python 切片秒杀链表反转 / 分块 / 重排（例：1074 每 K 个反转）
    for i in range(0, len(chain) - len(chain) % k, k):
        chain[i:i + k] = chain[i:i + k][::-1]

    # 第三步：按新顺序串联输出（注意 %05d 与末尾 -1）
    out = []
    for i in range(len(chain) - 1):
        out.append(f"{chain[i]:05d} {val[chain[i]]} {chain[i + 1]:05d}")
    out.append(f"{chain[-1]:05d} {val[chain[-1]]} -1")
    sys.stdout.write("\n".join(out) + "\n")
```

### 模板 05：二分答案 / 进制二分（1010 Radix）与滑动窗口双指针
- **适用场景**：区间和计数、贪心调度、未知进制二分（如 1010, 1033, 1037, 1044, 1085, 1172, 1173, 1177）
- ⚠️ 1010 Radix 最大坑：进制上界绝不是 36！上界是 max(low, target_val + 1)；而在 Python 中自带无限精度大整数，完全不会像 C++ long long 那样溢出成负数，这是 Python 的天然王牌！
```python
def char_to_val(ch: str) -> int:
    return ord(ch) - 48 if '0' <= ch <= '9' else ord(ch) - 87

def to_decimal(s: str, radix: int, limit: int = None) -> int:
    res = 0
    for ch in s:
        res = res * radix + char_to_val(ch)
        if limit is not None and res > limit:
            return res  # 提前截断加速二分
    return res

def find_radix(other_str: str, target_val: int):
    low = max(char_to_val(c) for c in other_str) + 1
    high = max(low, target_val + 1)
    ans = -1
    while low <= high:
        mid = (low + high) // 2
        v = to_decimal(other_str, mid, target_val)
        if v == target_val:
            ans = mid
            high = mid - 1  # 题目要求若有多个解取最小进制！
        elif v > target_val:
            high = mid - 1
        else:
            low = mid + 1
    return ans
```

### 模板 06：有理数分数格式化（Fraction）、6k±1 素数判定与质因数分解
- **适用场景**：分数四则运算、素数日/性感素数、连续因子、大数回文（如 1023, 1024, 1059, 1081, 1088, 1096, 1152, 1156, 1168）
- ⚠️ Python 的 fractions.Fraction 自动约分且支持任意大整数分子分母，写 1081/1088 比 C++ 省 50 行代码且零溢出风险！
- ⚠️ 素数判定务必记住：0 和 1 都不是素数，2 和 3 是素数！
```python
from fractions import Fraction

def is_prime(n: int) -> bool:
    if n < 2:
        return False
    if n in (2, 3):
        return True
    if n % 2 == 0 or n % 3 == 0:
        return False
    r = int(n ** 0.5)
    d = 5
    while d <= r:
        if n % d == 0 or n % (d + 2) == 0:
            return False
        d += 6
    return True

def format_pat_fraction(f: Fraction) -> str:
    if f == 0:
        return "0"
    neg = f < 0
    f = abs(f)
    num, den = f.numerator, f.denominator
    integer, rem = divmod(num, den)
    if rem == 0:
        body = str(integer)
    elif integer == 0:
        body = f"{rem}/{den}"
    else:
        body = f"{integer} {rem}/{den}"
    return f"(-{body})" if neg else body
```

### 模板 07：前/后序 + 中序建树、层序 BFS 与 LCA 零建树定位
- **适用场景**：二叉树还原、层序/Z字形/左视图、表达式树、LCA（如 1020, 1086, 1102, 1119, 1127, 1143, 1151, 1159, 1174）
- ⚠️ 预先用 pos = {val: i for i, val in enumerate(inorder)} 建立 O(1) 中序下标字典，切勿在递归里调 inorder.index(root)（退化链时 O(N^2) 超时）！
```python
from collections import deque

def build_from_post_in(post, inorder):
    pos = {v: i for i, v in enumerate(inorder)}
    left = {}
    right = {}

    def build(pl, pr, il, ir):
        if pl > pr:
            return None
        root = post[pr]
        k = pos[root]
        left_sz = k - il
        left[root] = build(pl, pl + left_sz - 1, il, k - 1)
        right[root] = build(pl + left_sz, pr - 1, k + 1, ir)
        return root

    root = build(0, len(post) - 1, 0, len(inorder) - 1)
    # 层序遍历 BFS
    ans, q = [], deque([root]) if root is not None else deque()
    while q:
        u = q.popleft()
        ans.append(u)
        if left[u] is not None:
            q.append(left[u])
        if right[u] is not None:
            q.append(right[u])
    return ans
```

### 模板 08：AVL 平衡二叉树四旋（LL/RR/LR/RL）、完全二叉树与手写堆上浮
- **适用场景**：AVL 求根、完全 BST 填充、堆路径/堆插入判定（如 1043, 1064, 1066, 1099, 1110, 1123, 1155, 1167, 1171）
- ⚠️ PAT 考堆插入（如 1118/1123/甲级堆判断）时注意区分『逐个插入上浮（sift-up O(N log N)）』与『整体自底向上建堆（heapify O(N)）』，两者生成的堆数组顺序不同！题目说 inserting keys one by one into an initially empty heap 必须逐个 append + sift-up！
```python
class AVLNode:
    __slots__ = ("val", "l", "r", "h")
    def __init__(self, val):
        self.val = val
        self.l = None
        self.r = None
        self.h = 1

def h(t):
    return t.h if t else 0

def upd(t):
    t.h = max(h(t.l), h(t.r)) + 1
    return t

def rot_r(y):  # LL 右旋
    x = y.l
    y.l = x.r
    x.r = y
    upd(y)
    return upd(x)

def rot_l(x):  # RR 左旋
    y = x.r
    x.r = y.l
    y.l = x
    upd(x)
    return upd(y)

def avl_insert(t, val):
    if not t:
        return AVLNode(val)
    if val < t.val:
        t.l = avl_insert(t.l, val)
        if h(t.l) - h(t.r) == 2:
            if val < t.l.val:
                t = rot_r(t)
            else:
                t.l = rot_l(t.l)
                t = rot_r(t)
    else:
        t.r = avl_insert(t.r, val)
        if h(t.r) - h(t.l) == 2:
            if val > t.r.val:
                t = rot_l(t)
            else:
                t.r = rot_r(t.r)
                t = rot_l(t)
    return upd(t)
```

### 模板 09：PAT 王牌模板 —— Dijkstra + 多标尺统计 / 全部最短前驱 + DFS 选优
- **适用场景**：PAT 必考 25/30 分题型！（如 1003, 1018, 1030, 1072, 1087, 1111, 1163, 1175）
- ⚠️ 什么时候不能在 Dijkstra 松弛时直接贪心第二标尺？像 1018 Public Bike Management 这种『路径上车辆借补不满足最优子结构（后面多出的车不能补给前面缺的车）』，必须先用 Dijkstra 存下所有最短路前驱 pre[v] = [...]，再从终点 DFS 枚举所有最短路径计算精确第二/第三标尺！（PAT 最短路条数极少，DFS 极快！）
```python
import heapq

def dijkstra_all_predecessors(n, adj, src):
    INF = 10 ** 18
    dist = [INF] * (n + 1)
    ways = [0] * (n + 1)
    pre = [[] for _ in range(n + 1)]

    dist[src] = 0
    ways[src] = 1
    pq = [(0, src)]

    while pq:
        d, u = heapq.heappop(pq)
        if d > dist[u]:
            continue
        for v, w in adj[u]:
            nd = d + w
            if nd < dist[v]:
                dist[v] = nd
                ways[v] = ways[u]
                pre[v] = [u]
                heapq.heappush(pq, (nd, v))
            elif nd == dist[v]:
                ways[v] += ways[u]
                pre[v].append(u)
    return dist, ways, pre
```

### 模板 10：路径压缩并查集（DSU）与图性质判定（TSP / 团 / 着色 / 欧拉图）
- **适用场景**：社交圈/家庭房产/防诈团伙/图性质校验（如 1013, 1021, 1107, 1114, 1118, 1126, 1142, 1146, 1150, 1154, 1158, 1166, 1170）
- ⚠️ 1126 Eulerian 判断欧拉图不要漏判连通性！即使所有顶点度数都是偶数，如果图不连通（孤立边/多连通块），依然是 Non-Eulerian！
```python
class DSU:
    def __init__(self, n: int):
        self.fa = list(range(n + 1))
        self.sz = [1] * (n + 1)

    def find(self, x: int) -> int:
        while self.fa[x] != x:
            self.fa[x] = self.fa[self.fa[x]]
            x = self.fa[x]
        return x

    def union(self, a: int, b: int) -> bool:
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return False
        if ra > rb:  # PAT 常要求以连通块最小编号作为代表元！
            ra, rb = rb, ra
        self.fa[rb] = ra
        self.sz[ra] += self.sz[rb]
        return True
```

### 模板 11：状态空间 DFS 剪枝（因数幂和 1103 / 天长地久 1160 / 化学配平 1179）
- **适用场景**：组合搜索与字典序最优方案（如 1091 三维 BFS, 1103 Integer Factorization, 1131 Subway Map, 1160, 1179）
- ⚠️ 1091 Acute Stroke 三维网格 BFS（1286×128×60）绝不能用递归 DFS（必爆栈），必须用 collections.deque 做迭代 BFS，且在入队瞬间立即标记 visited！
```python
def dfs_factorization(n, k, p):
    # 1103 Integer Factorization: 将 n 表示为 k 个正整数的 p 次幂之和，底数和最大且字典序最大
    fac = [0]
    i = 1
    while i ** p <= n:
        fac.append(i ** p)
        i += 1

    best_sum = -1
    best_seq = None
    path = []

    def dfs(idx, chosen, cur_val, cur_base_sum):
        nonlocal best_sum, best_seq
        if chosen == k:
            if cur_val == n and cur_base_sum > best_sum:
                best_sum = cur_base_sum
                best_seq = path[:]
            return
        if idx < 1 or cur_val > n:
            return
        # 剪枝：即便剩余全选当前最大 idx 也凑不够 n，或选 1 也超 n
        rem = k - chosen
        if cur_val + rem * fac[idx] < n or cur_val + rem > n:
            return
        # 优先选大底数 idx，天然先搜到字典序最大解！
        path.append(idx)
        dfs(idx, chosen + 1, cur_val + fac[idx], cur_base_sum + idx)
        path.pop()
        dfs(idx - 1, chosen, cur_val, cur_base_sum)

    dfs(len(fac) - 1, 0, 0, 0)
    return best_seq
```

### 模板 12：树状数组（Fenwick BIT）倍增求第 K 小（1057 Stack）与经典 DP
- **适用场景**：动态中位数栈、最长子序列、0-1背包选字典序方案（如 1007, 1040, 1045, 1057, 1068）
- ⚠️ 1057 Stack 时限仅 150~200ms，N=10^5！在 Python 中树状数组更新 + 二进制倍增（Binary Lifting O(log MAXV) 而不是二分嵌套 query O(log^2 MAXV)）能把常数压缩一半！
```python
class FenwickKth:
    def __init__(self, max_val=100005):
        self.n = max_val
        self.bit = [0] * (max_val + 1)

    def add(self, idx: int, delta: int):
        n, bit = self.n, self.bit
        while idx <= n:
            bit[idx] += delta
            idx += idx & -idx

    def kth(self, k: int) -> int:
        # O(log N) 二进制倍增直接定位第 k 小值（比二分快 3 倍！）
        idx = 0
        bit, n = self.bit, self.n
        step = 1 << 16  # 65536 <= 100005 < 131072
        while step:
            nxt = idx + step
            if nxt <= n and bit[nxt] < k:
                idx = nxt
                k -= bit[nxt]
            step >>= 1
        return idx + 1
```
