import React, { useState } from "react";
import {
  Award,
  Calendar,
  CheckCircle2,
  Code2,
  Copy,
  Sliders,
} from "lucide-react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { oneDark } from "@codemirror/theme-one-dark";
import type { BootstrapPayload } from "../types";

interface Props {
  data: BootstrapPayload;
  onRefresh: (next: Partial<BootstrapPayload>) => void;
  onOpenProblem: (pid: string) => void;
  onNotify: (msg: string) => void;
}

export const RoadmapView: React.FC<Props> = ({
  data,
  onRefresh,
  onOpenProblem,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<"schedule" | "templates" | "diagnostic">(
    "schedule"
  );
  const [examDate, setExamDate] = useState(data.userState.examDate);
  const [dailyHours, setDailyHours] = useState(
    String(data.userState.dailyHours)
  );
  const [targetScore, setTargetScore] = useState(
    String(data.userState.targetScore)
  );
  const [blocker, setBlocker] = useState(data.userState.activeBlocker);

  const [answers, setAnswers] = useState<Record<string, number>>(() => ({
    ...(data.userState.diagnosticResult?.answers || {}),
  }));

  const acSet = new Set(
    Object.entries(data.userState.problemRecords || {})
      .filter(([, r]) => r.status === "ac_python")
      .map(([id]) => id)
  );

  const savePlanSettings = async () => {
    const res = await window.patCoach.updateProgress({
      planSettings: {
        examDate,
        dailyHours: Number(dailyHours) || 8,
        targetScore: Number(targetScore) || 92,
        activeBlocker: blocker,
      },
    });
    onRefresh(res);
    onNotify("冲刺参数已更新，17 天路线图与预期得分已实时重算！");
  };

  const submitDiagnostic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Object.keys(answers).length < data.diagnostic.questions.length) {
      onNotify(
        `还有 ${
          data.diagnostic.questions.length - Object.keys(answers).length
        } 道题未作答，请先选完 10 题再提交`
      );
      return;
    }
    const res = await window.patCoach.submitDiagnostic(answers);
    onRefresh(res);
    onNotify(
      `摸底重测完成！综合得分 ${res.userState.diagnosticResult?.totalScore} 分，路线图已同步调整。`
    );
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50/70 px-8 py-7">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Sub-tab Switcher */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setSubTab("schedule")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
              subTab === "schedule"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Calendar className="h-3.5 w-3.5" /> 1. 全程动态课表与参数调节
          </button>
          <button
            type="button"
            onClick={() => setSubTab("templates")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
              subTab === "templates"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Code2 className="h-3.5 w-3.5" /> 2. 12大算法分布与 Python3 模板库
          </button>
          <button
            type="button"
            onClick={() => setSubTab("diagnostic")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
              subTab === "diagnostic"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Award className="h-3.5 w-3.5" /> 3. 双维度摸底诊断与重测
          </button>
        </div>

        {subTab === "schedule" && (
          <>
            {/* Plan Settings Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Sliders className="h-4 w-4 text-indigo-600" />
                <span>冲刺参数调节器（修改后自动重排全部剩余日程）</span>
              </div>
              <div className="grid grid-cols-12 gap-3 items-end text-xs">
                <label className="col-span-3 space-y-1">
                  <span className="font-medium text-slate-600">目标考试日期</span>
                  <input
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900"
                  />
                </label>
                <label className="col-span-2 space-y-1">
                  <span className="font-medium text-slate-600">每日投入 (小时)</span>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max="14"
                    value={dailyHours}
                    onChange={(e) => setDailyHours(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900"
                  />
                </label>
                <label className="col-span-3 space-y-1">
                  <span className="font-medium text-slate-600">目标冲刺分数线</span>
                  <select
                    value={targetScore}
                    onChange={(e) => setTargetScore(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900"
                  >
                    <option value="85">85+ 分（华为/阿里优录线）</option>
                    <option value="92">92+ 分（微软/浙大 Top30 线）</option>
                    <option value="100">100 满分（腾讯/Google 直通线）</option>
                  </select>
                </label>
                <label className="col-span-2 space-y-1">
                  <span className="font-medium text-slate-600">优先攻坚短板</span>
                  <select
                    value={blocker}
                    onChange={(e) => setBlocker(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900"
                  >
                    <option value="english_slow">英语审题破冰</option>
                    <option value="python_tle">静态链表与快读</option>
                    <option value="tree_recursion">树建树与遍历</option>
                    <option value="graph_dijkstra">图论最短路/连通</option>
                    <option value="none">均衡推进</option>
                  </select>
                </label>
                <div className="col-span-2">
                  <button
                    type="button"
                    onClick={savePlanSettings}
                    className="w-full rounded-xl bg-indigo-600 py-2 font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    保存并重算
                  </button>
                </div>
              </div>
            </div>

            {/* Schedule List */}
            <div className="space-y-3">
              {data.adaptivePlan.schedule.map((d) => (
                <div
                  key={d.dayIndex}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
                        Day {String(d.dayIndex).padStart(2, "0")} · {d.date}
                      </span>
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                        {d.phase}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {d.algoFocus}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {d.problemIds.map((pid) => {
                      const p = data.problems.find((x) => x.id === pid);
                      const done = acSet.has(pid);
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => onOpenProblem(pid)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            done
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                          }`}
                        >
                          {done && <CheckCircle2 className="h-3.5 w-3.5" />}
                          <span className="font-mono">{pid}</span>
                          <span>{p?.title}</span>
                          <span className="text-[11px] opacity-75">
                            ({p?.score}分)
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs">
                    {d.blocks.map((b, bi) => (
                      <div
                        key={bi}
                        className="rounded-xl bg-slate-50 p-2.5 ring-1 ring-slate-200/70"
                      >
                        <div className="font-semibold text-indigo-700">
                          {b.slot} · {b.title}
                        </div>
                        <div className="mt-0.5 text-slate-600">{b.task}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {subTab === "templates" && (
          <div className="space-y-5">
            {/* 12 Categories Overview Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">算法与数据结构模块</th>
                    <th className="px-4 py-3 font-semibold">主考点题量 / 占比</th>
                    <th className="px-4 py-3 font-semibold">官方均通过率</th>
                    <th className="px-4 py-3 font-semibold">最高优先级必刷真题</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.algoAnalysis.categories.map((c) => (
                    <tr key={c.category} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">
                          {c.category}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {c.description}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                        {c.primaryCount} 题 ({c.sharePercent}%)
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {(c.avgPassRate * 100).toFixed(1)}%
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {c.mustPracticeIds.map((pid) => (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => onOpenProblem(pid)}
                              className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold cursor-pointer ${
                                acSet.has(pid)
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                              }`}
                            >
                              {pid}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 12 Python 3 Templates */}
            {data.algoAnalysis.pythonTemplates.map((t) => (
              <div
                key={t.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {t.title}
                    </h3>
                    <p className="text-xs text-slate-500">
                      适用：{t.whenToUse}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(t.code);
                      onNotify(`已复制「${t.title}」到剪贴板`);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" /> 复制 Python3 模板
                  </button>
                </div>
                <ul className="list-disc pl-5 text-xs text-amber-800 space-y-0.5">
                  {t.pitfalls.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
                <div className="overflow-hidden rounded-xl border border-slate-800">
                  <CodeMirror
                    value={t.code}
                    height="220px"
                    theme={oneDark}
                    extensions={[python()]}
                    editable={false}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {subTab === "diagnostic" && (
          <form onSubmit={submitDiagnostic} className="space-y-4">
            {data.userState.diagnosticResult && (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 text-xs space-y-2">
                <div className="text-sm font-bold text-indigo-950">
                  当前诊断档案：{data.userState.diagnosticResult.tierLabel}（PAT 英语{" "}
                  {data.userState.diagnosticResult.englishScore}/100 · 算法与 Python3{" "}
                  {data.userState.diagnosticResult.algoScore}/100）
                </div>
                <div className="text-slate-700">
                  <strong>已具备优势：</strong>
                  {data.adaptivePlan.diagnosticSummary.strengths.join("、")}
                </div>
                <div className="text-amber-900">
                  <strong>仅需补齐的算法拼图：</strong>
                  {data.adaptivePlan.diagnosticSummary.algoGaps.join("、") ||
                    "无明显盲区"}
                </div>
                <div className="text-indigo-900">
                  <strong>最高提分杠杆（英语审题）：</strong>
                  {data.adaptivePlan.diagnosticSummary.englishGaps.join("、") ||
                    "已达标"}
                </div>
              </div>
            )}

            {data.diagnostic.questions.map((q, idx) => {
              const det = data.userState.diagnosticResult?.details?.find(
                (d) => d.id === q.id
              );
              return (
                <div
                  key={q.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="rounded-md bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700">
                      {q.dimension === "english"
                        ? "Part A · PAT 英语审题"
                        : "Part B · 算法与 Python3 实战"}{" "}
                      · {q.subSkill}
                    </span>
                    <span className="text-slate-400">第 {idx + 1} / 10 题</span>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-sm font-semibold text-slate-900">
                    {q.prompt}
                  </pre>
                  <div className="space-y-2">
                    {q.options.map((opt, oi) => {
                      const checked = answers[q.id] === oi;
                      return (
                        <label
                          key={oi}
                          className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                            checked
                              ? "border-indigo-500 bg-indigo-50/50"
                              : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="radio"
                            name={q.id}
                            checked={checked}
                            onChange={() =>
                              setAnswers((prev) => ({ ...prev, [q.id]: oi }))
                            }
                            className="mt-0.5"
                          />
                          <span className="text-slate-800">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                  {det && (
                    <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                      <strong
                        className={
                          det.correct ? "text-emerald-700" : "text-rose-600"
                        }
                      >
                        {det.correct
                          ? "回答正确："
                          : `正确答案 ${["A", "B", "C", "D"][q.answerIndex]}：`}
                      </strong>
                      {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}

            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-6 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 shadow-xs cursor-pointer"
              >
                重新提交摸底并更新冲刺档案
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
