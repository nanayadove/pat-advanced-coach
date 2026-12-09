from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
import time
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data" / "processed"
PROGRESS_FILE = ROOT_DIR / "data" / "user_progress.json"

STARTER_PY_CODE = """import sys
sys.setrecursionlimit(30000)

def solve():
    # 使用 sys.stdin.read().split() 快读应对 PAT 150~400ms 严格时限
    tokens = sys.stdin.read().split()
    if not tokens:
        return
    # 在此编写你的 PAT 甲级 Python 3 解法


if __name__ == "__main__":
    solve()
"""


def _today_date() -> date:
    return date.today()


def default_user_state() -> Dict[str, Any]:
    return {
        "examDate": "2026-12-26",
        "dailyHours": 8.0,
        "targetScore": 92,
        "activeBlocker": "english_slow",
        "diagnosticResult": {
            "submittedAt": datetime.now().isoformat(timespec="seconds"),
            "englishScore": 20,
            "algoScore": 60,
            "totalScore": 40,
            "tierLabel": "算法底座良好 · 英语规范急需破冰档（最高提分弹性）",
            "answers": {
                "en_q1": 3,
                "en_q2": 0,
                "en_q3": 2,
                "en_q4": 1,
                "en_q5": 2,
                "py_q6": 0,
                "py_q7": 1,
                "py_q8": 2,
                "py_q9": 1,
                "py_q10": 0,
            },
            "details": [],
        },
        "problemRecords": {},
        "masteredWords": [],
        "checkins": [],
        "todayMission": {},
    }


