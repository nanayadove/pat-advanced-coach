const APP = {
  data: null,
  activeTab: "diagnostic",
  selectedProblemId: "1176",
  problemDetailCache: new Map(),
  problemSubTab: "zh", // "zh" | "en" | "py_tpl" | "solutions"
  filters: { q: "", category: "all", score: "all", pyStrategy: "all", status: "all" },
  wordFilter: { mod: "all", status: "all", q: "" },
  quizSelections: {},
};

const TAB_META = {
  diagnostic: {
    title: "算法 + PAT 英语双维度精准摸底测试（Python 3 专版）",
    sub: "10 道真题级排雷诊断（5 题英语规范审题 + 5 题算法与 Python3 实战），提交后自动评估冬考预期分数并生成专属课表。",
  },
  plan: {
    title: "2026 PAT 冬季考试倒计时与每日动态冲刺计划",
    sub: "支持每天打卡更新实际刷题进度与最新卡点，系统实时重排剩余天数课表并动态预测考场得分。",
  },
  problems: {
    title: "179 道 PAT 甲级全量真题库与本地 Python 3 评测沙箱",
    sub: "100% 覆盖 1001–1179 官方英文原题、中文题意与思路、Python3 防坑评级、AC 题解对照及本地官方样例实测。",
  },
  algo: {
    title: "PAT 甲级 12 大算法与数据结构全景分析 + Python 3 核心模板库",
    sub: "基于 179 道真题语料与 AC 代码的定量统计：分值占比、官方通过率、Python 适性分级与 12 套考场即用模板。",
  },
  english: {
    title: "PAT 甲级英语语料分析：5 大领域核心高频词与 8 大生死规范句式",
    sub: "全库 36,567 词统计：场均每题仅 204 词！掌握核心术语与破平局/格式句式，18 分钟通读整场 4 道题。",
  },
};

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderMarkdownLite(md) {
  if (!md) return "";
  const codeBlocks = [];
  let text = md.replace(/```([a-zA-Z0-9+-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre class="code-block" data-lang="${esc(lang)}">${esc(code.replace(/\n$/, ""))}</pre>`);
    return `@@CODEBLOCK_${idx}@@`;
  });
  text = esc(text);
  // Images
  text = text.replace(/!\[([^\]]*)\]\((https?:\/\/[^)]+)\)/g, '<img src="$2" alt="$1" loading="lazy" />');
  // Headings
  text = text.replace(/^###\s+(.+)$/gm, "<h4>$1</h4>");
  text = text.replace(/^##\s+(.+)$/gm, "<h3>$1</h3>");
  // Math $$...$$ -> inline mono
  text = text.replace(/\$\$([^$]+)\$\$/g, "<code>$1</code>");
  // Bold & inline code
  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
  // Paragraphs / line breaks
  text = text
    .split(/\n{2,}/)
    .map((blk) => {
      if (/^@@CODEBLOCK_\d+@@$/.test(blk.trim()) || /^<h[34]>/.test(blk.trim())) return blk;
      return `<p>${blk.replace(/\n/g, "<br/>")}</p>`;
    })
    .join("\n");
  codeBlocks.forEach((html, i) => {
    text = text.replace(`@@CODEBLOCK_${i}@@`, html);
  });
  return text;
}

function pyBadge(strategy) {
  if (strategy === "advantage") return `<span class="tag tag-adv" title="Python 内置大数/字符串/字典天然碾压">🐍 Py3降维打击</span>`;
  if (strategy === "tight_limit") return `<span class="tag tag-tight" title="时限<=200ms且大数据量，需快读+平铺数组防超时">⚠️ 高危卡常</span>`;
  return `<span class="tag tag-fast" title="使用 sys.stdin.read 快读与递归栈设置可稳过">⚡ 快读稳过</span>`;
}

function statusLabel(st) {
  const map = {
    todo: ["未开始", "tag"],
    learning: ["攻克中", "tag-fast"],
    ac_python: ["Python已AC", "tag-adv"],
    review_tle: ["卡常/待复盘", "tag-tight"],
  };
  const [txt, cls] = map[st] || map.todo;
  return `<span class="tag ${cls}">${txt}</span>`;
}

function notify(msg) {
  const el = document.getElementById("statusBanner");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(notify._t);
  notify._t = setTimeout(() => el.classList.add("hidden"), 5500);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || `请求失败 (${res.status})`);
  return json;
}

function updateGlobalChrome() {
  const { userState, adaptivePlan, problems } = APP.data;
  const diag = userState.diagnosticResult;
  document.getElementById("navDiagBadge").textContent = diag ? `${diag.totalScore}分` : "待测";
  document.getElementById("navDaysBadge").textContent = `${adaptivePlan.daysLeft}天`;
  document.getElementById("navAcBadge").textContent = `${adaptivePlan.acCount}/${problems.length}`;
  const pctWord = Math.round((adaptivePlan.masteredWordsCount * 100) / Math.max(1, adaptivePlan.totalCoreWords));
  document.getElementById("navWordBadge").textContent = `${pctWord}%`;

  document.getElementById("sbExamDate").textContent = adaptivePlan.examDate;
  document.getElementById("sbCurrentScore").textContent = `${adaptivePlan.currentPredictedScore} 分`;
  document.getElementById("sbProjectedScore").textContent = `${adaptivePlan.examDayPredictedScore} 分`;
  document.getElementById("topTargetBand").textContent = `${adaptivePlan.currentPredictedScore} → ${adaptivePlan.examDayPredictedScore} 分`;
}

function switchTab(tab) {
  APP.activeTab = tab;
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".view-section").forEach((s) => s.classList.toggle("active", s.id === `tab-${tab}`));
  document.getElementById("viewTitle").textContent = TAB_META[tab].title;
  document.getElementById("viewSubtitle").textContent = TAB_META[tab].sub;
  if (tab === "diagnostic") renderDiagnostic();
  if (tab === "plan") renderPlan();
  if (tab === "problems") renderProblemsView();
  if (tab === "algo") renderAlgoView();
  if (tab === "english") renderEnglishView();
}

window.jumpToProblem = function (pid) {
  APP.selectedProblemId = pid;
  switchTab("problems");
};

