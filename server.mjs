import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data", "processed");
const PUBLIC_DIR = path.join(__dirname, "public");
const USER_STATE_PATH = path.join(__dirname, "data", "user_progress.json");

const BUNDLED_PYTHON = "C:\\Users\\26574\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe";
const PYTHON_EXE = fs.existsSync(BUNDLED_PYTHON) ? BUNDLED_PYTHON : "python";
const PORT = Number(process.env.PORT || 5488);

// Load processed corpus & analysis once in memory
const problems = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "pat_problems_179.json"), "utf8"));
const problemById = new Map(problems.map((p) => [p.id, p]));
const algoAnalysis = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "pat_algo_analysis.json"), "utf8"));
const englishAnalysis = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "pat_english_analysis.json"), "utf8"));
const diagnostic = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "pat_diagnostic.json"), "utf8"));
const templateById = new Map(algoAnalysis.pythonTemplates.map((t) => [t.id, t]));

const DEFAULT_STATE = {
  examDate: "2026-12-26",
  dailyHours: 3.5,
  targetScore: 92,
  activeBlocker: "none",
  diagnosticResult: null, // { takenAt, englishScore, algoScore, totalScore, answers, tierLabel }
  problemRecords: {}, // { "1001": { status: "ac_python"|"learning"|"review_tle"|"todo", draftCode: "", note: "", updatedAt: "" } }
  masteredWords: [],
  checkins: [], // [{ date, hours, solvedIds, mockScore, blocker, note, createdAt }]
};

