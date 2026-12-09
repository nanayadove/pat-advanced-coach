import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  ExternalLink,
  Lightbulb,
  ListFilter,
  Pause,
  Play,
  RotateCcw,
  Save,
  Search,
  Square,
  Terminal,
  Volume2,
} from "lucide-react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { oneDark } from "@codemirror/theme-one-dark";
import type {
  BootstrapPayload,
  ProblemDetailPayload,
  RunPythonResponse,
} from "../types";
import {
  speakSequence,
  speakText,
  stopSpeech,
  togglePauseSpeech,
  useTtsState,
} from "../utils/ttsPlayer";
import { formatClock } from "./PatPetWidget";
import type { PetStateSnapshot } from "../types";

const STARTER_PY_CODE = `import sys
sys.setrecursionlimit(30000)

def solve():
    # 使用 sys.stdin.read().split() 快读应对 PAT 150~400ms 严格时限
    tokens = sys.stdin.read().split()
    if not tokens:
        return
    # 在此编写你的 PAT 甲级 Python 3 解法
    

if __name__ == "__main__":
    solve()
`;

interface Props {
  data: BootstrapPayload;
  problemId: string;
  petState: PetStateSnapshot;
  onSelectProblem: (pid: string) => void;
  onBackToMission: () => void;
  onOpenDictionary: (word?: string) => void;
  onProblemAc: (pid: string) => void;
  onPromptPetTimer: () => void;
  onRefresh: (next: Partial<BootstrapPayload>) => void;
  onNotify: (msg: string) => void;
}

function cleanMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\$\$([^$]+)\$\$/g, " $1 ")
    .replace(/`([^`]+)`/g, " $1 ")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^#{1,4}\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSpeechSegments(
  pid: string,
  md: string,
  onlySpec = false
): { key: string; text: string }[] {
  if (!md) return [];
  const noCode = md.replace(/```[\s\S]*?```/g, "\n\n");
  const blocks = noCode
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const items: { key: string; text: string }[] = [];
  let inSpecSection = !onlySpec;

  blocks.forEach((b, idx) => {
    if (/^#{2,4}\s*Sample\s+(Input|Output)/i.test(b)) {
      inSpecSection = false;
      return;
    }
    if (/^#{2,4}\s*(Input|Output)\s+Specification/i.test(b)) {
      inSpecSection = true;
    }
    if (!inSpecSection) return;
    const cleaned = cleanMarkdownForSpeech(b);
    if (cleaned.length >= 6 && /[a-zA-Z]{3,}/.test(cleaned)) {
      items.push({ key: `en_seg_${pid}_${idx}`, text: cleaned });
    }
  });
  return items;
}

function renderPatMarkdown(
  pid: string,
  md: string,
  activeSpeechKey: string | null,
  voice?: string,
  rate?: string
): React.ReactNode {
  if (!md) return null;
  const parts = md.split(/(```[\s\S]*?```)/g);
  let proseCounter = -1;

  return parts.map((chunk, idx) => {
    if (chunk.startsWith("```")) {
      const match = chunk.match(/^```[^\n]*\n([\s\S]*?)```$/);
      const body = match ? match[1].replace(/\n$/, "") : chunk;
      return (
        <pre
          key={idx}
          className="my-2.5 overflow-x-auto rounded-xl bg-slate-900 p-3.5 font-mono text-xs leading-relaxed text-slate-100"
        >
          {body}
        </pre>
      );
    }
    const paragraphs = chunk.split(/\n{2,}/).filter((x) => x.trim().length > 0);
    return paragraphs.map((p, pIdx) => {
      proseCounter += 1;
      const segKey = `en_seg_${pid}_${proseCounter}`;
      const isReadingThis = activeSpeechKey === segKey;
      const trimmed = p.trim();
      if (trimmed.startsWith("### ")) {
        return (
          <h4
            key={`${idx}-${pIdx}`}
            className="mt-4 mb-1.5 text-sm font-bold text-slate-900"
          >
            {trimmed.replace(/^###\s+/, "")}
          </h4>
        );
      }
      if (trimmed.startsWith("## ")) {
        return (
          <h3
            key={`${idx}-${pIdx}`}
            className="mt-4 mb-1.5 text-base font-bold text-slate-900"
          >
            {trimmed.replace(/^##\s+/, "")}
          </h3>
        );
      }
      const imgMatch = trimmed.match(/!\[([^\]]*)\]\((https?:\/\/[^)]+)\)/);
      if (imgMatch && trimmed.length < imgMatch[0].length + 20) {
        return (
          <div key={`${idx}-${pIdx}`} className="my-3 flex justify-center">
            <img
              src={imgMatch[2]}
              alt={imgMatch[1] || "PAT diagram"}
              className="max-h-64 rounded-xl border border-slate-200 bg-white p-2"
            />
          </div>
        );
      }
      const cleanedSpeech = cleanMarkdownForSpeech(trimmed);
      const tokens = trimmed.split(/(\$\$[^$]+\$\$|`[^`]+`)/g);
      return (
        <div
          key={`${idx}-${pIdx}`}
          className={`group relative my-2 rounded-xl px-2.5 py-1.5 transition-colors ${
            isReadingThis
              ? "bg-indigo-50/90 ring-1 ring-indigo-300"
              : "hover:bg-slate-50/80"
          }`}
        >
          {cleanedSpeech.length >= 10 && (
            <button
              type="button"
              data-no-dict-popup="true"
              onClick={() =>
                speakText(cleanedSpeech, segKey, { voice, rate })
              }
              title="朗读这一段英文"
              className={`float-right ml-2 mt-0.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold transition-opacity cursor-pointer ${
                isReadingThis
                  ? "bg-indigo-600 text-white opacity-100"
                  : "bg-slate-100 text-slate-500 opacity-0 group-hover:opacity-100 hover:bg-indigo-100 hover:text-indigo-700"
              }`}
            >
              <Volume2 className="h-3 w-3" />
              {isReadingThis ? "朗读中" : "读此段"}
            </button>
          )}
          <p className="text-[13px] leading-relaxed text-slate-700 whitespace-pre-line">
            {tokens.map((tok, tIdx) => {
              if (tok.startsWith("$$") && tok.endsWith("$$")) {
                return (
                  <code
                    key={tIdx}
                    className="mx-0.5 rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-xs font-medium text-indigo-800"
                  >
                    {tok.slice(2, -2)}
                  </code>
                );
              }
              if (tok.startsWith("`") && tok.endsWith("`")) {
                return (
                  <code
                    key={tIdx}
                    className="mx-0.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800"
                  >
                    {tok.slice(1, -1)}
                  </code>
                );
              }
              return <React.Fragment key={tIdx}>{tok}</React.Fragment>;
            })}
          </p>
        </div>
      );
    });
  });
}

export const SandboxView: React.FC<Props> = ({
  data,
  problemId,
  petState,
  onSelectProblem,
  onBackToMission,
  onOpenDictionary,
  onProblemAc,
  onPromptPetTimer,
  onRefresh,
  onNotify,
}) => {
  const tts = useTtsState();
  const ttsSettings = data.userState.ttsSettings;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detail, setDetail] = useState<ProblemDetailPayload | null>(null);
  const [leftTab, setLeftTab] = useState<"zh" | "en" | "sol">("zh");
  const [code, setCode] = useState(STARTER_PY_CODE);
  const [status, setStatus] = useState("todo");
  const [note, setNote] = useState("");
  const [customStdin, setCustomStdin] = useState("");
  const [customDrawer, setCustomDrawer] = useState(false);
  const [running, setRunning] = useState(false);
  const [judgeRes, setJudgeRes] = useState<RunPythonResponse | null>(null);

  // Filters for 179 drawer
  const [q, setQ] = useState("");
  const [fCat, setFCat] = useState("all");
  const [fScore, setFScore] = useState("all");
  const [fPy, setFPy] = useState("all");

  useEffect(() => {
    let mounted = true;
    window.patCoach.getProblem(problemId).then((res: ProblemDetailPayload) => {
      if (!mounted) return;
      setDetail(res);
      const savedDraft = (res.userRecord?.draftCode || "").trim();
      setCode(savedDraft ? res.userRecord.draftCode : STARTER_PY_CODE);
      setStatus(res.userRecord?.status || "todo");
      setNote(res.userRecord?.note || "");
      setJudgeRes(null);
      setLeftTab("zh");
    });
    return () => {
      mounted = false;
    };
  }, [problemId]);

  const handleRun = useCallback(
    async (useCustom = false) => {
      if (running) return;
      setRunning(true);
      try {
        const res: RunPythonResponse = await window.patCoach.runPython({
          problemId,
          code,
          customInput: useCustom ? customStdin : "",
        });
        setJudgeRes(res);
      } catch (err: unknown) {
        onNotify(`评测执行异常: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setRunning(false);
      }
    },
    [code, customStdin, onNotify, problemId, running]
  );

  const cmExtensions = useMemo(() => [python()], []);

  const persistRecord = async (nextStatus?: string) => {
    const finalStatus = nextStatus || status;
    const res = await window.patCoach.updateProgress({
      problemId,
      status: finalStatus,
      draftCode: code,
      note,
    });
    setStatus(finalStatus);
    onRefresh(res);
  };

  const handleMarkAcAndAdvance = async () => {
    onProblemAc(problemId);
    await persistRecord("ac_python");
    const nextUnsolved = data.todayMission.problems.find(
      (x) => x.id !== problemId && !x.isSolved
    );
    if (nextUnsolved) {
      onNotify(`恭喜通过 ${problemId}！已自动为你切入今日下一题 ${nextUnsolved.id}。`);
      onSelectProblem(nextUnsolved.id);
    } else {
      onNotify(`太强了！今日题单里的题目已全部攻克！`);
      onBackToMission();
    }
  };

  const filteredList = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return data.problems.filter((p) => {
      if (fCat !== "all" && p.primaryCategory !== fCat) return false;
      if (fScore !== "all" && String(p.score) !== fScore) return false;
      if (fPy === "recent" && !p.isRecentExam) return false;
      else if (fPy !== "all" && fPy !== "recent" && p.pythonStrategy !== fPy)
        return false;
      if (
        kw &&
        !`${p.id} ${p.title} ${p.summaryZh} ${p.primaryCategory}`
          .toLowerCase()
          .includes(kw)
      ) {
        return false;
      }
      return true;
    });
  }, [data.problems, fCat, fPy, fScore, q]);

  const allSamplesAc =
    judgeRes?.mode === "samples" &&
    judgeRes.results.length > 0 &&
    judgeRes.results.every((r) => r.verdict === "AC");

  const p = detail?.problem;
  const tpl = detail?.template;

  return (
    <div className="flex h-full flex-col bg-slate-100/70">
      {/* Top IDE Sub-Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-2 overflow-x-auto">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onBackToMission}
            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> 今日清单
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              drawerOpen
                ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <ListFilter className="h-3.5 w-3.5" />
            {drawerOpen ? "收起题库" : "179 题库"}
          </button>

          {p && (
            <div className="flex items-center gap-1.5 pl-1 min-w-0">
              <span className="font-mono text-sm font-bold text-slate-900 whitespace-nowrap">
                {p.id}. {p.title}
              </span>
              <span className="shrink-0 whitespace-nowrap rounded-md bg-indigo-50 px-1.5 py-0.5 text-xs font-semibold text-indigo-700">
                {p.score}分
              </span>
              <span className="shrink-0 whitespace-nowrap rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                {p.timeLimitMs}ms
              </span>
              {petState.problem?.id === p.id && (
                <button
                  type="button"
                  onClick={onPromptPetTimer}
                  className="ml-0.5 inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] text-slate-600 hover:border-indigo-300 hover:bg-indigo-50/70 transition-colors cursor-pointer"
                  title="点击唤起小派桌宠切换阅读/审题/编码计时"
                >
                  <span className={petState.phase === "reading" && petState.running ? "font-bold text-sky-600" : ""}>
                    读 {formatClock(petState.readingSec)}
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className={petState.phase === "analysis" && petState.running ? "font-bold text-violet-600" : ""}>
                    审 {formatClock(petState.analysisSec)}
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className={petState.phase === "coding" && petState.running ? "font-bold text-emerald-600" : ""}>
                    码 {formatClock(petState.codingSec)}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={status}
            onChange={async (e) => {
              if (e.target.value === "ac_python") {
                onProblemAc(problemId);
              }
              await persistRecord(e.target.value);
              onNotify(`已更新 ${problemId} 掌握状态`);
            }}
            className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="todo">状态：未开始</option>
            <option value="learning">状态：攻克中</option>
            <option value="ac_python">状态：Python 已 AC</option>
            <option value="review_tle">状态：卡常 / 待复盘</option>
          </select>

          <button
            type="button"
            onClick={() => setCode(STARTER_PY_CODE)}
            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="重置为干净的快读骨架代码"
          >
            <RotateCcw className="h-3.5 w-3.5" /> 骨架
          </button>

          <button
            type="button"
            onClick={async () => {
              await persistRecord();
              onNotify(`已保存 ${problemId} 代码草稿`);
            }}
            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" /> 保存
          </button>

          <button
            type="button"
            disabled={running}
            onClick={() => handleRun(false)}
            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 shadow-xs cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {running ? "评测中..." : "运行样例 (Ctrl+Enter)"}
          </button>
        </div>
      </div>

      {/* Celebratory Green AC Banner */}
      {allSamplesAc && (
        <div className="flex items-center justify-between bg-emerald-600 px-5 py-2 text-white">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <CheckCircle2 className="h-4 w-4" />
            <span>全部官方测试样例通过 (AC)！代码输出格式完全匹配。</span>
          </div>
          <button
            type="button"
            onClick={handleMarkAcAndAdvance}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
          >
            标记已通过并挑战下一题 <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Optional Collapsible 179-Problem Drawer */}
        {drawerOpen && (
          <div className="flex w-76 shrink-0 flex-col border-r border-slate-200 bg-white">
            <div className="space-y-2 border-b border-slate-100 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="搜题号 / 标题 / 中文考点..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 py-1.5 text-xs focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <select
                  value={fCat}
                  onChange={(e) => setFCat(e.target.value)}
                  className="rounded-md border border-slate-200 px-1.5 py-1 text-[11px] text-slate-700"
                >
                  <option value="all">全部模块</option>
                  {data.algoAnalysis.categories.map((c) => (
                    <option key={c.category} value={c.category}>
                      {c.category}
                    </option>
                  ))}
                </select>
                <select
                  value={fScore}
                  onChange={(e) => setFScore(e.target.value)}
                  className="rounded-md border border-slate-200 px-1.5 py-1 text-[11px] text-slate-700"
                >
                  <option value="all">全部分值</option>
                  <option value="20">20 分</option>
                  <option value="25">25 分</option>
                  <option value="30">30 分</option>
                </select>
                <select
                  value={fPy}
                  onChange={(e) => setFPy(e.target.value)}
                  className="rounded-md border border-slate-200 px-1.5 py-1 text-[11px] text-slate-700"
                >
                  <option value="all">Py3适性</option>
                  <option value="recent">近届新题</option>
                  <option value="advantage">降维优势</option>
                  <option value="fast_io">快读稳过</option>
                  <option value="tight_limit">高危卡常</option>
                </select>
              </div>
              <div className="text-[11px] text-slate-400">
                共筛出 {filteredList.length} / 179 题
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {filteredList.map((item) => {
                const st = data.userState.problemRecords?.[item.id]?.status;
                const active = item.id === problemId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectProblem(item.id)}
                    className={`w-full px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      active ? "bg-indigo-50/90" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-xs font-semibold ${
                          active ? "text-indigo-700" : "text-slate-800"
                        }`}
                      >
                        {item.id} · {item.title}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-indigo-600">
                        {item.score}分
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span>{item.primaryCategory}</span>
                      {st === "ac_python" && (
                        <span className="ml-auto rounded bg-emerald-100 px-1.5 py-0.2 font-semibold text-emerald-700">
                          已AC
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Left Column: Problem Statement / Chinese Guide / Solutions */}
        <div className="flex w-[47%] min-w-[380px] flex-col border-r border-slate-200 bg-white">
          {/* Segmented Sub-tabs */}
          <div className="flex items-center gap-1 border-b border-slate-100 bg-slate-50/80 px-3 py-2">
            <button
              type="button"
              onClick={() => setLeftTab("zh")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                leftTab === "zh"
                  ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200/80"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" /> 1. 中文题意与样例
            </button>
            <button
              type="button"
              onClick={() => setLeftTab("en")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                leftTab === "en"
                  ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200/80"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Code2 className="h-3.5 w-3.5" /> 2. 官方英文原题
            </button>
            <button
              type="button"
              onClick={() => setLeftTab("sol")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                leftTab === "sol"
                  ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200/80"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" /> 3. 卡壳看模板与题解
            </button>
          </div>

          {/* Left Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-5">
            {!p ? (
              <div className="text-xs text-slate-400">正在加载题目数据...</div>
            ) : leftTab === "zh" ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5 text-xs leading-relaxed text-indigo-950">
                  <span className="font-semibold text-indigo-700">
                    Python 3 考场提示：
                  </span>
                  {p.pythonTip}
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    题目要你做什么（中文提炼）
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-700 whitespace-pre-line">
                    {p.summaryZh}
                  </p>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    核心解题思路
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600 whitespace-pre-line">
                    {p.analysisZh}
                  </p>
                </div>

                <div className="space-y-3 pt-1">
                  <h3 className="text-sm font-bold text-slate-900">
                    官方测试样例（共 {p.sampleCases.length} 组）
                  </h3>
                  {p.sampleCases.map((sc, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                    >
                      <div className="text-xs font-semibold text-slate-600">
                        {sc.label}
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <div className="mb-1 text-[11px] font-medium text-slate-400">
                            输入 (Input)
                          </div>
                          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-2.5 font-mono text-xs text-slate-100">
                            {sc.input.trimEnd()}
                          </pre>
                        </div>
                        <div>
                          <div className="mb-1 text-[11px] font-medium text-slate-400">
                            期望输出 (Output)
                          </div>
                          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-2.5 font-mono text-xs text-emerald-300">
                            {sc.output}
                          </pre>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : leftTab === "en" ? (
              <div className="space-y-3">
                {/* Neural Voice Companion Reader & Dictionary Bar */}
                <div
                  data-no-dict-popup="true"
                  className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const segs = extractSpeechSegments(p.id, p.contentEn, false);
                          speakSequence(segs, {
                            voice: ttsSettings?.voice,
                            rate: ttsSettings?.rate,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" /> 朗读英文全文
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const segs = extractSpeechSegments(p.id, p.contentEn, true);
                          speakSequence(segs, {
                            voice: ttsSettings?.voice,
                            rate: ttsSettings?.rate,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 transition-colors cursor-pointer"
                      >
                        仅读 Input/Output 规范
                      </button>

                      {tts.status !== "idle" && (
                        <>
                          <button
                            type="button"
                            onClick={() => togglePauseSpeech()}
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-200 cursor-pointer"
                          >
                            {tts.status === "paused" ? (
                              <>
                                <Play className="h-3 w-3" /> 继续
                              </>
                            ) : (
                              <>
                                <Pause className="h-3 w-3" /> 暂停
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => stopSpeech()}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-100 px-2.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-200 cursor-pointer"
                          >
                            <Square className="h-3 w-3 fill-current" /> 停止
                          </button>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenDictionary()}
                        className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:text-indigo-700 cursor-pointer"
                      >
                        <BookMarked className="h-3.5 w-3.5 text-indigo-600" /> 查词/调音色
                      </button>
                      <button
                        type="button"
                        onClick={() => window.patCoach.openExternal(p.pintiaUrl)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                      >
                        Pintia <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-indigo-900/80">
                    <span>
                      💡 双击或划选下方任意英文单词即弹离线词典与神经网络发音；悬停段落可单独点「读此段」
                    </span>
                  </div>
                </div>

                <div>
                  {renderPatMarkdown(
                    p.id,
                    p.contentEn,
                    tts.status !== "idle" ? tts.activeKey : null,
                    ttsSettings?.voice,
                    ttsSettings?.rate
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {tpl && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-900">
                        对应模板：{tpl.title}
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setCode(tpl.code);
                          onNotify("已将模板载入右侧编辑器");
                        }}
                        className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                      >
                        载入右侧编辑器
                      </button>
                    </div>
                    <div className="overflow-hidden rounded-xl border border-slate-800">
                      <CodeMirror
                        value={tpl.code}
                        height="200px"
                        theme={oneDark}
                        extensions={[python()]}
                        editable={false}
                      />
                    </div>
                  </div>
                )}

                {p.solutions.python3 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-emerald-700">
                        Python 3 满分参考实现（{p.solutions.python3Source}）
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setCode(p.solutions.python3 || "");
                          onNotify("已将 Python 3 题解载入右侧编辑器");
                        }}
                        className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                      >
                        载入并运行实测
                      </button>
                    </div>
                    <div className="overflow-hidden rounded-xl border border-slate-800">
                      <CodeMirror
                        value={p.solutions.python3}
                        height="240px"
                        theme={oneDark}
                        extensions={[python()]}
                        editable={false}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-700">
                    PTA 官方 AC C++ 逻辑对照（{p.solutions.cppPrimarySource}）
                  </h4>
                  <pre className="max-h-72 overflow-auto rounded-xl bg-slate-900 p-3.5 font-mono text-xs text-slate-200">
                    {p.solutions.cppPrimary}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Real CodeMirror 6 IDE + Verdict Console */}
        <div
          className="flex min-w-0 flex-1 flex-col bg-[#282c34]"
          onKeyDownCapture={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              handleRun(false);
            }
          }}
        >
          <div className="min-h-0 flex-1 overflow-auto">
            <CodeMirror
              value={code}
              onChange={(val) => setCode(val)}
              theme={oneDark}
              extensions={cmExtensions}
              height="100%"
              className="h-full text-[13.5px]"
              basicSetup={{
                lineNumbers: true,
                highlightActiveLineGutter: true,
                highlightActiveLine: true,
                foldGutter: true,
                bracketMatching: true,
                closeBrackets: true,
                autocompletion: true,
                indentOnInput: true,
                tabSize: 4,
              }}
            />
          </div>

          {/* Bottom Console & Verdict Panel */}
          <div className="flex max-h-[44%] flex-col border-t border-slate-700/80 bg-slate-900 text-slate-200">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <Terminal className="h-3.5 w-3.5 text-indigo-400" />
                <span>本地 Python 3 评测终端</span>
              </div>
              <button
                type="button"
                onClick={() => setCustomDrawer((c) => !c)}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                自定义测试输入 / 错因笔记
                {customDrawer ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {customDrawer && (
              <div className="grid grid-cols-2 gap-3 border-b border-slate-800 bg-slate-950/60 p-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>自定义测试输入 (Stdin)</span>
                    <button
                      type="button"
                      onClick={() => handleRun(true)}
                      className="rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                    >
                      运行自定义输入
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={customStdin}
                    onChange={(e) => setCustomStdin(e.target.value)}
                    placeholder="粘贴测试数据..."
                    className="w-full rounded-lg border border-slate-800 bg-slate-900 p-2 font-mono text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-400">
                    本题错因与边界备忘（随保存草稿落盘）
                  </div>
                  <textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="例如：注意 N=0 特判、末尾无多余空格..."
                    className="w-full rounded-lg border border-slate-800 bg-slate-900 p-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="overflow-y-auto p-3.5 space-y-2.5 text-xs">
              {!judgeRes ? (
                <div className="text-slate-500">
                  编写完代码后点击右上角「运行样例」或按快捷键{" "}
                  <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-300">
                    Ctrl+Enter
                  </kbd>{" "}
                  自动使用官方样例检验输出。
                </div>
              ) : (
                <>
                  {judgeRes.warnings.length > 0 && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-950/40 p-2.5 text-amber-200">
                      <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5" /> PAT Python 3 静态风险提示：
                      </div>
                      <ul className="mt-1 list-disc pl-5 space-y-0.5 text-[11.5px]">
                        {judgeRes.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {judgeRes.results.map((r, i) => {
                    const badgeCls =
                      r.verdict === "AC"
                        ? "bg-emerald-500/20 text-emerald-300 ring-emerald-500/30"
                        : r.verdict === "PE"
                          ? "bg-amber-500/20 text-amber-300 ring-amber-500/30"
                          : r.verdict === "DONE"
                            ? "bg-indigo-500/20 text-indigo-300 ring-indigo-500/30"
                            : "bg-rose-500/20 text-rose-300 ring-rose-500/30";
                    return (
                      <div
                        key={i}
                        className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-200">
                            {r.label}
                          </span>
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[11px] text-slate-400">
                              {r.elapsedMs} ms
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${badgeCls}`}
                            >
                              {r.verdict}
                            </span>
                          </div>
                        </div>

                        {r.verdict === "AC" ? (
                          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-2 font-mono text-xs text-emerald-300">
                            {r.actual}
                          </pre>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <div className="mb-1 text-[11px] text-slate-500">
                                你的输出
                              </div>
                              <pre className="overflow-x-auto rounded-lg bg-slate-900 p-2 font-mono text-xs text-rose-200">
                                {r.actual || "(空输出)"}
                              </pre>
                            </div>
                            {r.expected && (
                              <div>
                                <div className="mb-1 text-[11px] text-slate-500">
                                  期望输出
                                </div>
                                <pre className="overflow-x-auto rounded-lg bg-slate-900 p-2 font-mono text-xs text-emerald-300">
                                  {r.expected}
                                </pre>
                              </div>
                            )}
                          </div>
                        )}

                        {r.stderr && (
                          <pre className="overflow-x-auto rounded-lg bg-rose-950/50 p-2 font-mono text-[11.5px] text-rose-300">
                            {r.stderr}
                          </pre>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
