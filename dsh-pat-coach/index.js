import { randomBytes } from "node:crypto";
import { PatCoachCore } from "./lib/core.js";

export const name = "pat-coach";
export const inject = {
  required: ["tools"],
  optional: ["webServer", "systemPrompt"],
};

const CAPABILITY_TOKEN = randomBytes(24).toString("hex");

function isIPv4Loopback(v4) {
  const parts = v4.split(".");
  return (
    parts.length === 4 &&
    parts[0] === "127" &&
    parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
  );
}

function isLoopbackAddress(address) {
  if (!address) return false;
  const norm = address.toLowerCase();
  if (norm === "::1") return true;
  if (norm.startsWith("::ffff:")) return isIPv4Loopback(norm.slice(7));
  return isIPv4Loopback(norm);
}

function isLoopbackHostname(hostname) {
  return hostname === "localhost" || hostname === "[::1]" || isIPv4Loopback(hostname);
}

function isTrustedLocalRequest(req) {
  if (!isLoopbackAddress(req.socket?.remoteAddress)) return false;
  if (req.headers["cf-connecting-ip"] !== undefined || req.headers["x-forwarded-for"] !== undefined) return false;
  const host = req.headers.host;
  if (typeof host !== "string") return false;
  let hostUrl;
  try {
    hostUrl = new URL("http://" + host);
  } catch {
    return false;
  }
  if (!isLoopbackHostname(hostUrl.hostname)) return false;
  if (req.headers["sec-fetch-site"] === "cross-site") return false;
  const origin = req.headers.origin;
  if (origin === undefined || origin === "null" || origin.startsWith("dsh-app://") || origin.startsWith("file://")) {
    return true;
  }
  try {
    return new URL(origin).host === hostUrl.host;
  } catch {
    return false;
  }
}

