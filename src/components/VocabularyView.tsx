import React, { useMemo, useState } from "react";
import { BookMarked, BookOpen, Check, Search, ShieldAlert } from "lucide-react";
import type { BootstrapPayload } from "../types";
import { SpeakButton } from "./DictionaryPlugin";

interface Props {
  data: BootstrapPayload;
  onRefresh: (next: Partial<BootstrapPayload>) => void;
  onOpenProblem: (pid: string) => void;
  onOpenDictionary: (word?: string) => void;
}

export const VocabularyView: React.FC<Props> = ({
  data,
  onRefresh,
  onOpenProblem,
  onOpenDictionary,
}) => {
  const ttsSettings = data.userState.ttsSettings;
  const [q, setQ] = useState("");
  const [mod, setMod] = useState("all");
  const [st, setSt] = useState("unmastered");
  const [showPatterns, setShowPatterns] = useState(false);

  const masteredSet = useMemo(
    () => new Set(data.userState.masteredWords || []),
    [data.userState.masteredWords]
  );

  const words = useMemo(() => {
    const kw = q.trim().toLowerCase();
    const list = [];
    for (const m of data.englishAnalysis.lexiconModules) {
      if (mod !== "all" && m.module !== mod) continue;
      for (const w of m.words) {
        const isM = masteredSet.has(w.word);
        if (st === "unmastered" && isM) continue;
        if (st === "mastered" && !isM) continue;
        if (
          kw &&
          !`${w.word} ${w.meaningZh} ${w.examTip}`.toLowerCase().includes(kw)
        ) {
          continue;
        }
        list.push({ ...w, moduleName: m.module, isMastered: isM });
      }
    }
    return list;
  }, [data.englishAnalysis.lexiconModules, masteredSet, mod, q, st]);

  const toggleWord = async (word: string) => {
    const res = await window.patCoach.updateProgress({ toggleWord: word });
    onRefresh(res);
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50/70 px-8 py-7">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Header Summary */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">
                PAT 甲级 5 大领域高频核心词库（已掌握{" "}
                <span className="tabular-nums text-emerald-600">
                  {data.adaptivePlan.masteredWordsCount}
                </span>{" "}
                / {data.adaptivePlan.totalCoreWords} 词）
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              全库 179 道题平均每题仅 204 词。吃透这{" "}
              {data.adaptivePlan.totalCoreWords}{" "}
              个考纲核心词 + 8 大规范句式即可无障碍审题（注：预估考分仅随真实 Python 3 刷题 AC、全真模考与摸底重测提升，勾选词汇仅记录背词进度，不会虚增考分）。
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowPatterns((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {showPatterns ? "收起 8 大生死规范句式" : "展开 8 大考场生死规范句式"}
          </button>
        </div>

        {/* Collapsible 8 Fatal Sentence Patterns */}
        {showPatterns && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              8 大考场生死规范句式与 Python 3 代码直译
            </h3>
            <div className="divide-y divide-slate-100">
              {data.englishAnalysis.sentencePatterns.map((sp, i) => (
                <div
                  key={i}
                  className="grid grid-cols-12 gap-4 py-3 text-xs items-start"
                >
                  <div className="col-span-5 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="font-mono font-semibold text-indigo-700">
                        {sp.pattern}
                      </div>
                      <SpeakButton
                        text={sp.pattern.split("/")[0].replace(/\.\.\./g, " ")}
                        idKey={`sp_${i}`}
                        voice={ttsSettings?.voice}
                        rate={ttsSettings?.rate}
                        size="xs"
                      />
                    </div>
                    <div className="text-slate-500">{sp.translation}</div>
                  </div>
                  <div className="col-span-5 text-slate-700 leading-relaxed">
                    {sp.codingMapping}
                  </div>
                  <div className="col-span-2 flex flex-wrap gap-1 justify-end">
                    {sp.exampleId.split("/").map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => onOpenProblem(pid.trim())}
                        className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                      >
                        {pid.trim()}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filter Bar */}
        <div className="grid grid-cols-12 gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="relative col-span-5">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索英文术语、中文含义或防坑映射..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-xs focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={mod}
            onChange={(e) => setMod(e.target.value)}
            className="col-span-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">全部 5 大词汇领域</option>
            {data.englishAnalysis.lexiconModules.map((m) => (
              <option key={m.module} value={m.module}>
                {m.module} ({m.count} 词)
              </option>
            ))}
          </select>
          <select
            value={st}
            onChange={(e) => setSt(e.target.value)}
            className="col-span-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="unmastered">
              仅看未掌握 ({Math.max(0, data.adaptivePlan.totalCoreWords - data.adaptivePlan.masteredWordsCount)})
            </option>
            <option value="all">
              全部词汇 ({data.adaptivePlan.totalCoreWords})
            </option>
            <option value="mastered">已掌握 ({data.adaptivePlan.masteredWordsCount})</option>
          </select>
        </div>

        {/* Word Cards Grid */}
        <div className="grid grid-cols-3 gap-3.5">
          {words.map((w) => (
            <div
              key={w.word}
              className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                w.isMastered
                  ? "border-emerald-200 bg-emerald-50/40"
                  : "border-slate-200 bg-white shadow-xs hover:border-indigo-300"
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      onClick={() => onOpenDictionary(w.word)}
                      title="点击查看完整词典音标与真题例句"
                      className="font-mono text-base font-bold text-indigo-700 hover:underline cursor-pointer truncate"
                    >
                      {w.word}
                    </span>
                    <SpeakButton
                      text={w.word}
                      idKey={`vocab_${w.word}`}
                      voice={ttsSettings?.voice}
                      rate={ttsSettings?.rate}
                      size="xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleWord(w.word)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      w.isMastered
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "bg-slate-100 text-slate-700 hover:bg-indigo-600 hover:text-white"
                    }`}
                  >
                    {w.isMastered && <Check className="h-3 w-3" />}
                    {w.isMastered ? "已掌握" : "标记掌握"}
                  </button>
                </div>
                <div className="text-xs font-bold text-slate-900">
                  {w.meaningZh}
                </div>
                <div className="text-xs leading-relaxed text-slate-600">
                  {w.examTip}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
                <button
                  type="button"
                  onClick={() => onOpenDictionary(w.word)}
                  className="inline-flex items-center gap-1 text-indigo-600 font-semibold hover:underline cursor-pointer"
                >
                  <BookMarked className="h-3 w-3" /> 词典例句 ({w.corpusCount}次)
                </button>
                <div className="flex gap-1">
                  {w.exampleProblems.slice(0, 3).map((pid) => (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => onOpenProblem(pid)}
                      className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                    >
                      {pid}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