/* ================= 01. 摸底测试 ================= */
function renderDiagnostic() {
  const box = document.getElementById("tab-diagnostic");
  const { diagnostic, userState, adaptivePlan } = APP.data;
  const res = userState.diagnosticResult;
  if (res && Object.keys(APP.quizSelections).length === 0) {
    APP.quizSelections = { ...(res.answers || {}) };
  }

  let resultCard = "";
  if (res) {
    resultCard = `
      <div class="card" style="border-color: var(--accent-border); background: var(--accent-soft);">
        <div class="card-header">
          <h3 class="card-title">最新摸底诊断报告：${esc(res.tierLabel)}（综合 ${res.totalScore}/100）</h3>
          <button type="button" class="btn btn-primary btn-sm" onclick="document.getElementById('goPlanFromDiag').click()">查看已定制的 ${adaptivePlan.daysLeft} 天动态课表 →</button>
        </div>
        <button id="goPlanFromDiag" class="hidden" onclick="document.querySelector('[data-tab=plan]').click()"></button>
        <div class="kpi-grid" style="margin-bottom:10px;">
          <div class="kpi-card">
            <div class="kpi-label">PAT 英语规范审题力</div>
            <div class="kpi-val text-accent">${res.englishScore} / 100</div>
            <div class="kpi-sub">${res.englishScore >= 80 ? "读题排雷稳健，18分钟内可通读4题" : "需重点强化破平局与连续/子序列高频陷阱词"}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">算法与 Python3 考场实战力</div>
            <div class="kpi-val text-accent">${res.algoScore} / 100</div>
            <div class="kpi-sub">${res.algoScore >= 80 ? "核心数据结构与快读防坑扎实" : "需补齐静态链表废节点过滤、树建树与快读底座"}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">当前裸考预估成绩</div>
            <div class="kpi-val">${adaptivePlan.currentPredictedScore} 分</div>
            <div class="kpi-sub">满分 100 分（20+25+25+30）</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">按计划冲刺至 ${esc(adaptivePlan.examDate)} 可达</div>
            <div class="kpi-val text-ok">${adaptivePlan.examDayPredictedScore} 分</div>
            <div class="kpi-sub">达 85分需 ~${adaptivePlan.hoursNeededFor85}h · 达 90分需 ~${adaptivePlan.hoursNeededFor90}h</div>
          </div>
        </div>
      </div>
    `;
  }

  const questionsHtml = diagnostic.questions
    .map((q, idx) => {
      const picked = APP.quizSelections[q.id];
      const detail = res?.details?.find((d) => d.id === q.id);
      const opts = q.options
        .map((opt, oi) => {
          let cls = "quiz-opt";
          if (detail) {
            if (oi === q.answerIndex) cls += " correct";
            else if (oi === Number(detail.picked) && !detail.correct) cls += " wrong";
          }
          const checked = picked !== undefined && Number(picked) === oi ? "checked" : "";
          return `
            <label class="${cls}">
              <input type="radio" name="q_${q.id}" value="${oi}" ${checked} data-qid="${q.id}" />
              <span>${esc(opt)}</span>
            </label>
          `;
        })
        .join("");

      return `
        <div class="quiz-q">
          <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
            <span class="tag ${q.dimension === "english" ? "tag-fast" : "tag-adv"}">${q.dimension === "english" ? "Part A · PAT 英语审题" : "Part B · 算法与 Python3 实战"} · ${esc(q.subSkill)}</span>
            <span style="font-size:12px;color:var(--text-muted);">第 ${idx + 1} / 10 题（10 分）</span>
          </div>
          <pre>${esc(q.prompt)}</pre>
          <div>${opts}</div>
          ${
            detail
              ? `<div style="margin-top:8px;padding:8px 10px;background:var(--bg-subtle);border-radius:6px;font-size:13px;">
                   <strong>${detail.correct ? "✅ 回答正确" : `❌ 正确答案：${["A", "B", "C", "D"][q.answerIndex]}`}：</strong>${esc(q.explanation)}
                 </div>`
              : ""
          }
        </div>
      `;
    })
    .join("");

  const matrixRows = diagnostic.projectionMatrix
    .map(
      (m) => `
      <tr>
        <td><strong>${esc(m.tier)}</strong><br/><span style="color:var(--text-muted);font-size:12px;">${esc(m.currentEstimate)}</span></td>
        <td><strong>${esc(m.sprint17Days.dailyHours)}</strong><br/><span class="text-ok" style="font-weight:600;">预期：${esc(m.sprint17Days.expectedScore)}</span><br/><span style="font-size:12.5px;color:var(--text-secondary);">${esc(m.sprint17Days.focus)}</span></td>
        <td><strong>${esc(m.longTerm45Days ? m.longTerm45Days.dailyHours : (m.longTerm60Days ? m.longTerm60Days.dailyHours : m.longTerm90Days.dailyHours))}</strong><br/><span class="text-accent" style="font-weight:600;">预期：${esc((m.longTerm45Days || m.longTerm60Days || m.longTerm90Days).expectedScore)}</span></td>
      </tr>`
    )
    .join("");

  box.innerHTML = `
    ${resultCard}
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">不同基础投入时长与预期成果对照表（有影响力成绩门槛：85+ 华为阿里优录 / 90+ 微软浙大Top30 / 100 腾讯Google直通）</h3>
      </div>
      <table class="data-table">
        <thead>
          <tr>
            <th style="width:22%">摸底分档与当前裸考水平</th>
            <th style="width:50%">2026 冬考 17 天极限冲刺方案（2026-12-26 考试）</th>
            <th style="width:28%">45~90 天稳扎稳打长线方案</th>
          </tr>
        </thead>
        <tbody>${matrixRows}</tbody>
      </table>
    </div>

    <form id="diagForm">
      ${questionsHtml}
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;position:sticky;bottom:12px;box-shadow:0 8px 24px rgba(0,0,0,0.08);">
        <span>完成全部 10 题后点击右侧按钮，立即诊断能力短板并自动生成每日刷题与背词课表。</span>
        <button type="submit" class="btn btn-primary">提交摸底测试并生成专属计划</button>
      </div>
    </form>
  `;

  box.querySelectorAll("input[type=radio]").forEach((inp) => {
    inp.addEventListener("change", (e) => {
      APP.quizSelections[e.target.dataset.qid] = Number(e.target.value);
    });
  });

  document.getElementById("diagForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (Object.keys(APP.quizSelections).length < diagnostic.questions.length) {
      alert(`还有 ${diagnostic.questions.length - Object.keys(APP.quizSelections).length} 道题未选择，请先选完 10 题再提交！`);
      return;
    }
    const resp = await api("/api/diagnostic", {
      method: "POST",
      body: JSON.stringify({ answers: APP.quizSelections }),
    });
    APP.data.userState = resp.userState;
    APP.data.adaptivePlan = resp.adaptivePlan;
    updateGlobalChrome();
    renderDiagnostic();
    window.scrollTo({ top: 0, behavior: "smooth" });
    notify(`摸底测试已完成！综合得分 ${resp.userState.diagnosticResult.totalScore} 分，已为你自动定制 ${resp.adaptivePlan.daysLeft} 天冲刺计划。`);
  });
}