function sendJson(res, status, data) {
  const payload = Buffer.from(JSON.stringify(data), "utf8");
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(payload.length),
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function readBodyJson(req, maxBytes = 512 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("请求体超过限制"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function makeTextTool({ name: toolName, description, properties = {}, required = [], execute }) {
  return {
    name: toolName,
    description,
    parameters: {
      type: "object",
      properties,
      ...(required.length ? { required } : {}),
    },
    output: {
      schema: { type: "string" },
      render: (_, text) => [{ type: "text", text: String(text ?? "") }],
    },
    async execute(args) {
      return execute(args || {});
    },
  };
}

export function apply(ctx) {
  const core = new PatCoachCore();

  // 1. Mount loopback-fenced HTTP routes for the Desktop Sidebar React Workbench
  const webServer = typeof ctx.get === "function" ? ctx.get("webServer", false) : ctx.webServer;
  if (webServer && typeof webServer.register === "function") {
    const requireAuth = (req, res, requireWriteToken = false) => {
      if (!isTrustedLocalRequest(req)) {
        sendJson(res, 403, { error: "仅允许本机 DeepSeek Harness 客户端访问" });
        return false;
      }
      if (requireWriteToken && req.headers["x-pat-coach-token"] !== CAPABILITY_TOKEN) {
        sendJson(res, 403, { error: "写操作令牌校验未通过，请刷新面板重试" });
        return false;
      }
      return true;
    };

    const routes = [
      {
        method: "GET",
        path: "/api/dsh-pat-coach/bootstrap",
        handler: async (req, res) => {
          if (!requireAuth(req, res, false)) return;
          sendJson(res, 200, { ...core.getBootstrap(), writeToken: CAPABILITY_TOKEN });
        },
      },
      {
        method: "GET",
        path: "/api/dsh-pat-coach/problem",
        handler: async (req, res) => {
          if (!requireAuth(req, res, false)) return;
          const u = new URL(req.url || "/", "http://127.0.0.1");
          const pid = u.searchParams.get("id") || "";
          const detail = core.getProblemDetail(pid);
          if (!detail) return sendJson(res, 404, { error: `未找到题号 ${pid}` });
          sendJson(res, 200, detail);
        },
      },
      {
        method: "POST",
        path: "/api/dsh-pat-coach/diagnostic",
        handler: async (req, res) => {
          if (!requireAuth(req, res, true)) return;
          const body = await readBodyJson(req);
          sendJson(res, 200, core.submitDiagnostic(body.answers || {}));
        },
      },
      {
        method: "POST",
        path: "/api/dsh-pat-coach/progress",
        handler: async (req, res) => {
          if (!requireAuth(req, res, true)) return;
          const body = await readBodyJson(req);
          sendJson(res, 200, core.updateProgress(body));
        },
      },
      {
        method: "POST",
        path: "/api/dsh-pat-coach/checkin",
        handler: async (req, res) => {
          if (!requireAuth(req, res, true)) return;
          const body = await readBodyJson(req);
          sendJson(res, 200, core.recordCheckin(body));
        },
      },
      {
        method: "POST",
        path: "/api/dsh-pat-coach/run-python",
        handler: async (req, res) => {
          if (!requireAuth(req, res, true)) return;
          const body = await readBodyJson(req);
          if (!body.code || typeof body.code !== "string") {
            return sendJson(res, 400, { error: "代码不能为空" });
          }
          const out = await core.runPythonOnProblem({
            problemId: body.problemId,
            code: body.code,
            customInput: body.customInput,
          });
          sendJson(res, 200, out);
        },
      },
    ];

    ctx.effect(() => {
      const disposers = routes.map((r) => webServer.register(r));
      return () => {
        for (const d of disposers) d();
      };
    }, "pat-coach:routes");
  }

  // 2. Register 4 Agent Tools for conversational coaching & daily plan updates
  const toolsList = [
    makeTextTool({
      name: "pat_coach_status",
      description:
        "读取当前用户的 PAT 甲级（Python 3）备考状态、摸底诊断详情、剩余倒计时、今日与未来几天的四时段详细刷题与背词计划，以及预期考分。",
      properties: {
        days_preview: {
          type: "number",
          description: "返回未来多少天的详细课表（默认 7，最大 30）。",
        },
      },
      execute: async ({ days_preview }) => {
        const plan = core.buildAdaptivePlan();
        const limit = Math.max(1, Math.min(30, Number(days_preview) || 7));
        return JSON.stringify(
          {
            examDate: plan.examDate,
            daysLeft: plan.daysLeft,
            dailyHours: plan.dailyHours,
            remainingHours: plan.remainingHours,
            acCount: plan.acCount,
            masteredWords: `${plan.masteredWordsCount}/${plan.totalCoreWords}`,
            currentPredictedScore: plan.currentPredictedScore,
            examDayPredictedScore: plan.examDayPredictedScore,
            diagnosticInsights: plan.diagnosticInsights,
            upcomingSchedule: plan.schedule.slice(0, limit),
          },
          null,
          2
        );
      },
    }),
    makeTextTool({
      name: "pat_coach_checkin",
      description:
        "记录用户今日 PAT 甲级刷题打卡、新掌握的英文词汇、模考分数或调整每日学习时长/当前瓶颈，并实时重算剩余天数的冲刺计划。",
      properties: {
        hours: { type: "number", description: "今日实际投入学习小时数。" },
        solved_ids: {
          type: "array",
          items: { type: "string" },
          description: "今日已用 Python 3 AC 的 PAT 甲级题号列表，例如 ['1001', '1032']。",
        },
        mastered_words: {
          type: "array",
          items: { type: "string" },
          description: "今日新掌握的 PAT 核心英文术语列表。",
        },
        blocker: {
          type: "string",
          enum: ["none", "english_slow", "python_tle", "tree_recursion", "graph_dijkstra"],
          description: "最新优先攻坚短板（可选）。",
        },
        daily_hours: { type: "number", description: "更新未来每日可投入学习小时数（可选）。" },
        mock_score: { type: "number", description: "全真套卷模考得分（可选，0-100）。" },
        note: { type: "string", description: "今日复盘感悟或卡点备注。" },
      },
      execute: async (args) => {
        const { adaptivePlan } = core.recordCheckin({
          hours: args.hours,
          solvedIds: args.solved_ids,
          masteredWords: args.mastered_words,
          blocker: args.blocker,
          dailyHours: args.daily_hours,
          mockScore: args.mock_score,
          note: args.note,
        });
        return JSON.stringify(
          {
            message: "打卡已保存并实时重排剩余冲刺课表",
            acCount: adaptivePlan.acCount,
            masteredWords: `${adaptivePlan.masteredWordsCount}/${adaptivePlan.totalCoreWords}`,
            currentPredictedScore: adaptivePlan.currentPredictedScore,
            examDayPredictedScore: adaptivePlan.examDayPredictedScore,
            next3Days: adaptivePlan.schedule.slice(0, 3),
          },
          null,
          2
        );
      },
    }),
    makeTextTool({
      name: "pat_coach_get_problem",
      description:
        "按题号（1001–1179）查询 PAT 甲级英文原题、中文题意与思路、Python 3 考场策略提示、推荐 Python 模板与 AC 参考题解。",
      properties: {
        problem_id: { type: "string", description: "4位题号，如 '1020'、'1074'、'1176'。" },
      },
      required: ["problem_id"],
      execute: async ({ problem_id }) => {
        const d = core.getProblemDetail(problem_id);
        if (!d) return `未找到题号 ${problem_id}（有效范围 1001–1179）。`;
        return JSON.stringify(d, null, 2);
      },
    }),
    makeTextTool({
      name: "pat_coach_run_python",
      description:
        "在本机 Python 3 评测沙箱中针对指定 PAT 甲级题目的全部官方样例（或自定义输入）运行 Python 3 代码，返回 AC/PE/WA/TLE/NZEC 判定与卡常风险扫描。",
      properties: {
        problem_id: { type: "string", description: "4位题号，如 '1020'。" },
        code: { type: "string", description: "完整可运行的 Python 3 源代码。" },
        custom_input: { type: "string", description: "可选自定义标准输入；留空则自动测试该题全部官方样例。" },
      },
      required: ["problem_id", "code"],
      execute: async ({ problem_id, code, custom_input }) => {
        const res = await core.runPythonOnProblem({
          problemId: problem_id,
          code,
          customInput: custom_input,
        });
        return JSON.stringify(res, null, 2);
      },
    }),
  ];

  for (const t of toolsList) {
    ctx.tools.register(t);
  }

  // 3. Inject concise awareness into Agent system prompt
  const sysPrompt = typeof ctx.get === "function" ? ctx.get("systemPrompt", false) : ctx.systemPrompt;
  if (sysPrompt && typeof sysPrompt.section === "function") {
    sysPrompt.section({
      name: "plugin:dsh-pat-coach",
      order: 680,
      render: () =>
        "本机已启用 dsh-pat-coach（PAT 甲级冲刺工作台，左侧栏「PAT 甲级冲刺」面板）：内置 1001–1179 全部 179 道 PAT 甲级真题、中文解析、12 套 Python3 防坑模板、63 个核心英语高频词与本机 Python3 样例评测沙箱。用户询问 PAT 备考进度、刷题打卡、调计划或讲题评测时，优先调用 pat_coach_status / pat_coach_checkin / pat_coach_get_problem / pat_coach_run_python 工具与面板数据保持实时同步。",
    });
  }
}
