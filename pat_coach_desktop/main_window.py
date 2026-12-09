from __future__ import annotations

import html
from typing import Dict, List, Optional

from PyQt5.QtCore import QDate, Qt, QThread, pyqtSignal
from PyQt5.QtGui import QColor, QFont, QIcon
from PyQt5.QtWidgets import (
    QAction,
    QApplication,
    QButtonGroup,
    QComboBox,
    QDateEdit,
    QDialog,
    QDoubleSpinBox,
    QFormLayout,
    QFrame,
    QGridLayout,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QLineEdit,
    QListWidget,
    QListWidgetItem,
    QMainWindow,
    QMenu,
    QMessageBox,
    QProgressBar,
    QPushButton,
    QRadioButton,
    QScrollArea,
    QSpinBox,
    QSplitter,
    QStackedWidget,
    QSystemTrayIcon,
    QTableWidget,
    QTableWidgetItem,
    QTabWidget,
    QTextBrowser,
    QVBoxLayout,
    QWidget,
)

from .engine import ROOT_DIR, STARTER_PY_CODE, PatCoachEngine
from .floating_hud import FloatingStudyHud
from .highlighter import PythonCodeEditor


class _JudgeWorker(QThread):
    finishedJudge = pyqtSignal(dict)

    def __init__(self, engine: PatCoachEngine, pid: str, code: str, custom_in: Optional[str]) -> None:
        super().__init__()
        self.engine = engine
        self.pid = pid
        self.code = code
        self.custom_in = custom_in

    def run(self) -> None:
        res = self.engine.run_python_judge(self.pid, self.code, self.custom_in)
        self.finishedJudge.emit(res)


class WordTrainerDialog(QDialog):
    """Step 1 Guided 1-by-1 Flashcard Trainer: zero clutter, click through 6 words + 1 sentence pattern."""

    def __init__(self, engine: PatCoachEngine, words: List[Dict], sentence: Optional[Dict] = None, parent=None) -> None:
        super().__init__(parent)
        self.engine = engine
        self.words = list(words)
        self.sentence = sentence or {}
        self.idx = 0
        # Start on first unmastered word if any
        for i, w in enumerate(self.words):
            if not w.get("isMastered"):
                self.idx = i
                break

        self.setWindowTitle("第 1 步 · 今日 PAT 核心英语逐词闯关")
        self.setMinimumSize(580, 400)
        self.setStyleSheet(
            """
            QDialog { background: #f8fafc; }
            QFrame#FlashCard { background: #ffffff; border: 1px solid #dbe3ef; border-radius: 14px; }
            QPushButton {
                background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px;
                padding: 9px 18px; font-weight: 600; font-size: 13.5px; color: #1e293b;
            }
            QPushButton:hover { background: #f1f5f9; }
            QPushButton#OkBtn { background: #2563eb; border-color: #2563eb; color: #ffffff; }
            QPushButton#OkBtn:hover { background: #1d4ed8; }
            """
        )

        root = QVBoxLayout(self)
        root.setContentsMargins(24, 20, 24, 20)
        root.setSpacing(14)

        top = QHBoxLayout()
        self.step_lbl = QLabel("")
        self.step_lbl.setStyleSheet("font-size: 13px; font-weight: 700; color: #2563eb;")
        top.addWidget(self.step_lbl)
        top.addStretch(1)
        self.prog_bar = QProgressBar()
        self.prog_bar.setFixedSize(160, 8)
        self.prog_bar.setTextVisible(False)
        self.prog_bar.setStyleSheet(
            "QProgressBar { background: #e2e8f0; border-radius: 4px; border: none; }"
            "QProgressBar::chunk { background: #2563eb; border-radius: 4px; }"
        )
        top.addWidget(self.prog_bar)
        root.addLayout(top)

        card = QFrame()
        card.setObjectName("FlashCard")
        cl = QVBoxLayout(card)
        cl.setContentsMargins(26, 24, 26, 24)
        cl.setSpacing(12)

        self.tag_lbl = QLabel("")
        self.tag_lbl.setStyleSheet("font-size: 12px; color: #64748b; font-weight: 600;")
        cl.addWidget(self.tag_lbl)

        self.word_lbl = QLabel("")
        self.word_lbl.setWordWrap(True)
        self.word_lbl.setStyleSheet("font-size: 26px; font-weight: 800; color: #0f172a; font-family: Consolas, 'Microsoft YaHei UI';")
        cl.addWidget(self.word_lbl)

        self.meaning_lbl = QLabel("")
        self.meaning_lbl.setWordWrap(True)
        self.meaning_lbl.setStyleSheet("font-size: 16px; font-weight: 700; color: #1d4ed8; margin-top: 4px;")
        cl.addWidget(self.meaning_lbl)

        self.tip_lbl = QLabel("")
        self.tip_lbl.setWordWrap(True)
        self.tip_lbl.setStyleSheet(
            "font-size: 13.5px; color: #334155; background: #f1f5f9; border-radius: 8px; padding: 12px;"
        )
        cl.addWidget(self.tip_lbl)
        cl.addStretch(1)
        root.addWidget(card, 1)

        btns = QHBoxLayout()
        self.prev_btn = QPushButton("← 上一个")
        self.prev_btn.clicked.connect(self._go_prev)
        self.skip_btn = QPushButton("还不熟，稍后再看")
        self.skip_btn.clicked.connect(self._skip_next)
        self.know_btn = QPushButton("✅ 记住了，下一个 →")
        self.know_btn.setObjectName("OkBtn")
        self.know_btn.clicked.connect(self._mark_and_next)
        btns.addWidget(self.prev_btn)
        btns.addStretch(1)
        btns.addWidget(self.skip_btn)
        btns.addWidget(self.know_btn)
        root.addLayout(btns)

        self._render_slide()

    def _total_slides(self) -> int:
        return len(self.words) + (1 if self.sentence else 0)

    def _render_slide(self) -> None:
        tot = max(1, self._total_slides())
        self.prog_bar.setRange(0, tot)
        self.prog_bar.setValue(self.idx + 1)
        self.prev_btn.setEnabled(self.idx > 0)

        if self.idx < len(self.words):
            w = self.words[self.idx]
            is_m = w["word"] in set(self.engine.user_state.get("masteredWords", []))
            self.step_lbl.setText(f"今日核心高频词 ({self.idx + 1} / {len(self.words)})")
            self.tag_lbl.setText(f"所属考点：{w.get('moduleName', 'PAT 核心术语')} · 真题出现 {w.get('corpusCount', 0)} 次")
            self.word_lbl.setText(w["word"])
            self.meaning_lbl.setText(w["meaningZh"])
            exs = ", ".join(w.get("exampleProblems", [])[:4])
            self.tip_lbl.setText(f"💡 考场审题映射：{w['examTip']}\n📌 常见真题号：{exs or '高频通用'}")
            self.skip_btn.setVisible(True)
            self.know_btn.setText("✅ 已掌握，下一个 →" if is_m else "✅ 记住了，标记掌握 →")
        else:
            s = self.sentence
            self.step_lbl.setText("最后 1 张：今日考场必背防丢分句式")
            self.tag_lbl.setText(f"危险等级：{s.get('trapLevel', '极高危')} · 典型真题：{s.get('exampleId', '')}")
            self.word_lbl.setText(s.get("pattern", ""))
            self.meaning_lbl.setText(s.get("translation", ""))
            self.tip_lbl.setText(f"🐍 Python 3 代码怎么写：\n{s.get('codingMapping', '')}")
            self.skip_btn.setVisible(False)
            self.know_btn.setText("🎉 完成今日英语闯关！")

    def _go_prev(self) -> None:
        if self.idx > 0:
            self.idx -= 1
            self._render_slide()

    def _skip_next(self) -> None:
        if self.idx + 1 < self._total_slides():
            self.idx += 1
            self._render_slide()
        else:
            self.accept()

    def _mark_and_next(self) -> None:
        if self.idx < len(self.words):
            w = self.words[self.idx]["word"]
            if w not in set(self.engine.user_state.get("masteredWords", [])):
                self.engine.toggle_word_mastered(w)
            if self.idx + 1 < self._total_slides():
                self.idx += 1
                self._render_slide()
            else:
                self.accept()
        else:
            self.accept()


class TemplateGuideDialog(QDialog):
    """Step 2 Guided Python 3 Template Walkthrough Dialog."""

    def __init__(self, engine: PatCoachEngine, tpl: Dict, parent=None) -> None:
        super().__init__(parent)
        self.engine = engine
        self.tpl = tpl
        self.setWindowTitle(f"第 2 步 · 今日 Python 3 保命模板：{tpl['title']}")
        self.setMinimumSize(700, 520)
        self.setStyleSheet(
            """
            QDialog { background: #f8fafc; }
            QPushButton {
                background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px;
                padding: 9px 18px; font-weight: 600; font-size: 13.5px; color: #1e293b;
            }
            QPushButton:hover { background: #f1f5f9; }
            QPushButton#OkBtn { background: #2563eb; border-color: #2563eb; color: #ffffff; }
            QPushButton#OkBtn:hover { background: #1d4ed8; }
            """
        )

        root = QVBoxLayout(self)
        root.setContentsMargins(22, 18, 22, 18)
        root.setSpacing(12)

        title = QLabel(tpl["title"])
        title.setWordWrap(True)
        title.setStyleSheet("font-size: 18px; font-weight: 800; color: #0f172a;")
        root.addWidget(title)

        when = QLabel(f"🎯 什么时候用它：{tpl['whenToUse']}")
        when.setWordWrap(True)
        when.setStyleSheet("font-size: 13.5px; color: #334155;")
        root.addWidget(when)

        pits = "\n".join(f"• {p}" for p in tpl.get("pitfalls", []))
        pit_lbl = QLabel(f"⚠️ 考场防坑要点（必看）：\n{pits}")
        pit_lbl.setWordWrap(True)
        pit_lbl.setStyleSheet(
            "background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 10px 12px; color: #92400e; font-size: 13px;"
        )
        root.addWidget(pit_lbl)

        code_box = QTextBrowser()
        code_box.setStyleSheet("background: #0f172a; border-radius: 10px; padding: 8px;")
        code_box.setHtml(
            f"<pre style='color:#e2e8f0;font-family:Consolas,monospace;font-size:13px;margin:0;'>{html.escape(tpl['code'])}</pre>"
        )
        root.addWidget(code_box, 1)

        btns = QHBoxLayout()
        copy_btn = QPushButton("📋 复制模板代码")
        copy_btn.clicked.connect(lambda: QApplication.clipboard().setText(tpl["code"]))
        btns.addWidget(copy_btn)
        btns.addStretch(1)
        close_btn = QPushButton("先关掉")
        close_btn.clicked.connect(self.reject)
        done_btn = QPushButton("✅ 我看懂了，完成第 2 步 →")
        done_btn.setObjectName("OkBtn")
        done_btn.clicked.connect(self._confirm_done)
        btns.addWidget(close_btn)
        btns.addWidget(done_btn)
        root.addLayout(btns)

    def _confirm_done(self) -> None:
        self.engine.confirm_today_template(True)
        self.accept()


