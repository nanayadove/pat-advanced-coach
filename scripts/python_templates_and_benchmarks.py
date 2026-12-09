# 12 Battle-Tested Python 3 Archetype Templates for PAT Advanced + Sample-Verified Python 3 Solutions

PYTHON_TEMPLATES = [
    {
        "id": "tpl_io_guard",
        "category": "模拟与字符串处理",
        "title": "模板 01：PAT Python3 万能快读 / 递归栈解锁 / 四舍五入防坑底座",
        "whenToUse": "所有 PAT 甲级题目开场必粘底座（尤其 N >= 10^4 或时限 <= 250ms 的题目）",
        "pitfalls": [
            "PAT 中 input() 循环读 10^5 行耗时约 180~260ms，遇到 200ms 时限直接 TLE；改用 sys.stdin.read().split() 仅需 ~25ms。",
            "Python 默认递归深度仅 1000，遇到退化为单链的 BST/DFS（N=1000~10000）会在 PTA 报『非零返回 (NZEC)』，必须 sys.setrecursionlimit(30000)。",
            "Python 内置 round(2.5) == 2 是『四舍六入五成双（银行家舍入）』，PAT 要求标准四舍五入必须用 int(x + 0.5)（正数）或 Decimal！"
        ],
        "code": """import sys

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
    sys.stdout.write("\\n".join(out) + ("\\n" if out else ""))

if __name__ == "__main__":
    solve()
"""
    },
    {
        "id": "tpl_sorting",
        "category": "排序与多关键字统计",
        "title": "模板 02：多级优先级排序与并列排名（Rank Tie-Breaking）",
        "whenToUse": "成绩单/奥运榜单/考场排名（如 1012, 1016, 1025, 1028, 1055, 1080, 1141, 1153）",
        "pitfalls": [
            "同分并列排名切勿写作 r = i + 1：若前两名并列第 1，第三名应是第 3 名（1, 1, 3），而不是第 2 名！",
            "涉及加权总分取整后再排名（如 1141 单位加权分取整）务必看清是『累加浮点最后取整』还是『每项取整后累加』。"
        ],
        "code": """import sys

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
    return "\\n".join(out)
"""
    },
    {
        "id": "tpl_hash",
        "category": "哈希表与集合映射",
        "title": "模板 03：哈希集合映射与平方探测法（Quadratic Probing）",
        "whenToUse": "危险品查重/校友交集/两数之和/开放寻址哈希表（如 1048, 1050, 1078, 1145, 1149, 1157）",
        "pitfalls": [
            "手写哈希表题（1078, 1145）：若表长 MSize 不是素数，必须先向上找到 >= MSize 的最小素数（注意 1 不是素数，最小素数是 2！）。",
            "PAT 的 Quadratic Probing 通常明确写 (with positive increments only)，即 step 从 0 枚举到 TSize-1：(key + step*step) % TSize。"
        ],
        "code": """def next_prime(n: int) -> int:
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
"""
    },
    {
        "id": "tpl_static_list",
        "category": "静态链表与线性结构",
        "title": "模板 04：PAT 静态链表（%05d 平铺数组 + 废节点过滤万能法）",
        "whenToUse": "所有 5 位地址静态链表题（如 1032, 1052, 1074, 1097, 1133, 1161, 1165）",
        "pitfalls": [
            "生死铁律 1：输入给出的 N 个节点中经常混有『不在头指针链表上的孤立废节点』！必须从 head 顺着 nxt 走一遍收集真实链表，绝不能直接对输入的 N 个节点计数或排序！",
            "生死铁律 2：Python 处理 10^5 静态链表严禁创建 class Node 或 dict 存 10^5 个对象（必超时）；直接开长度为 100005 的平铺 list：val = [0]*100005, nxt = [-1]*100005！",
            "生死铁律 3：头地址 head 可能直接输入为 -1（空链表），且非 -1 地址输出必须格式化为 f'{addr:05d}'，唯独末尾 -1 不能补零！"
        ],
        "code": """import sys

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
    sys.stdout.write("\\n".join(out) + "\\n")
"""
    },
    {
        "id": "tpl_greedy_bs",
        "category": "贪心、二分与双指针",
        "title": "模板 05：二分答案 / 进制二分（1010 Radix）与滑动窗口双指针",
        "whenToUse": "区间和计数、贪心调度、未知进制二分（如 1010, 1033, 1037, 1044, 1085, 1172, 1173, 1177）",
        "pitfalls": [
            "1010 Radix 最大坑：进制上界绝不是 36！上界是 max(low, target_val + 1)；而在 Python 中自带无限精度大整数，完全不会像 C++ long long 那样溢出成负数，这是 Python 的天然王牌！"
        ],
        "code": """def char_to_val(ch: str) -> int:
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
"""
    },
    {
        "id": "tpl_math_fraction",
        "category": "数学、素数、进制与大数分数",
        "title": "模板 06：有理数分数格式化（Fraction）、6k±1 素数判定与质因数分解",
        "whenToUse": "分数四则运算、素数日/性感素数、连续因子、大数回文（如 1023, 1024, 1059, 1081, 1088, 1096, 1152, 1156, 1168）",
        "pitfalls": [
            "Python 的 fractions.Fraction 自动约分且支持任意大整数分子分母，写 1081/1088 比 C++ 省 50 行代码且零溢出风险！",
            "素数判定务必记住：0 和 1 都不是素数，2 和 3 是素数！"
        ],
        "code": """from fractions import Fraction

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
"""
    },
    {
        "id": "tpl_tree_build",
        "category": "二叉树与多叉树遍历建树",
        "title": "模板 07：前/后序 + 中序建树、层序 BFS 与 LCA 零建树定位",
        "whenToUse": "二叉树还原、层序/Z字形/左视图、表达式树、LCA（如 1020, 1086, 1102, 1119, 1127, 1143, 1151, 1159, 1174）",
        "pitfalls": [
            "预先用 pos = {val: i for i, val in enumerate(inorder)} 建立 O(1) 中序下标字典，切勿在递归里调 inorder.index(root)（退化链时 O(N^2) 超时）！"
        ],
        "code": """from collections import deque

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
"""
    },
    {
        "id": "tpl_bst_avl_heap",
        "category": "BST、AVL、完全二叉树与堆",
        "title": "模板 08：AVL 平衡二叉树四旋（LL/RR/LR/RL）、完全二叉树与手写堆上浮",
        "whenToUse": "AVL 求根、完全 BST 填充、堆路径/堆插入判定（如 1043, 1064, 1066, 1099, 1110, 1123, 1155, 1167, 1171）",
        "pitfalls": [
            "PAT 考堆插入（如 1118/1123/甲级堆判断）时注意区分『逐个插入上浮（sift-up O(N log N)）』与『整体自底向上建堆（heapify O(N)）』，两者生成的堆数组顺序不同！题目说 inserting keys one by one into an initially empty heap 必须逐个 append + sift-up！"
        ],
        "code": """class AVLNode:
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
"""
    },
    {
        "id": "tpl_dijkstra",
        "category": "图论：最短路与拓扑排序",
        "title": "模板 09：PAT 王牌模板 —— Dijkstra + 多标尺统计 / 全部最短前驱 + DFS 选优",
        "whenToUse": "PAT 必考 25/30 分题型！（如 1003, 1018, 1030, 1072, 1087, 1111, 1163, 1175）",
        "pitfalls": [
            "什么时候不能在 Dijkstra 松弛时直接贪心第二标尺？像 1018 Public Bike Management 这种『路径上车辆借补不满足最优子结构（后面多出的车不能补给前面缺的车）』，必须先用 Dijkstra 存下所有最短路前驱 pre[v] = [...]，再从终点 DFS 枚举所有最短路径计算精确第二/第三标尺！（PAT 最短路条数极少，DFS 极快！）"
        ],
        "code": """import heapq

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
"""
    },
    {
        "id": "tpl_dsu_graph_check",
        "category": "图论：连通性、并查集与性质判定",
        "title": "模板 10：路径压缩并查集（DSU）与图性质判定（TSP / 团 / 着色 / 欧拉图）",
        "whenToUse": "社交圈/家庭房产/防诈团伙/图性质校验（如 1013, 1021, 1107, 1114, 1118, 1126, 1142, 1146, 1150, 1154, 1158, 1166, 1170）",
        "pitfalls": [
            "1126 Eulerian 判断欧拉图不要漏判连通性！即使所有顶点度数都是偶数，如果图不连通（孤立边/多连通块），依然是 Non-Eulerian！"
        ],
        "code": """class DSU:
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
"""
    },
    {
        "id": "tpl_dfs_backtrack",
        "category": "搜索回溯与剪枝 (DFS/BFS)",
        "title": "模板 11：状态空间 DFS 剪枝（因数幂和 1103 / 天长地久 1160 / 化学配平 1179）",
        "whenToUse": "组合搜索与字典序最优方案（如 1091 三维 BFS, 1103 Integer Factorization, 1131 Subway Map, 1160, 1179）",
        "pitfalls": [
            "1091 Acute Stroke 三维网格 BFS（1286×128×60）绝不能用递归 DFS（必爆栈），必须用 collections.deque 做迭代 BFS，且在入队瞬间立即标记 visited！"
        ],
        "code": """def dfs_factorization(n, k, p):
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
"""
    },
    {
        "id": "tpl_dp_bit",
        "category": "动态规划与树状数组高阶结构",
        "title": "模板 12：树状数组（Fenwick BIT）倍增求第 K 小（1057 Stack）与经典 DP",
        "whenToUse": "动态中位数栈、最长子序列、0-1背包选字典序方案（如 1007, 1040, 1045, 1057, 1068）",
        "pitfalls": [
            "1057 Stack 时限仅 150~200ms，N=10^5！在 Python 中树状数组更新 + 二进制倍增（Binary Lifting O(log MAXV) 而不是二分嵌套 query O(log^2 MAXV)）能把常数压缩一半！"
        ],
        "code": """class FenwickKth:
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
"""
    }
]