/* ================= 02. 每日动态计划 ================= */
function renderPlan() {
  const box = document.getElementById("tab-plan");
  const { userState, adaptivePlan } = APP.data;
  const acSet = new Set(
    Object.entries(userState.problemRecords || {})
      .filter(([, r]) => r.status === "ac_python")
      .map(([id]) => id)
  );

  const scheduleRows = adaptivePlan.schedule
    .map((day) => {
      const pills = day.problemIds
        .map((pid) => {
          const p = APP.data.problems.find((x) => x.id === pid);
          const done = acSet.has(pid);
          return `<button type="button" class="prob-pill ${done ? "done" : ""}" onclick="jumpToProblem('${pid}')" title="${esc(p?.title || "")} (${p?.score}分)">${done ? "✓ " : ""}${pid} <span style="opacity:0.7;">(${p?.score}分)</span></button>`;
        })
        .join("");
      return `
        <tr>
          <td><strong>Day ${day.dayIndex}</strong><br/><span style="color:var(--text-muted);font-size:12px;">${day.date}</span></td>
          <td><span class="tag tag-fast">${esc(day.phase)}</span></td>
          <td>${esc(day.englishTask)}</td>
          <td>
            <div style="font-weight:600;margin-bottom:4px;">${esc(day.algoFocus)}</div>
            <div>${pills || '<span style="color:var(--text-muted)">机动复盘与错题重做</span>'}</div>
            ${day.milestone ? `<div style="margin-top:5px;font-size:12.5px;color:var(--warn);font-weight:600;">${esc(day.milestone)}</div>` : ""}
          </td>
        </tr>
      `;
    })
    .join("");

  const checkinLogs = (userState.checkins || [])
    .slice(0, 8)
    .map(
      (c) => `
      <tr>
        <td>${esc(c.date)}</td>
        <td>${c.hours} 小时</td>
        <td>${c.solvedIds?.length ? c.solvedIds.map((id) => `<button type="button" class="prob-pill done" onclick="jumpToProblem('${id}')">${id}</button>`).join("") : "—"}</td>
        <td>${c.mockScore !== null && c.mockScore !== undefined ? `<strong>${c.mockScore} 分</strong>` : "—"}</td>
        <td>${esc(c.note || "状态已同步并重算课表")}</td>
      </tr>`
    )
    .join("");

  box.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">距目标考试倒计时</div>
        <div class="kpi-val text-accent">${adaptivePlan.daysLeft} 天</div>
        <div class="kpi-sub">剩余可投入总工时：<strong>${adaptivePlan.remainingHours} 小时</strong>（12-19 报名截止）</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">当前实力 → 考场预期分</div>
        <div class="kpi-val text-ok">${adaptivePlan.currentPredictedScore} → ${adaptivePlan.examDayPredictedScore} 分</div>
        <div class="kpi-sub">冲 85分需 ${adaptivePlan.hoursNeededFor85}h · 冲 90分需 ${adaptivePlan.hoursNeededFor90}h · 冲 95+需 ${adaptivePlan.hoursNeededFor95}h</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Python3 真题攻克进度</div>
        <div class="kpi-val">${adaptivePlan.acCount} <span style="font-size:14px;color:var(--text-muted)">/ 179 题</span></div>
        <div class="kpi-sub">攻克中/待复盘：${adaptivePlan.learningCount} 题（核心必刷 60 题即可覆盖全部考点）</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">PAT 核心英语词掌握度</div>
        <div class="kpi-val">${adaptivePlan.masteredWordsCount} <span style="font-size:14px;color:var(--text-muted)">/ ${adaptivePlan.totalCoreWords} 词</span></div>
        <div class="kpi-sub">等效审题准确度：${adaptivePlan.englishEffectiveScore}%</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">实时计划调节器（修改考试日期、每日时长或当前瓶颈，课表即刻动态重算）</h3>
        <button type="button" class="btn btn-primary btn-sm" id="planCheckinTrigger">+ 记录今日刷题打卡</button>
      </div>
      <div class="filter-bar" style="grid-template-columns: repeat(4, 1fr) auto; align-items: end; margin-bottom:0;">
        <label class="field">
          <span>目标考试日期（默认 2026 冬考 12-26）</span>
          <input type="date" id="cfgExamDate" value="${esc(userState.examDate)}" />
        </label>
        <label class="field">
          <span>每日可投入学习时长（小时）</span>
          <input type="number" id="cfgDailyHours" min="1" max="12" step="0.5" value="${userState.dailyHours}" />
        </label>
        <label class="field">
          <span>目标冲刺分数线</span>
          <select id="cfgTargetScore">
            <option value="85" ${userState.targetScore === 85 ? "selected" : ""}>85 分（华为/阿里优录线）</option>
            <option value="92" ${userState.targetScore === 92 ? "selected" : ""}>90~95 分（微软/浙大 Top30 黄金线）</option>
            <option value="100" ${userState.targetScore === 100 ? "selected" : ""}>100 满分（腾讯/Google Top10-15 线）</option>
          </select>
        </label>
        <label class="field">
          <span>当前优先攻坚短板（动态前置对应模块）</span>
          <select id="cfgBlocker">
            <option value="none" ${userState.activeBlocker === "none" ? "selected" : ""}>均衡推进（按最高性价比顺序）</option>
            <option value="english_slow" ${userState.activeBlocker === "english_slow" ? "selected" : ""}>英语读题慢 / 易漏破平局条件</option>
            <option value="python_tle" ${userState.activeBlocker === "python_tle" ? "selected" : ""}>Python 快读与静态链表卡常防超时</option>
            <option value="tree_recursion" ${userState.activeBlocker === "tree_recursion" ? "selected" : ""}>二叉树 / BST / AVL 建树与遍历</option>
            <option value="graph_dijkstra" ${userState.activeBlocker === "graph_dijkstra" ? "selected" : ""}>图论多标尺最短路 / 连通与图性质判定</option>
          </select>
        </label>
        <button type="button" class="btn btn-primary" id="savePlanCfgBtn">立即重算课表</button>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">按天自适应刷题与英语训练课表（已自动剔除已 AC 题目并递补薄弱高频题，点击题号直接进入 Python3 实测）</h3>
      </div>
      <table class="data-table">
        <thead>
          <tr>
            <th style="width:11%">日程</th>
            <th style="width:15%">冲刺阶段</th>
            <th style="width:27%">每日 PAT 英语任务</th>
            <th style="width:47%">每日算法模块与真题清单（点击题号开始做题）</th>
          </tr>
        </thead>
        <tbody>${scheduleRows}</tbody>
      </table>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">每日打卡与状态变更历史</h3>
      </div>
      ${
        checkinLogs
          ? `<table class="data-table">
               <thead><tr><th>日期</th><th>投入时长</th><th>攻克真题</th><th>模考分</th><th>复盘与状态调整记录</th></tr></thead>
               <tbody>${checkinLogs}</tbody>
             </table>`
          : `<p style="color:var(--text-muted);margin:4px 0;">暂未提交打卡记录。每天做完题点击右上角「今日打卡 / 实时调计划」，系统会自动记录并调整后续任务。</p>`
      }
    </div>
  `;

  document.getElementById("planCheckinTrigger").addEventListener("click", openCheckinModal);
  document.getElementById("savePlanCfgBtn").addEventListener("click", async () => {
    const resp = await api("/api/progress", {
      method: "POST",
      body: JSON.stringify({
        planSettings: {
          examDate: document.getElementById("cfgExamDate").value,
          dailyHours: Number(document.getElementById("cfgDailyHours").value),
          targetScore: Number(document.getElementById("cfgTargetScore").value),
          activeBlocker: document.getElementById("cfgBlocker").value,
        },
      }),
    });
    APP.data.userState = resp.userState;
    APP.data.adaptivePlan = resp.adaptivePlan;
    updateGlobalChrome();
    renderPlan();
    notify("冲刺参数已保存，后续每日课表与考分预测已实时更新！");
  });
}

/* ================= 03. 179 真题库与本地 Python3 评测台 ================= */
async function loadProblemDetail(pid) {
  if (!APP.problemDetailCache.has(pid)) {
    const detail = await api(`/api/problem/${pid}`);
    APP.problemDetailCache.set(pid, detail);
  }
  // Always sync latest userRecord from userState
  const cached = APP.problemDetailCache.get(pid);
  cached.userRecord = APP.data.userState.problemRecords?.[pid] || cached.userRecord || { status: "todo", draftCode: "", note: "" };
  return cached;
}

function getFilteredProblems() {
  const { q, category, score, pyStrategy, status } = APP.filters;
  const kw = q.trim().toLowerCase();
  const recs = APP.data.userState.problemRecords || {};
  return APP.data.problems.filter((p) => {
    if (category !== "all" && p.primaryCategory !== category) return false;
    if (score !== "all" && String(p.score) !== score) return false;
    if (pyStrategy === "recent" && !p.isRecentExam) return false;
    else if (pyStrategy !== "all" && pyStrategy !== "recent" && p.pythonStrategy !== pyStrategy) return false;
    const st = recs[p.id]?.status || "todo";
    if (status !== "all" && st !== status) return false;
    if (kw && !`${p.id} ${p.title} ${p.summaryZh} ${p.primaryCategory}`.toLowerCase().includes(kw)) return false;
    return true;
  });
}

async function renderProblemsView() {
  const box = document.getElementById("tab-problems");
  const cats = APP.data.algoAnalysis.categories.map((c) => `<option value="${esc(c.category)}" ${APP.filters.category === c.category ? "selected" : ""}>${esc(c.category)} (${c.primaryCount})</option>`).join("");

  box.innerHTML = `
    <div class="filter-bar">
      <input type="search" id="fQuery" placeholder="搜索题号 (1001-1179)、英文标题或中文考点关键词..." value="${esc(APP.filters.q)}" />
      <select id="fCat">
        <option value="all">全部 12 大算法模块 (179题)</option>
        ${cats}
      </select>
      <select id="fScore">
        <option value="all" ${APP.filters.score === "all" ? "selected" : ""}>全部分值 (20/25/30分)</option>
        <option value="20" ${APP.filters.score === "20" ? "selected" : ""}>20 分题 (开局稳拿 46题)</option>
        <option value="25" ${APP.filters.score === "25" ? "selected" : ""}>25 分题 (中坚决胜 92题)</option>
        <option value="30" ${APP.filters.score === "30" ? "selected" : ""}>30 分题 (压轴冲榜 41题)</option>
      </select>
      <select id="fPy">
        <option value="all" ${APP.filters.pyStrategy === "all" ? "selected" : ""}>全部 Python 适性策略</option>
        <option value="recent" ${APP.filters.pyStrategy === "recent" ? "selected" : ""}>🔥 近届最新真题 (1140-1179)</option>
        <option value="advantage" ${APP.filters.pyStrategy === "advantage" ? "selected" : ""}>🐍 Python 降维打击题 (55题)</option>
        <option value="fast_io" ${APP.filters.pyStrategy === "fast_io" ? "selected" : ""}>⚡ 快读规范稳过题 (103题)</option>
        <option value="tight_limit" ${APP.filters.pyStrategy === "tight_limit" ? "selected" : ""}>⚠️ 高危卡常 <=200ms 题 (21题)</option>
      </select>
      <select id="fStatus">
        <option value="all" ${APP.filters.status === "all" ? "selected" : ""}>全部刷题状态</option>
        <option value="todo" ${APP.filters.status === "todo" ? "selected" : ""}>未开始</option>
        <option value="learning" ${APP.filters.status === "learning" ? "selected" : ""}>攻克中</option>
        <option value="ac_python" ${APP.filters.status === "ac_python" ? "selected" : ""}>Python 已 AC</option>
        <option value="review_tle" ${APP.filters.status === "review_tle" ? "selected" : ""}>卡常 / 待复盘</option>
      </select>
    </div>

    <div class="studio-layout">
      <div class="prob-list-box" id="probListContainer"></div>
      <div id="probDetailWorkspace" class="card" style="margin-bottom:0;">正在载入题目工作台...</div>
    </div>
  `;

  const bindFilter = (id, key) => {
    document.getElementById(id).addEventListener(id === "fQuery" ? "input" : "change", (e) => {
      APP.filters[key] = e.target.value;
      renderProblemListSidebar();
    });
  };
  bindFilter("fQuery", "q");
  bindFilter("fCat", "category");
  bindFilter("fScore", "score");
  bindFilter("fPy", "pyStrategy");
  bindFilter("fStatus", "status");

  renderProblemListSidebar();
  await renderProblemWorkspace(APP.selectedProblemId);
}

function renderProblemListSidebar() {
  const listEl = document.getElementById("probListContainer");
  const filtered = getFilteredProblems();
  const recs = APP.data.userState.problemRecords || {};
  if (!filtered.length) {
    listEl.innerHTML = `<div style="padding:24px 14px;text-align:center;color:var(--text-muted);">当前筛选条件下没有匹配的题目。<br/><button type="button" class="btn btn-sm" style="margin-top:8px;" id="resetFilterBtn">清空筛选条件</button></div>`;
    document.getElementById("resetFilterBtn")?.addEventListener("click", () => {
      APP.filters = { q: "", category: "all", score: "all", pyStrategy: "all", status: "all" };
      renderProblemsView();
    });
    return;
  }
  listEl.innerHTML =
    `<div style="padding:8px 12px;background:var(--bg-subtle);font-size:12px;color:var(--text-secondary);border-bottom:1px solid var(--border);">共筛选出 <strong>${filtered.length}</strong> / 179 题</div>` +
    filtered
      .map((p) => {
        const st = recs[p.id]?.status || "todo";
        return `
          <div class="prob-row ${p.id === APP.selectedProblemId ? "selected" : ""}" data-pid="${p.id}">
            <div class="prob-row-top">
              <span>${p.id} · ${esc(p.title)}</span>
              <span style="font-size:12px;color:var(--accent);">${p.score}分</span>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
              ${pyBadge(p.pythonStrategy)}
              ${p.hasPythonSolution ? `<span class="tag" style="font-size:11px;">含Py3题解</span>` : ""}
              <span style="font-size:11.5px;color:var(--text-muted);">${p.timeLimitMs}ms · 通过率${Math.round(p.passRate * 100)}%</span>
              ${st !== "todo" ? statusLabel(st) : ""}
            </div>
          </div>
        `;
      })
      .join("");

  listEl.querySelectorAll(".prob-row").forEach((row) => {
    row.addEventListener("click", async () => {
      APP.selectedProblemId = row.dataset.pid;
      renderProblemListSidebar();
      await renderProblemWorkspace(APP.selectedProblemId);
    });
  });
}

const STARTER_PY_CODE = `import sys
sys.setrecursionlimit(30000)

def solve():
    # 使用 sys.stdin.read().split() 快读应对 PAT 严格时限
    tokens = sys.stdin.read().split()
    if not tokens:
        return
    # 在此编写你的解题逻辑
    

if __name__ == "__main__":
    solve()
`;

async function renderProblemWorkspace(pid) {
  const ws = document.getElementById("probDetailWorkspace");
  if (!ws) return;
  const { problem: p, template: tpl, userRecord: rec } = await loadProblemDetail(pid);

  let leftBody = "";
  if (APP.problemSubTab === "zh") {
    leftBody = `
      <div style="padding:10px 12px;border-radius:6px;background:var(--bg-subtle);border-left:3px solid var(--accent);margin-bottom:12px;">
        <strong>Python 3 考场策略建议：</strong>${esc(p.pythonTip)}
      </div>
      <h4 style="margin:10px 0 6px;">中文题意提炼</h4>
      <p style="margin-top:0;white-space:pre-line;">${esc(p.summaryZh)}</p>
      <h4 style="margin:14px 0 6px;">算法与数据结构核心思路（来源：${esc(p.zhSource)}）</h4>
      <p style="margin-top:0;white-space:pre-line;">${esc(p.analysisZh || "结合题目约束与右侧模板直接建模求解。")}</p>
      <h4 style="margin:14px 0 6px;">官方样例（共 ${p.sampleCases.length} 组，右侧可直接一键运行 Python 3 验证）</h4>
      ${p.sampleCases
        .map(
          (sc) => `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
            <div><div style="font-size:12px;color:var(--text-secondary);font-weight:600;">${esc(sc.label)} 输入</div><pre class="code-block">${esc(sc.input.trimEnd())}</pre></div>
            <div><div style="font-size:12px;color:var(--text-secondary);font-weight:600;">${esc(sc.label)} 期望输出</div><pre class="code-block">${esc(sc.output)}</pre></div>
          </div>`
        )
        .join("")}
    `;
  } else if (APP.problemSubTab === "en") {
    leftBody = `
      <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:12.5px;color:var(--text-muted);">建议限速 3.5~4.5 分钟内读完英文原题并圈出破平局与无解格式词</span>
        <a href="${esc(p.pintiaUrl)}" target="_blank" rel="noreferrer" style="color:var(--accent);font-size:12.5px;font-weight:600;">在 Pintia 官网打开本题 ↗</a>
      </div>
      ${renderMarkdownLite(p.contentEn)}
    `;
  } else if (APP.problemSubTab === "py_tpl") {
    leftBody = tpl
      ? `
        <h4 style="margin:0 0 6px;">${esc(tpl.title)}</h4>
        <p style="margin:0 0 8px;color:var(--text-secondary);font-size:13px;">适用场景：${esc(tpl.whenToUse)}</p>
        <ul style="margin:0 0 10px;padding-left:18px;font-size:13px;color:var(--warn);">
          ${tpl.pitfalls.map((pit) => `<li>${esc(pit)}</li>`).join("")}
        </ul>
        <div style="margin-bottom:8px;"><button type="button" class="btn btn-sm" id="loadTplToEditorBtn">将此模板载入右侧编辑器</button></div>
        <pre class="code-block">${esc(tpl.code)}</pre>
      `
      : "<p>暂无绑定模板</p>";
  } else if (APP.problemSubTab === "solutions") {
    leftBody = `
      ${
        p.solutions.python3
          ? `<div style="margin-bottom:14px;">
               <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                 <strong>🐍 ${esc(p.solutions.python3Source)}</strong>
                 <button type="button" class="btn btn-sm" id="loadPySolToEditorBtn">载入右侧直接运行实测</button>
               </div>
               <pre class="code-block">${esc(p.solutions.python3)}</pre>
             </div>`
          : `<div style="padding:10px 12px;background:var(--warn-soft);border:1px solid #fde68a;border-radius:6px;margin-bottom:12px;font-size:13px;">
               本题可直接套用「<strong>${esc(tpl?.title || p.primaryCategory)}</strong>」用 Python 3 实现，并参考下方经过 PTA 满分验证的精简 C++ AC 逻辑对照翻译（并在右侧用官方样例一键实测）！
             </div>`
      }
      <div style="margin-bottom:12px;">
        <div style="font-weight:700;margin-bottom:6px;">📘 ${esc(p.solutions.cppPrimarySource)}（100% PTA AC 对照）</div>
        <pre class="code-block">${esc(p.solutions.cppPrimary)}</pre>
      </div>
      ${
        p.solutions.cppAlt
          ? `<div>
               <div style="font-weight:700;margin-bottom:6px;">📗 ${esc(p.solutions.cppAltSource)}（第二种写法对照）</div>
               <pre class="code-block">${esc(p.solutions.cppAlt)}</pre>
             </div>`
          : ""
      }
    `;
  }

  const editorInitial = rec.draftCode || p.solutions.python3 || STARTER_PY_CODE;

  ws.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:1px solid var(--border);padding-bottom:12px;margin-bottom:12px;flex-wrap:wrap;">
      <div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <h3 style="margin:0;font-size:18px;">${p.id}. ${esc(p.title)}</h3>
          <span class="tag tag-fast">${p.score} 分</span>
          <span class="tag">${p.timeLimitMs} ms / ${Math.round(p.memoryLimitKb / 1024)} MB</span>
          <span class="tag">通过率 ${(p.passRate * 100).toFixed(1)}%</span>
          ${pyBadge(p.pythonStrategy)}
        </div>
        <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
          ${p.algoTags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        <label style="font-size:12.5px;font-weight:600;color:var(--text-secondary);">掌握状态：</label>
        <select id="probStatusSelect" style="padding:5px 8px;border:1px solid var(--border-strong);border-radius:6px;">
          <option value="todo" ${rec.status === "todo" ? "selected" : ""}>未开始</option>
          <option value="learning" ${rec.status === "learning" ? "selected" : ""}>攻克中</option>
          <option value="ac_python" ${rec.status === "ac_python" ? "selected" : ""}>✅ Python 已 AC</option>
          <option value="review_tle" ${rec.status === "review_tle" ? "selected" : ""}>⚠️ 卡常 / 待复盘</option>
        </select>
      </div>
    </div>

    <div class="workspace-split">
      <div>
        <div class="subtabs">
          <button type="button" class="subtab-btn ${APP.problemSubTab === "zh" ? "active" : ""}" data-sub="zh">中文题意与思路</button>
          <button type="button" class="subtab-btn ${APP.problemSubTab === "en" ? "active" : ""}" data-sub="en">官方英文原题</button>
          <button type="button" class="subtab-btn ${APP.problemSubTab === "py_tpl" ? "active" : ""}" data-sub="py_tpl">Python3 对应模板</button>
          <button type="button" class="subtab-btn ${APP.problemSubTab === "solutions" ? "active" : ""}" data-sub="solutions">AC 题解 (${p.solutions.python3 ? "Py3 + C++" : "C++双解"})</button>
        </div>
        <div class="md-body">${leftBody}</div>
      </div>

      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
          <strong>本地 Python 3 样例评测沙箱 <span style="font-weight:400;font-size:12px;color:var(--text-muted);">(Ctrl+Enter 运行)</span></strong>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm" id="resetStarterBtn">重置快读底座</button>
            <button type="button" class="btn btn-sm" id="saveDraftBtn">保存代码草稿</button>
            <button type="button" class="btn btn-primary btn-sm" id="runSamplesBtn">▶ 运行官方样例评测</button>
          </div>
        </div>
        <textarea id="pyCodeEditor" class="code-editor" spellcheck="false" aria-label="Python 3 代码编辑器">${esc(editorInitial)}</textarea>

        <details style="margin-top:8px;">
          <summary style="cursor:pointer;font-size:12.5px;color:var(--text-secondary);font-weight:600;">自定义测试输入 / 错因笔记（点击展开）</summary>
          <div style="margin-top:8px;display:grid;gap:8px;">
            <textarea id="customStdin" rows="3" placeholder="输入自定义测试数据（留空则默认跑全部官方样例）..." style="width:100%;font-family:var(--font-mono);font-size:12.5px;padding:8px;border:1px solid var(--border-strong);border-radius:6px;"></textarea>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-sm" id="runCustomBtn">运行自定义输入</button>
            </div>
            <textarea id="probNoteInput" rows="2" placeholder="记录本题易错点（如：N=1 边界、末尾英文句号、孤立链表节点）..." style="width:100%;padding:8px;border:1px solid var(--border-strong);border-radius:6px;">${esc(rec.note || "")}</textarea>
          </div>
        </details>

        <div id="judgeOutputBox" style="margin-top:10px;"></div>
      </div>
    </div>
  `;

  ws.querySelectorAll(".subtab-btn").forEach((b) => {
    b.addEventListener("click", () => {
      APP.problemSubTab = b.dataset.sub;
      renderProblemWorkspace(pid);
    });
  });

  const editor = document.getElementById("pyCodeEditor");
  editor.addEventListener("keydown", (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const s = editor.selectionStart;
      const end = editor.selectionEnd;
      editor.value = editor.value.slice(0, s) + "    " + editor.value.slice(end);
      editor.selectionStart = editor.selectionEnd = s + 4;
    } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      document.getElementById("runSamplesBtn").click();
    }
  });

  document.getElementById("loadTplToEditorBtn")?.addEventListener("click", () => {
    editor.value = tpl.code;
  });
  document.getElementById("loadPySolToEditorBtn")?.addEventListener("click", () => {
    editor.value = p.solutions.python3;
  });
  document.getElementById("resetStarterBtn").addEventListener("click", () => {
    editor.value = STARTER_PY_CODE;
  });

  const persistProblemRecord = async (extra = {}) => {
    const payload = {
      problemId: pid,
      status: document.getElementById("probStatusSelect").value,
      draftCode: editor.value,
      note: document.getElementById("probNoteInput").value,
      ...extra,
    };
    const resp = await api("/api/progress", { method: "POST", body: JSON.stringify(payload) });
    APP.data.userState = resp.userState;
    APP.data.adaptivePlan = resp.adaptivePlan;
    updateGlobalChrome();
    renderProblemListSidebar();
  };

  document.getElementById("probStatusSelect").addEventListener("change", async () => {
    await persistProblemRecord();
    notify(`已更新 ${pid} 状态，每日动态课表与分数预测已同步刷新！`);
  });

  document.getElementById("saveDraftBtn").addEventListener("click", async () => {
    await persistProblemRecord();
    notify(`已保存 ${pid} 的 Python3 代码与笔记到本地磁盘。`);
  });

  const executeRun = async (useCustom) => {
    const outBox = document.getElementById("judgeOutputBox");
    outBox.innerHTML = `<div style="padding:10px;background:var(--bg-subtle);border-radius:6px;">正在调用本机 Python 3 执行评测...</div>`;
    const customInput = useCustom ? document.getElementById("customStdin").value : "";
    try {
      const res = await api("/api/run-python", {
        method: "POST",
        body: JSON.stringify({ problemId: pid, code: editor.value, customInput }),
      });
      const warnHtml = res.warnings?.length
        ? `<div style="padding:8px 10px;background:var(--warn-soft);border:1px solid #fde68a;border-radius:6px;margin-bottom:8px;font-size:12.5px;color:var(--warn);">
             <strong>⚠️ PAT Python3 静态风险扫描提示：</strong><ul style="margin:4px 0 0;padding-left:18px;">${res.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>
           </div>`
        : "";
      const allAc = res.mode === "samples" && res.results.every((r) => r.verdict === "AC");
      const cards = res.results
        .map((r) => {
          const vMap = {
            AC: ["✅ 答案正确 (AC)", "tag-adv"],
            PE: ["⚠️ 格式错误 (PE：检查行末多余空格或换行)", "tag-tight"],
            WA: ["❌ 答案错误 (WA)", "tag-danger"],
            NZEC: ["💥 非零返回 (Runtime Error / 异常退出)", "tag-danger"],
            TLE: ["⏱️ 运行超时 (TLE)", "tag-danger"],
            DONE: ["▶ 自定义运行完成", "tag-fast"],
          };
          const [vTxt, vCls] = vMap[r.verdict] || vMap.DONE;
          return `
            <div style="border:1px solid var(--border);border-radius:6px;padding:9px 11px;margin-bottom:8px;background:var(--bg-surface);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <strong>${esc(r.label)}</strong>
                <div style="display:flex;gap:6px;align-items:center;">
                  <span style="font-size:12px;color:${r.elapsedMs > (r.timeLimitMs || 400) ? "var(--danger)" : "var(--text-muted)"};">耗时 ${r.elapsedMs} ms（时限 ${p.timeLimitMs} ms）</span>
                  <span class="tag ${vCls}">${vTxt}</span>
                </div>
              </div>
              ${
                r.verdict === "AC"
                  ? `<pre class="code-block" style="margin:0;">${esc(r.actual)}</pre>`
                  : `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                       <div><div style="font-size:11.5px;color:var(--text-muted);">实际输出</div><pre class="code-block" style="margin:0;">${esc(r.actual || "(无输出)")}</pre></div>
                       ${r.expected ? `<div><div style="font-size:11.5px;color:var(--text-muted);">期望输出</div><pre class="code-block" style="margin:0;">${esc(r.expected)}</pre></div>` : ""}
                     </div>`
              }
              ${r.stderr ? `<pre class="code-block" style="margin-top:6px;color:#fca5a5;">${esc(r.stderr)}</pre>` : ""}
            </div>
          `;
        })
        .join("");

      outBox.innerHTML =
        warnHtml +
        (allAc
          ? `<div style="padding:8px 10px;background:var(--ok-soft);border:1px solid #86efac;border-radius:6px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;">
               <span class="text-ok" style="font-weight:600;">🎉 全部官方样例通过！是否将该题标记为「Python 已 AC」并更新计划？</span>
               <button type="button" class="btn btn-ok btn-sm" id="quickMarkAcBtn">标记为已 AC</button>
             </div>`
          : "") +
        cards;

      document.getElementById("quickMarkAcBtn")?.addEventListener("click", async () => {
        document.getElementById("probStatusSelect").value = "ac_python";
        await persistProblemRecord({ status: "ac_python" });
        notify(`恭喜攻克 ${pid}！已计入你的 AC 进度并自动递补后续计划！`);
      });
    } catch (err) {
      outBox.innerHTML = `<div style="padding:10px;background:var(--danger-soft);color:var(--danger);border-radius:6px;">评测异常：${esc(err.message)}</div>`;
    }
  };

  document.getElementById("runSamplesBtn").addEventListener("click", () => executeRun(false));
  document.getElementById("runCustomBtn").addEventListener("click", () => executeRun(true));
}

