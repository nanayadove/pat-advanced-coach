import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const BUNDLED_DATA_DIR = path.join(PLUGIN_ROOT, "data");

function resolvePythonBin() {
  const candidates = [
    path.join(
      os.homedir(),
      ".dsh",
      "dsh-runtimes",
      "dsh-primary-runtime",
      "dependencies",
      "python",
      process.platform === "win32" ? "python.exe" : "bin/python3"
    ),
    process.env.PYTHON_BIN,
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return process.platform === "win32" ? "python" : "python3";
}

export class PatCoachCore {
  constructor(options = {}) {
    this.dataDir = options.dataDir || BUNDLED_DATA_DIR;
    const dshHome = options.dshHome || process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
    this.stateDir = options.stateDir || path.join(dshHome, "pat-advanced-coach");
    this.stateFile = path.join(this.stateDir, "user_progress.json");
    this.pythonBin = resolvePythonBin();

    this.problems = JSON.parse(fs.readFileSync(path.join(this.dataDir, "pat_problems_179.json"), "utf8"));
    this.algoAnalysis = JSON.parse(fs.readFileSync(path.join(this.dataDir, "pat_algo_analysis.json"), "utf8"));
    this.englishAnalysis = JSON.parse(fs.readFileSync(path.join(this.dataDir, "pat_english_analysis.json"), "utf8"));
    this.diagnostic = JSON.parse(fs.readFileSync(path.join(this.dataDir, "pat_diagnostic.json"), "utf8"));

    this.problemMap = new Map(this.problems.map((p) => [p.id, p]));
    this.templateMap = new Map(this.algoAnalysis.pythonTemplates.map((t) => [t.id, t]));
    this.questionMap = new Map(this.diagnostic.questions.map((q) => [q.id, q]));

    this.userState = this._loadOrInitState();
  }

  _defaultState() {
    return {
      createdAt: "2026-12-09",
      examDate: "2026-12-26",
      targetScore: 92,
      dailyHours: 8.0,
      language: "Python 3",
      diagnosticResult: null,
      problemRecords: {},
      masteredWords: [],
      checkins: [],
      activeBlocker: "english_slow",
    };
  }

  _loadOrInitState() {
    fs.mkdirSync(this.stateDir, { recursive: true });
    if (fs.existsSync(this.stateFile)) {
      try {
        return { ...this._defaultState(), ...JSON.parse(fs.readFileSync(this.stateFile, "utf8")) };
      } catch {
        return this._defaultState();
      }
    }
    const init = this._defaultState();
    fs.writeFileSync(this.stateFile, JSON.stringify(init, null, 2), "utf8");
    return init;
  }

  saveState() {
    fs.mkdirSync(this.stateDir, { recursive: true });
    const tmp = `${this.stateFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.userState, null, 2), "utf8");
    fs.renameSync(tmp, this.stateFile);
  }

  buildDiagnosticInsights() {
    const diag = this.userState.diagnosticResult;
    if (!diag) {
      return {
        hasDiagnostic: false,
        summary: "尚未完成 10 题双维度摸底测试，建议先完成 8 分钟摸底以校准英语与算法短板。",
        strengths: [],
        englishGaps: [],
        algoGaps: [],
      };
    }
    const strengths = [];
    const englishGaps = [];
    const algoGaps = [];
    for (const d of diag.details || []) {
      const q = this.questionMap.get(d.id);
      if (!q) continue;
      if (d.correct) {
        strengths.push(`${q.subSkill}（已掌握）`);
      } else if (q.dimension === "english") {
        englishGaps.push({ id: q.id, skill: q.subSkill, tip: q.explanation });
      } else {
        algoGaps.push({ id: q.id, skill: q.subSkill, tip: q.explanation });
      }
    }
    return {
      hasDiagnostic: true,
      englishScore: diag.englishScore,
      algoScore: diag.algoScore,
      totalScore: diag.totalScore,
      tierLabel: diag.tierLabel,
      summary:
        diag.englishScore <= 40 && diag.algoScore >= 50
          ? `典型「算法底子扎实 (${diag.algoScore}分) 但被 PAT 英文题面卡脖子 (${diag.englishScore}分)」高潜力画像！你的 Python3 快读防坑、Dijkstra 多标尺最短路与二分大数已经过关；算法只需补齐「静态链表废节点过滤」与「二叉树遍历切片建树」两块拼图，而 PAT 英语每题平均仅 204 词，前 5 天每天 2 小时定向攻克 63 个核心词 + 8 大破平局句式，即可在冬考稳冲 90~95 分！`
          : `当前英语审题 ${diag.englishScore}/100、算法与 Python3 实战 ${diag.algoScore}/100，系统已按薄弱项自动重排每日四时段课表。`,
      strengths,
      englishGaps,
      algoGaps,
    };
  }

  buildAdaptivePlan(todayOverride) {
    const state = this.userState;
    const todayStr = todayOverride || new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
    const today = new Date(`${todayStr}T00:00:00+08:00`);
    const exam = new Date(`${state.examDate}T00:00:00+08:00`);
    const rawDays = Math.round((exam - today) / 86400000);
    const daysLeft = Math.max(1, rawDays);

    const records = state.problemRecords || {};
    const acIds = new Set(Object.entries(records).filter(([, r]) => r.status === "ac_python").map(([id]) => id));
    const learningIds = new Set(
      Object.entries(records)
        .filter(([, r]) => r.status === "learning" || r.status === "review_tle")
        .map(([id]) => id)
    );

    const totalCoreWords = this.englishAnalysis.lexiconModules.reduce((acc, m) => acc + m.words.length, 0);
    const masteredWordsCount = (state.masteredWords || []).length;

    const diag = state.diagnosticResult;
    const baseEn = diag ? diag.englishScore : 20;
    const baseAlgo = diag ? diag.algoScore : 60;

    const wordBoost = Math.min(68, Math.round((masteredWordsCount / Math.max(1, totalCoreWords)) * 68));
    const acBoost = Math.min(38, Math.round((acIds.size / 65) * 38));
    const currentEn = Math.min(98, baseEn + wordBoost);
    const currentAlgo = Math.min(98, baseAlgo + acBoost);

    // Current raw exam score reflects English bottleneck penalty (misreading costs 20-35 pts!)
    const rawCurrent = Math.round(currentAlgo * (0.48 + 0.52 * (currentEn / 100)));
    const currentPredictedScore = Math.min(100, Math.max(25, rawCurrent));

    const dailyHours = Number(state.dailyHours) || 8.0;
    const remainingHours = Math.round(daysLeft * dailyHours * 10) / 10;

    // Realistic nonlinear gain model calibrated for focused PAT prep
    const enGapGain = Math.min(96 - currentEn, Math.round(remainingHours * 0.62));
    const algoGapGain = Math.min(96 - currentAlgo, Math.round(remainingHours * 0.28));
    const projectedEn = Math.min(96, currentEn + enGapGain);
    const projectedAlgo = Math.min(96, currentAlgo + algoGapGain);
    const examDayPredictedScore = Math.min(
      100,
      Math.max(currentPredictedScore, Math.round(projectedAlgo * (0.46 + 0.54 * (projectedEn / 100)) + 4))
    );

    const hoursNeededFor85 = Math.max(0, Math.round(Math.max(0, 85 - currentPredictedScore) * 1.45));
    const hoursNeededFor90 = Math.max(0, Math.round(Math.max(0, 91 - currentPredictedScore) * 1.75));
    const hoursNeededFor95 = Math.max(0, Math.round(Math.max(0, 96 - currentPredictedScore) * 2.15));

    // Dynamic 4-block daily hours breakdown
    const englishPriority = currentEn < 65 || state.activeBlocker === "english_slow";
    const hEn = Math.round(dailyHours * (englishPriority ? 0.25 : 0.16) * 10) / 10;
    const hTpl = Math.round(dailyHours * 0.3 * 10) / 10;
    const hPractice = Math.round(dailyHours * (englishPriority ? 0.31 : 0.4) * 10) / 10;
    const hReview = Math.max(0.5, Math.round((dailyHours - hEn - hTpl - hPractice) * 10) / 10);

    // Target problems per day scales with dailyHours (8h/day -> 4 problems/day = ~64 curated problems!)
    const probsPerDay = dailyHours >= 7 ? 4 : dailyHours >= 4.5 ? 3 : 2;

    // Order modules tailored to English 20 + Algo 60 (missed static linked list & tree build first, plus easy 20-25pt English-reading wins)
    let tracks = [
      {
        phase: "第一阶段：英语破冰与两大算法缺口补齐",
        focus: "20分模拟/字符串 + Python快读与格式零失误底座",
        tplId: "tpl_io_guard",
        pool: ["1001", "1005", "1006", "1008", "1031", "1035", "1077", "1108", "1140", "1152"],
      },
      {
        phase: "第一阶段：英语破冰与两大算法缺口补齐",
        focus: "【摸底短板①】静态链表废节点过滤 + 平铺一维数组防150ms超时",
        tplId: "tpl_static_list",
        pool: ["1032", "1052", "1074", "1097", "1133", "1161", "1165"],
      },
      {
        phase: "第一阶段：英语破冰与两大算法缺口补齐",
        focus: "【摸底短板②】二叉树后序/前序+中序切片建树与层序/Z字遍历",
        tplId: "tpl_tree_build",
        pool: ["1020", "1086", "1102", "1119", "1127", "1138", "1162"],
      },
      {
        phase: "第一阶段：英语破冰与两大算法缺口补齐",
        focus: "【摸底短板②进阶】多叉树 DFS/BFS 深度汇总与最近公共祖先 LCA",
        tplId: "tpl_tree_build",
        pool: ["1004", "1053", "1079", "1090", "1094", "1106", "1151", "1178"],
      },
      {
        phase: "第二阶段：高频必考50分中坚题全贯通",
        focus: "哈希表 / Counter / 集合映射秒杀题（甲级第一大题仓 14.5%）",
        tplId: "tpl_hash",
        pool: ["1041", "1050", "1084", "1092", "1120", "1121", "1144", "1149", "1177"],
      },
      {
        phase: "第二阶段：高频必考50分中坚题全贯通",
        focus: "多关键字排序 + 并列排名 (1, 1, 3) + 破平局英文规范",
        tplId: "tpl_sorting",
        pool: ["1012", "1025", "1028", "1055", "1062", "1080", "1083", "1109", "1137", "1141"],
      },
      {
        phase: "第二阶段：高频必考50分中坚题全贯通",
        focus: "BST 二叉搜索树 / 完全二叉树 CBT / 大小顶堆与堆路径判定",
        tplId: "tpl_bst_avl_heap",
        pool: ["1043", "1064", "1099", "1115", "1147", "1155", "1171"],
      },
      {
        phase: "第二阶段：高频必考50分中坚题全贯通",
        focus: "AVL 平衡二叉树四大旋转模板与红黑树性质判定（30分高频送分题）",
        tplId: "tpl_bst_avl_heap",
        pool: ["1066", "1123", "1135"],
      },
      {
        phase: "第二阶段：高频必考50分中坚题全贯通",
        focus: "贪心策略 / 双指针 / Python bisect 二分查找与连续子段统计",
        tplId: "tpl_greedy_bs",
        pool: ["1010", "1044", "1048", "1067", "1070", "1085", "1101", "1113", "1173", "1176"],
      },
      {
        phase: "第三阶段：图论与数学大数冲95+攻坚",
        focus: "并查集 DSU + 团 Clique / 哈密顿环 / 欧拉路 / 拓扑序 / 染色判定",
        tplId: "tpl_dsu_graph_check",
        pool: ["1013", "1021", "1107", "1114", "1118", "1122", "1126", "1134", "1142", "1146", "1150", "1154"],
      },
      {
        phase: "第三阶段：图论与数学大数冲95+攻坚",
        focus: "Dijkstra 多标尺最短路 + Dijkstra+DFS 路径回溯与骗分策略",
        tplId: "tpl_dijkstra",
        pool: ["1003", "1018", "1030", "1072", "1087", "1111", "1163", "1175"],
      },
      {
        phase: "第三阶段：图论与数学大数冲95+攻坚",
        focus: "数学素数筛 / 质因数分解 / Python Fraction 有理数与任意大数碾压",
        tplId: "tpl_math_fraction",
        pool: ["1002", "1009", "1015", "1023", "1024", "1059", "1081", "1088", "1096", "1104"],
      },
      {
        phase: "第三阶段：图论与数学大数冲95+攻坚",
        focus: "DFS 回溯剪枝 + 动态规划 / 树状数组 BIT（1057 栈中位数）",
        tplId: "tpl_dfs_backtrack",
        pool: ["1007", "1045", "1057", "1068", "1103", "1148", "1179"],
      },
    ];

    if (state.activeBlocker === "tree_recursion") {
      tracks = [...tracks.filter((t) => t.tplId.includes("tree") || t.tplId.includes("bst")), ...tracks.filter((t) => !t.tplId.includes("tree") && !t.tplId.includes("bst"))];
    } else if (state.activeBlocker === "graph_dijkstra") {
      tracks = [...tracks.filter((t) => t.tplId.includes("dijkstra") || t.tplId.includes("dsu")), ...tracks.filter((t) => !t.tplId.includes("dijkstra") && !t.tplId.includes("dsu"))];
    } else if (state.activeBlocker === "python_tle") {
      tracks = [tracks[1], tracks[0], ...tracks.slice(2)];
    }

    const englishDailyCurriculum = [
      "【急救第1课：破平局与无解词】精背 8 大生死句式第 1~3 条（in case of a tie / non-decreasing <= / exact None）+ 拆解 4 道真题 Output 段",
      "【急救第2课：序列与链表英文】彻底区分 contiguous/consecutive（连续子段）与 subsequence（可不连续）+ 链表 address/null(-1)/block 12词",
      "【急救第3课：二叉树英文全表】精背 postorder/inorder/preorder/level-order/zigzag/leaf/internal node 14词 + 限时 15 分钟光读不写拆 4 道树题",
      "【急救第4课：特殊树高频术语】精背 complete binary tree / BST / AVL / min-heap / max-heap / LCA / distinct keys 13词 + 判定题真题盲读",
      "【急救第5课：图论核心术语表】精背 undirected / connected component / clique / maximal clique / Hamiltonian / Eulerian / topological / articulation point 15词",
      "【审题提速第6课：排名与多级排序】精读 The Best Rank (1012) / PAT Ranking (1025) 原文，训练『用笔画 1-2-3 排序优先级箭头』法",
      "【审题提速第7课：模拟业务长题干跳读】训练『跳过前两段背景故事 → 直奔 Input/Output 抓变量范围 → 对照 Sample 反推公式』三步法",
      "【审题提速第8课：数学与进制术语】精背 radix / prime / palindromic / rational numerator-denominator / product-sum / round 12词",
      "【全卷盲读第9课】任取 4 道未见过的近届真题（1140-1155），严格限时 16 分钟写出中文题意、数据范围与坑点清单并核对",
      "【全卷盲读第10课】复盘词库中所有『未掌握』红标词汇，做到看英文 1 秒反应对应 Python 数据结构",
      "【全卷盲读第11课】近届图论长题面（1154/1163/1175）精读，识别 voucher / Dijkstra sequence / coloring 考点映射",
      "【全卷盲读第12课】特判输出词默写自测（Impossible / None / NO / Not Unique / Error: ...），杜绝大小写和句号扣分",
      "【考场节奏第13课】全真套卷 1（1164-1167）开场前 15 分钟通读全卷 4 题并排定开题顺序实战",
      "【考场节奏第14课】全真套卷 2（1168-1171）无词典纯英文限时 3 小时实战检验",
      "【考场节奏第15课】全真套卷 3（1172-1175）无词典纯英文限时 3 小时实战检验",
      "【考场节奏第16课】最新套卷 4（1176-1179）无词典纯英文限时 3 小时全真压轴模考",
      "【考前收官第17课】最后过一遍 8 大生死句式速查卡与 63 核心词错词本，保持满分语感上考场",
    ];

    const usedInPlan = new Set([...acIds]);
    const pickFromPool = (pool, count) => {
      const picked = [];
      for (const id of pool) {
        if (!usedInPlan.has(id) && this.problemMap.has(id)) {
          picked.push(id);
          usedInPlan.add(id);
          if (picked.length >= count) return picked;
        }
      }
      // Fallback: pick unsolved problems from same category or recent problems
      for (const p of this.problems) {
        if (!usedInPlan.has(p.id) && p.pythonStrategy !== "tight_limit") {
          picked.push(p.id);
          usedInPlan.add(p.id);
          if (picked.length >= count) return picked;
        }
      }
      return picked;
    };

    const mockSets = [
      { title: "全真限时模考 #1（2022 经典卷 1164–1167，限时 180 分钟）", ids: ["1164", "1165", "1166", "1167"] },
      { title: "全真限时模考 #2（进阶卷 1168–1171，限时 180 分钟）", ids: ["1168", "1169", "1170", "1171"] },
      { title: "全真限时模考 #3（高分决胜卷 1172–1175，限时 180 分钟）", ids: ["1172", "1173", "1174", "1175"] },
      { title: "全真压轴模考 #4（最新真题卷 1176–1179，限时 180 分钟）", ids: ["1176", "1177", "1178", "1179"] },
    ];

    const planDays = Math.min(daysLeft, 30);
    const mockCount = planDays >= 14 ? 4 : planDays >= 8 ? 2 : 1;
    const coreDays = Math.max(1, planDays - mockCount - (planDays >= 10 ? 1 : 0));

    const schedule = [];
    for (let i = 0; i < planDays; i++) {
      const d = new Date(today.getTime() + i * 86400000);
      const dateStr = d.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
      let milestone = null;
      if (dateStr === "2026-12-19") milestone = "🚨 今日 23:59 PAT 冬季考试报名截止！务必确认官网报名缴费与 OMS 客户端双机位自检完成";
      if (dateStr === "2026-12-25") milestone = "🎯 考前最后一天：严禁熬夜啃偏题，检查证件、OMS 监考环境，22:30 前入睡";

      const enTask = englishDailyCurriculum[Math.min(i, englishDailyCurriculum.length - 1)];

      if (i < coreDays) {
        const track = tracks[i % tracks.length];
        const tpl = this.templateMap.get(track.tplId);
        const pids = pickFromPool(track.pool, probsPerDay);
        schedule.push({
          dayIndex: i + 1,
          date: dateStr,
          phase: track.phase,
          englishTask: enTask,
          algoFocus: track.focus,
          templateId: track.tplId,
          templateTitle: tpl ? tpl.title : track.focus,
          problemIds: pids,
          milestone,
          blocks: [
            {
              slot: `时段 1 (${hEn}h)`,
              title: "PAT 英语审题破冰",
              detail: enTask,
            },
            {
              slot: `时段 2 (${hTpl}h)`,
              title: "核心模板理解与盲敲",
              detail: `精研并脱稿手敲「${tpl ? tpl.title : track.focus}」，吃透边界条件与 Python 防超时写法`,
            },
            {
              slot: `时段 3 (${hPractice}h)`,
              title: "Python 3 真题限时连刷",
              detail: `独立纯英文读题 + 本地沙箱完成 ${pids.join("、")}（每题卡壳超 35 分钟立刻看思路再关掉重写）`,
            },
            {
              slot: `时段 4 (${hReview}h)`,
              title: "卡常复盘与打卡重排",
              detail: "检查今日代码是否含慢速 input()/递归爆栈隐患，在英语词库勾选今日已掌握词并提交打卡",
            },
          ],
        });
      } else if (planDays >= 10 && i === planDays - 1) {
        schedule.push({
          dayIndex: i + 1,
          date: dateStr,
          phase: "第四阶段：考前封板与稳态保温",
          englishTask: enTask,
          algoFocus: "12 套 Python3 核心模板盲敲默写 + 错题重过 + 考场骗分清单核对",
          templateId: "tpl_io_guard",
          templateTitle: "01. PAT Python3 快读与全局防坑底座（必背）",
          problemIds: ["1020", "1074", "1151"],
          milestone: milestone || "✨ 明日 13:30 正式开考！牢记：先花 15 分钟通读 4 题，保住前 70 分基本盘再冲压轴 30 分！",
          blocks: [
            { slot: `时段 1 (${hEn}h)`, title: "8 大生死句式终极核查", detail: enTask },
            { slot: `时段 2 (${hTpl}h)`, title: "核心模板脱稿速默", detail: "空白编辑器 40 分钟内盲敲快读底座、静态链表、树遍历还原、Dijkstra 四大必考模板" },
            { slot: `时段 3 (${hPractice}h)`, title: "历史错题快速二刷", detail: "重做此前标记为『攻克中 / 卡常待复盘』的题目，不做任何新偏题" },
            { slot: `时段 4 (${hReview}h)`, title: "考场设备与心态就绪", detail: "确认双机位监控、证件、草稿纸就绪，早睡蓄力" },
          ],
        });
      } else {
        const mIdx = (i - coreDays) % mockSets.length;
        const mSet = mockSets[mIdx];
        schedule.push({
          dayIndex: i + 1,
          date: dateStr,
          phase: "第四阶段：全真 3h 限时套卷冲刺",
          englishTask: enTask,
          algoFocus: mSet.title,
          templateId: "tpl_dijkstra",
          templateTitle: "10. Dijkstra 多标尺最短路与路径统计（heapq 堆优化）",
          problemIds: mSet.ids,
          milestone,
          blocks: [
            { slot: "考前热身 (0.5h)", title: "速览英语排雷清单", detail: "快速过一遍破平局、%05d、特判无解词清单，清空杂念进入考场状态" },
            { slot: "全真模考 (3.0h)", title: mSet.title, detail: "严格按照 13:30–16:30 正式冬考时间段闭卷计时！禁用翻译软件，按 20→25→25→30 节奏拿满每一个测试点分" },
            { slot: `深度拆解 (${Math.max(1.5, Math.round((dailyHours - 4.5) * 10) / 10)}h)`, title: "逐题复盘失分点", detail: "区分『英文审题漏条件』与『算法/Python常数卡点』，补全未满分题目至 100 分 AC" },
            { slot: "晚间沉淀 (1.0h)", title: "记录模考分并校准计划", detail: "在工作台打卡填入今日模考总分，自动更新考场预测曲线" },
          ],
        });
      }
    }

    return {
      today: todayStr,
      examDate: state.examDate,
      daysLeft,
      dailyHours,
      remainingHours,
      acCount: acIds.size,
      learningCount: learningIds.size,
      masteredWordsCount,
      totalCoreWords,
      englishEffectiveScore: currentEn,
      algoEffectiveScore: currentAlgo,
      currentPredictedScore,
      examDayPredictedScore,
      hoursNeededFor85,
      hoursNeededFor90,
      hoursNeededFor95,
      timeboxSummary: { hEn, hTpl, hPractice, hReview, probsPerDay },
      diagnosticInsights: this.buildDiagnosticInsights(),
      schedule,
    };
  }

  getBootstrap() {
    const compactProblems = this.problems.map((p) => ({
      id: p.id,
      title: p.title,
      score: p.score,
      timeLimitMs: p.timeLimitMs,
      memoryLimitKb: p.memoryLimitKb,
      acceptCount: p.acceptCount,
      submitCount: p.submitCount,
      passRate: p.passRate,
      primaryCategory: p.primaryCategory,
      algoTags: p.algoTags,
      templateId: p.templateId,
      pythonStrategy: p.pythonStrategy,
      pythonTip: p.pythonTip,
      hasPythonSolution: Boolean(p.solutions?.python3),
      sampleCount: p.sampleCases?.length || 0,
      isRecentExam: p.isRecentExam,
      summaryZh: p.summaryZh,
    }));
    return {
      problems: compactProblems,
      algoAnalysis: this.algoAnalysis,
      englishAnalysis: this.englishAnalysis,
      diagnostic: this.diagnostic,
      userState: this.userState,
      adaptivePlan: this.buildAdaptivePlan(),
    };
  }

  getProblemDetail(pid) {
    const p = this.problemMap.get(String(pid).trim());
    if (!p) return null;
    return {
      problem: p,
      template: this.templateMap.get(p.templateId) || null,
      userRecord: this.userState.problemRecords?.[p.id] || { status: "todo", note: "", draftCode: "" },
    };
  }

  submitDiagnostic(answers = {}) {
    let enCorrect = 0, enTotal = 0, algoCorrect = 0, algoTotal = 0;
    const details = [];
    for (const q of this.diagnostic.questions) {
      const picked = answers[q.id];
      const ok = Number(picked) === q.answerIndex;
      if (q.dimension === "english") {
        enTotal++;
        if (ok) enCorrect++;
      } else {
        algoTotal++;
        if (ok) algoCorrect++;
      }
      details.push({ id: q.id, picked, answerIndex: q.answerIndex, correct: ok });
    }
    const englishScore = Math.round((enCorrect / Math.max(1, enTotal)) * 100);
    const algoScore = Math.round((algoCorrect / Math.max(1, algoTotal)) * 100);
    const totalScore = Math.round(englishScore * 0.4 + algoScore * 0.6);

    let tierLabel = "D 档（基础起步层）";
    if (totalScore >= 85) tierLabel = "A 档（冲刺满分 / Top 15 种子层）";
    else if (totalScore >= 65) tierLabel = "B 档（稳九望百进阶层）";
    else if (totalScore >= 40) tierLabel = "C 档（算法有底但需英语/专题破冰层）";

    let recommendedBlocker = "none";
    if (englishScore < 60) recommendedBlocker = "english_slow";
    else if (algoScore < 60) recommendedBlocker = "tree_recursion";

    this.userState.diagnosticResult = {
      submittedAt: new Date().toISOString(),
      englishScore,
      algoScore,
      totalScore,
      tierLabel,
      answers,
      details,
    };
    this.userState.activeBlocker = recommendedBlocker;
    this.saveState();
    return { userState: this.userState, adaptivePlan: this.buildAdaptivePlan() };
  }

  updateProgress(body = {}) {
    if (body.problemId) {
      const pid = String(body.problemId).trim();
      const prev = this.userState.problemRecords[pid] || {};
      this.userState.problemRecords[pid] = {
        ...prev,
        status: body.status ?? prev.status ?? "todo",
        note: body.note ?? prev.note ?? "",
        draftCode: body.draftCode ?? prev.draftCode ?? "",
        updatedAt: new Date().toISOString(),
      };
    }
    if (typeof body.toggleWord === "string") {
      const set = new Set(this.userState.masteredWords || []);
      if (set.has(body.toggleWord)) set.delete(body.toggleWord);
      else set.add(body.toggleWord);
      this.userState.masteredWords = [...set];
    }
    if (Array.isArray(body.addMasteredWords)) {
      const set = new Set(this.userState.masteredWords || []);
      for (const w of body.addMasteredWords) {
        if (typeof w === "string" && w.trim()) set.add(w.trim());
      }
      this.userState.masteredWords = [...set];
    }
    if (body.planSettings) {
      const ps = body.planSettings;
      if (ps.examDate) this.userState.examDate = ps.examDate;
      if (ps.dailyHours) this.userState.dailyHours = Math.max(1, Math.min(14, Number(ps.dailyHours)));
      if (ps.targetScore) this.userState.targetScore = Math.max(60, Math.min(100, Number(ps.targetScore)));
      if (ps.activeBlocker) this.userState.activeBlocker = ps.activeBlocker;
    }
    this.saveState();
    return { userState: this.userState, adaptivePlan: this.buildAdaptivePlan() };
  }

  recordCheckin(body = {}) {
    const entry = {
      id: `chk_${Date.now()}`,
      date: body.date || new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" }),
      hours: Number(body.hours || this.userState.dailyHours || 8),
      solvedIds: Array.isArray(body.solvedIds) ? body.solvedIds : [],
      blocker: body.blocker || this.userState.activeBlocker || "none",
      note: body.note || "",
      mockScore: body.mockScore !== undefined && body.mockScore !== "" && body.mockScore !== null ? Number(body.mockScore) : null,
      createdAt: new Date().toISOString(),
    };
    for (const pid of entry.solvedIds) {
      const clean = String(pid).trim();
      if (this.problemMap.has(clean)) {
        const prev = this.userState.problemRecords[clean] || {};
        this.userState.problemRecords[clean] = { ...prev, status: "ac_python", updatedAt: new Date().toISOString() };
      }
    }
    if (Array.isArray(body.masteredWords)) {
      const set = new Set(this.userState.masteredWords || []);
      for (const w of body.masteredWords) {
        if (typeof w === "string" && w.trim()) set.add(w.trim());
      }
      this.userState.masteredWords = [...set];
    }
    if (body.blocker) this.userState.activeBlocker = body.blocker;
    if (body.dailyHours) this.userState.dailyHours = Math.max(1, Math.min(14, Number(body.dailyHours)));
    this.userState.checkins = [entry, ...(this.userState.checkins || [])].slice(0, 90);
    this.saveState();
    return { userState: this.userState, adaptivePlan: this.buildAdaptivePlan() };
  }

  analyzePythonRisks(code, problem) {
    const warnings = [];
    if (/\binput\s*\(/.test(code) && !/sys\.stdin/.test(code) && (problem?.timeLimitMs || 400) <= 250) {
      warnings.push("本题时限较紧 (<=250ms)：检测到使用 input() 而未用 sys.stdin.read() 快读，大数据测试点易超时 (TLE)。");
    }
    if (/def\s+\w+\([^)]*\):[\s\S]*?\b\w+\(/.test(code) && !/setrecursionlimit/.test(code)) {
      warnings.push("如包含树/图 DFS 递归调用，建议加上 sys.setrecursionlimit(30000)，防止退化链触发非零返回 (NZEC)。");
    }
    if (/\bround\s*\(/.test(code)) {
      warnings.push("Python 内置 round() 为银行家舍入 (round(2.5)==2)，PAT 四舍五入请用 int(x + 0.5) 或标准十进制进位。");
    }
    return warnings;
  }

  async _runSingleCase(code, stdinText, timeoutMs = 2500) {
    const tmpFile = path.join(os.tmpdir(), `dsh_pat_py_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2)}.py`);
    await fsp.writeFile(tmpFile, code, "utf8");
    const started = performance.now();
    return new Promise((resolve) => {
      const child = spawn(this.pythonBin, ["-I", tmpFile], {
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      });
      let stdout = "";
      let stderr = "";
      let killedByTimeout = false;

      const timer = setTimeout(() => {
        killedByTimeout = true;
        child.kill("SIGKILL");
      }, timeoutMs);

      child.stdout.on("data", (d) => {
        if (stdout.length < 200000) stdout += d.toString("utf8");
      });
      child.stderr.on("data", (d) => {
        if (stderr.length < 100000) stderr += d.toString("utf8");
      });
      child.on("error", async (err) => {
        clearTimeout(timer);
        await fsp.unlink(tmpFile).catch(() => {});
        resolve({ exitCode: -1, stdout: "", stderr: err.message, elapsedMs: Math.round(performance.now() - started), timedOut: false });
      });
      child.on("close", async (exitCode) => {
        clearTimeout(timer);
        await fsp.unlink(tmpFile).catch(() => {});
        resolve({
          exitCode: exitCode ?? -1,
          stdout,
          stderr,
          elapsedMs: Math.round(performance.now() - started),
          timedOut: killedByTimeout,
        });
      });

      child.stdin.on("error", () => {});
      child.stdin.write(stdinText || "");
      child.stdin.end();
    });
  }

  async runPythonOnProblem({ problemId, code, customInput }) {
    const prob = this.problemMap.get(String(problemId || "").trim());
    const warnings = this.analyzePythonRisks(code, prob);
    const normStrict = (s) => String(s || "").replace(/\r\n/g, "\n").trimEnd();
    const normLoose = (s) =>
      String(s || "")
        .replace(/\r\n/g, "\n")
        .split("\n")
        .map((l) => l.trimEnd())
        .join("\n")
        .trim();

    if (typeof customInput === "string" && customInput.length > 0) {
      const r = await this._runSingleCase(code, customInput, 2500);
      return {
        mode: "custom",
        warnings,
        results: [
          {
            label: "自定义测试输入",
            verdict: r.timedOut ? "TLE" : r.exitCode !== 0 ? "NZEC" : "DONE",
            elapsedMs: r.elapsedMs,
            actual: normStrict(r.stdout),
            expected: null,
            stderr: r.stderr.trim(),
          },
        ],
      };
    }

    const cases = prob?.sampleCases || [];
    const results = [];
    for (const sc of cases) {
      const r = await this._runSingleCase(code, sc.input, 2500);
      const actualStrict = normStrict(r.stdout);
      const expectedStrict = normStrict(sc.output);
      let verdict = "WA";
      if (r.timedOut) verdict = "TLE";
      else if (r.exitCode !== 0) verdict = "NZEC";
      else if (actualStrict === expectedStrict) verdict = "AC";
      else if (normLoose(r.stdout) === normLoose(sc.output)) verdict = "PE";
      results.push({
        label: sc.label,
        verdict,
        elapsedMs: r.elapsedMs,
        timeLimitMs: prob?.timeLimitMs || 400,
        actual: actualStrict,
        expected: expectedStrict,
        stderr: r.stderr.trim(),
      });
    }
    return { mode: "samples", warnings, results };
  }
}
