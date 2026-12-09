window.__ModuleLoader__.load({
  id: "dsh-pat-coach",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const React = require("react");
    const { useState, useEffect, useMemo, useCallback } = React;
    const h = React.createElement;

    const PANEL_ID = "pat-coach";
    const NS = "dsh-pat-coach";

    const STARTER_PY = [
      "import sys",
      "sys.setrecursionlimit(30000)",
      "",
      "def solve():",
      "    tokens = sys.stdin.read().split()",
      "    if not tokens:",
      "        return",
      "    # 在此编写你的 PAT 甲级 Python 3 解法",
      "",
      "if __name__ == '__main__':",
      "    solve()",
      "",
    ].join("\n");

    let writeToken = "";

    async function apiFetch(relPath, opts = {}) {
      const headers = new Headers({ "Content-Type": "application/json" });
      if (writeToken) headers.set("x-pat-coach-token", writeToken);
      const res = await fetch(relPath, {
        method: opts.method || "GET",
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `请求失败 (${res.status})`);
      if (json.writeToken) writeToken = json.writeToken;
      return json;
    }

    function SidebarIcon() {
      return h(
        "svg",
        {
          width: 18,
          height: 18,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.9,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": "true",
        },
        h("path", { d: "M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-13Z" }),
        h("path", { d: "m8.5 10 2 2-2 2" }),
        h("path", { d: "M12.5 14h3" }),
        h("path", { d: "M8 6.5h8" })
      );
    }

    const S = {
      root: {
        height: "100%",
        width: "100%",
        overflowY: "auto",
        background: "var(--dsw-alias-bg-primary, #ffffff)",
        color: "var(--dsw-alias-label-primary, #0f172a)",
        fontFamily: "system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif",
        fontSize: "13.5px",
        lineHeight: 1.55,
      },
      header: {
        position: "sticky",
        top: 0,
        zIndex: 10,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "12px",
        flexWrap: "wrap",
        padding: "12px 20px",
        borderBottom: "1px solid var(--dsw-alias-border-L1, rgba(148,163,184,0.28))",
        background: "var(--dsw-alias-bg-layer-L1, var(--dsw-alias-bg-primary, #ffffff))",
      },
      navBar: {
        display: "flex",
        gap: "6px",
        flexWrap: "wrap",
        padding: "10px 20px",
        borderBottom: "1px solid var(--dsw-alias-border-L1, rgba(148,163,184,0.22))",
        background: "var(--dsw-alias-bg-secondary, rgba(148,163,184,0.08))",
      },
      body: {
        padding: "18px 20px 36px",
        maxWidth: "1440px",
        margin: "0 auto",
      },
      card: {
        border: "1px solid var(--dsw-alias-border-L1, rgba(148,163,184,0.28))",
        borderRadius: "10px",
        padding: "14px 16px",
        marginBottom: "14px",
        background: "var(--dsw-alias-bg-layer-L1, rgba(148,163,184,0.04))",
      },
      kpiGrid: {
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
        gap: "12px",
        marginBottom: "14px",
      },
      btn: (primary = false) => ({
        padding: "6px 12px",
        borderRadius: "7px",
        fontSize: "12.5px",
        fontWeight: 600,
        cursor: "pointer",
        border: primary
          ? "1px solid var(--dsw-alias-brand-primary, #2563eb)"
          : "1px solid var(--dsw-alias-border-L2, rgba(148,163,184,0.38))",
        background: primary ? "var(--dsw-alias-brand-primary, #2563eb)" : "transparent",
        color: primary ? "#ffffff" : "var(--dsw-alias-label-primary, inherit)",
      }),
      tabBtn: (active) => ({
        padding: "6px 13px",
        borderRadius: "7px",
        fontSize: "13px",
        fontWeight: active ? 700 : 500,
        cursor: "pointer",
        border: active
          ? "1px solid var(--dsw-alias-brand-primary, #2563eb)"
          : "1px solid transparent",
        background: active ? "rgba(37, 99, 235, 0.13)" : "transparent",
        color: active
          ? "var(--dsw-alias-brand-text, #2563eb)"
          : "var(--dsw-alias-label-secondary, #64748b)",
      }),
      tag: (tone = "neutral") => {
        const map = {
          adv: { bg: "rgba(22,163,74,0.14)", fg: "#16a34a" },
          fast: { bg: "rgba(37,99,235,0.14)", fg: "#2563eb" },
          tight: { bg: "rgba(217,119,6,0.16)", fg: "#d97706" },
          danger: { bg: "rgba(220,38,38,0.15)", fg: "#dc2626" },
          neutral: { bg: "rgba(148,163,184,0.16)", fg: "var(--dsw-alias-label-secondary, #64748b)" },
        };
        const c = map[tone] || map.neutral;
        return {
          display: "inline-block",
          padding: "2px 8px",
          borderRadius: "999px",
          fontSize: "11.5px",
          fontWeight: 600,
          background: c.bg,
          color: c.fg,
          marginRight: "5px",
        };
      },
      input: {
        padding: "6px 10px",
        borderRadius: "7px",
        border: "1px solid var(--dsw-alias-border-L2, rgba(148,163,184,0.38))",
        background: "var(--dsw-alias-bg-primary, transparent)",
        color: "var(--dsw-alias-label-primary, inherit)",
        fontSize: "13px",
      },
      codePre: {
        background: "rgba(15, 23, 42, 0.92)",
        color: "#e2e8f0",
        padding: "10px 12px",
        borderRadius: "8px",
        overflowX: "auto",
        fontFamily: "ui-monospace, 'Cascadia Code', Consolas, monospace",
        fontSize: "12.5px",
        lineHeight: 1.5,
        margin: "6px 0",
        whiteSpace: "pre-wrap",
      },
    };

    function pyTag(strategy) {
      if (strategy === "advantage") return h("span", { style: S.tag("adv") }, "🐍 Py3降维");
      if (strategy === "tight_limit") return h("span", { style: S.tag("tight") }, "⚠️ <=200ms卡常");
      return h("span", { style: S.tag("fast") }, "⚡ 快读稳过");
    }

    function createWorkbenchComponent(layoutRef) {
      return function PatCoachWorkbench() {
        const [boot, setBoot] = useState(null);
        const [err, setErr] = useState("");
        const [banner, setBanner] = useState("");
        const [tab, setTab] = useState("plan");

        // Problem workbench states
        const [selectedPid, setSelectedPid] = useState("1001");
        const [probDetail, setProbDetail] = useState(null);
        const [probSubTab, setProbSubTab] = useState("zh");
        const [editorCode, setEditorCode] = useState(STARTER_PY);
        const [customStdin, setCustomStdin] = useState("");
        const [probNote, setProbNote] = useState("");
        const [probStatus, setProbStatus] = useState("todo");
        const [judgeRes, setJudgeRes] = useState(null);
        const [running, setRunning] = useState(false);
        const [filters, setFilters] = useState({ q: "", cat: "all", score: "all", py: "all", st: "all" });

        // English lexicon filter
        const [wordFilter, setWordFilter] = useState({ q: "", mod: "all", st: "unmastered" });

        // Plan config & checkin modal
        const [planCfg, setPlanCfg] = useState({ examDate: "2026-12-26", dailyHours: 8, targetScore: 92, activeBlocker: "english_slow" });
        const [checkinOpen, setCheckinOpen] = useState(false);
        const [ciForm, setCiForm] = useState({ hours: 8, solvedIds: "", mockScore: "", note: "" });

        // Diagnostic quiz
        const [quizAns, setQuizAns] = useState({});

        const toast = useCallback((msg) => {
          setBanner(msg);
          setTimeout(() => setBanner((prev) => (prev === msg ? "" : prev)), 4800);
        }, []);

        useEffect(() => {
          apiFetch("api/dsh-pat-coach/bootstrap")
            .then((d) => {
              setBoot(d);
              setPlanCfg({
                examDate: d.userState.examDate || "2026-12-26",
                dailyHours: d.userState.dailyHours || 8,
                targetScore: d.userState.targetScore || 92,
                activeBlocker: d.userState.activeBlocker || "english_slow",
              });
              if (d.userState.diagnosticResult?.answers) {
                setQuizAns(d.userState.diagnosticResult.answers);
              }
            })
            .catch((e) => setErr(e.message));
        }, []);

        useEffect(() => {
          if (!boot || !selectedPid) return;
          setJudgeRes(null);
          apiFetch(`api/dsh-pat-coach/problem?id=${encodeURIComponent(selectedPid)}`)
            .then((d) => {
              setProbDetail(d);
              const rec = boot.userState.problemRecords?.[selectedPid] || d.userRecord || {};
              setProbStatus(rec.status || "todo");
              setProbNote(rec.note || "");
              setEditorCode(rec.draftCode || d.problem.solutions?.python3 || STARTER_PY);
            })
            .catch((e) => toast(e.message));
        }, [selectedPid, boot?.problems?.length]);

        const jumpProblem = (pid) => {
          setSelectedPid(pid);
          setTab("problems");
        };

        const filteredProblems = useMemo(() => {
          if (!boot) return [];
          const recs = boot.userState.problemRecords || {};
          const kw = filters.q.trim().toLowerCase();
          return boot.problems.filter((p) => {
            if (filters.cat !== "all" && p.primaryCategory !== filters.cat) return false;
            if (filters.score !== "all" && String(p.score) !== filters.score) return false;
            if (filters.py === "recent" && !p.isRecentExam) return false;
            else if (filters.py !== "all" && filters.py !== "recent" && p.pythonStrategy !== filters.py) return false;
            const st = recs[p.id]?.status || "todo";
            if (filters.st !== "all" && st !== filters.st) return false;
            if (kw && !`${p.id} ${p.title} ${p.summaryZh} ${p.primaryCategory}`.toLowerCase().includes(kw)) return false;
            return true;
          });
        }, [boot, filters]);

        if (err) {
          return h("div", { style: { ...S.root, padding: 32 } }, h("h3", null, "PAT 冲刺工作台加载异常"), h("p", null, err));
        }
        if (!boot) {
          return h("div", { style: { ...S.root, padding: 32 } }, "正在载入 179 道 PAT 甲级真题与你的专属冲刺计划...");
        }

        const { adaptivePlan: plan, userState, algoAnalysis, englishAnalysis, diagnostic } = boot;
        const acSet = new Set(
          Object.entries(userState.problemRecords || {})
            .filter(([, r]) => r.status === "ac_python")
            .map(([id]) => id)
        );
        const masteredSet = new Set(userState.masteredWords || []);

        const savePlanSettings = async () => {
          const r = await apiFetch("api/dsh-pat-coach/progress", {
            method: "POST",
            body: { planSettings: planCfg },
          });
          setBoot((prev) => ({ ...prev, userState: r.userState, adaptivePlan: r.adaptivePlan }));
          toast("每日冲刺参数已保存，17 天四时段课表与考分预测已实时更新！");
        };

        const saveProblemState = async (overrideStatus) => {
          const nextStatus = overrideStatus || probStatus;
          const r = await apiFetch("api/dsh-pat-coach/progress", {
            method: "POST",
            body: { problemId: selectedPid, status: nextStatus, draftCode: editorCode, note: probNote },
          });
          setProbStatus(nextStatus);
          setBoot((prev) => ({ ...prev, userState: r.userState, adaptivePlan: r.adaptivePlan }));
          toast(`已保存题号 ${selectedPid} 状态与代码草稿，动态课表已同步更新！`);
        };

        const runPythonJudge = async (useCustom = false) => {
          setRunning(true);
          try {
            const r = await apiFetch("api/dsh-pat-coach/run-python", {
              method: "POST",
              body: { problemId: selectedPid, code: editorCode, customInput: useCustom ? customStdin : "" },
            });
            setJudgeRes(r);
          } catch (e) {
            toast(`评测异常: ${e.message}`);
          } finally {
            setRunning(false);
          }
        };

        const toggleWordMastered = async (word) => {
          const r = await apiFetch("api/dsh-pat-coach/progress", {
            method: "POST",
            body: { toggleWord: word },
          });
          setBoot((prev) => ({ ...prev, userState: r.userState, adaptivePlan: r.adaptivePlan }));
        };

        const submitCheckin = async (e) => {
          e.preventDefault();
          const solvedIds = ciForm.solvedIds.split(/[\s,，;；]+/).filter(Boolean);
          const r = await apiFetch("api/dsh-pat-coach/checkin", {
            method: "POST",
            body: {
              hours: Number(ciForm.hours),
              solvedIds,
              mockScore: ciForm.mockScore === "" ? null : Number(ciForm.mockScore),
              note: ciForm.note,
            },
          });
          setBoot((prev) => ({ ...prev, userState: r.userState, adaptivePlan: r.adaptivePlan }));
          setCheckinOpen(false);
          setCiForm({ hours: r.userState.dailyHours || 8, solvedIds: "", mockScore: "", note: "" });
          toast("今日打卡已记录！已自动剔除 AC 题目并递补薄弱高频题。");
        };

        const submitDiagnosticQuiz = async () => {
          if (Object.keys(quizAns).length < diagnostic.questions.length) {
            toast(`还有 ${diagnostic.questions.length - Object.keys(quizAns).length} 道题未作答`);
            return;
          }
          const r = await apiFetch("api/dsh-pat-coach/diagnostic", {
            method: "POST",
            body: { answers: quizAns },
          });
          setBoot((prev) => ({ ...prev, userState: r.userState, adaptivePlan: r.adaptivePlan }));
          toast(`摸底诊断已更新：综合 ${r.userState.diagnosticResult.totalScore} 分！`);
        };

        /* -------- Sub-views -------- */
        const renderPlanTab = () =>
          h(
            "div",
            null,
            h(
              "div",
              { style: S.kpiGrid },
              h(
                "div",
                { style: S.card },
                h("div", { style: { fontSize: 12, opacity: 0.72 } }, "距 2026 PAT 冬考倒计时"),
                h("div", { style: { fontSize: 24, fontWeight: 800, color: "#2563eb" } }, `${plan.daysLeft} 天`),
                h("div", { style: { fontSize: 12, opacity: 0.78 } }, `剩余总工时 ${plan.remainingHours}h（${plan.dailyHours}h/天 · 12-19 报名截止）`)
              ),
              h(
                "div",
                { style: S.card },
                h("div", { style: { fontSize: 12, opacity: 0.72 } }, "当前裸考 → 按计划冬考预期"),
                h("div", { style: { fontSize: 24, fontWeight: 800, color: "#16a34a" } }, `${plan.currentPredictedScore} → ${plan.examDayPredictedScore} 分`),
                h("div", { style: { fontSize: 12, opacity: 0.78 } }, `达85分需~${plan.hoursNeededFor85}h · 达90分需~${plan.hoursNeededFor90}h`)
              ),
              h(
                "div",
                { style: S.card },
                h("div", { style: { fontSize: 12, opacity: 0.72 } }, "PAT 英语审题等效分"),
                h("div", { style: { fontSize: 24, fontWeight: 800 } }, `${plan.englishEffectiveScore} / 100`),
                h("div", { style: { fontSize: 12, opacity: 0.78 } }, `核心词已掌握 ${plan.masteredWordsCount} / ${plan.totalCoreWords} 词`)
              ),
              h(
                "div",
                { style: S.card },
                h("div", { style: { fontSize: 12, opacity: 0.72 } }, "Python 3 真题攻克数"),
                h("div", { style: { fontSize: 24, fontWeight: 800 } }, `${plan.acCount} / 179 题`),
                h("div", { style: { fontSize: 12, opacity: 0.78 } }, "刷透精选 65~75 题即可覆盖全部考点")
              )
            ),
            plan.diagnosticInsights?.hasDiagnostic &&
              h(
                "div",
                { style: { ...S.card, borderColor: "rgba(37,99,235,0.45)", background: "rgba(37,99,235,0.06)" } },
                h("div", { style: { fontWeight: 700, marginBottom: 6 } }, `🩺 你的摸底病理诊断（英语 ${plan.diagnosticInsights.englishScore}/100 · 算法与Py3 ${plan.diagnosticInsights.algoScore}/100）`),
                h("div", { style: { marginBottom: 8 } }, plan.diagnosticInsights.summary),
                h(
                  "div",
                  { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
                  plan.diagnosticInsights.strengths.map((st, idx) => h("span", { key: idx, style: S.tag("adv") }, `✓ ${st}`)),
                  plan.diagnosticInsights.algoGaps.map((g) => h("span", { key: g.id, style: S.tag("tight") }, `待补算法: ${g.skill}`)),
                  plan.diagnosticInsights.englishGaps.map((g) => h("span", { key: g.id, style: S.tag("danger") }, `待补英语: ${g.skill}`))
                )
              ),
            h(
              "div",
              { style: S.card },
              h("div", { style: { fontWeight: 700, marginBottom: 10 } }, "实时计划调节器（修改每日工时或攻坚重点，下方四时段课表即刻动态重算）"),
              h(
                "div",
                { style: { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" } },
                h(
                  "label",
                  { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 12 } },
                  "目标考试日期",
                  h("input", {
                    type: "date",
                    style: S.input,
                    value: planCfg.examDate,
                    onChange: (e) => setPlanCfg({ ...planCfg, examDate: e.target.value }),
                  })
                ),
                h(
                  "label",
                  { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 12 } },
                  "每日学习小时数",
                  h("input", {
                    type: "number",
                    min: 1,
                    max: 14,
                    step: 0.5,
                    style: { ...S.input, width: 95 },
                    value: planCfg.dailyHours,
                    onChange: (e) => setPlanCfg({ ...planCfg, dailyHours: Number(e.target.value) }),
                  })
                ),
                h(
                  "label",
                  { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 12 } },
                  "当前优先攻坚短板",
                  h(
                    "select",
                    {
                      style: S.input,
                      value: planCfg.activeBlocker,
                      onChange: (e) => setPlanCfg({ ...planCfg, activeBlocker: e.target.value }),
                    },
                    h("option", { value: "english_slow" }, "英语审题慢 / 破平局易漏（20→85+优先）"),
                    h("option", { value: "python_tle" }, "静态链表废节点与 Python 卡常防超时"),
                    h("option", { value: "tree_recursion" }, "二叉树 / BST / AVL 遍历与递归建树"),
                    h("option", { value: "graph_dijkstra" }, "图论多标尺最短路与图性质判定"),
                    h("option", { value: "none" }, "全模块均衡推进")
                  )
                ),
                h("button", { type: "button", style: S.btn(true), onClick: savePlanSettings }, "立即重算课表")
              )
            ),
            plan.schedule.map((day) =>
              h(
                "div",
                { key: day.dayIndex, style: S.card },
                h(
                  "div",
                  { style: { display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 8 } },
                  h(
                    "div",
                    null,
                    h("strong", { style: { fontSize: 15 } }, `Day ${day.dayIndex} · ${day.date} `),
                    h("span", { style: S.tag("fast") }, day.phase),
                    h("span", { style: { fontWeight: 600 } }, day.algoFocus)
                  ),
                  h(
                    "div",
                    { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
                    day.problemIds.map((pid) =>
                      h(
                        "button",
                        {
                          key: pid,
                          type: "button",
                          style: {
                            ...S.btn(false),
                            padding: "3px 9px",
                            borderColor: acSet.has(pid) ? "#16a34a" : undefined,
                            color: acSet.has(pid) ? "#16a34a" : undefined,
                          },
                          onClick: () => jumpProblem(pid),
                        },
                        `${acSet.has(pid) ? "✓ " : "▶ "}${pid}`
                      )
                    )
                  )
                ),
                day.milestone &&
                  h(
                    "div",
                    { style: { padding: "6px 10px", borderRadius: 6, background: "rgba(217,119,6,0.13)", color: "#d97706", fontWeight: 600, fontSize: 12.5, marginBottom: 8 } },
                    day.milestone
                  ),
                h(
                  "div",
                  { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 8 } },
                  (day.blocks || []).map((b, bi) =>
                    h(
                      "div",
                      {
                        key: bi,
                        style: {
                          padding: "8px 10px",
                          borderRadius: 7,
                          border: "1px solid var(--dsw-alias-border-L1, rgba(148,163,184,0.22))",
                        },
                      },
                      h("div", { style: { fontSize: 11.5, fontWeight: 700, color: "#2563eb" } }, `${b.slot} · ${b.title}`),
                      h("div", { style: { fontSize: 12.5, marginTop: 3, opacity: 0.9 } }, b.detail)
                    )
                  )
                )
              )
            )
          );

        const renderProblemsTab = () => {
          const p = probDetail?.problem;
          const tpl = probDetail?.template;
          return h(
            "div",
            null,
            h(
              "div",
              { style: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 } },
              h("input", {
                type: "search",
                placeholder: "搜题号(1001-1179)/英文标题/中文考点...",
                style: { ...S.input, flex: "1 1 220px" },
                value: filters.q,
                onChange: (e) => setFilters({ ...filters, q: e.target.value }),
              }),
              h(
                "select",
                { style: S.input, value: filters.cat, onChange: (e) => setFilters({ ...filters, cat: e.target.value }) },
                h("option", { value: "all" }, "全部 12 大算法模块"),
                algoAnalysis.categories.map((c) => h("option", { key: c.category, value: c.category }, `${c.category} (${c.primaryCount})`))
              ),
              h(
                "select",
                { style: S.input, value: filters.score, onChange: (e) => setFilters({ ...filters, score: e.target.value }) },
                h("option", { value: "all" }, "全部分值"),
                h("option", { value: "20" }, "20 分 (46题)"),
                h("option", { value: "25" }, "25 分 (92题)"),
                h("option", { value: "30" }, "30 分 (41题)")
              ),
              h(
                "select",
                { style: S.input, value: filters.py, onChange: (e) => setFilters({ ...filters, py: e.target.value }) },
                h("option", { value: "all" }, "全部 Python 策略"),
                h("option", { value: "recent" }, "🔥 近届最新题 (1140-1179)"),
                h("option", { value: "advantage" }, "🐍 Python 降维打击 (55题)"),
                h("option", { value: "fast_io" }, "⚡ 快读稳过 (103题)"),
                h("option", { value: "tight_limit" }, "⚠️ <=200ms卡常 (21题)")
              )
            ),
            h(
              "div",
              { style: { display: "grid", gridTemplateColumns: "300px minmax(0, 1fr)", gap: 14, alignItems: "start" } },
              h(
                "div",
                {
                  style: {
                    ...S.card,
                    padding: 0,
                    maxHeight: "74vh",
                    overflowY: "auto",
                  },
                },
                h("div", { style: { padding: "8px 12px", fontSize: 12, borderBottom: "1px solid rgba(148,163,184,0.22)" } }, `共筛选 ${filteredProblems.length} / 179 题`),
                filteredProblems.map((item) =>
                  h(
                    "div",
                    {
                      key: item.id,
                      onClick: () => setSelectedPid(item.id),
                      style: {
                        padding: "9px 12px",
                        cursor: "pointer",
                        borderBottom: "1px solid rgba(148,163,184,0.16)",
                        background: item.id === selectedPid ? "rgba(37,99,235,0.13)" : "transparent",
                      },
                    },
                    h(
                      "div",
                      { style: { display: "flex", justifyContent: "space-between", fontWeight: 600, fontSize: 13 } },
                      h("span", null, `${acSet.has(item.id) ? "✓ " : ""}${item.id} · ${item.title}`),
                      h("span", { style: { color: "#2563eb" } }, `${item.score}分`)
                    ),
                    h(
                      "div",
                      { style: { marginTop: 4 } },
                      pyTag(item.pythonStrategy),
                      h("span", { style: { fontSize: 11.5, opacity: 0.7 } }, `${item.timeLimitMs}ms · 通过率${Math.round(item.passRate * 100)}%`)
                    )
                  )
                )
              ),
              !p
                ? h("div", { style: S.card }, "正在载入题目详情...")
                : h(
                    "div",
                    { style: S.card },
                    h(
                      "div",
                      { style: { display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, borderBottom: "1px solid rgba(148,163,184,0.22)", paddingBottom: 10, marginBottom: 12 } },
                      h(
                        "div",
                        null,
                        h("h3", { style: { margin: "0 0 6px", fontSize: 17 } }, `${p.id}. ${p.title}`),
                        pyTag(p.pythonStrategy),
                        h("span", { style: S.tag("fast") }, `${p.score} 分`),
                        h("span", { style: S.tag() }, `${p.timeLimitMs} ms`),
                        p.algoTags.map((t) => h("span", { key: t, style: S.tag() }, t))
                      ),
                      h(
                        "div",
                        { style: { display: "flex", gap: 8, alignItems: "center" } },
                        h(
                          "select",
                          {
                            style: S.input,
                            value: probStatus,
                            onChange: (e) => saveProblemState(e.target.value),
                          },
                          h("option", { value: "todo" }, "未开始"),
                          h("option", { value: "learning" }, "攻克中"),
                          h("option", { value: "ac_python" }, "✅ Python 已 AC"),
                          h("option", { value: "review_tle" }, "⚠️ 卡常 / 待复盘")
                        )
                      )
                    ),
                    h(
                      "div",
                      { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 } },
                      h(
                        "div",
                        null,
                        h(
                          "div",
                          { style: { display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" } },
                          [
                            ["zh", "中文题意与思路"],
                            ["en", "官方英文原题"],
                            ["tpl", "Python3 模板"],
                            ["sol", "AC 参考题解"],
                          ].map(([k, label]) =>
                            h("button", { key: k, type: "button", style: S.tabBtn(probSubTab === k), onClick: () => setProbSubTab(k) }, label)
                          )
                        ),
                        probSubTab === "zh" &&
                          h(
                            "div",
                            null,
                            h("div", { style: { padding: "8px 10px", borderRadius: 7, background: "rgba(37,99,235,0.08)", marginBottom: 10 } }, h("strong", null, "Python3 策略："), p.pythonTip),
                            h("h4", { style: { margin: "8px 0 4px" } }, "中文题意提炼"),
                            h("p", { style: { whiteSpace: "pre-line", marginTop: 0 } }, p.summaryZh),
                            h("h4", { style: { margin: "10px 0 4px" } }, "算法与数据结构思路"),
                            h("p", { style: { whiteSpace: "pre-line", marginTop: 0 } }, p.analysisZh),
                            (p.sampleCases || []).map((sc, i) =>
                              h(
                                "div",
                                { key: i, style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 } },
                                h("div", null, h("div", { style: { fontSize: 12, fontWeight: 600 } }, `${sc.label} 输入`), h("pre", { style: S.codePre }, sc.input)),
                                h("div", null, h("div", { style: { fontSize: 12, fontWeight: 600 } }, `${sc.label} 输出`), h("pre", { style: S.codePre }, sc.output))
                              )
                            )
                          ),
                        probSubTab === "en" &&
                          h("pre", { style: { ...S.codePre, background: "rgba(148,163,184,0.1)", color: "inherit", maxHeight: "58vh", overflowY: "auto" } }, p.contentEn),
                        probSubTab === "tpl" &&
                          tpl &&
                          h(
                            "div",
                            null,
                            h("div", { style: { fontWeight: 700, marginBottom: 6 } }, tpl.title),
                            h("button", { type: "button", style: S.btn(false), onClick: () => setEditorCode(tpl.code) }, "载入右侧代码编辑器"),
                            h("pre", { style: S.codePre }, tpl.code)
                          ),
                        probSubTab === "sol" &&
                          h(
                            "div",
                            null,
                            p.solutions?.python3 &&
                              h(
                                "div",
                                { style: { marginBottom: 12 } },
                                h(
                                  "div",
                                  { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
                                  h("strong", null, `🐍 ${p.solutions.python3Source}`),
                                  h("button", { type: "button", style: S.btn(false), onClick: () => setEditorCode(p.solutions.python3) }, "载入右侧运行")
                                ),
                                h("pre", { style: S.codePre }, p.solutions.python3)
                              ),
                            h("strong", null, `📘 ${p.solutions?.cppPrimarySource || "C++ AC 参考"}`),
                            h("pre", { style: S.codePre }, p.solutions?.cppPrimary || "")
                          )
                      ),
                      h(
                        "div",
                        null,
                        h(
                          "div",
                          { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, flexWrap: "wrap", gap: 6 } },
                          h("strong", null, "本机 Python 3 样例评测沙箱 (Ctrl+Enter 运行)"),
                          h(
                            "div",
                            { style: { display: "flex", gap: 6 } },
                            h("button", { type: "button", style: S.btn(false), onClick: () => setEditorCode(STARTER_PY) }, "重置底座"),
                            h("button", { type: "button", style: S.btn(false), onClick: () => saveProblemState() }, "保存草稿"),
                            h("button", { type: "button", style: S.btn(true), disabled: running, onClick: () => runPythonJudge(false) }, running ? "评测中..." : "▶ 运行官方样例")
                          )
                        ),
                        h("textarea", {
                          value: editorCode,
                          onChange: (e) => setEditorCode(e.target.value),
                          onKeyDown: (e) => {
                            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                              e.preventDefault();
                              runPythonJudge(false);
                            }
                          },
                          spellCheck: false,
                          style: {
                            width: "100%",
                            minHeight: "300px",
                            padding: "10px",
                            borderRadius: "8px",
                            background: "#0f172a",
                            color: "#f8fafc",
                            fontFamily: "ui-monospace, 'Cascadia Code', Consolas, monospace",
                            fontSize: "12.5px",
                            lineHeight: 1.5,
                            border: "1px solid rgba(148,163,184,0.35)",
                          },
                        }),
                        h(
                          "div",
                          { style: { marginTop: 8, display: "flex", gap: 8 } },
                          h("input", {
                            type: "text",
                            placeholder: "记录本题易错笔记（如 N=1 边界、末尾句号、废节点过滤）...",
                            style: { ...S.input, flex: 1 },
                            value: probNote,
                            onChange: (e) => setProbNote(e.target.value),
                          })
                        ),
                        judgeRes &&
                          h(
                            "div",
                            { style: { marginTop: 10 } },
                            (judgeRes.warnings || []).map((w, wi) =>
                              h("div", { key: wi, style: { padding: "6px 10px", borderRadius: 6, background: "rgba(217,119,6,0.14)", color: "#d97706", fontSize: 12, marginBottom: 6 } }, `⚠️ ${w}`)
                            ),
                            (judgeRes.results || []).map((r, ri) =>
                              h(
                                "div",
                                { key: ri, style: { ...S.card, marginBottom: 8, padding: "8px 10px" } },
                                h(
                                  "div",
                                  { style: { display: "flex", justifyContent: "space-between" } },
                                  h("strong", null, r.label),
                                  h(
                                    "span",
                                    { style: S.tag(r.verdict === "AC" ? "adv" : r.verdict === "PE" ? "tight" : "danger") },
                                    `${r.verdict} · ${r.elapsedMs}ms`
                                  )
                                ),
                                h("pre", { style: S.codePre }, r.actual || "(无输出)"),
                                r.verdict !== "AC" && r.expected && h("pre", { style: S.codePre }, `期望输出:\n${r.expected}`),
                                r.stderr && h("pre", { style: { ...S.codePre, color: "#fca5a5" } }, r.stderr)
                              )
                            )
                          )
                      )
                    )
                  )
            )
          );
        };

        const renderEnglishTab = () => {
          const words = [];
          for (const m of englishAnalysis.lexiconModules) {
            if (wordFilter.mod !== "all" && wordFilter.mod !== m.module) continue;
            for (const w of m.words) {
              const isM = masteredSet.has(w.word);
              if (wordFilter.st === "unmastered" && isM) continue;
              if (wordFilter.st === "mastered" && !isM) continue;
              if (wordFilter.q && !`${w.word} ${w.meaningZh} ${w.examTip}`.toLowerCase().includes(wordFilter.q.toLowerCase())) continue;
              words.push({ ...w, isM });
            }
          }
          return h(
            "div",
            null,
            h(
              "div",
              { style: S.card },
              h("h3", { style: { margin: "0 0 8px" } }, "PAT 英语 8 大生死规范句式（针对你摸底 20→85+ 的最高杠杆急救表）"),
              englishAnalysis.sentencePatterns.map((sp, i) =>
                h(
                  "div",
                  { key: i, style: { padding: "8px 0", borderBottom: "1px solid rgba(148,163,184,0.18)" } },
                  h("div", { style: { fontWeight: 700, color: "#2563eb" } }, sp.pattern),
                  h("div", { style: { fontSize: 12.5 } }, `释义：${sp.translation} ｜ Python 映射：${sp.codingMapping}`)
                )
              )
            ),
            h(
              "div",
              { style: S.card },
              h(
                "div",
                { style: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 } },
                h("input", {
                  type: "search",
                  placeholder: "搜索英文核心术语或中文释义...",
                  style: { ...S.input, flex: 1 },
                  value: wordFilter.q,
                  onChange: (e) => setWordFilter({ ...wordFilter, q: e.target.value }),
                }),
                h(
                  "select",
                  { style: S.input, value: wordFilter.mod, onChange: (e) => setWordFilter({ ...wordFilter, mod: e.target.value }) },
                  h("option", { value: "all" }, "全部 5 大词汇领域 (63词)"),
                  englishAnalysis.lexiconModules.map((m) => h("option", { key: m.module, value: m.module }, `${m.module} (${m.count})`))
                ),
                h(
                  "select",
                  { style: S.input, value: wordFilter.st, onChange: (e) => setWordFilter({ ...wordFilter, st: e.target.value }) },
                  h("option", { value: "unmastered" }, `仅看未掌握 (${plan.totalCoreWords - masteredSet.size})`),
                  h("option", { value: "all" }, `全部 (${plan.totalCoreWords})`),
                  h("option", { value: "mastered" }, `已掌握 (${masteredSet.size})`)
                )
              ),
              h(
                "div",
                { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 } },
                words.map((w) =>
                  h(
                    "div",
                    { key: w.word, style: { ...S.card, marginBottom: 0 } },
                    h(
                      "div",
                      { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
                      h("strong", { style: { fontSize: 15, color: "#2563eb" } }, w.word),
                      h(
                        "button",
                        { type: "button", style: S.btn(w.isM), onClick: () => toggleWordMastered(w.word) },
                        w.isM ? "✓ 已掌握" : "标记掌握"
                      )
                    ),
                    h("div", { style: { fontWeight: 600, marginTop: 4 } }, w.meaningZh),
                    h("div", { style: { fontSize: 12, opacity: 0.82, marginTop: 4 } }, `💡 ${w.examTip}`),
                    h(
                      "div",
                      { style: { marginTop: 6, fontSize: 11.5, opacity: 0.7 } },
                      `真题出现 ${w.corpusCount} 次 · `,
                      (w.exampleProblems || []).slice(0, 3).map((pid) =>
                        h(
                          "button",
                          { key: pid, type: "button", style: { ...S.btn(false), padding: "1px 6px", marginRight: 4, fontSize: 11 }, onClick: () => jumpProblem(pid) },
                          pid
                        )
                      )
                    )
                  )
                )
              )
            )
          );
        };

        const renderAlgoTab = () =>
          h(
            "div",
            null,
            h(
              "div",
              { style: S.card },
              h("h3", { style: { margin: "0 0 10px" } }, "179 道甲级真题 · 12 大算法模块定量统计与必刷代表题"),
              algoAnalysis.categories.map((c) =>
                h(
                  "div",
                  { key: c.category, style: { padding: "8px 0", borderBottom: "1px solid rgba(148,163,184,0.18)", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 } },
                  h(
                    "div",
                    null,
                    h("strong", null, `${c.category} `),
                    h("span", { style: S.tag("fast") }, `${c.primaryCount} 题 (${c.sharePercent}%)`),
                    h("span", { style: { fontSize: 12, opacity: 0.75 } }, `均通过率 ${(c.avgPassRate * 100).toFixed(1)}%`)
                  ),
                  h(
                    "div",
                    null,
                    c.mustPracticeIds.map((pid) =>
                      h("button", { key: pid, type: "button", style: { ...S.btn(false), padding: "2px 8px", marginRight: 4 }, onClick: () => jumpProblem(pid) }, pid)
                    )
                  )
                )
              )
            ),
            algoAnalysis.pythonTemplates.map((t) =>
              h(
                "div",
                { key: t.id, style: S.card },
                h(
                  "div",
                  { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
                  h("strong", { style: { fontSize: 15 } }, t.title),
                  h(
                    "button",
                    {
                      type: "button",
                      style: S.btn(false),
                      onClick: () => navigator.clipboard?.writeText(t.code).then(() => toast("已复制 Python3 模板")),
                    },
                    "复制模板"
                  )
                ),
                h("div", { style: { fontSize: 12.5, opacity: 0.8, margin: "4px 0" } }, t.whenToUse),
                h("pre", { style: S.codePre }, t.code)
              )
            )
          );

        const renderDiagTab = () =>
          h(
            "div",
            null,
            diagnostic.questions.map((q, idx) => {
              const detail = userState.diagnosticResult?.details?.find((d) => d.id === q.id);
              return h(
                "div",
                { key: q.id, style: S.card },
                h("div", { style: { fontWeight: 700, marginBottom: 6 } }, `第 ${idx + 1} 题 · ${q.subSkill}`),
                h("pre", { style: { ...S.codePre, background: "rgba(148,163,184,0.1)", color: "inherit" } }, q.prompt),
                q.options.map((opt, oi) =>
                  h(
                    "label",
                    { key: oi, style: { display: "block", padding: "5px 0", cursor: "pointer" } },
                    h("input", {
                      type: "radio",
                      name: q.id,
                      checked: Number(quizAns[q.id]) === oi,
                      onChange: () => setQuizAns({ ...quizAns, [q.id]: oi }),
                      style: { marginRight: 8 },
                    }),
                    opt
                  )
                ),
                detail &&
                  h(
                    "div",
                    { style: { marginTop: 6, fontSize: 12.5, color: detail.correct ? "#16a34a" : "#d97706" } },
                    `${detail.correct ? "✅ 上次答对" : `❌ 标准答案 ${["A", "B", "C", "D"][q.answerIndex]}`}：${q.explanation}`
                  )
              );
            }),
            h("button", { type: "button", style: S.btn(true), onClick: submitDiagnosticQuiz }, "重新提交摸底并校准计划")
          );

        return h(
          "div",
          { style: S.root },
          h(
            "div",
            { style: S.header },
            h(
              "div",
              null,
              h("strong", { style: { fontSize: 16 } }, "PAT 甲级 2026 冬考 · Python 3 冲刺工作台"),
              h("span", { style: { marginLeft: 10, fontSize: 12.5, opacity: 0.75 } }, `倒计时 ${plan.daysLeft} 天 · 预期 ${plan.currentPredictedScore} → ${plan.examDayPredictedScore} 分`)
            ),
            h(
              "div",
              { style: { display: "flex", gap: 8 } },
              h("button", { type: "button", style: S.btn(true), onClick: () => setCheckinOpen(true) }, "+ 今日打卡 / 实时调计划"),
              h(
                "button",
                {
                  type: "button",
                  style: S.btn(false),
                  onClick: () => layoutRef?.selectPanel?.(null),
                },
                "返回对话"
              )
            )
          ),
          banner &&
            h(
              "div",
              { style: { padding: "8px 20px", background: "rgba(22,163,74,0.15)", color: "#16a34a", fontWeight: 600, fontSize: 13 } },
              banner
            ),
          h(
            "div",
            { style: S.navBar },
            [
              ["plan", `01 专属冲刺课表 (${plan.daysLeft}天×${plan.dailyHours}h)`],
              ["problems", `02 179 真题与 Py3 沙箱 (${plan.acCount}/179)`],
              ["english", `03 PAT 英语急救舱 (${plan.masteredWordsCount}/${plan.totalCoreWords}词)`],
              ["algo", "04 12大算法与Py3模板"],
              ["diag", "05 重测摸底诊断"],
            ].map(([k, label]) => h("button", { key: k, type: "button", style: S.tabBtn(tab === k), onClick: () => setTab(k) }, label))
          ),
          h(
            "div",
            { style: S.body },
            tab === "plan" && renderPlanTab(),
            tab === "problems" && renderProblemsTab(),
            tab === "english" && renderEnglishTab(),
            tab === "algo" && renderAlgoTab(),
            tab === "diag" && renderDiagTab()
          ),
          checkinOpen &&
            h(
              "div",
              {
                style: {
                  position: "fixed",
                  inset: 0,
                  zIndex: 100,
                  background: "rgba(15,23,42,0.55)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                },
              },
              h(
                "form",
                { onSubmit: submitCheckin, style: { ...S.card, width: 440, background: "var(--dsw-alias-bg-primary, #ffffff)" } },
                h("h3", { style: { margin: "0 0 12px" } }, "今日刷题打卡与动态课表重排"),
                h(
                  "div",
                  { style: { display: "grid", gap: 10 } },
                  h(
                    "label",
                    null,
                    "今日投入小时数：",
                    h("input", {
                      type: "number",
                      step: 0.5,
                      style: { ...S.input, width: "100%", marginTop: 4 },
                      value: ciForm.hours,
                      onChange: (e) => setCiForm({ ...ciForm, hours: e.target.value }),
                    })
                  ),
                  h(
                    "label",
                    null,
                    "今日新 AC 题号（空格或逗号分隔，如 1001 1032）：",
                    h("input", {
                      type: "text",
                      style: { ...S.input, width: "100%", marginTop: 4 },
                      value: ciForm.solvedIds,
                      onChange: (e) => setCiForm({ ...ciForm, solvedIds: e.target.value }),
                    })
                  ),
                  h(
                    "label",
                    null,
                    "套卷模考得分（选填 0-100）：",
                    h("input", {
                      type: "number",
                      min: 0,
                      max: 100,
                      style: { ...S.input, width: "100%", marginTop: 4 },
                      value: ciForm.mockScore,
                      onChange: (e) => setCiForm({ ...ciForm, mockScore: e.target.value }),
                    })
                  ),
                  h(
                    "label",
                    null,
                    "今日卡点或复盘备注：",
                    h("input", {
                      type: "text",
                      style: { ...S.input, width: "100%", marginTop: 4 },
                      value: ciForm.note,
                      onChange: (e) => setCiForm({ ...ciForm, note: e.target.value }),
                    })
                  ),
                  h(
                    "div",
                    { style: { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 } },
                    h("button", { type: "button", style: S.btn(false), onClick: () => setCheckinOpen(false) }, "取消"),
                    h("button", { type: "submit", style: S.btn(true) }, "保存打卡并重算课表")
                  )
                )
              )
            )
        );
      };
    }

    const inject = ["slots", "locale", "layout"];

    function apply(ctx) {
      ctx.effect(() => {
        try {
          return ctx.locale.register(NS, {
            zh: { "entry.label": "PAT 甲级冲刺" },
            en: { "entry.label": "PAT Coach" },
          });
        } catch {
          return () => {};
        }
      }, "pat-coach:locale");

      let t = (k) => (k === "entry.label" ? "PAT 甲级冲刺" : k);
      try {
        t = ctx.locale.bind(NS);
      } catch {}

      const layoutFace = typeof ctx.get === "function" ? ctx.get("layout", false) : ctx.layout;
      const WorkbenchPage = createWorkbenchComponent(layoutFace);

      const slots = ctx.slots;
      const disposers = [];
      disposers.push(
        slots.inject("sidebar.panellist", () =>
          slots.register(
            {
              name: "sidebar.panellist",
              id: PANEL_ID,
              order: 35,
              label: () => t("entry.label"),
            },
            SidebarIcon
          )
        )
      );
      disposers.push(
        slots.inject("main", () =>
          slots.register(
            {
              name: "main",
              key: PANEL_ID,
            },
            WorkbenchPage
          )
        )
      );

      ctx.effect(
        () => () => {
          for (const d of disposers.splice(0)) d();
        },
        "pat-coach:ui"
      );
    }

    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  },
});