/* ================= 04. 算法全景与 Python3 模板库 ================= */
function renderAlgoView() {
  const box = document.getElementById("tab-algo");
  const { overview, categories, pythonTemplates } = APP.data.algoAnalysis;
  const acSet = new Set(
    Object.entries(APP.data.userState.problemRecords || {})
      .filter(([, r]) => r.status === "ac_python")
      .map(([id]) => id)
  );

  const catRows = categories
    .map((c) => {
      const solvedInCat = c.allProblemIds.filter((id) => acSet.has(id)).length;
      const pills = c.mustPracticeIds
        .map((id) => `<button type="button" class="prob-pill ${acSet.has(id) ? "done" : ""}" onclick="jumpToProblem('${id}')">${acSet.has(id) ? "✓ " : ""}${id}</button>`)
        .join("");
      return `
        <tr>
          <td>
            <strong>${esc(c.category)}</strong>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">${esc(c.description)}</div>
          </td>
          <td>
            <strong>${c.primaryCount} 题</strong> (${c.sharePercent}%)
            <div class="bar-track" style="margin-top:5px;"><div class="bar-fill" style="width:${Math.min(100, c.sharePercent * 5.5)}%"></div></div>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:3px;">含交叉考点共 ${c.totalInvolvedCount} 题 · 已AC ${solvedInCat}/${c.primaryCount}</div>
          </td>
          <td>20分:${c.scoreBreakdown["20"]} · 25分:${c.scoreBreakdown["25"]} · 30分:${c.scoreBreakdown["30"]}<br/><span style="font-size:12px;color:var(--text-muted);">官方平均通过率 ${(c.avgPassRate * 100).toFixed(1)}%</span></td>
          <td>
            <span class="tag tag-adv">降维 ${c.pythonBreakdown.advantage}</span>
            <span class="tag tag-fast">快读 ${c.pythonBreakdown.fast_io}</span>
            ${c.pythonBreakdown.tight_limit ? `<span class="tag tag-tight">卡常 ${c.pythonBreakdown.tight_limit}</span>` : ""}
          </td>
          <td>${pills}</td>
        </tr>
      `;
    })
    .join("");

  const tplCards = pythonTemplates
    .map(
      (t) => `
      <div class="card">
        <div class="card-header">
          <div>
            <h4 style="margin:0;font-size:15px;">${esc(t.title)}</h4>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:2px;">适用：${esc(t.whenToUse)}</div>
          </div>
          <button type="button" class="btn btn-sm copy-tpl-btn" data-code="${esc(t.code)}">复制 Python3 模板</button>
        </div>
        <ul style="margin:0 0 10px;padding-left:18px;font-size:12.5px;color:var(--warn);">
          ${t.pitfalls.map((p) => `<li>${esc(p)}</li>`).join("")}
        </ul>
        <pre class="code-block" style="margin:0;">${esc(t.code)}</pre>
      </div>`
    )
    .join("");

  box.innerHTML = `
    <div class="card" style="background:var(--accent-soft);border-color:var(--accent-border);">
      <h3 class="card-title" style="margin-bottom:6px;">PAT 甲级命题结构铁律与 Python 3 选手总策略</h3>
      <p style="margin:0;font-size:13.5px;">${esc(overview.examStructureLaw)}</p>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;">
        <span class="tag tag-adv">🐍 Python 降维打击题：${overview.pythonSurvivability.advantage} 题 (30.7%)</span>
        <span class="tag tag-fast">⚡ Python 快读规范稳过题：${overview.pythonSurvivability.fast_io} 题 (57.5%)</span>
        <span class="tag tag-tight">⚠️ <=200ms 极限卡常题：仅 ${overview.pythonSurvivability.tight_limit} 题 (11.7%，平铺一维数组可拿满或高比例测试点分)</span>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h3 class="card-title">179 道甲级真题 · 12 大算法与数据结构知识点定量分布表</h3></div>
      <table class="data-table">
        <thead>
          <tr>
            <th style="width:28%">算法与数据结构模块</th>
            <th style="width:16%">主考点题量与占比</th>
            <th style="width:18%">分值构成与均通过率</th>
            <th style="width:18%">Python3 适性构成</th>
            <th style="width:20%">最高优先级必刷代表题</th>
          </tr>
        </thead>
        <tbody>${catRows}</tbody>
      </table>
    </div>

    <h3 style="margin:20px 0 12px;">12 套 PAT 甲级 Python 3 考场实战防坑模板库</h3>
    ${tplCards}
  `;

  box.querySelectorAll(".copy-tpl-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(btn.dataset.code);
      notify("已复制 Python 3 模板到剪贴板！");
    });
  });
}