# Sample-verified Python 3 solutions for representative PAT Advanced problems across categories
VERIFIED_PYTHON_SOLUTIONS = {
    "1020": """import sys
from collections import deque

def solve():
    data = list(map(int, sys.stdin.read().split()))
    n = data[0]
    post = data[1:1 + n]
    ino = data[1 + n:1 + 2 * n]
    pos = {v: i for i, v in enumerate(ino)}
    left, right = {}, {}

    def build(pl, pr, il, ir):
        if pl > pr:
            return None
        root = post[pr]
        k = pos[root]
        lsz = k - il
        left[root] = build(pl, pl + lsz - 1, il, k - 1)
        right[root] = build(pl + lsz, pr - 1, k + 1, ir)
        return root

    r = build(0, n - 1, 0, n - 1)
    q, ans = deque([r]), []
    while q:
        u = q.popleft()
        ans.append(str(u))
        if left[u] is not None:
            q.append(left[u])
        if right[u] is not None:
            q.append(right[u])
    print(" ".join(ans))

if __name__ == "__main__":
    solve()
""",
    "1032": """import sys

def solve():
    tokens = sys.stdin.read().split()
    h1, h2, n = int(tokens[0]), int(tokens[1]), int(tokens[2])
    nxt = [-1] * 100005
    idx = 3
    for _ in range(n):
        a = int(tokens[idx])
        nxt[a] = int(tokens[idx + 2])
        idx += 3
    vis = [False] * 100005
    cur = h1
    while cur != -1:
        vis[cur] = True
        cur = nxt[cur]
    cur = h2
    while cur != -1:
        if vis[cur]:
            print(f"{cur:05d}")
            return
        cur = nxt[cur]
    print("-1")

if __name__ == "__main__":
    solve()
""",
    "1057": """import sys

def solve():
    lines = sys.stdin.read().splitlines()
    n = int(lines[0])
    MAXV = 100005
    bit = [0] * (MAXV + 1)
    st = []
    out = []

    def add(i, d):
        while i <= MAXV:
            bit[i] += d
            i += i & -i

    def kth(k):
        idx = 0
        step = 1 << 16
        while step:
            nxt = idx + step
            if nxt <= MAXV and bit[nxt] < k:
                idx = nxt
                k -= bit[nxt]
            step >>= 1
        return idx + 1

    for line in lines[1:1 + n]:
        c = line[1]
        if c == 'u':  # Push
            v = int(line[5:])
            st.append(v)
            add(v, 1)
        elif c == 'o':  # Pop
            if not st:
                out.append("Invalid")
            else:
                v = st.pop()
                add(v, -1)
                out.append(str(v))
        else:  # PeekMedian
            if not st:
                out.append("Invalid")
            else:
                out.append(str(kth((len(st) + 1) // 2)))
    sys.stdout.write("\\n".join(out) + "\\n")

if __name__ == "__main__":
    solve()
""",
    "1066": """import sys

class Node:
    __slots__ = ("v", "l", "r", "h")
    def __init__(self, v):
        self.v, self.l, self.r, self.h = v, None, None, 1

def h(t): return t.h if t else 0
def upd(t):
    t.h = (h(t.l) if h(t.l) > h(t.r) else h(t.r)) + 1
    return t
def rr(y):
    x = y.l; y.l = x.r; x.r = y; upd(y); return upd(x)
def rl(x):
    y = x.r; x.r = y.l; y.l = x; upd(x); return upd(y)

def ins(t, v):
    if not t: return Node(v)
    if v < t.v:
        t.l = ins(t.l, v)
        if h(t.l) - h(t.r) == 2:
            t = rr(t) if v < t.l.v else (setattr(t, 'l', rl(t.l)) or rr(t))
    else:
        t.r = ins(t.r, v)
        if h(t.r) - h(t.l) == 2:
            t = rl(t) if v > t.r.v else (setattr(t, 'r', rr(t.r)) or rl(t))
    return upd(t)

def solve():
    nums = list(map(int, sys.stdin.read().split()))
    root = None
    for v in nums[1:1 + nums[0]]:
        root = ins(root, v)
    print(root.v)

if __name__ == "__main__":
    solve()
""",
    "1074": """import sys

def solve():
    it = iter(sys.stdin.read().split())
    head, n, k = int(next(it)), int(next(it)), int(next(it))
    val, nxt = [0] * 100005, [-1] * 100005
    for _ in range(n):
        a = int(next(it))
        val[a] = int(next(it))
        nxt[a] = int(next(it))
    arr = []
    cur = head
    while cur != -1:
        arr.append(cur)
        cur = nxt[cur]
    for i in range(0, len(arr) - len(arr) % k, k):
        arr[i:i + k] = arr[i:i + k][::-1]
    out = [f"{arr[i]:05d} {val[arr[i]]} {arr[i + 1]:05d}" for i in range(len(arr) - 1)]
    out.append(f"{arr[-1]:05d} {val[arr[-1]]} -1")
    sys.stdout.write("\\n".join(out) + "\\n")

if __name__ == "__main__":
    solve()
""",
    "1107": """import sys
from collections import Counter

def solve():
    lines = sys.stdin.read().splitlines()
    n = int(lines[0].strip())
    fa = list(range(n + 1))

    def find(x):
        while fa[x] != x:
            fa[x] = fa[fa[x]]
            x = fa[x]
        return x

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            fa[rb] = ra

    hobby_owner = {}
    for person in range(1, n + 1):
        parts = lines[person].replace(":", " ").split()
        for h in map(int, parts[1:]):
            if h in hobby_owner:
                union(person, hobby_owner[h])
            else:
                hobby_owner[h] = person

    cnt = Counter(find(i) for i in range(1, n + 1))
    sizes = sorted(cnt.values(), reverse=True)
    print(len(sizes))
    print(" ".join(map(str, sizes)))

if __name__ == "__main__":
    solve()
""",
    "1148": """import sys

def solve():
    data = list(map(int, sys.stdin.read().split()))
    n, say = data[0], data[1:]
    for i in range(1, n + 1):
        for j in range(i + 1, n + 1):
            role = [1] * (n + 1)
            role[i] = role[j] = -1
            liars = []
            for p in range(1, n + 1):
                target = abs(say[p - 1])
                claim = 1 if say[p - 1] > 0 else -1
                if role[target] != claim:
                    liars.append(p)
            if len(liars) == 2 and role[liars[0]] + role[liars[1]] == 0:
                print(f"{i} {j}")
                return
    print("No Solution")

if __name__ == "__main__":
    solve()
""",
    "1149": """import sys
from collections import defaultdict

def solve():
    lines = sys.stdin.read().splitlines()
    n, m = map(int, lines[0].split())
    bad = defaultdict(set)
    for idx in range(1, 1 + n):
        a, b = lines[idx].split()
        bad[a].add(b)
        bad[b].add(a)
    out = []
    for idx in range(1 + n, 1 + n + m):
        items = lines[idx].split()[1:]
        s = set(items)
        ok = True
        for x in items:
            if x in bad and not bad[x].isdisjoint(s):
                ok = False
                break
        out.append("Yes" if ok else "No")
    sys.stdout.write("\\n".join(out) + "\\n")

if __name__ == "__main__":
    solve()
""",
    "1151": """import sys

def solve():
    it = iter(sys.stdin.read().split())
    m, n = int(next(it)), int(next(it))
    ino = [int(next(it)) for _ in range(n)]
    pre = [int(next(it)) for _ in range(n)]
    pos = {v: i for i, v in enumerate(ino)}
    out = []
    for _ in range(m):
        u, v = int(next(it)), int(next(it))
        iu, iv = pos.get(u, -1), pos.get(v, -1)
        if iu == -1 and iv == -1:
            out.append(f"ERROR: {u} and {v} are not found.")
        elif iu == -1:
            out.append(f"ERROR: {u} is not found.")
        elif iv == -1:
            out.append(f"ERROR: {v} is not found.")
        else:
            pl, il, ir = 0, 0, n - 1
            while True:
                root = pre[pl]
                ir_root = pos[root]
                if (iu < ir_root and iv > ir_root) or (iu > ir_root and iv < ir_root) or iu == ir_root or iv == ir_root:
                    if root == u:
                        out.append(f"{u} is an ancestor of {v}.")
                    elif root == v:
                        out.append(f"{v} is an ancestor of {u}.")
                    else:
                        out.append(f"LCA of {u} and {v} is {root}.")
                    break
                elif iu < ir_root:
                    pl += 1
                    ir = ir_root - 1
                else:
                    pl += 1 + (ir_root - il)
                    il = ir_root + 1
    sys.stdout.write("\\n".join(out) + "\\n")

if __name__ == "__main__":
    solve()
""",
    "1155": """import sys

def solve():
    data = list(map(int, sys.stdin.read().split()))
    n, a = data[0], [0] + data[1:1 + data[0]]
    out, path = [], []

    def dfs(u):
        path.append(str(a[u]))
        l, r = 2 * u, 2 * u + 1
        if l > n:
            out.append(" ".join(path))
        else:
            if r <= n:
                dfs(r)
            dfs(l)
        path.pop()

    dfs(1)
    is_max = all(a[i // 2] >= a[i] for i in range(2, n + 1))
    is_min = all(a[i // 2] <= a[i] for i in range(2, n + 1))
    out.append("Max Heap" if is_max else ("Min Heap" if is_min else "Not Heap"))
    sys.stdout.write("\\n".join(out) + "\\n")

if __name__ == "__main__":
    solve()
""",
    "1165": """import sys

def solve():
    it = iter(sys.stdin.read().split())
    head, n, k = int(next(it)), int(next(it)), int(next(it))
    val, nxt = [0] * 100005, [-1] * 100005
    for _ in range(n):
        a = int(next(it))
        val[a] = int(next(it))
        nxt[a] = int(next(it))
    chain = []
    cur = head
    while cur != -1:
        chain.append(cur)
        cur = nxt[cur]
    blocks = [chain[i:i + k] for i in range(0, len(chain), k)][::-1]
    res = [x for b in blocks for x in b]
    out = [f"{res[i]:05d} {val[res[i]]} {res[i + 1]:05d}" for i in range(len(res) - 1)]
    out.append(f"{res[-1]:05d} {val[res[-1]]} -1")
    sys.stdout.write("\\n".join(out) + "\\n")

if __name__ == "__main__":
    solve()
""",
    "1171": """import sys
import heapq

def solve():
    data = list(map(int, sys.stdin.read().split()))
    n, m = data[0], data[1]
    arr = data[2:2 + n]
    cur_h = arr[:m]
    heapq.heapify(cur_h)
    nxt_h = []
    idx = m
    out = []
    run = []
    while cur_h:
        x = heapq.heappop(cur_h)
        run.append(str(x))
        if idx < n:
            v = arr[idx]
            idx += 1
            if v >= x:
                heapq.heappush(cur_h, v)
            else:
                heapq.heappush(nxt_h, v)
        if not cur_h:
            out.append(" ".join(run))
            run = []
            cur_h, nxt_h = nxt_h, []
    sys.stdout.write("\\n".join(out) + "\\n")

if __name__ == "__main__":
    solve()
""",
    "1173": """import sys

def solve():
    data = list(map(int, sys.stdin.read().split()))
    n, m = data[0], data[1]
    a = data[2:2 + n]
    ans = 0
    cur = 0
    l = 0
    for r in range(n):
        cur += a[r]
        while cur > m:
            cur -= a[l]
            l += 1
        ans += r - l + 1
    print(ans)

if __name__ == "__main__":
    solve()
""",
    "1176": """import sys

def solve():
    n = int(sys.stdin.read().strip())
    a, b = 0, 1
    while b < n:
        a, b = b, a + b
    print(a if n - a <= b - n else b)

if __name__ == "__main__":
    solve()
""",
    "1177": """import sys

def solve():
    lines = sys.stdin.read().splitlines()
    s, p = lines[0].strip(), lines[1].strip()
    if len(p) == 1:
        print(p)
        return
    best_l, best_len = 0, len(s) + 1
    start = 0
    first_ch = p[0]
    while True:
        pos = s.find(first_ch, start)
        if pos == -1:
            break
        cur = pos
        ok = True
        for ch in p[1:]:
            cur = s.find(ch, cur + 1)
            if cur == -1:
                ok = False
                break
        if not ok:
            break
        end = cur
        # 反向收紧左边界
        back = end
        for ch in reversed(p[:-1]):
            back = s.rfind(ch, pos, back)
        wlen = end - back + 1
        if wlen < best_len:
            best_len = wlen
            best_l = back
        start = back + 1
    print(s[best_l:best_l + best_len])

if __name__ == "__main__":
    solve()
""",
    "1178": """import sys

def solve():
    lines = sys.stdin.read().splitlines()
    n = int(lines[0].strip())
    parent = {}
    exists = set()
    level_last = {}
    for i in range(1, 1 + n):
        raw = lines[i].rstrip("\\r\\n")
        d = len(raw) - len(raw.lstrip(" "))
        nid = raw.strip()
        exists.add(nid)
        level_last[d] = nid
        if d > 0:
            parent[nid] = level_last[d - 1]
    rest = " ".join(lines[1 + n:]).split()
    k = int(rest[0])
    queries = rest[1:1 + k]
    out = []
    for q in queries[:k]:
        if q not in exists:
            out.append(f"Error: {q} is not found.")
        else:
            path = [q]
            cur = q
            while cur in parent:
                cur = parent[cur]
                path.append(cur)
            out.append("->".join(reversed(path)))
    sys.stdout.write("\\n".join(out) + "\\n")

if __name__ == "__main__":
    solve()
""",
    "1179": """import sys
from collections import defaultdict

def solve():
    lines = [ln.strip() for ln in sys.stdin.read().splitlines() if ln.strip()]
    n_line = lines[0].split()
    n = int(n_line[0])
    reactants = set(n_line[1:1 + n])
    # In case reactants wrap or stay on one line:
    idx = 1
    while len(reactants) < n:
        reactants.update(lines[idx].split())
        idx += 1
    m_parts = lines[idx].split()
    idx += 1
    m = int(m_parts[0])
    products = list(m_parts[1:])
    while len(products) < m:
        products.extend(lines[idx].split())
        idx += 1
    k = int(lines[idx])
    idx += 1

    cand = defaultdict(list)
    for r in reactants:
        cand[r].append((r,))
    for _ in range(k):
        eq = lines[idx]
        idx += 1
        lhs, rhs = eq.split("->")
        prod = rhs.strip()
        reqs = tuple(sorted(x.strip() for x in lhs.split("+")))
        if all(x in reactants for x in reqs):
            cand[prod].append(reqs)

    for p in products:
        cand[p] = sorted(set(cand[p]))

    used = set()
    chosen = [None] * m

    def dfs(step):
        if step == m:
            return True
        p = products[step]
        for reqs in cand[p]:
            if used.isdisjoint(reqs):
                used.update(reqs)
                chosen[step] = reqs
                if dfs(step + 1):
                    return True
                used.difference_update(reqs)
        return False

    dfs(0)
    out = [f"{' + '.join(chosen[i])} -> {products[i]}" for i in range(m)]
    sys.stdout.write("\\n".join(out) + "\\n")

if __name__ == "__main__":
    solve()
"""
}