class CheckinDialog(QDialog):
    """End-of-day wrap-up modal that logs today's progress and unlocks the next mission batch."""

    def __init__(self, engine: PatCoachEngine, parent=None) -> None:
        super().__init__(parent)
        self.engine = engine
        mission = engine.get_today_mission()
        self.setWindowTitle(f"完成第 {mission['batchIndex']} 关打卡 · 解锁下一关任务")
        self.setMinimumWidth(460)

        layout = QVBoxLayout(self)
        layout.setContentsMargins(22, 18, 22, 18)
        layout.setSpacing(12)

        summary = QLabel(
            f"<b>本关完成情况：</b>英语高频词 {mission['wordsDone']}/{mission['wordsTotal']} · "
            f"真题通过 {mission['problemsDone']}/{mission['problemsTotal']} 题<br/>"
            "<span style='color:#64748b;font-size:12.5px;'>提交打卡后，系统将记录今日学习时长，并自动为你排好下一关的 3 步任务。</span>"
        )
        summary.setWordWrap(True)
        layout.addWidget(summary)

        form = QFormLayout()
        form.setSpacing(10)

        self.hours_spin = QDoubleSpinBox()
        self.hours_spin.setRange(0.5, 16.0)
        self.hours_spin.setSingleStep(0.5)
        self.hours_spin.setValue(float(engine.user_state.get("dailyHours", 8.0)))
        self.hours_spin.setSuffix(" 小时")

        self.note_edit = QLineEdit()
        self.note_edit.setPlaceholderText("选填：记一句今日收获或卡点（如：静态链表废节点已彻底搞懂）")

        form.addRow("今日学习时长：", self.hours_spin)
        form.addRow("一句话小结：", self.note_edit)
        layout.addLayout(form)

        btns = QHBoxLayout()
        btns.addStretch(1)
        cancel_btn = QPushButton("再做会儿题")
        cancel_btn.clicked.connect(self.reject)
        ok_btn = QPushButton("🎉 确认打卡，开启下一关 →")
        ok_btn.setStyleSheet(
            "background:#16a34a; color:#ffffff; font-weight:700; padding:8px 18px; border-radius:8px; border:none;"
        )
        ok_btn.clicked.connect(self._on_submit)
        btns.addWidget(cancel_btn)
        btns.addWidget(ok_btn)
        layout.addLayout(btns)

    def _on_submit(self) -> None:
        self.engine.complete_mission_and_advance(
            hours=self.hours_spin.value(),
            note=self.note_edit.text(),
        )
        self.accept()