/* ================= 05. PAT 英语高频词库与生死句式 ================= */
function renderEnglishView() {
  const box = document.getElementById("tab-english");
  const { corpusStats, lexiconModules, sentencePatterns } = APP.data.englishAnalysis;
  const mastered = new Set(APP.data.userState.masteredWords || []);

  const patternRows = sentencePatterns
    .map(
      (s) => `
      <tr>
        <td><code style="font-weight:600;color:var(--accent);">${esc(s.pattern)}</code><br/><span style="font-size:12.5px;color:var(--text-secondary);">${esc(s.translation)}</span></td>
        <td>${esc(s.codingMapping)}</td>
        <td><span class="tag tag-tight">${esc(s.trapLevel)}</span><br/>${s.exampleId.split("/").map((id) => `<button type="button" class="prob-pill" onclick="jumpToProblem('${id.trim()}')">${id.trim()}</button>`).join("")}</td>
      </tr>`
    )
    .join("");

  const modOpts = lexiconModules.map((m) => `<option value="${esc(m.module)}" ${APP.wordFilter.mod === m.module ? "selected" : ""}>${esc(m.module)} (${m.count}词)</option>`).join("");

  const filteredWords = [];
  for (const m of lexiconModules) {
    if (APP.wordFilter.mod !== "all" && APP.wordFilter.mod !== m.module) continue;
    for (const w of m.words) {
      const isM = mastered.has(w.word);
      if (APP.wordFilter.status === "unmastered" && isM) continue;
      if (APP.wordFilter.status === "mastered" && !isM) continue;
      if (APP.wordFilter.q && !`${w.word} ${w.meaningZh} ${w.examTip}`.toLowerCase().includes(APP.wordFilter.q.toLowerCase())) continue;
      filteredWords.push({ ...w, moduleName: m.module, isMastered: isM });
    }
  }

  const wordCards = filteredWords
    .map(
      (w) => `
      <div class="word-card ${w.isMastered ? "mastered" : ""}">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:15.5px;font-family:var(--font-mono);color:var(--accent);">${esc(w.word)}</strong>
          <button type="button" class="btn btn-sm toggle-word-btn ${w.isMastered ? "btn-ok" : ""}" data-word="${esc(w.word)}">${w.isMastered ? "✓ 已掌握" : "标记掌握"}</button>
        </div>
        <div style="font-weight:600;font-size:13.5px;">${esc(w.meaningZh)}</div>
        <div style="font-size:12.5px;color:var(--text-secondary);">💡 考场映射：${esc(w.examTip)}</div>
        <div style="margin-top:auto;padding-top:4px;display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:var(--text-muted);flex-wrap:wrap;gap:4px;">
          <span>真题出现 <strong>${w.corpusCount}</strong> 次</span>
          <div>${w.exampleProblems.slice(0, 3).map((pid) => `<button type="button" class="prob-pill" style="padding:1px 6px;font-size:11px;" onclick="jumpToProblem('${pid}')">${pid}</button>`).join("")}</div>
        </div>
      </div>`
    )
    .join("");

  box.innerHTML = `
    <div class="card" style="background:var(--accent-soft);border-color:var(--accent-border);">
      <h3 class="card-title" style="margin-bottom:6px;">全量 179 题英语语料统计结论（无需盲背六级大纲，精准突破 63 个高频核心词 + 8 大句式即可！）</h3>
      <p style="margin:0;font-size:13.5px;">${esc(corpusStats.insight)}</p>
    </div>

    <div class="card">
      <div class="card-header"><h3 class="card-title">8 大生死规范句式与 Python 代码直译映射表（考前必背，防审题翻车）</h3></div>
      <table class="data-table">
        <thead>
          <tr>
            <th style="width:42%">PAT 高频英文原句模式与精准释义</th>
            <th style="width:38%">Python 3 考场代码条件映射</th>
            <th style="width:20%">危险等级与典型真题</th>
          </tr>
        </thead>
        <tbody>${patternRows}</tbody>
      </table>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">PAT 甲级 5 大领域高频核心词库（已掌握 ${mastered.size} / ${APP.data.adaptivePlan.totalCoreWords} 词，点击「标记掌握」实时提升审题预测分）</h3>
      </div>
      <div class="filter-bar" style="grid-template-columns: 1.4fr 1.4fr 1fr;">
        <input type="search" id="wQuery" placeholder="搜索英文单词或中文释义..." value="${esc(APP.wordFilter.q)}" />
        <select id="wMod">
          <option value="all">全部 5 大词汇领域</option>
          ${modOpts}
        </select>
        <select id="wStatus">
          <option value="all" ${APP.wordFilter.status === "all" ? "selected" : ""}>全部状态 (${APP.data.adaptivePlan.totalCoreWords})</option>
          <option value="unmastered" ${APP.wordFilter.status === "unmastered" ? "selected" : ""}>仅看未掌握 (${APP.data.adaptivePlan.totalCoreWords - mastered.size})</option>
          <option value="mastered" ${APP.wordFilter.status === "mastered" ? "selected" : ""}>已掌握 (${mastered.size})</option>
        </select>
      </div>
      <div class="word-grid">${wordCards || '<p style="color:var(--text-muted);">当前筛选下暂无词汇。</p>'}</div>
    </div>
  `;

  document.getElementById("wQuery").addEventListener("input", (e) => {
    APP.wordFilter.q = e.target.value;
    renderEnglishView();
  });
  document.getElementById("wMod").addEventListener("change", (e) => {
    APP.wordFilter.mod = e.target.value;
    renderEnglishView();
  });
  document.getElementById("wStatus").addEventListener("change", (e) => {
    APP.wordFilter.status = e.target.value;
    renderEnglishView();
  });

  box.querySelectorAll(".toggle-word-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const resp = await api("/api/progress", {
        method: "POST",
        body: JSON.stringify({ toggleWord: btn.dataset.word }),
      });
      APP.data.userState = resp.userState;
      APP.data.adaptivePlan = resp.adaptivePlan;
      updateGlobalChrome();
      renderEnglishView();
    });
  });
}