function loadUserState() {
  if (!fs.existsSync(USER_STATE_PATH)) {
    fs.writeFileSync(USER_STATE_PATH, JSON.stringify(DEFAULT_STATE, null, 2), "utf8");
    return structuredClone(DEFAULT_STATE);
  }
  try {
    const raw = JSON.parse(fs.readFileSync(USER_STATE_PATH, "utf8"));
    return { ...structuredClone(DEFAULT_STATE), ...raw };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function saveUserState(state) {
  fs.writeFileSync(USER_STATE_PATH, JSON.stringify(state, null, 2), "utf8");
}

function scanPythonPatRisks(code, problem) {
  const warnings = [];
  const tl = problem?.timeLimitMs || 400;
  if (/\binput\s*\(/.test(code) && (tl <= 250 || /10\^5|100,000|100000/.test(problem?.contentEn || ""))) {
    warnings.push(`检测到使用了 input()，而本题时限仅 ${tl}ms（大数据规模）。在 PTA 极易触发「运行超时」，强烈建议改用 sys.stdin.read().split() 批量快读！`);
  }
  const fnDefs = [...code.matchAll(/def\s+([a-zA-Z_]\w*)\s*\(/g)].map((m) => m[1]);
  const hasRecursion = fnDefs.some((fn) => {
    const bodyIdx = code.indexOf(`def ${fn}`);
    const after = code.slice(bodyIdx + 4 + fn.length);
    return new RegExp(`\\b${fn}\\s*\\(`).test(after);
  });
  if (hasRecursion && !/setrecursionlimit/.test(code)) {
    warnings.push("检测到递归函数调用，但未设置 sys.setrecursionlimit(30000)。当二叉树/图退化为长度 >1000 的单链时，PTA 会报「非零返回 (RecursionError)」！");
  }
  if (/\bround\s*\(/.test(code)) {
    warnings.push("检测到 Python 内置 round()：注意 Python3 采用「四舍六入五成双」（round(2.5) == 2），PAT 题目四舍五入请改用 int(x + 0.5) 或 Decimal！");
  }
  if (/class\s+\w+/.test(code) && problem?.primaryCategory === "静态链表与线性结构") {
    warnings.push("静态链表题（N<=10^5）在 Python 中创建 10 万个 class 对象开销极大，建议改用平铺数组 val = [0]*100005, nxt = [-1]*100005！");
  }
  return warnings;
}

function runPythonCode(code, inputStr, timeoutMs = 3500) {
  return new Promise((resolve) => {
    const start = performance.now();
    const child = spawn(PYTHON_EXE, ["-c", code], {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    let killed = false;

    const timer = setTimeout(() => {
      killed = true;
      child.kill();
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      if (stdout.length < 200_000) stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      if (stderr.length < 100_000) stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ exitCode: -1, stdout: "", stderr: err.message, elapsedMs: Math.round(performance.now() - start), timedOut: false });
    });
    child.on("close", (exitCode) => {
      clearTimeout(timer);
      resolve({
        exitCode: exitCode ?? -1,
        stdout,
        stderr,
        elapsedMs: Math.round(performance.now() - start),
        timedOut: killed,
      });
    });

    child.stdin.write(inputStr || "");
    child.stdin.end();
  });
}

function computeAdaptivePlan(state) {
  const todayStr = "2026-12-09";
  const today = new Date(`${todayStr}T00:00:00+08:00`);
  const exam = new Date(`${state.examDate || "2026-12-26"}T00:00:00+08:00`);
  const rawDays = Math.max(1, Math.round((exam - today) / 86_400_000));
  const daysLeft = Math.min(120, rawDays);

  const diag = state.diagnosticResult;
  const baseEn = diag ? diag.englishScore : 60;
  const baseAlgo = diag ? diag.algoScore : 55;

  const records = state.problemRecords || {};
  const acIds = new Set(Object.entries(records).filter(([, r]) => r.status === "ac_python").map(([id]) => id));
  const learningIds = new Set(Object.entries(records).filter(([, r]) => r.status === "learning" || r.status === "review_tle").map(([id]) => id));
  const totalWords = englishAnalysis.lexiconModules.reduce((acc, m) => acc + m.count, 0);
  const masteredCount = (state.masteredWords || []).length;

  // Dynamic current score estimation (0~100)
  const enEffective = Math.min(100, baseEn + (masteredCount / Math.max(1, totalWords)) * 28);
  const algoGain = Math.min(48, acIds.size * 0.75 + learningIds.size * 0.25);
  const currentRaw = Math.round(
    Math.min(98, (baseAlgo * 0.58 + algoGain) * (0.72 + 0.28 * (enEffective / 100)))
  );

  // Projected score based on remaining total study hours
  const remainingHours = Math.round(daysLeft * (Number(state.dailyHours) || 3.5) * 10) / 10;
  const potentialGain = Math.round(38 * (1 - Math.exp(-remainingHours / 42)));
  const projectedScore = Math.min(100, Math.max(currentRaw + 4, Math.round(currentRaw + potentialGain * ((100 - currentRaw) / 55))));

  // Hours milestones to reach 80 / 90 / 95+
  const hoursTo = (goal) => {
    if (currentRaw >= goal) return 0;
    const gap = goal - currentRaw;
    return Math.max(8, Math.round(gap * 1.45));
  };

  // Phase ordering of problems adapted to activeBlocker & diagnostic
  const stageGroups = {
    foundation: ["数学、素数、进制与大数分数", "模拟与字符串处理", "哈希表与集合映射", "排序与多关键字统计"],
    linearGreedy: ["静态链表与线性结构", "贪心、二分与双指针"],
    trees: ["二叉树与多叉树遍历建树", "BST、AVL、完全二叉树与堆"],
    graphsBoss: ["图论：连通性、并查集与性质判定", "图论：最短路与拓扑排序", "搜索回溯与剪枝 (DFS/BFS)", "动态规划与树状数组高阶结构"],
  };

  let orderedCategories = [
    ...stageGroups.foundation,
    ...stageGroups.linearGreedy,
    ...stageGroups.trees,
    ...stageGroups.graphsBoss,
  ];

  if (state.activeBlocker === "tree_recursion") {
    orderedCategories = [...stageGroups.trees, ...stageGroups.linearGreedy, ...stageGroups.foundation, ...stageGroups.graphsBoss];
  } else if (state.activeBlocker === "graph_dijkstra") {
    orderedCategories = ["图论：连通性、并查集与性质判定", "图论：最短路与拓扑排序", ...stageGroups.trees, ...stageGroups.linearGreedy, ...stageGroups.foundation, "搜索回溯与剪枝 (DFS/BFS)", "动态规划与树状数组高阶结构"];
  } else if (state.activeBlocker === "python_tle") {
    orderedCategories = ["静态链表与线性结构", "排序与多关键字统计", "动态规划与树状数组高阶结构", ...stageGroups.trees, ...stageGroups.graphsBoss, "哈希表与集合映射", "贪心、二分与双指针", "数学、素数、进制与大数分数", "模拟与字符串处理"];
  } else if (baseAlgo >= 80) {
    // High baseline: jump straight to high-value 25/30pt modules!
    orderedCategories = [...stageGroups.linearGreedy, ...stageGroups.trees, ...stageGroups.graphsBoss, ...stageGroups.foundation];
  }

  // Build prioritized un-AC'd problem queue (must-practice first, then recent exams, then high pass-rate)
  const mustSet = new Set(algoAnalysis.categories.flatMap((c) => c.mustPracticeIds));
  const candidatePool = [];
  for (const cat of orderedCategories) {
    const inCat = problems
      .filter((p) => p.primaryCategory === cat && !acIds.has(p.id))
      .sort((a, b) => {
        const ma = mustSet.has(a.id) ? 0 : 1;
        const mb = mustSet.has(b.id) ? 0 : 1;
        if (ma !== mb) return ma - mb;
        if (a.isRecentExam !== b.isRecentExam) return a.isRecentExam ? -1 : 1;
        return b.passRate - a.passRate;
      });
    candidatePool.push(...inCat.slice(0, 6));
  }

  // Mock exam sets for final 3 days (recent official 4-problem papers: 20+25+25+30=100)
  const mockPapers = [
    { name: "全真模考卷 A（最新真题套卷 1176–1179）", ids: ["1176", "1177", "1178", "1179"] },
    { name: "全真模考卷 B（近届真题套卷 1172–1175）", ids: ["1172", "1173", "1174", "1175"] },
    { name: "全真模考卷 C（经典区分度套卷 1168–1171）", ids: ["1168", "1169", "1170", "1171"] },
  ];

  const probsPerDay = Math.max(2, Math.min(5, Math.round((Number(state.dailyHours) || 3.5) * 0.95)));
  const enMinutes = state.activeBlocker === "english_slow" || enEffective < 68 ? 40 : 20;
  const wordsPerDay = Math.max(5, Math.ceil((totalWords - masteredCount) / Math.max(4, daysLeft - 2)));

  const schedule = [];
  let cursor = 0;
  const mockDays = daysLeft >= 10 ? 3 : (daysLeft >= 5 ? 2 : 1);

  for (let d = 0; d < Math.min(daysLeft, 30); d++) {
    const dt = new Date(today.getTime() + d * 86_400_000);
    const dateIso = dt.toISOString().slice(0, 10);
    const isRegDeadline = dateIso === "2026-12-19";
    const mockIdx = d - (Math.min(daysLeft, 30) - mockDays);

    if (mockIdx >= 0 && mockIdx < mockPapers.length) {
      const mp = mockPapers[mockIdx];
      schedule.push({
        dayIndex: d + 1,
        date: dateIso,
        phase: "全真限时模考与查漏",
        englishTask: `考前速刷 8 大生死规范句式 + 限时 15 分钟通读整套 4 题英文题干`,
        algoFocus: mp.name,
        problemIds: mp.ids,
        milestone: d === Math.min(daysLeft, 30) - 1 ? "考前检查 OMS 客户端双机位 & 默写 Python3 快读防坑底座" : "严格按 180 分钟计时，练熟 Q4 压轴题拿部分分策略",
      });
    } else {
      const todaysProbs = candidatePool.slice(cursor, cursor + probsPerDay);
      cursor += probsPerDay;
      const focusCats = [...new Set(todaysProbs.map((p) => p.primaryCategory))].join(" + ") || "错题二刷与模板默写";
      schedule.push({
        dayIndex: d + 1,
        date: dateIso,
        phase: d < 3 ? "底座建立与高频送分锁死" : (d < Math.floor(daysLeft * 0.65) ? "树图核心与 Python 卡常攻坚" : "30分压轴突破与变形题强化"),
        englishTask: `精背 ${wordsPerDay} 个 PAT 高频术语（${enMinutes} 分钟）+ 标注今日真题中的破平局/无解输出句`,
        algoFocus: focusCats,
        problemIds: todaysProbs.map((p) => p.id),
        milestone: isRegDeadline
          ? "⚠️ 今日 23:59 为 2026 PAT 冬季考试报名截止日（patest.cn）！务必确认报名与 OMS 自测完成！"
          : (d === 0 ? "先完成 10 题摸底测试 → 跑通模板 01（Python 快读底座）与模板 04（静态链表平铺数组）" : ""),
      });
    }
  }

  return {
    today: todayStr,
    examDate: state.examDate || "2026-12-26",
    daysLeft: rawDays,
    remainingHours,
    acCount: acIds.size,
    learningCount: learningIds.size,
    masteredWordsCount: masteredCount,
    totalCoreWords: totalWords,
    englishEffectiveScore: Math.round(enEffective),
    currentPredictedScore: currentRaw,
    examDayPredictedScore: projectedScore,
    hoursNeededFor85: hoursTo(85),
    hoursNeededFor90: hoursTo(90),
    hoursNeededFor95: hoursTo(95),
    activeBlocker: state.activeBlocker,
    schedule,
  };
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk.toString("utf8");
      if (raw.length > 2_000_000) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

const MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const pathname = url.pathname;

    if (req.method === "GET" && pathname === "/api/bootstrap") {
      const state = loadUserState();
      const plan = computeAdaptivePlan(state);
      const problemsLite = problems.map((p) => ({
        id: p.id,
        title: p.title,
        score: p.score,
        timeLimitMs: p.timeLimitMs,
        passRate: p.passRate,
        difficulty: p.difficulty,
        isRecentExam: p.isRecentExam,
        primaryCategory: p.primaryCategory,
        algoTags: p.algoTags,
        pythonStrategy: p.pythonStrategy,
        pythonTemplateId: p.pythonTemplateId,
        hasPythonSolution: Boolean(p.solutions.python3),
        summaryZh: p.summaryZh,
      }));
      return sendJson(res, 200, {
        algoAnalysis,
        englishAnalysis,
        diagnostic,
        problems: problemsLite,
        userState: state,
        adaptivePlan: plan,
      });
    }

    if (req.method === "GET" && pathname.startsWith("/api/problem/")) {
      const pid = pathname.split("/").pop();
      const prob = problemById.get(pid);
      if (!prob) return sendJson(res, 404, { error: "未找到该题目" });
      const state = loadUserState();
      return sendJson(res, 200, {
        problem: prob,
        template: templateById.get(prob.pythonTemplateId) || null,
        userRecord: state.problemRecords?.[pid] || { status: "todo", draftCode: "", note: "" },
      });
    }

    if (req.method === "POST" && pathname === "/api/run-python") {
      const body = await readJsonBody(req);
      const { problemId, code, customInput } = body;
      if (!code || !code.trim()) {
        return sendJson(res, 400, { error: "请先输入 Python 3 代码" });
      }
      const prob = problemById.get(problemId);
      const warnings = scanPythonPatRisks(code, prob);

      if (typeof customInput === "string" && customInput.length > 0) {
        const r = await runPythonCode(code, customInput);
        return sendJson(res, 200, {
          mode: "custom",
          warnings,
          results: [{
            label: "自定义测试输入",
            verdict: r.timedOut ? "TLE" : (r.exitCode !== 0 ? "NZEC" : "DONE"),
            elapsedMs: r.elapsedMs,
            input: customInput,
            expected: "",
            actual: r.stdout.replace(/\r\n/g, "\n"),
            stderr: r.stderr,
          }],
        });
      }

      const cases = prob?.sampleCases?.length ? prob.sampleCases : [{ label: "空输入自测", input: "", output: "" }];
      const results = [];
      for (const sc of cases) {
        const r = await runPythonCode(code, sc.input);
        const actualClean = r.stdout.replace(/\r\n/g, "\n").replace(/\n+$/, "");
        const expectedClean = (sc.output || "").replace(/\r\n/g, "\n").replace(/\n+$/, "");
        let verdict = "AC";
        if (r.timedOut) {
          verdict = "TLE";
        } else if (r.exitCode !== 0) {
          verdict = "NZEC";
        } else if (sc.output !== "" && actualClean !== expectedClean) {
          const normSpace = (s) => s.split("\n").map((l) => l.trim()).filter(Boolean).join("\n");
          verdict = normSpace(actualClean) === normSpace(expectedClean) ? "PE" : "WA";
        }
        results.push({
          label: sc.label,
          verdict,
          elapsedMs: r.elapsedMs,
          timeLimitMs: prob?.timeLimitMs || 400,
          input: sc.input,
          expected: expectedClean,
          actual: actualClean,
          stderr: r.stderr,
        });
      }
      return sendJson(res, 200, { mode: "samples", warnings, results });
    }

    if (req.method === "POST" && pathname === "/api/diagnostic") {
      const body = await readJsonBody(req);
      const answers = body.answers || {};
      let enScore = 0;
      let algoScore = 0;
      const details = diagnostic.questions.map((q) => {
        const picked = Number(answers[q.id]);
        const correct = picked === q.answerIndex;
        if (correct) {
          if (q.dimension === "english") enScore += 20;
          else algoScore += 20;
        }
        return { id: q.id, subSkill: q.subSkill, dimension: q.dimension, picked, answerIndex: q.answerIndex, correct };
      });
      const totalScore = Math.round((enScore + algoScore) / 2);
      const tierLabel = totalScore >= 80 ? "S 档（冲刺 95~100 满分档）" : (totalScore >= 50 ? "A 档（稳 82 冲 90+ 黄金档）" : "B 档（高频模块突击保 75~85 档）");

      const state = loadUserState();
      state.diagnosticResult = {
        takenAt: new Date().toISOString(),
        englishScore: enScore,
        algoScore,
        totalScore,
        tierLabel,
        answers,
        details,
      };
      // Automatically set activeBlocker from weakest dimension if none chosen yet
      if (enScore < algoScore - 15) state.activeBlocker = "english_slow";
      else if (!details.find((d) => d.id === "py_q6")?.correct || !details.find((d) => d.id === "py_q7")?.correct) state.activeBlocker = "python_tle";
      else if (!details.find((d) => d.id === "py_q8")?.correct) state.activeBlocker = "tree_recursion";
      else if (!details.find((d) => d.id === "py_q9")?.correct) state.activeBlocker = "graph_dijkstra";

      saveUserState(state);
      return sendJson(res, 200, { userState: state, adaptivePlan: computeAdaptivePlan(state) });
    }

    if (req.method === "POST" && pathname === "/api/progress") {
      const body = await readJsonBody(req);
      const state = loadUserState();
      if (body.problemId) {
        const prev = state.problemRecords[body.problemId] || { status: "todo", draftCode: "", note: "" };
        state.problemRecords[body.problemId] = {
          ...prev,
          ...(body.status !== undefined ? { status: body.status } : {}),
          ...(body.draftCode !== undefined ? { draftCode: body.draftCode } : {}),
          ...(body.note !== undefined ? { note: body.note } : {}),
          updatedAt: new Date().toISOString(),
        };
      }
      if (body.toggleWord) {
        const set = new Set(state.masteredWords || []);
        if (set.has(body.toggleWord)) set.delete(body.toggleWord);
        else set.add(body.toggleWord);
        state.masteredWords = [...set];
      }
      if (body.planSettings) {
        if (body.planSettings.examDate) state.examDate = body.planSettings.examDate;
        if (body.planSettings.dailyHours) state.dailyHours = Number(body.planSettings.dailyHours);
        if (body.planSettings.targetScore) state.targetScore = Number(body.planSettings.targetScore);
        if (body.planSettings.activeBlocker !== undefined) state.activeBlocker = body.planSettings.activeBlocker;
      }
      saveUserState(state);
      return sendJson(res, 200, { userState: state, adaptivePlan: computeAdaptivePlan(state) });
    }

    if (req.method === "POST" && pathname === "/api/checkin") {
      const body = await readJsonBody(req);
      const state = loadUserState();
      const solvedIds = (body.solvedIds || [])
        .map((s) => String(s).trim())
        .filter((id) => problemById.has(id));
      for (const id of solvedIds) {
        const prev = state.problemRecords[id] || { status: "todo", draftCode: "", note: "" };
        state.problemRecords[id] = { ...prev, status: "ac_python", updatedAt: new Date().toISOString() };
      }
      if (body.blocker) state.activeBlocker = body.blocker;
      if (body.dailyHours) state.dailyHours = Number(body.dailyHours);

      state.checkins.unshift({
        date: body.date || new Date().toISOString().slice(0, 10),
        hours: Number(body.hours || state.dailyHours),
        solvedIds,
        mockScore: body.mockScore !== "" && body.mockScore !== undefined ? Number(body.mockScore) : null,
        blocker: body.blocker || "none",
        note: body.note || "",
        createdAt: new Date().toISOString(),
      });
      saveUserState(state);
      return sendJson(res, 200, { userState: state, adaptivePlan: computeAdaptivePlan(state) });
    }

    // Serve static files
    let relPath = pathname === "/" ? "index.html" : pathname.slice(1);
    const fullPath = path.resolve(PUBLIC_DIR, relPath);
    if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not Found");
    }
    const ext = path.extname(fullPath);
    res.writeHead(200, { "Content-Type": MIME_MAP[ext] || "application/octet-stream", "Cache-Control": "no-store" });
    fs.createReadStream(fullPath).pipe(res);
  } catch (err) {
    sendJson(res, 500, { error: err.message || "Internal Server Error" });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`PAT-Advanced-Coach running at http://127.0.0.1:${PORT}`);
});