class PatCoachMainWindow(QMainWindow):
    """Calm, step-by-step guided PyQt5 Desktop Application for PAT Advanced (Python 3)."""

    def __init__(self, engine: PatCoachEngine) -> None:
        super().__init__()
        self.engine = engine
        self.plan = self.engine.build_adaptive_plan()
        self.selected_pid = self.engine.get_today_mission()["nextProblemId"]
        self.library_drawer_open = False
        self.judge_worker: Optional[_JudgeWorker] = None
        self.hud: Optional[FloatingStudyHud] = None
        self.tray: Optional[QSystemTrayIcon] = None

        self.setWindowTitle("PAT 甲级冲刺教练 · Python 3 独立桌面版")
        self.resize(1360, 860)
        self.setMinimumSize(1080, 700)

        ico_path = ROOT_DIR / "assets" / "app.ico"
        if ico_path.exists():
            self.setWindowIcon(QIcon(str(ico_path)))

        self._apply_global_stylesheet()
        self._build_ui()
        self._setup_tray()
        self.refresh_all_views()

    def _apply_global_stylesheet(self) -> None:
        self.setStyleSheet(
            """
            QMainWindow, QWidget {
                background-color: #f8fafc;
                color: #0f172a;
                font-family: "Microsoft YaHei UI", "Segoe UI", sans-serif;
                font-size: 13.5px;
            }
            QFrame#Sidebar {
                background-color: #0f172a;
                border-right: 1px solid #1e293b;
            }
            QPushButton.NavBtn {
                background: transparent;
                color: #cbd5e1;
                border: none;
                border-radius: 9px;
                text-align: left;
                padding: 11px 14px;
                font-size: 14px;
                font-weight: 600;
            }
            QPushButton.NavBtn:hover {
                background: #1e293b;
                color: #ffffff;
            }
            QPushButton.NavBtn[active="true"] {
                background: #2563eb;
                color: #ffffff;
            }
            QFrame.Card {
                background: #ffffff;
                border: 1px solid #e2e8f0;
                border-radius: 12px;
            }
            QFrame.StepCardActive {
                background: #ffffff;
                border: 2px solid #2563eb;
                border-radius: 14px;
            }
            QFrame.StepCardDone {
                background: #f0fdf4;
                border: 1px solid #86efac;
                border-radius: 14px;
            }
            QFrame.StepCardIdle {
                background: #ffffff;
                border: 1px solid #e2e8f0;
                border-radius: 14px;
            }
            QPushButton {
                background: #ffffff;
                border: 1px solid #cbd5e1;
                border-radius: 8px;
                padding: 7px 14px;
                font-weight: 600;
                color: #1e293b;
            }
            QPushButton:hover {
                background: #f1f5f9;
                border-color: #94a3b8;
            }
            QPushButton#PrimaryBtn {
                background: #2563eb;
                border: 1px solid #2563eb;
                color: #ffffff;
                padding: 8px 18px;
                font-size: 13.5px;
            }
            QPushButton#PrimaryBtn:hover {
                background: #1d4ed8;
            }
            QPushButton#SuccessBtn {
                background: #16a34a;
                border: 1px solid #16a34a;
                color: #ffffff;
                padding: 8px 18px;
            }
            QPushButton#SuccessBtn:hover {
                background: #15803d;
            }
            QLineEdit, QComboBox, QSpinBox, QDoubleSpinBox, QDateEdit {
                background: #ffffff;
                border: 1px solid #cbd5e1;
                border-radius: 7px;
                padding: 6px 10px;
            }
            QTabWidget::pane {
                border: 1px solid #e2e8f0;
                border-radius: 10px;
                background: #ffffff;
                top: -1px;
            }
            QTabBar::tab {
                background: #f1f5f9;
                border: 1px solid #e2e8f0;
                padding: 8px 16px;
                margin-right: 4px;
                border-top-left-radius: 8px;
                border-top-right-radius: 8px;
                color: #475569;
                font-weight: 600;
            }
            QTabBar::tab:selected {
                background: #ffffff;
                color: #2563eb;
                border-bottom-color: #ffffff;
            }
            """
        )

    def _build_ui(self) -> None:
        central = QWidget()
        self.setCentralWidget(central)
        root = QHBoxLayout(central)
        root.setContentsMargins(0, 0, 0, 0)
        root.setSpacing(0)

        # ---- Calm Left Sidebar (4 clear destinations) ----
        sidebar = QFrame()
        sidebar.setObjectName("Sidebar")
        sidebar.setFixedWidth(220)
        sb = QVBoxLayout(sidebar)
        sb.setContentsMargins(16, 20, 16, 18)
        sb.setSpacing(8)

        brand = QLabel("PAT 甲级冲刺教练")
        brand.setStyleSheet("background:transparent; color:#ffffff; font-size:17px; font-weight:800;")
        sub = QLabel("Python 3 专版 · 跟着步骤走")
        sub.setStyleSheet("background:transparent; color:#94a3b8; font-size:12px; margin-bottom:6px;")
        sb.addWidget(brand)
        sb.addWidget(sub)

        self.sb_summary = QLabel("")
        self.sb_summary.setWordWrap(True)
        self.sb_summary.setStyleSheet(
            "background:#1e293b; color:#e2e8f0; border-radius:10px; padding:11px 12px; font-size:12px;"
        )
        sb.addWidget(self.sb_summary)
        sb.addSpacing(8)

        self.nav_btns: List[QPushButton] = []
        nav_items = [
            "🎯 今日闯关 (首页)",
            "💻 做题沙箱",
            "🔤 英语词卡",
            "🗺️ 全程路线与设置",
        ]
        for idx, title in enumerate(nav_items):
            btn = QPushButton(title)
            btn.setProperty("class", "NavBtn")
            btn.setCursor(Qt.PointingHandCursor)
            btn.clicked.connect(lambda _, i=idx: self.switch_page(i))
            sb.addWidget(btn)
            self.nav_btns.append(btn)

        sb.addStretch(1)

        hud_btn = QPushButton("📌 开启桌面计时浮窗")
        hud_btn.setCursor(Qt.PointingHandCursor)
        hud_btn.setStyleSheet(
            "background:#1e293b; color:#e2e8f0; border:1px solid #334155; padding:9px; border-radius:8px; font-size:12.5px;"
        )
        hud_btn.clicked.connect(self.toggle_floating_hud)
        sb.addWidget(hud_btn)

        root.addWidget(sidebar)

        # ---- Main Content Stack ----
        self.stack = QStackedWidget()
        self.today_page = self._create_today_page()
        self.sandbox_page = self._create_sandbox_page()
        self.english_page = self._create_english_page()
        self.roadmap_page = self._create_roadmap_page()

        self.stack.addWidget(self.today_page)
        self.stack.addWidget(self.sandbox_page)
        self.stack.addWidget(self.english_page)
        self.stack.addWidget(self.roadmap_page)
        root.addWidget(self.stack, 1)

        self.switch_page(0)

    def switch_page(self, idx: int) -> None:
        self.stack.setCurrentIndex(idx)
        for i, b in enumerate(self.nav_btns):
            b.setProperty("active", "true" if i == idx else "false")
            b.style().unpolish(b)
            b.style().polish(b)

    def open_problem_focused(self, pid: str, collapse_library: bool = True) -> None:
        self.selected_pid = pid
        if collapse_library:
            self.library_drawer_open = False
            self.library_panel.setVisible(False)
            self.toggle_lib_btn.setText("📚 展开全部179题库")
        self.switch_page(1)
        self._load_problem_into_workspace(pid)

    def refresh_all_views(self) -> None:
        self.plan = self.engine.build_adaptive_plan()
        p = self.plan
        self.sb_summary.setText(
            f"📅 距冬考 <b>{p['daysLeft']} 天</b> ({p['examDate'][5:]})<br/>"
            f"📈 预计考分：<b>{p['currentPredictedScore']} → {p['examDayPredictedScore']} 分</b><br/>"
            f"✅ 已过 <b>{p['acCount']}</b>/179 题 · 单词 <b>{p['masteredWordsCount']}</b>/{p['totalCoreWords']}"
        )
        self._render_today_page()
        self._populate_problem_list()
        self._load_problem_into_workspace(self.selected_pid)
        self._render_english_page()
        self._render_roadmap_page()
        if self.hud and self.hud.isVisible():
            self.hud._next_word()

    # =========================================================================
    # PAGE 0: 🎯 今日闯关 (Zero-Clutter 3-Step Guided Home!)
    # =========================================================================
    def _create_today_page(self) -> QWidget:
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
        scroll.setFrameShape(QFrame.NoFrame)

        outer = QWidget()
        outer_lay = QHBoxLayout(outer)
        outer_lay.setContentsMargins(28, 24, 28, 28)

        center = QWidget()
        center.setMaximumWidth(1040)
        self.today_vbox = QVBoxLayout(center)
        self.today_vbox.setContentsMargins(0, 0, 0, 0)
        self.today_vbox.setSpacing(16)

        outer_lay.addStretch(1)
        outer_lay.addWidget(center, 10)
        outer_lay.addStretch(1)
        scroll.setWidget(outer)
        return scroll

    def _render_today_page(self) -> None:
        while self.today_vbox.count():
            item = self.today_vbox.takeAt(0)
            if item.widget():
                item.widget().deleteLater()

        m = self.engine.get_today_mission()
        p = self.plan
        active = m["activeStep"]

        # 1. Calm Top Greeting & Today's Single Progress Bar
        hero = QFrame()
        hero.setProperty("class", "Card")
        hl = QHBoxLayout(hero)
        hl.setContentsMargins(24, 20, 24, 20)
        hl.setSpacing(20)

        h_left = QVBoxLayout()
        badge = QLabel(
            f"第 {m['batchIndex']} 关 · 距 {p['examDate']} 考试还有 {p['daysLeft']} 天 · 目标稳冲 {p['examDayPredictedScore']}+ 分"
        )
        badge.setStyleSheet("color:#2563eb; font-weight:700; font-size:12.5px; background:transparent;")
        h_left.addWidget(badge)

        greeting = QLabel("👋 打开不用慌，今天只需按顺序完成下面 3 步")
        greeting.setStyleSheet("font-size:20px; font-weight:800; color:#0f172a; background:transparent; margin-top:2px;")
        h_left.addWidget(greeting)

        goal_lbl = QLabel(f"🎯 本关重点：{m['plainGoal']}")
        goal_lbl.setWordWrap(True)
        goal_lbl.setStyleSheet("color:#475569; font-size:13.5px; background:transparent; margin-top:4px;")
        h_left.addWidget(goal_lbl)
        hl.addLayout(h_left, 1)

        h_right = QVBoxLayout()
        h_right.setAlignment(Qt.AlignRight | Qt.AlignVCenter)
        prog_txt = QLabel(f"今日总进度：{m['stepsCompleted']} / 3 步已完成")
        prog_txt.setAlignment(Qt.AlignRight)
        prog_txt.setStyleSheet("font-weight:700; color:#0f172a; font-size:13px; background:transparent;")
        bar = QProgressBar()
        bar.setFixedSize(190, 12)
        bar.setRange(0, 3)
        bar.setValue(m["stepsCompleted"])
        bar.setTextVisible(False)
        bar.setStyleSheet(
            "QProgressBar { background:#e2e8f0; border-radius:6px; border:none; }"
            "QProgressBar::chunk { background:#16a34a; border-radius:6px; }"
        )
        h_right.addWidget(prog_txt)
        h_right.addSpacing(6)
        h_right.addWidget(bar)
        hl.addLayout(h_right)
        self.today_vbox.addWidget(hero)

        # 2. STEP 1 CARD: 6 PAT Core English Words + 1 Sentence Pattern
        s1 = QFrame()
        s1.setProperty("class", "StepCardDone" if m["step1Done"] else ("StepCardActive" if active == 1 else "StepCardIdle"))
        s1_lay = QHBoxLayout(s1)
        s1_lay.setContentsMargins(22, 18, 22, 18)
        s1_lay.setSpacing(18)

        s1_badge = self._make_step_pill("✓ 第 1 步" if m["step1Done"] else "第 1 步", m["step1Done"], active == 1)
        s1_lay.addWidget(s1_badge, 0, Qt.AlignTop)

        s1_mid = QVBoxLayout()
        s1_mid.setSpacing(6)
        s1_title = QLabel(
            f"先认熟今天做题会碰到的 {m['wordsTotal']} 个 PAT 英文高频词（已记熟 {m['wordsDone']}/{m['wordsTotal']}）"
        )
        s1_title.setStyleSheet("font-size:15.5px; font-weight:800; color:#0f172a; background:transparent;")
        s1_mid.addWidget(s1_title)

        word_chips = "  ·  ".join(
            f"<span style='color:{'#15803d' if w['isMastered'] else '#1d4ed8'};font-weight:700;'>"
            f"{'✓ ' if w['isMastered'] else ''}{html.escape(w['word'])}</span>"
            for w in m["words"]
        )
        chips_lbl = QLabel(f"今日词单：{word_chips} &nbsp;<span style='color:#64748b;'>（约需 10~15 分钟，一页一词翻卡即过）</span>")
        chips_lbl.setWordWrap(True)
        chips_lbl.setStyleSheet("font-size:13px; background:transparent;")
        s1_mid.addWidget(chips_lbl)
        s1_lay.addLayout(s1_mid, 1)

        s1_btn = QPushButton("复习这 6 个词" if m["step1Done"] else "▶ 开始第 1 步：背词闯关")
        if active == 1:
            s1_btn.setObjectName("PrimaryBtn")
        s1_btn.setCursor(Qt.PointingHandCursor)
        s1_btn.clicked.connect(lambda: self._open_today_word_trainer(m))
        s1_lay.addWidget(s1_btn, 0, Qt.AlignVCenter)
        self.today_vbox.addWidget(s1)

        # 3. STEP 2 CARD: Today's Single Python 3 Core Template
        tpl = m["template"]
        s2 = QFrame()
        s2.setProperty("class", "StepCardDone" if m["step2Done"] else ("StepCardActive" if active == 2 else "StepCardIdle"))
        s2_lay = QHBoxLayout(s2)
        s2_lay.setContentsMargins(22, 18, 22, 18)
        s2_lay.setSpacing(18)

        s2_badge = self._make_step_pill("✓ 第 2 步" if m["step2Done"] else "第 2 步", m["step2Done"], active == 2)
        s2_lay.addWidget(s2_badge, 0, Qt.AlignTop)

        s2_mid = QVBoxLayout()
        s2_mid.setSpacing(5)
        s2_title = QLabel(f"看一眼今日 Python 3 保命模板：{tpl['title']}")
        s2_title.setWordWrap(True)
        s2_title.setStyleSheet("font-size:15.5px; font-weight:800; color:#0f172a; background:transparent;")
        s2_mid.addWidget(s2_title)
        s2_sub = QLabel(f"💡 为什么看它：{tpl['whenToUse']}")
        s2_sub.setWordWrap(True)
        s2_sub.setStyleSheet("font-size:13px; color:#475569; background:transparent;")
        s2_mid.addWidget(s2_sub)
        s2_lay.addLayout(s2_mid, 1)

        s2_btn = QPushButton("再看一眼模板" if m["step2Done"] else ("▶ 开始第 2 步：查看模板" if active == 2 else "查看今日模板"))
        if active == 2:
            s2_btn.setObjectName("PrimaryBtn")
        s2_btn.setCursor(Qt.PointingHandCursor)
        s2_btn.clicked.connect(lambda: self._open_today_template_guide(tpl))
        s2_lay.addWidget(s2_btn, 0, Qt.AlignVCenter)
        self.today_vbox.addWidget(s2)

        # 4. STEP 3 CARD: Today's 4 Concrete Problems in Recommended Order
        s3 = QFrame()
        s3.setProperty("class", "StepCardDone" if m["step3Done"] else ("StepCardActive" if active == 3 else "StepCardIdle"))
        s3_vbox = QVBoxLayout(s3)
        s3_vbox.setContentsMargins(22, 18, 22, 18)
        s3_vbox.setSpacing(12)

        s3_head = QHBoxLayout()
        s3_head.setSpacing(18)
        s3_badge = self._make_step_pill("✓ 第 3 步" if m["step3Done"] else "第 3 步", m["step3Done"], active == 3)
        s3_head.addWidget(s3_badge, 0, Qt.AlignTop)

        s3_h_txt = QVBoxLayout()
        s3_title = QLabel(
            f"动手做完今天这 {m['problemsTotal']} 道真题（已通过 {m['problemsDone']} / {m['problemsTotal']} 题）"
        )
        s3_title.setStyleSheet("font-size:15.5px; font-weight:800; color:#0f172a; background:transparent;")
        s3_sub = QLabel("已按从易到难排好顺序。点击右侧「去做题」直接进入写代码界面；单题想了 35 分钟还没头绪就直接看参考答案，千万别死磕！")
        s3_sub.setWordWrap(True)
        s3_sub.setStyleSheet("font-size:12.5px; color:#64748b; background:transparent;")
        s3_h_txt.addWidget(s3_title)
        s3_h_txt.addWidget(s3_sub)
        s3_head.addLayout(s3_h_txt, 1)
        s3_vbox.addLayout(s3_head)

        first_unfinished_assigned = False
        for prob in m["problems"]:
            row = QFrame()
            row.setStyleSheet(
                "background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px;"
                if prob["isDone"]
                else "background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px;"
            )
            rl = QHBoxLayout(row)
            rl.setContentsMargins(14, 11, 14, 11)
            rl.setSpacing(12)

            num_lbl = QLabel("✅" if prob["isDone"] else f"第 {prob['orderNo']} 题")
            num_lbl.setFixedWidth(54)
            num_lbl.setAlignment(Qt.AlignCenter)
            num_lbl.setStyleSheet(
                "background:#dcfce7; color:#15803d; font-weight:800; border-radius:6px; padding:4px; font-size:12px;"
                if prob["isDone"]
                else "background:#e2e8f0; color:#334155; font-weight:700; border-radius:6px; padding:4px; font-size:12px;"
            )
            rl.addWidget(num_lbl)

            info = QVBoxLayout()
            info.setSpacing(2)
            t_line = QLabel(
                f"<b>{prob['id']} · {html.escape(prob['title'])}</b> &nbsp;"
                f"<span style='color:#2563eb;font-weight:700;'>{prob['score']}分</span> · "
                f"<span style='color:#64748b;font-size:12px;'>建议 {prob['estMinutes']} 分钟 · {html.escape(prob['category'])}</span>"
            )
            t_line.setStyleSheet("background:transparent; border:none;")
            d_line = QLabel(prob["summaryZh"])
            d_line.setWordWrap(True)
            d_line.setStyleSheet("color:#475569; font-size:12.5px; background:transparent; border:none;")
            info.addWidget(t_line)
            info.addWidget(d_line)
            rl.addLayout(info, 1)

            is_next_focus = (not prob["isDone"]) and (not first_unfinished_assigned)
            if is_next_focus:
                first_unfinished_assigned = True

            p_btn = QPushButton(
                "已通过 · 回看"
                if prob["isDone"]
                else (f"▶ 开始做第 {prob['orderNo']} 题" if is_next_focus and active == 3 else "去做这题 →")
            )
            if is_next_focus and active == 3:
                p_btn.setObjectName("PrimaryBtn")
            p_btn.setCursor(Qt.PointingHandCursor)
            pid = prob["id"]
            p_btn.clicked.connect(lambda _, x=pid: self.open_problem_focused(x, collapse_library=True))
            rl.addWidget(p_btn)
            s3_vbox.addWidget(row)

        self.today_vbox.addWidget(s3)

        # 5. Calm End-of-Day Check-in Bar
        foot = QFrame()
        foot.setProperty("class", "Card")
        fl = QHBoxLayout(foot)
        fl.setContentsMargins(22, 16, 22, 16)
        if m["stepsCompleted"] == 3:
            f_msg = QLabel("🎉 <b>本关 3 步任务已全部拿下！</b>点击右侧按钮记录打卡，自动解锁下一关新题。")
        else:
            f_msg = QLabel("🌙 今天学完准备休息时，点击右侧打卡即可保存进度并顺延重排后续计划。")
        f_msg.setWordWrap(True)
        fl.addWidget(f_msg, 1)

        ci_btn = QPushButton("🎉 完成本关打卡，开启下一关 →" if m["stepsCompleted"] == 3 else "结束今日学习并打卡")
        if m["stepsCompleted"] == 3:
            ci_btn.setObjectName("SuccessBtn")
        ci_btn.setCursor(Qt.PointingHandCursor)
        ci_btn.clicked.connect(self.open_checkin_dialog)
        fl.addWidget(ci_btn)
        self.today_vbox.addWidget(foot)
        self.today_vbox.addStretch(1)

    def _make_step_pill(self, text: str, is_done: bool, is_active: bool) -> QLabel:
        lbl = QLabel(text)
        lbl.setFixedSize(76, 30)
        lbl.setAlignment(Qt.AlignCenter)
        if is_done:
            lbl.setStyleSheet("background:#16a34a; color:#ffffff; font-weight:800; border-radius:8px; font-size:12.5px;")
        elif is_active:
            lbl.setStyleSheet("background:#2563eb; color:#ffffff; font-weight:800; border-radius:8px; font-size:12.5px;")
        else:
            lbl.setStyleSheet("background:#e2e8f0; color:#475569; font-weight:700; border-radius:8px; font-size:12.5px;")
        return lbl

    def _open_today_word_trainer(self, mission: Dict) -> None:
        dlg = WordTrainerDialog(self.engine, mission["words"], mission["sentence"], self)
        dlg.exec_()
        self.refresh_all_views()

    def _open_today_template_guide(self, tpl: Dict) -> None:
        dlg = TemplateGuideDialog(self.engine, tpl, self)
        dlg.exec_()
        self.refresh_all_views()

    # =========================================================================
    # PAGE 1: 💻 做题沙箱 (Focused Mode by Default + Collapsible 179 Library)
    # =========================================================================
    def _create_sandbox_page(self) -> QWidget:
        page = QWidget()
        vbox = QVBoxLayout(page)
        vbox.setContentsMargins(16, 14, 16, 14)
        vbox.setSpacing(10)

        # Clean Single-Row Top Header
        top_bar = QFrame()
        top_bar.setProperty("class", "Card")
        tb = QHBoxLayout(top_bar)
        tb.setContentsMargins(14, 10, 14, 10)
        tb.setSpacing(10)

        back_btn = QPushButton("← 返回今日 3 步清单")
        back_btn.setCursor(Qt.PointingHandCursor)
        back_btn.clicked.connect(lambda: self.switch_page(0))
        tb.addWidget(back_btn)

        self.toggle_lib_btn = QPushButton("📚 展开全部179题库")
        self.toggle_lib_btn.setCursor(Qt.PointingHandCursor)
        self.toggle_lib_btn.clicked.connect(self._toggle_library_drawer)
        tb.addWidget(self.toggle_lib_btn)

        self.prob_title_lbl = QLabel("1001. A+B Format")
        self.prob_title_lbl.setStyleSheet("font-size:16px; font-weight:800; margin-left:6px;")
        tb.addWidget(self.prob_title_lbl)

        self.prob_meta_lbl = QLabel("")
        tb.addWidget(self.prob_meta_lbl)
        tb.addStretch(1)

        tb.addWidget(QLabel("本题状态:"))
        self.prob_status_cb = QComboBox()
        self.prob_status_cb.addItem("未开始", "todo")
        self.prob_status_cb.addItem("正在做", "learning")
        self.prob_status_cb.addItem("✅ 已通过 (AC)", "ac_python")
        self.prob_status_cb.addItem("⚠️ 待复盘", "review_tle")
        self.prob_status_cb.currentIndexChanged.connect(self._on_prob_status_changed)
        tb.addWidget(self.prob_status_cb)
        vbox.addWidget(top_bar)

        # Main Splitter: [Optional Collapsible 179-Problem Drawer] | [Problem Reading] | [Python 3 Editor]
        main_split = QSplitter(Qt.Horizontal)

        # Left Collapsible 179-Problem Drawer (Hidden in Focused Mode by default!)
        self.library_panel = QFrame()
        self.library_panel.setProperty("class", "Card")
        lp = QVBoxLayout(self.library_panel)
        lp.setContentsMargins(10, 10, 10, 10)
        lp.setSpacing(6)

        self.f_query = QLineEdit()
        self.f_query.setPlaceholderText("搜题号(1001-1179)或关键词...")
        self.f_query.textChanged.connect(self._populate_problem_list)
        lp.addWidget(self.f_query)

        self.f_cat = QComboBox()
        self.f_cat.addItem("全部 12 大考点 (179题)", "all")
        for c in self.engine.algo_analysis["categories"]:
            self.f_cat.addItem(f"{c['category']} ({c['primaryCount']})", c["category"])
        self.f_cat.currentIndexChanged.connect(self._populate_problem_list)
        lp.addWidget(self.f_cat)

        self.prob_count_lbl = QLabel("共 179 题")
        self.prob_count_lbl.setStyleSheet("font-size:12px; color:#64748b;")
        lp.addWidget(self.prob_count_lbl)

        self.prob_list = QListWidget()
        self.prob_list.setStyleSheet("QListWidget { border:none; } QListWidget::item { padding:7px 6px; border-bottom:1px solid #f1f5f9; }")
        self.prob_list.currentItemChanged.connect(self._on_problem_item_selected)
        lp.addWidget(self.prob_list, 1)
        self.library_panel.setVisible(False)
        main_split.addWidget(self.library_panel)

        # Center Reading Card (3 Clean Step Tabs)
        read_card = QFrame()
        read_card.setProperty("class", "Card")
        rl = QVBoxLayout(read_card)
        rl.setContentsMargins(12, 12, 12, 12)

        self.doc_tabs = QTabWidget()
        self.zh_browser = QTextBrowser()
        self.zh_browser.setOpenExternalLinks(True)
        self.en_browser = QTextBrowser()
        self.en_browser.setOpenExternalLinks(True)

        sol_tab = QWidget()
        sv = QVBoxLayout(sol_tab)
        sv.setContentsMargins(8, 8, 8, 8)
        sol_top = QHBoxLayout()
        self.load_tpl_btn = QPushButton("📋 把对应模板载入右侧代码框")
        self.load_tpl_btn.clicked.connect(self._load_tpl_to_editor)
        self.load_pysol_btn = QPushButton("🐍 把 Python3 参考答案载入右侧")
        self.load_pysol_btn.clicked.connect(self._load_pysol_to_editor)
        sol_top.addWidget(self.load_tpl_btn)
        sol_top.addWidget(self.load_pysol_btn)
        sol_top.addStretch(1)
        sv.addLayout(sol_top)
        self.sol_browser = QTextBrowser()
        sv.addWidget(self.sol_browser, 1)

        self.doc_tabs.addTab(self.zh_browser, "📖 1. 中文题意与样例")
        self.doc_tabs.addTab(self.en_browser, "🔤 2. 英文原题对照")
        self.doc_tabs.addTab(sol_tab, "💡 3. 卡壳看模板与答案")
        rl.addWidget(self.doc_tabs, 1)
        main_split.addWidget(read_card)

        # Right Python 3 Code Sandbox Card
        ide_card = QFrame()
        ide_card.setProperty("class", "Card")
        il = QVBoxLayout(ide_card)
        il.setContentsMargins(12, 12, 12, 12)
        il.setSpacing(8)

        ide_bar = QHBoxLayout()
        ide_bar.setSpacing(6)
        ide_bar.addWidget(QLabel("<b>Python 3 代码区</b>"))
        ide_bar.addStretch(1)
        rst_btn = QPushButton("重置模板")
        rst_btn.clicked.connect(lambda: self.code_editor.setPlainText(STARTER_PY_CODE))
        save_btn = QPushButton("保存草稿")
        save_btn.clicked.connect(self._save_current_draft)
        self.run_btn = QPushButton("▶ 运行测试 (Ctrl+Enter)")
        self.run_btn.setObjectName("PrimaryBtn")
        self.run_btn.setCursor(Qt.PointingHandCursor)
        self.run_btn.clicked.connect(lambda: self._execute_judge(False))
        ide_bar.addWidget(rst_btn)
        ide_bar.addWidget(save_btn)
        ide_bar.addWidget(self.run_btn)
        il.addLayout(ide_bar)

        self.code_editor = PythonCodeEditor()
        self.code_editor.runRequested.connect(lambda: self._execute_judge(False))
        il.addWidget(self.code_editor, 3)

        # Success Next-Step Banner (Appears automatically when samples pass!)
        self.ac_banner = QFrame()
        self.ac_banner.setStyleSheet("background:#dcfce7; border:1px solid #86efac; border-radius:8px;")
        acb = QHBoxLayout(self.ac_banner)
        acb.setContentsMargins(12, 8, 12, 8)
        self.ac_banner_lbl = QLabel("🎉 全部官方样例测试通过！")
        self.ac_banner_lbl.setStyleSheet("color:#15803d; font-weight:700; background:transparent; border:none;")
        self.ac_next_btn = QPushButton("✅ 记为已通过并做下一题 →")
        self.ac_next_btn.setObjectName("SuccessBtn")
        self.ac_next_btn.setCursor(Qt.PointingHandCursor)
        self.ac_next_btn.clicked.connect(self._mark_ac_and_go_next)
        acb.addWidget(self.ac_banner_lbl, 1)
        acb.addWidget(self.ac_next_btn)
        self.ac_banner.setVisible(False)
        il.addWidget(self.ac_banner)

        self.judge_output = QTextBrowser()
        self.judge_output.setMaximumHeight(175)
        self.judge_output.setHtml(
            "<div style='color:#64748b;padding:6px;'>写完代码后点右上角 <b>「▶ 运行测试」</b>（或按快捷键 Ctrl+Enter），自动用官方样例检验输出。</div>"
        )
        il.addWidget(self.judge_output, 1)

        # Collapsible Advanced Drawer (Custom Input & Note — hidden by default for calm UI)
        adv_toggle = QPushButton("▸ 高级选项：自定义测试输入 / 错题笔记")
        adv_toggle.setStyleSheet("text-align:left; color:#64748b; background:transparent; border:none; padding:2px;")
        self.adv_box = QWidget()
        adv_lay = QHBoxLayout(self.adv_box)
        adv_lay.setContentsMargins(0, 0, 0, 0)
        self.note_input = QLineEdit()
        self.note_input.setPlaceholderText("记一句本题易错点...")
        self.custom_stdin = QLineEdit()
        self.custom_stdin.setPlaceholderText("输入自定义测试数据...")
        run_c_btn = QPushButton("跑自定义")
        run_c_btn.clicked.connect(lambda: self._execute_judge(True))
        adv_lay.addWidget(self.note_input, 1)
        adv_lay.addWidget(self.custom_stdin, 1)
        adv_lay.addWidget(run_c_btn)
        self.adv_box.setVisible(False)
        adv_toggle.clicked.connect(
            lambda: (
                self.adv_box.setVisible(not self.adv_box.isVisible()),
                adv_toggle.setText(
                    ("▾ " if self.adv_box.isVisible() else "▸ ") + "高级选项：自定义测试输入 / 错题笔记"
                ),
            )
        )
        il.addWidget(adv_toggle)
        il.addWidget(self.adv_box)

        main_split.addWidget(ide_card)
        main_split.setSizes([250, 530, 560])
        vbox.addWidget(main_split, 1)
        return page

    def _toggle_library_drawer(self) -> None:
        self.library_drawer_open = not self.library_drawer_open
        self.library_panel.setVisible(self.library_drawer_open)
        self.toggle_lib_btn.setText("✕ 收起179题库" if self.library_drawer_open else "📚 展开全部179题库")

    def _populate_problem_list(self) -> None:
        kw = self.f_query.text().strip().lower()
        cat = self.f_cat.currentData()
        recs = self.engine.user_state.get("problemRecords", {})

        self.prob_list.blockSignals(True)
        self.prob_list.clear()
        matched = 0
        sel_row = 0
        for p in self.engine.problems:
            if cat != "all" and p["primaryCategory"] != cat:
                continue
            if kw and kw not in f"{p['id']} {p['title']} {p['summaryZh']} {p['primaryCategory']}".lower():
                continue
            st = recs.get(p["id"], {}).get("status", "todo")
            mark = "✅ " if st == "ac_python" else ""
            item = QListWidgetItem(f"{mark}{p['id']} · {p['title']} ({p['score']}分)")
            item.setData(Qt.UserRole, p["id"])
            if st == "ac_python":
                item.setForeground(QColor("#15803d"))
            self.prob_list.addItem(item)
            if p["id"] == self.selected_pid:
                sel_row = matched
            matched += 1

        self.prob_count_lbl.setText(f"筛选结果：{matched} / 179 题")
        if matched > 0:
            self.prob_list.setCurrentRow(sel_row)
        self.prob_list.blockSignals(False)

    def _on_problem_item_selected(self, cur: Optional[QListWidgetItem], _prev=None) -> None:
        if cur:
            self._load_problem_into_workspace(cur.data(Qt.UserRole))

    def _load_problem_into_workspace(self, pid: str) -> None:
        if pid not in self.engine.problem_map:
            return
        self.selected_pid = pid
        p = self.engine.problem_map[pid]
        rec = self.engine.user_state.get("problemRecords", {}).get(pid, {})
        self.ac_banner.setVisible(False)

        self.prob_title_lbl.setText(f"{p['id']}. {p['title']}")
        strat = p["pythonStrategy"]
        badge = (
            "<span style='background:#dcfce7;color:#15803d;padding:3px 8px;border-radius:6px;font-weight:700;font-size:12px;'>🐍 Python优势题</span>"
            if strat == "advantage"
            else (
                "<span style='background:#fef3c7;color:#b45309;padding:3px 8px;border-radius:6px;font-weight:700;font-size:12px;'>⚠️ 注意快读防超时</span>"
                if strat == "tight_limit"
                else "<span style='background:#dbeafe;color:#1d4ed8;padding:3px 8px;border-radius:6px;font-weight:700;font-size:12px;'>⚡ 快读稳过</span>"
            )
        )
        self.prob_meta_lbl.setText(f"<b>{p['score']}分</b> · {p['timeLimitMs']}ms &nbsp;{badge}")

        self.prob_status_cb.blockSignals(True)
        st = rec.get("status", "todo")
        idx = self.prob_status_cb.findData(st)
        self.prob_status_cb.setCurrentIndex(max(0, idx))
        self.prob_status_cb.blockSignals(False)

        samples_html = "".join(
            f"<div style='margin-top:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px;'>"
            f"<b>{html.escape(sc['label'])}</b>"
            f"<div style='margin-top:6px;font-size:12px;color:#64748b;'>输入：</div>"
            f"<pre style='background:#0f172a;color:#e2e8f0;padding:8px;border-radius:6px;'>{html.escape(sc['input'].rstrip())}</pre>"
            f"<div style='font-size:12px;color:#64748b;'>期望输出：</div>"
            f"<pre style='background:#0f172a;color:#86efac;padding:8px;border-radius:6px;'>{html.escape(sc['output'])}</pre></div>"
            for sc in p.get("sampleCases", [])
        )
        self.zh_browser.setHtml(
            f"<div style='line-height:1.65;font-size:13.5px;'>"
            f"<div style='background:#eff6ff;border-left:4px solid #2563eb;padding:9px 12px;margin-bottom:12px;'>"
            f"<b>Python 3 做题提示：</b>{html.escape(p['pythonTip'])}</div>"
            f"<h3 style='margin:6px 0;'>题目要你做什么（中文提炼）</h3>"
            f"<p>{html.escape(p['summaryZh']).replace(chr(10), '<br/>')}</p>"
            f"<h3 style='margin:14px 0 6px;'>解题思路</h3>"
            f"<p>{html.escape(p.get('analysisZh') or '结合题目输入规模与模板直接建模求解。').replace(chr(10), '<br/>')}</p>"
            f"<h3 style='margin:14px 0 6px;'>官方测试样例</h3>{samples_html}</div>"
        )

        en_md = html.escape(p.get("contentEn", "")).replace("\n", "<br/>")
        self.en_browser.setHtml(
            f"<div style='line-height:1.65;font-size:13.5px;'>"
            f"<p style='color:#64748b;font-size:12.5px;'>💡 建议试着自己在 4 分钟内找出 Input / Output 里的边界词和破平局顺序 | "
            f"<a href='{html.escape(p['pintiaUrl'])}'>在 Pintia 官网查看原题 ↗</a></p><hr/>{en_md}</div>"
        )

        tpl = self.engine.template_map.get(p["pythonTemplateId"])
        sol = p.get("solutions", {})
        self.load_pysol_btn.setVisible(bool(sol.get("python3")))
        sol_parts = []
        if tpl:
            sol_parts.append(
                f"<h4>🧩 对应 Python 3 模板：{html.escape(tpl['title'])}</h4>"
                f"<pre style='background:#0f172a;color:#e2e8f0;padding:10px;border-radius:8px;'>{html.escape(tpl['code'])}</pre>"
            )
        if sol.get("python3"):
            sol_parts.append(
                f"<h4>🐍 Python 3 参考满分写法</h4>"
                f"<pre style='background:#0f172a;color:#86efac;padding:10px;border-radius:8px;'>{html.escape(sol['python3'])}</pre>"
            )
        if sol.get("cppPrimary"):
            sol_parts.append(
                f"<h4>📘 C++ AC 标准逻辑对照（可按此逻辑用上方 Python 模板改写）</h4>"
                f"<pre style='background:#0f172a;color:#cbd5e1;padding:10px;border-radius:8px;'>{html.escape(sol['cppPrimary'])}</pre>"
            )
        self.sol_browser.setHtml("".join(sol_parts))

        # IMPORTANT: Do NOT pre-fill spoiler solution! Pre-fill user's saved draft or clean fast-IO starter code.
        self.code_editor.setPlainText(rec.get("draftCode") or STARTER_PY_CODE)
        self.note_input.setText(rec.get("note", ""))

    def _load_tpl_to_editor(self) -> None:
        p = self.engine.problem_map[self.selected_pid]
        tpl = self.engine.template_map.get(p["pythonTemplateId"])
        if tpl:
            self.code_editor.setPlainText(tpl["code"])

    def _load_pysol_to_editor(self) -> None:
        sol = self.engine.problem_map[self.selected_pid].get("solutions", {}).get("python3")
        if sol:
            self.code_editor.setPlainText(sol)

    def _save_current_draft(self) -> None:
        self.engine.update_problem_record(
            self.selected_pid,
            status=self.prob_status_cb.currentData(),
            draft_code=self.code_editor.toPlainText(),
            note=self.note_input.text(),
        )
        self.refresh_all_views()

    def _on_prob_status_changed(self) -> None:
        self.engine.update_problem_record(
            self.selected_pid,
            status=self.prob_status_cb.currentData(),
            draft_code=self.code_editor.toPlainText(),
            note=self.note_input.text(),
        )
        self.refresh_all_views()

    def _execute_judge(self, use_custom: bool) -> None:
        if self.judge_worker and self.judge_worker.isRunning():
            return
        self.run_btn.setEnabled(False)
        self.ac_banner.setVisible(False)
        self.judge_output.setHtml("<div style='padding:8px;color:#2563eb;font-weight:700;'>⏳ 正在运行 Python 3 测试样例...</div>")
        custom_in = self.custom_stdin.text() if use_custom else None
        self.judge_worker = _JudgeWorker(self.engine, self.selected_pid, self.code_editor.toPlainText(), custom_in)
        self.judge_worker.finishedJudge.connect(self._on_judge_finished)
        self.judge_worker.start()

    def _on_judge_finished(self, res: Dict) -> None:
        self.run_btn.setEnabled(True)
        parts = []
        if res.get("warnings"):
            items = "".join(f"<li>{html.escape(w)}</li>" for w in res["warnings"])
            parts.append(
                f"<div style='background:#fffbeb;border:1px solid #fde68a;padding:8px;border-radius:6px;color:#92400e;margin-bottom:8px;'>"
                f"<b>⚠️ Python 3 考场隐患提醒：</b><ul style='margin:4px 0;'>{items}</ul></div>"
            )

        all_ac = res["mode"] == "samples" and all(r["verdict"] == "AC" for r in res["results"])
        if all_ac:
            mission = self.engine.get_today_mission()
            # Find if there is another unfinished problem in today's mission
            next_p = next(
                (x["id"] for x in mission["problems"] if not x["isDone"] and x["id"] != self.selected_pid),
                None,
            )
            if next_p:
                self.ac_next_btn.setText(f"✅ 记为已通过，继续做下一题 ({next_p}) →")
                self.ac_next_btn.setProperty("nextPid", next_p)
            else:
                self.ac_next_btn.setText("✅ 记为已通过，返回今日任务 →")
                self.ac_next_btn.setProperty("nextPid", "")
            self.ac_banner.setVisible(True)

        v_map = {
            "AC": ("✅ 测试通过 (AC)", "#15803d"),
            "PE": ("⚠️ 格式多/少了空格或换行 (PE)", "#b45309"),
            "WA": ("❌ 输出与答案不一致 (WA)", "#b91c1c"),
            "NZEC": ("💥 代码报错退出 (Runtime Error)", "#b91c1c"),
            "TLE": ("⏱️ 运行超时 (TLE)", "#b91c1c"),
            "DONE": ("▶ 自定义运行完毕", "#1d4ed8"),
        }
        for r in res["results"]:
            txt, col = v_map.get(r["verdict"], ("完成", "#1d4ed8"))
            parts.append(
                f"<div style='border:1px solid #e2e8f0;border-radius:6px;padding:8px;margin-bottom:6px;'>"
                f"<b>{html.escape(r['label'])}</b> · <span style='color:{col};font-weight:700;'>{txt}</span> "
                f"<span style='color:#64748b;font-size:12px;'>({r['elapsedMs']}ms)</span>"
                f"<pre style='background:#0f172a;color:#e2e8f0;padding:6px;border-radius:5px;margin:4px 0 0;'>"
                f"你的输出：{html.escape(r['actual'] or '(空)')}"
                + (f"\n期望输出：{html.escape(str(r['expected']))}" if r["verdict"] != "AC" and r.get("expected") else "")
                + "</pre>"
                + (
                    f"<pre style='background:#450a0a;color:#fca5a5;padding:6px;border-radius:5px;margin-top:4px;'>{html.escape(r['stderr'])}</pre>"
                    if r.get("stderr")
                    else ""
                )
                + "</div>"
            )
        self.judge_output.setHtml("".join(parts))

    def _mark_ac_and_go_next(self) -> None:
        next_pid = self.ac_next_btn.property("nextPid") or ""
        self.engine.update_problem_record(
            self.selected_pid,
            status="ac_python",
            draft_code=self.code_editor.toPlainText(),
            note=self.note_input.text(),
        )
        self.refresh_all_views()
        if next_pid:
            self.open_problem_focused(next_pid, collapse_library=True)
        else:
            self.switch_page(0)

    # =========================================================================
    # PAGE 2: 🔤 英语词卡 (Clean Flashcard Launcher + 8 Sentences + 59 Words)
    # =========================================================================
    def _create_english_page(self) -> QWidget:
        page = QWidget()
        vbox = QVBoxLayout(page)
        vbox.setContentsMargins(24, 20, 24, 20)
        vbox.setSpacing(14)

        hero = QFrame()
        hero.setProperty("class", "Card")
        hl = QHBoxLayout(hero)
        hl.setContentsMargins(20, 16, 20, 16)
        self.en_hero_lbl = QLabel("")
        self.en_hero_lbl.setWordWrap(True)
        hl.addWidget(self.en_hero_lbl, 1)

        quiz_btn = QPushButton("▶ 抽 6 个未掌握词开始翻卡速记")
        quiz_btn.setObjectName("PrimaryBtn")
        quiz_btn.setCursor(Qt.PointingHandCursor)
        quiz_btn.clicked.connect(self._launch_random_word_batch)
        hl.addWidget(quiz_btn)
        vbox.addWidget(hero)

        tabs = QTabWidget()

        # Sub-tab 1: 59 Core Words
        w_tab = QWidget()
        wl = QVBoxLayout(w_tab)
        wl.setContentsMargins(14, 14, 14, 14)
        fbar = QHBoxLayout()
        self.w_search = QLineEdit()
        self.w_search.setPlaceholderText("搜索英文单词或中文含义...")
        self.w_search.textChanged.connect(self._render_word_cards)
        self.w_status = QComboBox()
        self.w_status.addItem("全部单词", "all")
        self.w_status.addItem("只看还没背熟的", "unmastered")
        self.w_status.addItem("已掌握", "mastered")
        self.w_status.currentIndexChanged.connect(self._render_word_cards)
        fbar.addWidget(self.w_search, 2)
        fbar.addWidget(self.w_status, 1)
        wl.addLayout(fbar)

        w_scroll = QScrollArea()
        w_scroll.setWidgetResizable(True)
        w_scroll.setFrameShape(QFrame.NoFrame)
        w_body = QWidget()
        self.word_grid = QGridLayout(w_body)
        self.word_grid.setSpacing(10)
        w_scroll.setWidget(w_body)
        wl.addWidget(w_scroll, 1)
        tabs.addTab(w_tab, "📖 全部 PAT 高频核心词 (59词)")

        # Sub-tab 2: 8 Fatal Sentence Patterns
        s_tab = QWidget()
        sl = QVBoxLayout(s_tab)
        sl.setContentsMargins(14, 14, 14, 14)
        self.sent_table = QTableWidget(0, 3)
        self.sent_table.setHorizontalHeaderLabels(["考场高频英文原句 & 中文意思", "对应 Python 代码写法", "点击练真题"])
        self.sent_table.horizontalHeader().setSectionResizeMode(0, QHeaderView.Stretch)
        self.sent_table.horizontalHeader().setSectionResizeMode(1, QHeaderView.Stretch)
        self.sent_table.horizontalHeader().setSectionResizeMode(2, QHeaderView.ResizeToContents)
        self.sent_table.verticalHeader().setVisible(False)
        sl.addWidget(self.sent_table, 1)
        tabs.addTab(s_tab, "🚨 考场必背 8 大防丢分句式")

        vbox.addWidget(tabs, 1)
        return page

    def _launch_random_word_batch(self) -> None:
        mastered = set(self.engine.user_state.get("masteredWords", []))
        unm = [dict(w, isMastered=False) for w in self.engine.all_words if w["word"] not in mastered][:6]
        if not unm:
            unm = [dict(w, isMastered=True) for w in self.engine.all_words[:6]]
        dlg = WordTrainerDialog(self.engine, unm, None, self)
        dlg.exec_()
        self.refresh_all_views()

    def _render_english_page(self) -> None:
        p = self.plan
        self.en_hero_lbl.setText(
            f"<b style='font-size:16px;'>PAT 英语不用背四六级词典！全库每题平均仅 204 个词。</b><br/>"
            f"<span style='color:#475569;'>当前已掌握 <b>{p['masteredWordsCount']} / {p['totalCoreWords']}</b> 个高频核心词 "
            f"（审题准确度预估：<b>{p['englishEffectiveScore']} / 100</b>）</span>"
        )
        sents = self.engine.english_analysis["sentencePatterns"]
        self.sent_table.setRowCount(len(sents))
        for r, s in enumerate(sents):
            self.sent_table.setItem(r, 0, QTableWidgetItem(f"{s['pattern']}\n→ {s['translation']}"))
            self.sent_table.setItem(r, 1, QTableWidgetItem(s["codingMapping"]))
            ex_id = s["exampleId"].split("/")[0].strip()
            btn = QPushButton(f"练 {ex_id}")
            btn.clicked.connect(lambda _, x=ex_id: self.open_problem_focused(x))
            self.sent_table.setCellWidget(r, 2, btn)
        self.sent_table.resizeRowsToContents()
        self._render_word_cards()

    def _render_word_cards(self) -> None:
        while self.word_grid.count():
            it = self.word_grid.takeAt(0)
            if it.widget():
                it.widget().deleteLater()

        kw = self.w_search.text().strip().lower()
        st = self.w_status.currentData()
        mastered = set(self.engine.user_state.get("masteredWords", []))

        items = []
        for w in self.engine.all_words:
            is_m = w["word"] in mastered
            if st == "unmastered" and is_m:
                continue
            if st == "mastered" and not is_m:
                continue
            if kw and kw not in f"{w['word']} {w['meaningZh']} {w['examTip']}".lower():
                continue
            items.append((w, is_m))

        for idx, (w, is_m) in enumerate(items):
            card = QFrame()
            card.setStyleSheet(
                "background:#f0fdf4; border:1px solid #86efac; border-radius:10px;"
                if is_m
                else "background:#ffffff; border:1px solid #e2e8f0; border-radius:10px;"
            )
            cl = QVBoxLayout(card)
            cl.setContentsMargins(12, 10, 12, 10)
            top = QHBoxLayout()
            w_lbl = QLabel(f"<b style='color:#1d4ed8;font-size:14.5px;'>{html.escape(w['word'])}</b>")
            w_lbl.setStyleSheet("border:none;background:transparent;")
            t_btn = QPushButton("✓ 已掌握" if is_m else "标记掌握")
            t_btn.clicked.connect(lambda _, wk=w["word"]: self._toggle_word(wk))
            top.addWidget(w_lbl)
            top.addStretch(1)
            top.addWidget(t_btn)
            cl.addLayout(top)

            m_lbl = QLabel(f"<b>{html.escape(w['meaningZh'])}</b>")
            m_lbl.setWordWrap(True)
            m_lbl.setStyleSheet("border:none;background:transparent;")
            cl.addWidget(m_lbl)

            tip = QLabel(f"💡 {html.escape(w['examTip'])}")
            tip.setWordWrap(True)
            tip.setStyleSheet("color:#475569; font-size:12px; border:none; background:transparent;")
            cl.addWidget(tip)
            self.word_grid.addWidget(card, idx // 3, idx % 3)

    def _toggle_word(self, word: str) -> None:
        self.engine.toggle_word_mastered(word)
        self.refresh_all_views()

    # =========================================================================
    # PAGE 3: 🗺️ 全程路线与设置 (17-Day Overview / 12 Templates / Quiz / Settings)
    # =========================================================================
    def _create_roadmap_page(self) -> QWidget:
        page = QWidget()
        vbox = QVBoxLayout(page)
        vbox.setContentsMargins(24, 20, 24, 20)

        tabs = QTabWidget()

        # Sub-tab 1: 17-Day Full Schedule Table
        sched_tab = QWidget()
        sl = QVBoxLayout(sched_tab)
        sl.setContentsMargins(14, 14, 14, 14)
        self.diag_summary_lbl = QLabel("")
        self.diag_summary_lbl.setWordWrap(True)
        self.diag_summary_lbl.setStyleSheet(
            "background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:12px; margin-bottom:6px;"
        )
        sl.addWidget(self.diag_summary_lbl)

        self.sched_table = QTableWidget(0, 4)
        self.sched_table.setHorizontalHeaderLabels(["天数 / 日期", "阶段", "重点突破模块", "当日安排真题（点击可跳转）"])
        self.sched_table.horizontalHeader().setSectionResizeMode(0, QHeaderView.ResizeToContents)
        self.sched_table.horizontalHeader().setSectionResizeMode(1, QHeaderView.ResizeToContents)
        self.sched_table.horizontalHeader().setSectionResizeMode(2, QHeaderView.Stretch)
        self.sched_table.horizontalHeader().setSectionResizeMode(3, QHeaderView.Stretch)
        self.sched_table.verticalHeader().setVisible(False)
        sl.addWidget(self.sched_table, 1)
        tabs.addTab(sched_tab, "📅 17 天完整冲刺总表")

        # Sub-tab 2: 12 Python Templates
        tpl_scroll = QScrollArea()
        tpl_scroll.setWidgetResizable(True)
        tpl_scroll.setFrameShape(QFrame.NoFrame)
        tpl_container = QWidget()
        self.tpl_vbox = QVBoxLayout(tpl_container)
        self.tpl_vbox.setContentsMargins(14, 14, 14, 14)
        self.tpl_vbox.setSpacing(12)
        for t in self.engine.algo_analysis["pythonTemplates"]:
            tc = QFrame()
            tc.setProperty("class", "Card")
            tl = QVBoxLayout(tc)
            tl.setContentsMargins(16, 12, 16, 12)
            th = QHBoxLayout()
            th.addWidget(QLabel(f"<b>{html.escape(t['title'])}</b>"))
            th.addStretch(1)
            cp = QPushButton("📋 复制代码")
            cp.clicked.connect(lambda _, code=t["code"]: QApplication.clipboard().setText(code))
            th.addWidget(cp)
            tl.addLayout(th)
            tl.addWidget(QLabel(f"<span style='color:#475569;'>适用：{html.escape(t['whenToUse'])}</span>"))
            cb = QTextBrowser()
            cb.setMaximumHeight(180)
            cb.setHtml(f"<pre style='background:#0f172a;color:#e2e8f0;padding:10px;border-radius:8px;margin:0;'>{html.escape(t['code'])}</pre>")
            tl.addWidget(cb)
            self.tpl_vbox.addWidget(tc)
        tpl_scroll.setWidget(tpl_container)
        tabs.addTab(tpl_scroll, "🧩 12 套 Python 考场模板大全")

        # Sub-tab 3: Settings
        cfg_tab = QWidget()
        cfgl = QVBoxLayout(cfg_tab)
        cfgl.setContentsMargins(24, 24, 24, 24)
        cfg_card = QFrame()
        cfg_card.setProperty("class", "Card")
        cfg_card.setMaximumWidth(560)
        form = QFormLayout(cfg_card)
        form.setContentsMargins(24, 22, 24, 22)
        form.setSpacing(14)

        self.cfg_date = QDateEdit()
        self.cfg_date.setCalendarPopup(True)
        self.cfg_date.setDisplayFormat("yyyy-MM-dd")

        self.cfg_hours = QDoubleSpinBox()
        self.cfg_hours.setRange(1.0, 14.0)
        self.cfg_hours.setSingleStep(0.5)
        self.cfg_hours.setSuffix(" 小时 / 天")

        self.cfg_target = QComboBox()
        self.cfg_target.addItem("85 分（华为 / 阿里优录线）", 85)
        self.cfg_target.addItem("92+ 分（微软 / 浙大 Top 30 黄金线）", 92)
        self.cfg_target.addItem("100 满分（腾讯 / Google 直通线）", 100)

        self.cfg_blocker = QComboBox()
        self.cfg_blocker.addItem("优先突破：英语快速读题 (20→85+)", "english_slow")
        self.cfg_blocker.addItem("优先突破：静态链表与 Python 防超时", "python_tle")
        self.cfg_blocker.addItem("优先突破：二叉树 / BST / AVL 建树", "tree_recursion")
        self.cfg_blocker.addItem("优先突破：图论最短路与连通判定", "graph_dijkstra")
        self.cfg_blocker.addItem("全模块按默认高性价比顺序推进", "none")

        save_btn = QPushButton("保存设置并更新今日任务")
        save_btn.setObjectName("PrimaryBtn")
        save_btn.clicked.connect(self._save_plan_settings)

        form.addRow("目标考试日期：", self.cfg_date)
        form.addRow("每天投入时间：", self.cfg_hours)
        form.addRow("目标冲刺分数：", self.cfg_target)
        form.addRow("优先补齐短板：", self.cfg_blocker)
        form.addRow("", save_btn)
        cfgl.addWidget(cfg_card)
        cfgl.addStretch(1)
        tabs.addTab(cfg_tab, "⚙️ 计划参数设置")

        # Sub-tab 4: Re-take Diagnostic Quiz
        diag_scroll = QScrollArea()
        diag_scroll.setWidgetResizable(True)
        diag_scroll.setFrameShape(QFrame.NoFrame)
        diag_container = QWidget()
        self.diag_vbox = QVBoxLayout(diag_container)
        self.diag_vbox.setContentsMargins(14, 14, 14, 14)
        self.diag_vbox.setSpacing(12)
        self.quiz_groups: Dict[str, QButtonGroup] = {}
        diag_scroll.setWidget(diag_container)
        tabs.addTab(diag_scroll, "🩺 重新做摸底测试 (10题)")

        vbox.addWidget(tabs, 1)
        return page

    def _render_roadmap_page(self) -> None:
        us = self.engine.user_state
        p = self.plan
        di = p.get("diagnosticInsights", {})
        if di.get("hasDiagnostic"):
            self.diag_summary_lbl.setText(
                f"<b>🩺 你的摸底档案（PAT 英语 {di['englishScore']}/100 · 算法与 Python3 {di['algoScore']}/100）</b><br/>"
                f"• <b>需优先补齐的 2 块算法拼图：</b><span style='color:#b45309;font-weight:700;'>{'、'.join(di['algoGaps']) or '无'}</span><br/>"
                f"• <b>最高提分点（英语审题词与句式）：</b><span style='color:#1d4ed8;font-weight:700;'>{'、'.join(di['englishGaps']) or '已达标'}</span>"
            )

        sched = p["schedule"]
        ac_set = {pid for pid, r in us.get("problemRecords", {}).items() if r.get("status") == "ac_python"}
        self.sched_table.setRowCount(len(sched))
        for r, day in enumerate(sched):
            self.sched_table.setItem(r, 0, QTableWidgetItem(f"Day {day['dayIndex']:02d} ({day['date'][5:]})"))
            self.sched_table.setItem(r, 1, QTableWidgetItem(day["phase"]))
            self.sched_table.setItem(r, 2, QTableWidgetItem(day["algoFocus"]))
            cell = QWidget()
            cl = QHBoxLayout(cell)
            cl.setContentsMargins(4, 2, 4, 2)
            cl.setSpacing(4)
            for pid in day["problemIds"]:
                done = pid in ac_set
                pb = QPushButton(f"{'✓ ' if done else ''}{pid}")
                pb.setStyleSheet(
                    "padding:3px 8px; font-size:12px;"
                    + ("background:#dcfce7;color:#15803d;border-color:#86efac;" if done else "")
                )
                pb.clicked.connect(lambda _, x=pid: self.open_problem_focused(x))
                cl.addWidget(pb)
            cl.addStretch(1)
            self.sched_table.setCellWidget(r, 3, cell)
        self.sched_table.resizeRowsToContents()

        # Sync settings widgets
        qd = QDate.fromString(p["examDate"], "yyyy-MM-dd")
        if qd.isValid():
            self.cfg_date.setDate(qd)
        self.cfg_hours.setValue(float(p["dailyHours"]))
        t_idx = self.cfg_target.findData(int(us.get("targetScore", 92)))
        if t_idx >= 0:
            self.cfg_target.setCurrentIndex(t_idx)
        b_idx = self.cfg_blocker.findData(us.get("activeBlocker", "english_slow"))
        if b_idx >= 0:
            self.cfg_blocker.setCurrentIndex(b_idx)

        self._render_diag_questions()

    def _save_plan_settings(self) -> None:
        self.engine.update_plan_settings(
            exam_date=self.cfg_date.date().toString("yyyy-MM-dd"),
            daily_hours=self.cfg_hours.value(),
            target_score=int(self.cfg_target.currentData()),
            active_blocker=str(self.cfg_blocker.currentData()),
        )
        self.refresh_all_views()
        self.switch_page(0)

    def _render_diag_questions(self) -> None:
        while self.diag_vbox.count():
            it = self.diag_vbox.takeAt(0)
            if it.widget():
                it.widget().deleteLater()
        self.quiz_groups.clear()

        res = self.engine.user_state.get("diagnosticResult") or {}
        saved_ans = res.get("answers", {})

        for idx, q in enumerate(self.engine.diagnostic["questions"]):
            qc = QFrame()
            qc.setProperty("class", "Card")
            ql = QVBoxLayout(qc)
            ql.setContentsMargins(16, 12, 16, 12)
            ql.addWidget(QLabel(f"<b>第 {idx + 1}/10 题 · {html.escape(q['subSkill'])}</b>"))
            pr = QLabel(q["prompt"])
            pr.setWordWrap(True)
            ql.addWidget(pr)
            grp = QButtonGroup(qc)
            self.quiz_groups[q["id"]] = grp
            picked = saved_ans.get(q["id"])
            for oi, opt in enumerate(q["options"]):
                rb = QRadioButton(opt)
                if picked is not None and int(picked) == oi:
                    rb.setChecked(True)
                grp.addButton(rb, oi)
                ql.addWidget(rb)
            self.diag_vbox.addWidget(qc)

        sub_btn = QPushButton("重新提交摸底并更新计划")
        sub_btn.setObjectName("PrimaryBtn")
        sub_btn.clicked.connect(self._submit_diagnostic_quiz)
        self.diag_vbox.addWidget(sub_btn)

    def _submit_diagnostic_quiz(self) -> None:
        answers: Dict[str, int] = {}
        for qid, grp in self.quiz_groups.items():
            cid = grp.checkedId()
            if cid < 0:
                QMessageBox.warning(self, "还有未选题目", "请先选完 10 道摸底题再提交！")
                return
            answers[qid] = cid
        self.engine.submit_diagnostic(answers)
        self.refresh_all_views()
        self.switch_page(0)

    # =========================================================================
    # Companion Floating HUD, Check-in & System Tray
    # =========================================================================
    def open_checkin_dialog(self) -> None:
        dlg = CheckinDialog(self.engine, self)
        if dlg.exec_() == QDialog.Accepted:
            self.refresh_all_views()
            self.switch_page(0)

    def toggle_floating_hud(self) -> None:
        if self.hud is None:
            self.hud = FloatingStudyHud(self.engine)
            self.hud.wordToggled.connect(self.refresh_all_views)
        if self.hud.isVisible():
            self.hud.hide()
        else:
            screen = QApplication.primaryScreen().availableGeometry()
            self.hud.move(screen.right() - self.hud.width() - 28, screen.top() + 60)
            self.hud.show()
            self.hud.raise_()

    def _setup_tray(self) -> None:
        if not QSystemTrayIcon.isSystemTrayAvailable():
            return
        ico_path = ROOT_DIR / "assets" / "app.ico"
        icon = QIcon(str(ico_path)) if ico_path.exists() else self.style().standardIcon(self.style().SP_ComputerIcon)
        self.tray = QSystemTrayIcon(icon, self)
        self.tray.setToolTip("PAT 甲级冲刺教练")
        menu = QMenu()
        act_open = QAction("打开今日 3 步任务", self)
        act_open.triggered.connect(lambda: (self.showNormal(), self.raise_(), self.activateWindow(), self.switch_page(0)))
        act_hud = QAction("开启/隐藏桌面计时浮窗", self)
        act_hud.triggered.connect(self.toggle_floating_hud)
        act_quit = QAction("退出程序", self)
        act_quit.triggered.connect(QApplication.instance().quit)
        menu.addAction(act_open)
        menu.addAction(act_hud)
        menu.addSeparator()
        menu.addAction(act_quit)
        self.tray.setContextMenu(menu)
        self.tray.activated.connect(
            lambda reason: (self.showNormal(), self.raise_(), self.activateWindow())
            if reason == QSystemTrayIcon.DoubleClick
            else None
        )
        self.tray.show()

    def closeEvent(self, event) -> None:  # noqa: N802
        if self.tray and self.tray.isVisible():
            self.hide()
            event.ignore()
        else:
            event.accept()