/* ================= 打卡弹窗 ================= */
function openCheckinModal() {
  document.getElementById("ciHours").value = APP.data.userState.dailyHours || 3.5;
  document.getElementById("ciBlocker").value = APP.data.userState.activeBlocker || "none";
  document.getElementById("checkinModal").classList.remove("hidden");
}

function closeCheckinModal() {
  document.getElementById("checkinModal").classList.add("hidden");
}

async function init() {
  try {
    APP.data = await api("/api/bootstrap");
    updateGlobalChrome();

    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    document.getElementById("quickCheckinBtn").addEventListener("click", openCheckinModal);
    document.getElementById("closeCheckinModal").addEventListener("click", closeCheckinModal);
    document.getElementById("cancelCheckinBtn").addEventListener("click", closeCheckinModal);

    document.getElementById("checkinForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const solvedRaw = document.getElementById("ciSolvedIds").value;
      const solvedIds = solvedRaw.split(/[\s,，;；]+/).filter(Boolean);
      const resp = await api("/api/checkin", {
        method: "POST",
        body: JSON.stringify({
          date: document.getElementById("ciDate").value,
          hours: Number(document.getElementById("ciHours").value),
          solvedIds,
          blocker: document.getElementById("ciBlocker").value,
          mockScore: document.getElementById("ciMockScore").value,
          note: document.getElementById("ciNote").value,
        }),
      });
      APP.data.userState = resp.userState;
      APP.data.adaptivePlan = resp.adaptivePlan;
      closeCheckinModal();
      document.getElementById("ciSolvedIds").value = "";
      document.getElementById("ciNote").value = "";
      updateGlobalChrome();
      switchTab("plan");
      notify(`打卡成功！最新进度与瓶颈状态已保存，剩余 ${resp.adaptivePlan.daysLeft} 天冲刺计划已实时重排！`);
    });

    // Default entry tab: diagnostic if not taken yet, else plan
    switchTab(APP.data.userState.diagnosticResult ? "plan" : "diagnostic");
  } catch (err) {
    document.body.innerHTML = `<div style="padding:40px;color:#b91c1c;">系统初始化失败：${esc(err.message)}</div>`;
  }
}

init();