class PatCoachEngine:
    """Offline corpus loader, adaptive 4-timebox schedule planner, and local Python 3 OJ runner."""

    def __init__(self, root_dir: Path = ROOT_DIR) -> None:
        self.root_dir = root_dir
        self.data_dir = root_dir / "data" / "processed"
        self.progress_file = root_dir / "data" / "user_progress.json"

        self.problems: List[Dict[str, Any]] = json.loads(
            (self.data_dir / "pat_problems_179.json").read_text(encoding="utf-8")
        )
        self.problem_map: Dict[str, Dict[str, Any]] = {p["id"]: p for p in self.problems}
        self.algo_analysis: Dict[str, Any] = json.loads(
            (self.data_dir / "pat_algo_analysis.json").read_text(encoding="utf-8")
        )
        self.template_map: Dict[str, Dict[str, Any]] = {
            t["id"]: t for t in self.algo_analysis.get("pythonTemplates", [])
        }
        self.english_analysis: Dict[str, Any] = json.loads(
            (self.data_dir / "pat_english_analysis.json").read_text(encoding="utf-8")
        )
        self.diagnostic: Dict[str, Any] = json.loads(
            (self.data_dir / "pat_diagnostic.json").read_text(encoding="utf-8")
        )

        self.all_words: List[Dict[str, Any]] = []
        for mod in self.english_analysis.get("lexiconModules", []):
            for w in mod.get("words", []):
                item = dict(w)
                item["moduleName"] = mod["module"]
                self.all_words.append(item)

        self.user_state: Dict[str, Any] = self._load_user_state()

    def _load_user_state(self) -> Dict[str, Any]:
        base = default_user_state()
        if self.progress_file.exists():
            try:
                saved = json.loads(self.progress_file.read_text(encoding="utf-8"))
                base.update(saved)
            except Exception:
                pass
        # Backfill diagnostic details if missing
        diag = base.get("diagnosticResult")
        if diag and not diag.get("details") and diag.get("answers"):
            details = []
            for q in self.diagnostic["questions"]:
                picked = diag["answers"].get(q["id"])
                details.append(
                    {
                        "id": q["id"],
                        "dimension": q["dimension"],
                        "subSkill": q["subSkill"],
                        "picked": picked,
                        "answerIndex": q["answerIndex"],
                        "correct": picked is not None and int(picked) == int(q["answerIndex"]),
                    }
                )
            diag["details"] = details
        self._save_user_state(base)
        return base

    def _save_user_state(self, state: Optional[Dict[str, Any]] = None) -> None:
        if state is not None:
            self.user_state = state
        self.progress_file.parent.mkdir(parents=True, exist_ok=True)
        self.progress_file.write_text(
            json.dumps(self.user_state, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    def build_adaptive_plan(self) -> Dict[str, Any]:
        us = self.user_state
        today = _today_date()
        try:
            exam_dt = date.fromisoformat(str(us.get("examDate", "2026-12-26")))
        except ValueError:
            exam_dt = date(2026, 12, 26)
        days_left = max(1, (exam_dt - today).days)
        daily_hours = max(1.0, min(14.0, float(us.get("dailyHours", 8.0))))

        records: Dict[str, Any] = us.get("problemRecords", {})
        ac_ids = {pid for pid, r in records.items() if r.get("status") == "ac_python"}
        learning_ids = {
            pid for pid, r in records.items() if r.get("status") in ("learning", "review_tle")
        }

        total_words = max(1, len(self.all_words))
        mastered_count = len(us.get("masteredWords", []))

        diag = us.get("diagnosticResult")
        base_en = float(diag["englishScore"]) if diag else 50.0
        base_algo = float(diag["algoScore"]) if diag else 55.0

        en_eff = min(100, round(base_en + (100.0 - base_en) * (mastered_count / total_words) * 0.92))
        algo_eff = min(100, round(base_algo + min(42.0, len(ac_ids) * 0.72 + len(learning_ids) * 0.2)))

        latest_mock = next(
            (c["mockScore"] for c in us.get("checkins", []) if c.get("mockScore") is not None),
            None,
        )
        raw_est = round(algo_eff * 0.68 + en_eff * 0.32)
        if latest_mock is not None:
            current_pred = round(raw_est * 0.45 + float(latest_mock) * 0.55)
        else:
            current_pred = max(25, min(98, raw_est))

        rem_hours = round(days_left * daily_hours, 1)
        potential_gain = round(
            min(97 - current_pred, max(0, 96 - current_pred) * (1.0 - pow(2.71828, -rem_hours / 68.0)))
        )
        exam_pred = min(98, max(current_pred, current_pred + potential_gain))

        hrs_85 = max(0, round((85 - current_pred) * 1.85))
        hrs_90 = max(0, round((90 - current_pred) * 2.15))
        hrs_95 = max(0, round((95 - current_pred) * 2.55))

        blocker = us.get("activeBlocker", "english_slow")

        tracks = [
            {
                "key": "sim_io",
                "title": "Python3 快读底座 + 字符串与模拟送分题",
                "plainGoal": "先把 PAT 考场最稳的前 20~40 分送分题拿下，练熟快读与英文输出格式",
                "templateId": "tpl_io_guard",
                "sentenceIdx": 0,
                "enTask": "【生死句式 1~3】精背 tie-breaking / exact None / non-decreasing (<=) + 数字字符串 12 词",
                "tplTask": "盲敲模板 01（sys.stdin.read 快读 + setrecursionlimit(30000) + 精确四舍五入）",
                "pids": ["1001", "1005", "1006", "1008", "1035", "1077", "1108", "1140", "1152"],
            },
            {
                "key": "static_list",
                "title": "【摸底缺口①】静态链表平铺数组与孤立废节点过滤",
                "plainGoal": "补齐你摸底错掉的第 1 块算法拼图：5 位地址静态链表与孤立废节点过滤",
                "templateId": "tpl_static_list",
                "sentenceIdx": 4,
                "enTask": "【摸底错题 en_q1 清零】彻底区分 contiguous/consecutive（连续子段）与 subsequence + 链表地址术语",
                "tplTask": "盲敲模板 04（val/nxt [100005] 平铺一维数组 + while cur != -1 收集真实链表节点）",
                "pids": ["1032", "1052", "1074", "1097", "1133", "1161", "1165"],
            },
            {
                "key": "tree_build",
                "title": "【摸底缺口②】二叉树后序/前序+中序建树与多叉树 DFS/BFS",
                "plainGoal": "补齐你摸底错掉的第 2 块算法拼图：二叉树遍历还原建树与层序遍历",
                "templateId": "tpl_tree_build",
                "sentenceIdx": 5,
                "enTask": "【摸底错题 en_q4 树术语】精背 postorder / inorder / level-order / zigzag / invert / LCA / leaf 20 词",
                "tplTask": "盲敲模板 07（idx_map O(1) 切分中后序递归建树 + 双端队列层序遍历 + 哈希祖先 LCA）",
                "pids": ["1020", "1086", "1102", "1127", "1004", "1053", "1094", "1151", "1178"],
            },
            {
                "key": "hash_sort",
                "title": "哈希集合映射 + 多关键字排序与奥运并列排名 (1,1,3)",
                "plainGoal": "吃透 PAT 题量最大的哈希查找与多级排序破平局（避免审题漏条件丢分）",
                "templateId": "tpl_sorting",
                "sentenceIdx": 2,
                "enTask": "【摸底错题 en_q2 & en_q3 清零】多级破平局优先级箭头标记法 + tied rank (1, 1, 3, 4, 5) 原题拆读",
                "tplTask": "盲敲模板 02 & 03（dict/set/Counter O(1) 映射 + lambda 元组多级排序与并列排名双变量法）",
                "pids": ["1041", "1050", "1084", "1120", "1149", "1012", "1025", "1055", "1062", "1141"],
            },
            {
                "key": "bst_avl_heap",
                "title": "BST / 完全二叉树 CBT / 堆 Heap / AVL 四种旋转",
                "plainGoal": "掌握考场几乎每场必出一道的完全二叉树、大小顶堆与平衡树模板题",
                "templateId": "tpl_bst_avl_heap",
                "sentenceIdx": 3,
                "enTask": "【特殊树术语】精背 complete binary tree / mirror BST / min-heap / max-heap / percolate 13 词",
                "tplTask": "盲敲模板 08（完全二叉树 2*i/2*i+1 数组性质 + 堆根叶路径 DFS + AVL 25行旋转模板）",
                "pids": ["1043", "1064", "1066", "1115", "1123", "1147", "1155", "1171"],
            },
            {
                "key": "greedy_bs",
                "title": "贪心策略 + 双指针滑动窗口 + bisect 二分查找",
                "plainGoal": "用双指针与二分查找稳过大数据量序列区间题",
                "templateId": "tpl_greedy_bs",
                "sentenceIdx": 1,
                "enTask": "【边界条件英文】精背 upper bound / at least / no more than / optimal / radix / capacity",
                "tplTask": "盲敲模板 05（区间贪心 + 双指针 O(N) 尺取 + bisect_left/right 二分上下界）",
                "pids": ["1010", "1033", "1044", "1070", "1085", "1113", "1173", "1177"],
            },
            {
                "key": "graph_check_dsu",
                "title": "【摸底错题 en_q4 图论】并查集 DSU + 团/哈密顿/拓扑/染色序列判定",
                "plainGoal": "拿下近 8 年 PAT 最爱考的 25 分图论套路题：给一串顶点判断是不是团/哈密顿回路/拓扑序",
                "templateId": "tpl_dsu_graph_check",
                "sentenceIdx": 6,
                "enTask": "【图论术语全表】精背 clique / maximal clique / articulation point / Hamiltonian / Eulerian / topological",
                "tplTask": "盲敲模板 10（路径压缩 DSU + 给定顶点序列 O(K^2)/O(M) 校验图性质稳拿 25 分套路）",
                "pids": ["1013", "1107", "1118", "1122", "1126", "1142", "1146", "1154"],
            },
            {
                "key": "graph_dijkstra",
                "title": "图论堆优化 Dijkstra 多标尺最短路 + DFS 路径回溯",
                "plainGoal": "把你已具备的最短路优势转化为 30 分压轴题满分代码速度",
                "templateId": "tpl_dijkstra",
                "sentenceIdx": 7,
                "enTask": "【长题干图论快速建模】5 分钟内提炼点权、边权、第二/第三标尺与中心点",
                "tplTask": "盲敲模板 09（heapq Dijkstra + pre[v] 前驱列表 + DFS 回溯非最优子结构标尺）",
                "pids": ["1003", "1018", "1030", "1072", "1087", "1111", "1163", "1175"],
            },
            {
                "key": "math_dp_dfs",
                "title": "Python 大数/Fraction 分数降维打击 + DFS 剪枝 + 树状数组",
                "plainGoal": "用 Python 内置 Fraction 与无限精度大数 15 行秒杀 C++ 要写 90 行的数学题",
                "templateId": "tpl_math_fraction",
                "sentenceIdx": 0,
                "enTask": "【数学与逻辑英文】精背 rational number / numerator / denominator / palindromic / factor / werewolf",
                "tplTask": "盲敲模板 06, 11, 12（fractions.Fraction + 素数筛 + DFS 可行性剪枝 + BIT 二分第K小）",
                "pids": ["1007", "1057", "1088", "1096", "1103", "1148", "1176", "1179"],
            },
        ]
        self._tracks_cache = tracks

        if blocker == "python_tle":
            tracks.sort(key=lambda t: 0 if t["key"] == "static_list" else 1)
        elif blocker == "tree_recursion":
            tracks.sort(key=lambda t: 0 if t["key"] in ("tree_build", "bst_avl_heap") else 1)
        elif blocker == "graph_dijkstra":
            tracks.sort(key=lambda t: 0 if t["key"] in ("graph_check_dsu", "graph_dijkstra") else 1)

        mock_exams = [
            ("全真 3h 限时套卷 #1（2022 真题卷 1164-1167）", ["1164", "1165", "1166", "1167"]),
            ("全真 3h 限时套卷 #2（真题卷 1168-1171 含堆模拟）", ["1168", "1169", "1170", "1171"]),
            ("全真 3h 限时套卷 #3（最新真题卷 1176-1179 全套）", ["1176", "1177", "1178", "1179"]),
        ]

        en_ratio = 0.26 if (en_eff < 70 or blocker == "english_slow") else 0.18
        h_en = round(daily_hours * en_ratio, 1)
        h_tpl = round(daily_hours * 0.28, 1)
        h_code = round(daily_hours * 0.32, 1)
        h_rev = round(max(0.5, daily_hours - h_en - h_tpl - h_code), 1)
        per_day_count = 4 if daily_hours >= 6.0 else (3 if daily_hours >= 3.5 else 2)

        used_ids = set(ac_ids)
        schedule = []
        plan_days = min(days_left, 30)

        for d in range(plan_days):
            cur_dt = today + timedelta(days=d)
            d_str = cur_dt.isoformat()
            is_final_eve = d == plan_days - 1 and days_left <= 25
            mock_idx = d - (plan_days - 4)

            if is_final_eve:
                phase = "考前封板保温"
                focus = "8大生死句式 + 4大核心 Python3 模板盲敲默写（严禁熬夜啃偏题）"
                en_task = "20 分钟速览 8 大生死句式与特判词大小写（Impossible / None / NO / Error）"
                picks = [pid for pid in ["1020", "1074", "1151"] if pid not in ac_ids][:2] or ["1176", "1178"]
                blocks = [
                    {"slot": f"上午 ({round(h_en,1)}h)", "title": "英语生死句式封板", "detail": en_task},
                    {"slot": f"下午 ({round(h_tpl+h_code,1)}h)", "title": "4大模板空白盲敲", "detail": "脱稿默写：快读底座 + 静态链表过滤 + 中后序建树 + 堆优化 Dijkstra"},
                    {"slot": f"晚间 ({round(h_rev,1)}h)", "title": "设备检查与早睡", "detail": "检查 OMS 客户端双机位，22:30 前入睡，次日 13:30 从容出征！"},
                ]
            elif days_left >= 7 and 0 <= mock_idx < len(mock_exams):
                m_title, m_ids = mock_exams[mock_idx]
                phase = "全真限时模考"
                focus = m_title
                en_task = "开考前 15 分钟无词典通读 4 道英文原题，手写每题破平局与无解格式卡"
                picks = m_ids
                blocks = [
                    {"slot": "上午 (1.5h)", "title": "考前词库清零抽查", "detail": "开启桌面置顶悬浮小窗，快速过一遍未掌握高频词与错题笔记"},
                    {"slot": "13:30-16:30 (3.0h)", "title": m_title, "detail": "严格对齐冬考真实时间闭卷 180 分钟实战（目标保 85 冲 92+）"},
                    {"slot": f"晚间 ({round(max(1.5, daily_hours-4.5),1)}h)", "title": "失分点复盘与重写", "detail": "针对模考未满分的题对照 AC 题解独立重写，并在主界面打卡记录模考分"},
                ]
            else:
                tr = tracks[d % len(tracks)]
                phase = "英语破冰+补缺" if d < 5 else ("高频中坚贯通" if d < 10 else "压轴冲92+攻坚")
                focus = tr["title"]
                en_task = tr["enTask"]
                picks = [pid for pid in tr["pids"] if pid not in used_ids][:per_day_count]
                if len(picks) < per_day_count:
                    for p in self.problems:
                        if p["id"] not in used_ids and p["pythonStrategy"] != "tight_limit":
                            picks.append(p["id"])
                            if len(picks) >= per_day_count:
                                break
                for pid in picks:
                    used_ids.add(pid)
                blocks = [
                    {"slot": f"时段1 · 上午 ({h_en}h)", "title": "PAT 英语审题急救舱", "detail": f"{en_task}；禁开翻译限时 16 分钟拆读 4 题 Input/Output"},
                    {"slot": f"时段2 · 下午上 ({h_tpl}h)", "title": "Python3 模板理解与盲敲", "detail": tr["tplTask"]},
                    {"slot": f"时段3 · 下午下 ({h_code}h)", "title": "真题限时连刷与沙箱实测", "detail": f"独立完成 {', '.join(picks)}（单题卡壳超 35 分钟即看思路再关掉重写）"},
                    {"slot": f"时段4 · 晚间 ({h_rev}h)", "title": "卡常排雷与打卡重排", "detail": "核查快读/递归栈/边界特判，勾选今日掌握词汇并提交打卡"},
                ]

            milestone = None
            if d_str == "2026-12-19":
                milestone = "🚨 冬考报名硬性截止日（今晚 23:59 前确认 patest.cn 报名缴费 + OMS 客户端自检）"
            elif d == 4:
                milestone = "🎯 第 5 天验收：英语审题力拉升至 65+，静态链表与二叉树建树两大缺口清零"

            schedule.append(
                {
                    "dayIndex": d + 1,
                    "date": d_str,
                    "phase": phase,
                    "algoFocus": focus,
                    "englishTask": en_task,
                    "problemIds": picks,
                    "blocks": blocks,
                    "milestone": milestone,
                }
            )

        diag_insights: Dict[str, Any] = {"hasDiagnostic": bool(diag)}
        if diag:
            details = diag.get("details", [])
            diag_insights.update(
                {
                    "englishScore": diag["englishScore"],
                    "algoScore": diag["algoScore"],
                    "tierLabel": diag.get("tierLabel", ""),
                    "englishGaps": [x["subSkill"] for x in details if x["dimension"] == "english" and not x["correct"]],
                    "algoGaps": [x["subSkill"] for x in details if x["dimension"] != "english" and not x["correct"]],
                    "strengths": [x["subSkill"] for x in details if x["correct"]],
                }
            )

        return {
            "examDate": exam_dt.isoformat(),
            "daysLeft": days_left,
            "dailyHours": daily_hours,
            "remainingHours": rem_hours,
            "acCount": len(ac_ids),
            "learningCount": len(learning_ids),
            "masteredWordsCount": mastered_count,
            "totalCoreWords": total_words,
            "englishEffectiveScore": en_eff,
            "algoEffectiveScore": algo_eff,
            "currentPredictedScore": current_pred,
            "examDayPredictedScore": exam_pred,
            "hoursNeededFor85": hrs_85,
            "hoursNeededFor90": hrs_90,
            "hoursNeededFor95": hrs_95,
            "diagnosticInsights": diag_insights,
            "schedule": schedule,
        }

    # -------- Guided Today 3-Step Mission --------
    def _create_mission_batch(self, batch_index: int) -> Dict[str, Any]:
        plan = self.build_adaptive_plan()
        tracks = getattr(self, "_tracks_cache", [])
        tr = tracks[(batch_index - 1) % len(tracks)]
        recs = self.user_state.get("problemRecords", {})
        ac_ids = {pid for pid, r in recs.items() if r.get("status") == "ac_python"}

        daily_hours = float(self.user_state.get("dailyHours", 8.0))
        per_day_count = 4 if daily_hours >= 6.0 else (3 if daily_hours >= 3.5 else 2)

        picks = [pid for pid in tr["pids"] if pid not in ac_ids][:per_day_count]
        if len(picks) < per_day_count:
            for p in self.problems:
                if p["id"] not in ac_ids and p["id"] not in picks and p["pythonStrategy"] != "tight_limit":
                    picks.append(p["id"])
                    if len(picks) >= per_day_count:
                        break

        mastered = set(self.user_state.get("masteredWords", []))
        # Pick 6 unmastered words (preferring words linked to today's problems first)
        prob_set = set(picks)
        prioritized_words = sorted(
            [w for w in self.all_words if w["word"] not in mastered],
            key=lambda w: (0 if prob_set.intersection(w.get("exampleProblems", [])) else 1),
        )
        chosen_words = [w["word"] for w in prioritized_words[:6]]
        if len(chosen_words) < 6:
            for w in self.all_words:
                if w["word"] not in chosen_words:
                    chosen_words.append(w["word"])
                    if len(chosen_words) >= 6:
                        break

        patterns = self.english_analysis.get("sentencePatterns", [])
        sent_idx = tr.get("sentenceIdx", 0) % max(1, len(patterns))

        mission = {
            "batchIndex": batch_index,
            "date": _today_date().isoformat(),
            "blockerSnapshot": self.user_state.get("activeBlocker", "english_slow"),
            "trackKey": tr["key"],
            "trackTitle": tr["title"],
            "plainGoal": tr["plainGoal"],
            "wordKeys": chosen_words,
            "sentenceIdx": sent_idx,
            "templateId": tr["templateId"],
            "templateConfirmed": False,
            "problemIds": picks,
            "daysLeftSnapshot": plan["daysLeft"],
        }
        self.user_state["todayMission"] = mission
        self._save_user_state()
        return mission

    def get_today_mission(self) -> Dict[str, Any]:
        m = self.user_state.get("todayMission") or {}
        if not m or not m.get("problemIds") or not m.get("wordKeys"):
            m = self._create_mission_batch(1)

        word_lookup = {w["word"]: w for w in self.all_words}
        mastered = set(self.user_state.get("masteredWords", []))
        words_detail = []
        for wk in m["wordKeys"]:
            if wk in word_lookup:
                item = dict(word_lookup[wk])
                item["isMastered"] = wk in mastered
                words_detail.append(item)

        words_done = sum(1 for w in words_detail if w["isMastered"])
        step1_done = len(words_detail) > 0 and words_done >= len(words_detail)

        tpl = self.template_map.get(m.get("templateId", "tpl_io_guard")) or next(
            iter(self.template_map.values())
        )
        step2_done = bool(m.get("templateConfirmed", False))

        recs = self.user_state.get("problemRecords", {})
        probs_detail = []
        for idx, pid in enumerate(m["problemIds"]):
            p = self.problem_map.get(pid)
            if not p:
                continue
            st = recs.get(pid, {}).get("status", "todo")
            est_mins = 18 if p["score"] == 20 else (32 if p["score"] == 25 else 45)
            probs_detail.append(
                {
                    "orderNo": idx + 1,
                    "id": pid,
                    "title": p["title"],
                    "score": p["score"],
                    "category": p["primaryCategory"],
                    "summaryZh": p["summaryZh"].split("\n")[0][:68],
                    "pythonStrategy": p["pythonStrategy"],
                    "estMinutes": est_mins,
                    "status": st,
                    "isDone": st == "ac_python",
                }
            )
        probs_done = sum(1 for x in probs_detail if x["isDone"])
        step3_done = len(probs_detail) > 0 and probs_done >= len(probs_detail)

        patterns = self.english_analysis.get("sentencePatterns", [])
        sentence = patterns[m.get("sentenceIdx", 0) % len(patterns)] if patterns else {}

        steps_completed = int(step1_done) + int(step2_done) + int(step3_done)
        if not step1_done:
            active_step = 1
        elif not step2_done:
            active_step = 2
        elif not step3_done:
            active_step = 3
        else:
            active_step = 4  # All 3 steps done! Ready to check in & unlock next batch

        next_prob_id = next((x["id"] for x in probs_detail if not x["isDone"]), (probs_detail[0]["id"] if probs_detail else "1001"))

        return {
            "batchIndex": m.get("batchIndex", 1),
            "trackTitle": m.get("trackTitle", ""),
            "plainGoal": m.get("plainGoal", ""),
            "words": words_detail,
            "wordsDone": words_done,
            "wordsTotal": len(words_detail),
            "sentence": sentence,
            "step1Done": step1_done,
            "template": tpl,
            "step2Done": step2_done,
            "problems": probs_detail,
            "problemsDone": probs_done,
            "problemsTotal": len(probs_detail),
            "step3Done": step3_done,
            "stepsCompleted": steps_completed,
            "activeStep": active_step,
            "nextProblemId": next_prob_id,
        }

    def confirm_today_template(self, confirmed: bool = True) -> None:
        m = self.user_state.get("todayMission")
        if not m:
            m = self._create_mission_batch(1)
        m["templateConfirmed"] = confirmed
        self.user_state["todayMission"] = m
        self._save_user_state()

    def complete_mission_and_advance(self, hours: float, note: str = "") -> Dict[str, Any]:
        cur = self.get_today_mission()
        solved_now = [p["id"] for p in cur["problems"] if p["isDone"]]
        self.submit_checkin(
            hours=hours,
            solved_ids=solved_now,
            blocker=self.user_state.get("activeBlocker"),
            mock_score=None,
            note=note or f"完成第 {cur['batchIndex']} 关任务：{cur['trackTitle']}",
        )
        next_idx = int(cur["batchIndex"]) + 1
        self._create_mission_batch(next_idx)
        return self.build_adaptive_plan()

    # -------- Mutations --------
    def update_plan_settings(
        self, exam_date: str, daily_hours: float, target_score: int, active_blocker: str
    ) -> Dict[str, Any]:
        self.user_state["examDate"] = exam_date
        self.user_state["dailyHours"] = round(float(daily_hours), 1)
        self.user_state["targetScore"] = int(target_score)
        self.user_state["activeBlocker"] = active_blocker
        cur_m = self.get_today_mission()
        if cur_m["problemsDone"] == 0:
            self._create_mission_batch(int(cur_m["batchIndex"]))
        else:
            self._save_user_state()
        return self.build_adaptive_plan()

    def update_problem_record(
        self, problem_id: str, status: Optional[str] = None, draft_code: Optional[str] = None, note: Optional[str] = None
    ) -> Dict[str, Any]:
        recs = self.user_state.setdefault("problemRecords", {})
        prev = recs.get(problem_id, {"status": "todo", "draftCode": "", "note": ""})
        if status is not None:
            prev["status"] = status
        if draft_code is not None:
            prev["draftCode"] = draft_code
        if note is not None:
            prev["note"] = note
        prev["updatedAt"] = datetime.now().isoformat(timespec="seconds")
        recs[problem_id] = prev
        self._save_user_state()
        return self.build_adaptive_plan()

    def toggle_word_mastered(self, word: str) -> bool:
        words = set(self.user_state.get("masteredWords", []))
        if word in words:
            words.remove(word)
            now_mastered = False
        else:
            words.add(word)
            now_mastered = True
        self.user_state["masteredWords"] = sorted(words)
        self._save_user_state()
        return now_mastered

    def submit_checkin(
        self,
        hours: float,
        solved_ids: List[str],
        blocker: Optional[str],
        mock_score: Optional[int],
        note: str,
    ) -> Dict[str, Any]:
        valid_ids = [pid for pid in solved_ids if pid in self.problem_map]
        recs = self.user_state.setdefault("problemRecords", {})
        for pid in valid_ids:
            prev = recs.get(pid, {"draftCode": "", "note": ""})
            prev["status"] = "ac_python"
            prev["updatedAt"] = datetime.now().isoformat(timespec="seconds")
            recs[pid] = prev
        if blocker:
            self.user_state["activeBlocker"] = blocker
        entry = {
            "date": _today_date().isoformat(),
            "hours": round(float(hours), 1),
            "solvedIds": valid_ids,
            "blocker": self.user_state.get("activeBlocker", "none"),
            "mockScore": mock_score,
            "note": note.strip(),
            "createdAt": datetime.now().isoformat(timespec="seconds"),
        }
        self.user_state.setdefault("checkins", []).insert(0, entry)
        self._save_user_state()
        return self.build_adaptive_plan()

    def submit_diagnostic(self, answers: Dict[str, int]) -> Dict[str, Any]:
        en_ok = 0
        en_tot = 0
        al_ok = 0
        al_tot = 0
        details = []
        for q in self.diagnostic["questions"]:
            picked = answers.get(q["id"])
            ok = picked is not None and int(picked) == int(q["answerIndex"])
            if q["dimension"] == "english":
                en_tot += 1
                if ok:
                    en_ok += 1
            else:
                al_tot += 1
                if ok:
                    al_ok += 1
            details.append(
                {
                    "id": q["id"],
                    "dimension": q["dimension"],
                    "subSkill": q["subSkill"],
                    "picked": picked,
                    "answerIndex": q["answerIndex"],
                    "correct": ok,
                }
            )
        en_score = round((en_ok / max(1, en_tot)) * 100)
        al_score = round((al_ok / max(1, al_tot)) * 100)
        tot_score = round((en_score + al_score) / 2)
        if tot_score >= 80:
            tier = "高阶冲榜档（直指 95~100 满分）"
        elif en_score < 50 <= al_score:
            tier = "算法底座良好 · 英语规范急需破冰档（最高提分弹性）"
        elif tot_score >= 50:
            tier = "中坚进阶档（冲刺 88~95 分黄金段位）"
        else:
            tier = "基础破冰档（稳扎稳打保 80 冲 88+）"

        self.user_state["diagnosticResult"] = {
            "submittedAt": datetime.now().isoformat(timespec="seconds"),
            "englishScore": en_score,
            "algoScore": al_score,
            "totalScore": tot_score,
            "tierLabel": tier,
            "answers": answers,
            "details": details,
        }
        if en_score < 60:
            self.user_state["activeBlocker"] = "english_slow"
        self._save_user_state()
        return self.build_adaptive_plan()

    # -------- Local Python 3 OJ Sandbox --------
    def run_python_judge(
        self, problem_id: str, code: str, custom_input: Optional[str] = None
    ) -> Dict[str, Any]:
        prob = self.problem_map[problem_id]
        warnings: List[str] = []
        if re.search(r"\binput\s*\(", code) and "stdin" not in code:
            warnings.append(
                f"检测到裸用 input() 且未用 sys.stdin：本题时限 {prob['timeLimitMs']}ms，大数据量易触发超时 (TLE)，建议改用 sys.stdin.read().split()。"
            )
        if re.search(r"\bdef\s+\w+\s*\(", code) and "setrecursionlimit" not in code and (
            "树" in prob["primaryCategory"] or "图" in prob["primaryCategory"] or "搜索" in prob["primaryCategory"]
        ):
            warnings.append(
                "树/图/DFS 题未设置 sys.setrecursionlimit(30000)：退化链状树极易触发 RecursionError（PAT 判为“非零返回” 0 分）。"
            )
        if re.search(r"\bround\s*\(", code):
            warnings.append(
                "检测到内置 round()：Python 3 采用“四舍六入五成双”，PAT 统计题请改用 int(x + 0.5) 或 Decimal(ROUND_HALF_UP)。"
            )
        if "链表" in prob["primaryCategory"] and "while" not in code:
            warnings.append(
                "静态链表题提醒：务必从 head 出发 while cur != -1 过滤不在主链上的孤立废节点，切勿直接对全部 N 个输入节点计数！"
            )

        if custom_input is not None and custom_input.strip() != "":
            cases = [{"label": "自定义输入", "input": custom_input, "output": None}]
            mode = "custom"
        else:
            cases = prob.get("sampleCases", [])
            mode = "samples"

        creationflags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
        py_exe = sys.executable

        with tempfile.TemporaryDirectory(prefix="pat_py3_judge_") as tmp_dir:
            script_path = Path(tmp_dir) / "solution.py"
            script_path.write_text(code, encoding="utf-8")

            results = []
            for idx, c in enumerate(cases):
                label = c.get("label") or f"官方样例 #{idx + 1}"
                t0 = time.perf_counter()
                try:
                    proc = subprocess.run(
                        [py_exe, "-I", str(script_path)],
                        input=c.get("input", ""),
                        text=True,
                        encoding="utf-8",
                        errors="replace",
                        capture_output=True,
                        timeout=4.0,
                        creationflags=creationflags,
                    )
                    elapsed_ms = round((time.perf_counter() - t0) * 1000)
                    actual = "\n".join(
                        line.rstrip() for line in proc.stdout.replace("\r\n", "\n").rstrip().split("\n")
                    ).strip()
                    expected = (
                        "\n".join(
                            line.rstrip()
                            for line in str(c["output"]).replace("\r\n", "\n").rstrip().split("\n")
                        ).strip()
                        if c.get("output") is not None
                        else None
                    )

                    if proc.returncode != 0:
                        verdict = "NZEC"
                    elif expected is None:
                        verdict = "DONE"
                    elif actual == expected:
                        verdict = "AC"
                    elif re.sub(r"\s+", "", actual) == re.sub(r"\s+", "", expected):
                        verdict = "PE"
                    else:
                        verdict = "WA"

                    results.append(
                        {
                            "label": label,
                            "verdict": verdict,
                            "elapsedMs": elapsed_ms,
                            "timeLimitMs": prob["timeLimitMs"],
                            "actual": actual,
                            "expected": expected,
                            "stderr": (proc.stderr or "").strip(),
                        }
                    )
                except subprocess.TimeoutExpired:
                    elapsed_ms = round((time.perf_counter() - t0) * 1000)
                    results.append(
                        {
                            "label": label,
                            "verdict": "TLE",
                            "elapsedMs": elapsed_ms,
                            "timeLimitMs": prob["timeLimitMs"],
                            "actual": "",
                            "expected": c.get("output"),
                            "stderr": "运行超过 4000ms 本地保护上限，存在死循环或高复杂度超时！",
                        }
                    )

        return {"problemId": problem_id, "mode": mode, "warnings": warnings, "results": results}
