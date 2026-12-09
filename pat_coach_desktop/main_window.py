from __future__ import annotations

import html
from pathlib import Path
from typing import Dict, List, Optional

from PyQt5.QtCore import Qt, QThread, pyqtSignal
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
from PyQt5.QtCore import QDate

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


class CheckinDialog(QDialog):
    """Daily study check-in modal that updates solved problems and dynamically rebuilds the schedule."""

    def __init__(self, engine: PatCoachEngine, parent=None) -> None:
        super().__init__(parent)
        self.engine = engine
        self.setWindowTitle("今日刷题打卡 · 实时重算剩余冲刺课表")
        self.setMinimumWidth(460)

        layout = QVBoxLayout(self)
        form = QFormLayout()
        form.setSpacing(10)

        self.hours_spin = QDoubleSpinBox()
        self.hours_spin.setRange(0.5, 16.0)
        self.hours_spin.setSingleStep(0.5)
        self.hours_spin.setValue(float(engine.user_state.get("dailyHours", 8.0)))
        self.hours_spin.setSuffix(" 小时")

        self.solved_edit = QLineEdit()
        self.solved_edit.setPlaceholderText("空格或逗号分隔题号，例如：1001 1032 1020")

        self.blocker_cb = QComboBox()
        self.blocker_items = [
            ("english_slow", "英语审题慢 / 易漏破平局条件（优先强化）"),
            ("python_tle", "静态链表废节点与 Python 卡常防超时"),
            ("tree_recursion", "二叉树 / BST / AVL 建树与递归遍历"),
            ("graph_dijkstra", "图论多标尺最短路与图性质判定"),
            ("none", "全模块均衡推进"),
        ]
        cur_b = engine.user_state.get("activeBlocker", "english_slow")
        for idx, (k, label) in enumerate(self.blocker_items):
            self.blocker_cb.addItem(label, k)
            if k == cur_b:
                self.blocker_cb.setCurrentIndex(idx)

        self.mock_spin = QSpinBox()
        self.mock_spin.setRange(-1, 100)
        self.mock_spin.setValue(-1)
        self.mock_spin.setSpecialValueText("今日未做套卷模考（不填）")

        self.note_edit = QLineEdit()
        self.note_edit.setPlaceholderText("记录今日突破或卡点（如：已盲敲静态链表模板）")

        form.addRow("今日实际投入时长：", self.hours_spin)
        form.addRow("今日新 AC 真题号：", self.solved_edit)
        form.addRow("明日优先攻坚短板：", self.blocker_cb)
        form.addRow("套卷模考分 (0-100)：", self.mock_spin)
        form.addRow("复盘备注：", self.note_edit)
        layout.addLayout(form)

        btns = QHBoxLayout()
        btns.addStretch(1)
        cancel_btn = QPushButton("取消")
        cancel_btn.clicked.connect(self.reject)
        ok_btn = QPushButton("保存打卡并重排课表")
        ok_btn.setObjectName("PrimaryBtn")
        ok_btn.clicked.connect(self.accept)
        btns.addWidget(cancel_btn)
        btns.addWidget(ok_btn)
        layout.addLayout(btns)

    def payload(self) -> Dict:
        raw_ids = self.solved_edit.text().replace("，", " ").replace(",", " ").split()
        ms = None if self.mock_spin.value() < 0 else self.mock_spin.value()
        return {
            "hours": self.hours_spin.value(),
            "solved_ids": [x.strip() for x in raw_ids if x.strip()],
            "blocker": self.blocker_cb.currentData(),
            "mock_score": ms,
            "note": self.note_edit.text(),
        }


class PatCoachMainWindow(QMainWindow):
    """Standalone PyQt5 Desktop Application for PAT Advanced Level (Python 3) Sprint."""

    def __init__(self, engine: PatCoachEngine) -> None:
        super().__init__()
        self.engine = engine
        self.selected_pid = "1001"
        self._worker: Optional[_JudgeWorker] = None

        icon_path = ROOT_DIR / "assets" / "app.ico"
        if icon_path.exists():
            self.setWindowIcon(QIcon(str(icon_path)))

        self.setWindowTitle("PAT 甲级 2026 冬考冲刺教练 · Python 3 独立桌面版 (1001–1179 全量题库)")
        self.resize(1420, 880)
        self.setMinimumSize(1120, 720)

        self.hud = FloatingStudyHud(self.engine, on_word_toggled=self._on_external_state_updated)

        self._apply_stylesheet()
        self._build_layout()
        self._setup_tray()
        self.refresh_all()

    def _apply_stylesheet(self) -> None:
        self.setStyleSheet(
            """
            QMainWindow, QWidget#MainBg {
                background-color: #f1f5f9;
                color: #0f172a;
                font-family: 'Microsoft YaHei UI', 'PingFang SC', sans-serif;
                font-size: 13px;
            }
            QFrame#Sidebar {
                background-color: #0f172a;
                color: #f8fafc;
                border-right: 1px solid #1e293b;
            }
            QLabel#BrandTitle {
                color: #f8fafc;
                font-size: 16px;
                font-weight: 800;
            }
            QLabel#BrandSub {
                color: #94a3b8;
                font-size: 12px;
            }
            QFrame#SideKpi {
                background-color: #1e293b;
                border: 1px solid #334155;
                border-radius: 9px;
            }
            QPushButton.NavBtn {
                text-align: left;
                padding: 10px 13px;
                border-radius: 8px;
                border: none;
                background-color: transparent;
                color: #cbd5e1;
                font-size: 13.5px;
                font-weight: 600;
            }
            QPushButton.NavBtn:hover {
                background-color: #1e293b;
                color: #ffffff;
            }
            QPushButton.NavBtn[active="true"] {
                background-color: #2563eb;
                color: #ffffff;
            }
            QFrame.Card {
                background-color: #ffffff;
                border: 1px solid #cbd5e1;
                border-radius: 10px;
            }
            QFrame.AccentCard {
                background-color: #eff6ff;
                border: 1px solid #93c5fd;
                border-radius: 10px;
            }
            QPushButton {
                background-color: #ffffff;
                color: #0f172a;
                border: 1px solid #cbd5e1;
                border-radius: 7px;
                padding: 6px 12px;
                font-weight: 600;
            }
            QPushButton:hover {
                background-color: #f8fafc;
                border-color: #94a3b8;
            }
            QPushButton#PrimaryBtn {
                background-color: #2563eb;
                color: #ffffff;
                border-color: #1d4ed8;
            }
            QPushButton#PrimaryBtn:hover {
                background-color: #1d4ed8;
            }
            QPushButton#SuccessBtn {
                background-color: #16a34a;
                color: #ffffff;
                border-color: #15803d;
            }
            QPushButton#HudBtn {
                background-color: #1e293b;
                color: #38bdf8;
                border: 1px solid #334155;
            }
            QPushButton#HudBtn:hover {
                background-color: #334155;
            }
            QLineEdit, QComboBox, QSpinBox, QDoubleSpinBox, QDateEdit {
                background-color: #ffffff;
                border: 1px solid #cbd5e1;
                border-radius: 7px;
                padding: 5px 9px;
                color: #0f172a;
            }
            QTableWidget {
                background-color: #ffffff;
                border: 1px solid #cbd5e1;
                border-radius: 8px;
                gridline-color: #e2e8f0;
                selection-background-color: #dbeafe;
                selection-color: #0f172a;
            }
            QHeaderView::section {
                background-color: #f8fafc;
                color: #334155;
                font-weight: 700;
                border: none;
                border-bottom: 1px solid #cbd5e1;
                padding: 7px 8px;
            }
            QListWidget {
                background-color: #ffffff;
                border: 1px solid #cbd5e1;
                border-radius: 8px;
            }
            QListWidget::item {
                padding: 8px 10px;
                border-bottom: 1px solid #f1f5f9;
            }
            QListWidget::item:selected {
                background-color: #dbeafe;
                color: #1e3a8a;
                font-weight: 700;
            }
            """
        )

    def _build_layout(self) -> None:
        central = QWidget()
        central.setObjectName("MainBg")
        self.setCentralWidget(central)

        hbox = QHBoxLayout(central)
        hbox.setContentsMargins(0, 0, 0, 0)
        hbox.setSpacing(0)

        # ---- Left Sidebar ----
        sidebar = QFrame()
        sidebar.setObjectName("Sidebar")
        sidebar.setFixedWidth(242)
        sb = QVBoxLayout(sidebar)
        sb.setContentsMargins(14, 18, 14, 16)
        sb.setSpacing(8)

        title = QLabel("PAT 甲级冲刺教练")
        title.setObjectName("BrandTitle")
        sub = QLabel("Python 3 独立桌面版 · 全 179 题")
        sub.setObjectName("BrandSub")
        sb.addWidget(title)
        sb.addWidget(sub)
        sb.addSpacing(6)

        kpi_box = QFrame()
        kpi_box.setObjectName("SideKpi")
        kl = QVBoxLayout(kpi_box)
        kl.setContentsMargins(11, 10, 11, 10)
        kl.setSpacing(4)
        self.sb_countdown = QLabel("")
        self.sb_countdown.setStyleSheet("color: #38bdf8; font-weight: 800; font-size: 14px;")
        self.sb_score = QLabel("")
        self.sb_score.setStyleSheet("color: #4ade80; font-weight: 700; font-size: 12.5px;")
        self.sb_progress = QLabel("")
        self.sb_progress.setStyleSheet("color: #cbd5e1; font-size: 12px;")
        kl.addWidget(self.sb_countdown)
        kl.addWidget(self.sb_score)
        kl.addWidget(self.sb_progress)
        sb.addWidget(kpi_box)
        sb.addSpacing(6)

        self.nav_btns: List[QPushButton] = []
        nav_defs = [
            "01 · 专属动态冲刺课表",
            "02 · 179 真题与 Py3 沙箱",
            "03 · PAT 英语急救舱",
            "04 · 12大算法与Py3模板",
            "05 · 双维度摸底测试",
        ]
        for idx, text in enumerate(nav_defs):
            btn = QPushButton(text)
            btn.setProperty("class", "NavBtn")
            btn.setCursor(Qt.PointingHandCursor)
            btn.clicked.connect(lambda _, i=idx: self.switch_page(i))
            sb.addWidget(btn)
            self.nav_btns.append(btn)

        sb.addStretch(1)

        hud_btn = QPushButton("📌 开启置顶伴学计时浮窗")
        hud_btn.setObjectName("HudBtn")
        hud_btn.setCursor(Qt.PointingHandCursor)
        hud_btn.clicked.connect(self.toggle_floating_hud)
        sb.addWidget(hud_btn)

        checkin_btn = QPushButton("+ 今日刷题打卡 / 调计划")
        checkin_btn.setObjectName("PrimaryBtn")
        checkin_btn.setCursor(Qt.PointingHandCursor)
        checkin_btn.clicked.connect(self.open_checkin_dialog)
        sb.addWidget(checkin_btn)

        hbox.addWidget(sidebar)

        # ---- Right Stacked Workspace ----
        self.stack = QStackedWidget()
        self.page_plan = self._create_plan_page()
        self.page_problems = self._create_problems_page()
        self.page_english = self._create_english_page()
        self.page_algo = self._create_algo_page()
        self.page_diag = self._create_diag_page()

        self.stack.addWidget(self.page_plan)
        self.stack.addWidget(self.page_problems)
        self.stack.addWidget(self.page_english)
        self.stack.addWidget(self.page_algo)
        self.stack.addWidget(self.page_diag)
        hbox.addWidget(self.stack, 1)

        self.switch_page(0)

    def _setup_tray(self) -> None:
        if not QSystemTrayIcon.isSystemTrayAvailable():
            self.tray = None
            return
        icon_path = ROOT_DIR / "assets" / "app.ico"
        self.tray = QSystemTrayIcon(QIcon(str(icon_path)), self)
        self.tray.setToolTip("PAT 甲级 2026 冬考冲刺教练 (Python 3)")
        menu = QMenu()
        act_open = QAction("打开主工作台", self)
        act_open.triggered.connect(self._restore_from_tray)
        act_hud = QAction("开启/关闭置顶伴学浮窗", self)
        act_hud.triggered.connect(self.toggle_floating_hud)
        act_ci = QAction("今日刷题打卡", self)
        act_ci.triggered.connect(self.open_checkin_dialog)
        act_quit = QAction("退出程序", self)
        act_quit.triggered.connect(QApplication.instance().quit)
        menu.addAction(act_open)
        menu.addAction(act_hud)
        menu.addAction(act_ci)
        menu.addSeparator()
        menu.addAction(act_quit)
        self.tray.setContextMenu(menu)
        self.tray.activated.connect(
            lambda reason: self._restore_from_tray() if reason == QSystemTrayIcon.Trigger else None
        )
        self.tray.show()

    def _restore_from_tray(self) -> None:
        self.showNormal()
        self.activateWindow()
        self.raise_()

    def switch_page(self, idx: int) -> None:
        self.stack.setCurrentIndex(idx)
        for i, b in enumerate(self.nav_btns):
            b.setProperty("active", "true" if i == idx else "false")
            b.style().unpolish(b)
            b.style().polish(b)

    def jump_to_problem(self, pid: str) -> None:
        if pid not in self.engine.problem_map:
            return
        self.selected_pid = pid
        self.switch_page(1)
        self._load_problem_into_workspace(pid)
        for i in range(self.prob_list.count()):
            it = self.prob_list.item(i)
            if it.data(Qt.UserRole) == pid:
                self.prob_list.setCurrentRow(i)
                break

    def toggle_floating_hud(self) -> None:
        if self.hud.isVisible():
            self.hud.hide()
        else:
            self.hud.refresh_card()
            screen = QApplication.primaryScreen().availableGeometry()
            self.hud.move(screen.right() - self.hud.width() - 28, screen.top() + 48)
            self.hud.show()
            self.hud.raise_()

    def open_checkin_dialog(self) -> None:
        dlg = CheckinDialog(self.engine, self)
        if dlg.exec_() == QDialog.Accepted:
            data = dlg.payload()
            self.engine.submit_checkin(**data)
            self.refresh_all()
            QMessageBox.information(
                self,
                "打卡已保存",
                "今日学习进度已写入本地磁盘！\n已自动从后续日程剔除已 AC 题目并实时更新考分预测。",
            )

    def _on_external_state_updated(self) -> None:
        self.refresh_all()

    # ================= Page 1: Dynamic Plan =================
    def _create_plan_page(self) -> QWidget:
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
        scroll.setFrameShape(QFrame.NoFrame)

        container = QWidget()
        self.plan_vbox = QVBoxLayout(container)
        self.plan_vbox.setContentsMargins(20, 18, 20, 24)
        self.plan_vbox.setSpacing(14)

        # KPI Row
        kpi_grid = QGridLayout()
        kpi_grid.setSpacing(12)
        self.kpi_labels: List[tuple] = []
        for col in range(4):
            card = QFrame()
            card.setProperty("class", "Card")
            cl = QVBoxLayout(card)
            cl.setContentsMargins(14, 12, 14, 12)
            lbl_top = QLabel("")
            lbl_top.setStyleSheet("color: #64748b; font-size: 12px; font-weight: 600;")
            lbl_val = QLabel("")
            lbl_val.setStyleSheet("color: #0f172a; font-size: 23px; font-weight: 800;")
            lbl_sub = QLabel("")
            lbl_sub.setWordWrap(True)
            lbl_sub.setStyleSheet("color: #475569; font-size: 11.5px;")
            cl.addWidget(lbl_top)
            cl.addWidget(lbl_val)
            cl.addWidget(lbl_sub)
            kpi_grid.addWidget(card, 0, col)
            self.kpi_labels.append((lbl_top, lbl_val, lbl_sub))
        self.plan_vbox.addLayout(kpi_grid)

        # Diagnostic summary banner
        self.diag_banner = QFrame()
        self.diag_banner.setProperty("class", "AccentCard")
        dbl = QVBoxLayout(self.diag_banner)
        dbl.setContentsMargins(14, 12, 14, 12)
        self.diag_banner_lbl = QLabel("")
        self.diag_banner_lbl.setWordWrap(True)
        dbl.addWidget(self.diag_banner_lbl)
        self.plan_vbox.addWidget(self.diag_banner)

        # Interactive plan tuner bar (compact, zero horizontal overflow)
        ctrl_card = QFrame()
        ctrl_card.setProperty("class", "Card")
        c_lay = QHBoxLayout(ctrl_card)
        c_lay.setContentsMargins(14, 10, 14, 10)
        c_lay.setSpacing(8)

        c_lay.addWidget(QLabel("考试日:"))
        self.cfg_date = QDateEdit()
        self.cfg_date.setCalendarPopup(True)
        self.cfg_date.setDisplayFormat("yyyy-MM-dd")
        self.cfg_date.setFixedWidth(116)
        c_lay.addWidget(self.cfg_date)

        c_lay.addWidget(QLabel("每日:"))
        self.cfg_hours = QDoubleSpinBox()
        self.cfg_hours.setRange(1.0, 14.0)
        self.cfg_hours.setSingleStep(0.5)
        self.cfg_hours.setDecimals(1)
        self.cfg_hours.setSuffix(" 小时")
        self.cfg_hours.setFixedWidth(100)
        c_lay.addWidget(self.cfg_hours)

        c_lay.addWidget(QLabel("目标:"))
        self.cfg_target = QComboBox()
        self.cfg_target.addItem("85分 (华为/阿里线)", 85)
        self.cfg_target.addItem("92+分 (微软/浙大线)", 92)
        self.cfg_target.addItem("100分 (腾讯/Google)", 100)
        self.cfg_target.setMaximumWidth(175)
        c_lay.addWidget(self.cfg_target)

        c_lay.addWidget(QLabel("优先短板:"))
        self.cfg_blocker = QComboBox()
        self.cfg_blocker.addItem("英语审题破冰 (20→85+)", "english_slow")
        self.cfg_blocker.addItem("静态链表与Python卡常", "python_tle")
        self.cfg_blocker.addItem("二叉树/BST/AVL建树", "tree_recursion")
        self.cfg_blocker.addItem("图论多标尺最短路", "graph_dijkstra")
        self.cfg_blocker.addItem("全模块均衡推进", "none")
        self.cfg_blocker.setMaximumWidth(205)
        c_lay.addWidget(self.cfg_blocker)
        c_lay.addStretch(1)

        save_cfg_btn = QPushButton("立即重算课表")
        save_cfg_btn.setObjectName("PrimaryBtn")
        save_cfg_btn.setFixedWidth(116)
        save_cfg_btn.clicked.connect(self._save_plan_settings)
        c_lay.addWidget(save_cfg_btn)
        self.plan_vbox.addWidget(ctrl_card)

        # Dynamic schedule container
        self.schedule_container = QWidget()
        self.schedule_vbox = QVBoxLayout(self.schedule_container)
        self.schedule_vbox.setContentsMargins(0, 0, 0, 0)
        self.schedule_vbox.setSpacing(10)
        self.plan_vbox.addWidget(self.schedule_container)
        self.plan_vbox.addStretch(1)

        scroll.setWidget(container)
        return scroll

    def _save_plan_settings(self) -> None:
        self.engine.update_plan_settings(
            exam_date=self.cfg_date.date().toString("yyyy-MM-dd"),
            daily_hours=self.cfg_hours.value(),
            target_score=int(self.cfg_target.currentData()),
            active_blocker=self.cfg_blocker.currentData(),
        )
        self.refresh_all()

    def _render_plan_page(self, plan: Dict) -> None:
        us = self.engine.user_state
        kpis = [
            (
                "距 2026 PAT 冬考倒计时",
                f"{plan['daysLeft']} 天",
                f"剩余总工时 {plan['remainingHours']} 小时（12-19 报名截止）",
            ),
            (
                "当前裸考预估 → 冬考预期分",
                f"{plan['currentPredictedScore']} → {plan['examDayPredictedScore']} 分",
                f"达85分需~{plan['hoursNeededFor85']}h · 达90分需~{plan['hoursNeededFor90']}h",
            ),
            (
                "PAT 英语审题等效掌握度",
                f"{plan['englishEffectiveScore']} / 100",
                f"核心高频词已掌握 {plan['masteredWordsCount']} / {plan['totalCoreWords']} 词",
            ),
            (
                "Python 3 真题已攻克",
                f"{plan['acCount']} / 179 题",
                f"攻克中/待复盘 {plan['learningCount']} 题（精选70题覆盖全考点）",
            ),
        ]
        for (lt, lv, ls), (t, v, s) in zip(self.kpi_labels, kpis):
            lt.setText(t)
            lv.setText(v)
            ls.setText(s)

        di = plan["diagnosticInsights"]
        if di.get("hasDiagnostic"):
            en_gaps = "、".join(di.get("englishGaps", [])) or "已全部清零"
            al_gaps = "、".join(di.get("algoGaps", [])) or "已全部过关"
            strengths = "、".join(di.get("strengths", []))
            self.diag_banner_lbl.setText(
                f"<b>🩺 你的摸底精准档案（PAT 英语 {di['englishScore']}/100 · 算法与 Python3 {di['algoScore']}/100）</b><br/>"
                f"• <b>已具备优势</b>：{html.escape(strengths)}<br/>"
                f"• <b>仅需补齐的 2 块算法拼图（Day 2~4 歼灭）</b>：<span style='color:#b45309;font-weight:700;'>{html.escape(al_gaps)}</span><br/>"
                f"• <b>最高提分杠杆（英语审题突破）</b>：<span style='color:#1d4ed8;font-weight:700;'>{html.escape(en_gaps)}</span>"
            )

        qd = QDate.fromString(us.get("examDate", "2026-12-26"), "yyyy-MM-dd")
        if qd.isValid():
            self.cfg_date.setDate(qd)
        self.cfg_hours.setValue(float(us.get("dailyHours", 8.0)))
        for i in range(self.cfg_target.count()):
            if self.cfg_target.itemData(i) == int(us.get("targetScore", 92)):
                self.cfg_target.setCurrentIndex(i)
        for i in range(self.cfg_blocker.count()):
            if self.cfg_blocker.itemData(i) == us.get("activeBlocker", "english_slow"):
                self.cfg_blocker.setCurrentIndex(i)

        while self.schedule_vbox.count():
            item = self.schedule_vbox.takeAt(0)
            if item.widget():
                item.widget().deleteLater()

        ac_set = {
            pid for pid, r in us.get("problemRecords", {}).items() if r.get("status") == "ac_python"
        }

        for day in plan["schedule"]:
            card = QFrame()
            card.setProperty("class", "Card")
            cl = QVBoxLayout(card)
            cl.setContentsMargins(14, 12, 14, 12)
            cl.setSpacing(8)

            head_lbl = QLabel(
                f"<span style='font-size:14.5px;font-weight:800;'>Day {day['dayIndex']:02d} · {day['date']}</span> "
                f"&nbsp;<span style='background:#dbeafe;color:#1d4ed8;padding:2px 8px;border-radius:6px;font-weight:700;'>{html.escape(day['phase'])}</span> "
                f"&nbsp;<b>{html.escape(day['algoFocus'])}</b>"
            )
            head_lbl.setWordWrap(True)
            cl.addWidget(head_lbl)

            pills_row = QHBoxLayout()
            pills_row.setSpacing(6)
            pills_lbl = QLabel("当日实战真题：")
            pills_lbl.setStyleSheet("color: #64748b; font-size: 12px; font-weight: 600;")
            pills_row.addWidget(pills_lbl)
            for pid in day["problemIds"]:
                p = self.engine.problem_map.get(pid, {})
                done = pid in ac_set
                p_btn = QPushButton(f"{'✓ ' if done else '▶ '}{pid} {p.get('title', '')[:18]} ({p.get('score', 25)}分)")
                if done:
                    p_btn.setObjectName("SuccessBtn")
                p_btn.setToolTip(f"点击直接打开 {pid} {p.get('title', '')} 进行 Python3 实测")
                p_btn.clicked.connect(lambda _, x=pid: self.jump_to_problem(x))
                pills_row.addWidget(p_btn)
            pills_row.addStretch(1)
            cl.addLayout(pills_row)

            if day.get("milestone"):
                ms_lbl = QLabel(day["milestone"])
                ms_lbl.setStyleSheet(
                    "background-color: #fef3c7; color: #b45309; padding: 5px 10px; border-radius: 6px; font-weight: 700;"
                )
                cl.addWidget(ms_lbl)

            grid = QGridLayout()
            grid.setSpacing(8)
            for bi, blk in enumerate(day.get("blocks", [])):
                b_frame = QFrame()
                b_frame.setStyleSheet(
                    "background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 7px;"
                )
                bl = QVBoxLayout(b_frame)
                bl.setContentsMargins(10, 7, 10, 7)
                bl.setSpacing(3)
                t_lbl = QLabel(f"<b style='color:#1d4ed8;'>{html.escape(blk['slot'])} · {html.escape(blk['title'])}</b>")
                d_lbl = QLabel(blk["detail"])
                d_lbl.setWordWrap(True)
                d_lbl.setStyleSheet("color: #334155; font-size: 12px;")
                bl.addWidget(t_lbl)
                bl.addWidget(d_lbl)
                grid.addWidget(b_frame, bi // 2, bi % 2)
            cl.addLayout(grid)

            self.schedule_vbox.addWidget(card)

    # ================= Page 2: 179 Problems + Python 3 Sandbox =================
    def _create_problems_page(self) -> QWidget:
        page = QWidget()
        vbox = QVBoxLayout(page)
        vbox.setContentsMargins(16, 14, 16, 14)
        vbox.setSpacing(10)

        # Filter bar
        f_row = QHBoxLayout()
        self.f_search = QLineEdit()
        self.f_search.setPlaceholderText("搜索题号 (1001-1179)、英文标题或中文考点关键词...")
        self.f_search.textChanged.connect(self._refresh_problem_list)

        self.f_cat = QComboBox()
        self.f_cat.addItem("全部 12 大算法模块 (179题)", "all")
        for c in self.engine.algo_analysis["categories"]:
            self.f_cat.addItem(f"{c['category']} ({c['primaryCount']})", c["category"])
        self.f_cat.currentIndexChanged.connect(self._refresh_problem_list)

        self.f_score = QComboBox()
        for label, val in [("全部分值", "all"), ("20 分题 (46题)", "20"), ("25 分题 (92题)", "25"), ("30 分题 (41题)", "30")]:
            self.f_score.addItem(label, val)
        self.f_score.currentIndexChanged.connect(self._refresh_problem_list)

        self.f_py = QComboBox()
        for label, val in [
            ("全部 Python 适性策略", "all"),
            ("🔥 近届最新真题 (1140-1179)", "recent"),
            ("🐍 Python 降维打击题 (55题)", "advantage"),
            ("⚡ 快读规范稳过题 (103题)", "fast_io"),
            ("⚠️ <=200ms 高危卡常题 (21题)", "tight_limit"),
        ]:
            self.f_py.addItem(label, val)
        self.f_py.currentIndexChanged.connect(self._refresh_problem_list)

        self.f_status = QComboBox()
        for label, val in [
            ("全部状态", "all"),
            ("未开始", "todo"),
            ("攻克中", "learning"),
            ("✅ Python 已 AC", "ac_python"),
            ("⚠️ 卡常 / 待复盘", "review_tle"),
        ]:
            self.f_status.addItem(label, val)
        self.f_status.currentIndexChanged.connect(self._refresh_problem_list)

        f_row.addWidget(self.f_search, 2)
        f_row.addWidget(self.f_cat, 1)
        f_row.addWidget(self.f_score)
        f_row.addWidget(self.f_py, 1)
        f_row.addWidget(self.f_status)
        vbox.addLayout(f_row)

        splitter = QSplitter(Qt.Horizontal)

        # Left problem list
        left_panel = QWidget()
        ll = QVBoxLayout(left_panel)
        ll.setContentsMargins(0, 0, 0, 0)
        ll.setSpacing(4)
        self.prob_count_lbl = QLabel("共 179 题")
        self.prob_count_lbl.setStyleSheet("color: #475569; font-size: 12px; font-weight: 600;")
        self.prob_list = QListWidget()
        self.prob_list.currentItemChanged.connect(self._on_prob_list_selected)
        ll.addWidget(self.prob_count_lbl)
        ll.addWidget(self.prob_list, 1)
        left_panel.setMinimumWidth(265)
        splitter.addWidget(left_panel)

        # Right workspace (Statement + Python3 IDE)
        right_card = QFrame()
        right_card.setProperty("class", "Card")
        rl = QVBoxLayout(right_card)
        rl.setContentsMargins(14, 12, 14, 12)
        rl.setSpacing(10)

        head_row = QHBoxLayout()
        self.prob_title_lbl = QLabel("")
        self.prob_title_lbl.setWordWrap(True)
        head_row.addWidget(self.prob_title_lbl, 1)

        head_row.addWidget(QLabel("掌握状态:"))
        self.prob_status_cb = QComboBox()
        for label, val in [
            ("未开始", "todo"),
            ("攻克中", "learning"),
            ("✅ Python 已 AC", "ac_python"),
            ("⚠️ 卡常 / 待复盘", "review_tle"),
        ]:
            self.prob_status_cb.addItem(label, val)
        self.prob_status_cb.activated.connect(self._on_prob_status_changed)
        head_row.addWidget(self.prob_status_cb)
        rl.addLayout(head_row)

        inner_split = QSplitter(Qt.Horizontal)

        # Statement & Solution Reader Tabs
        self.prob_tabs = QTabWidget()
        self.txt_zh = QTextBrowser()
        self.txt_zh.setOpenExternalLinks(True)
        self.txt_en = QTextBrowser()
        self.txt_en.setOpenExternalLinks(True)

        tpl_wrap = QWidget()
        twl = QVBoxLayout(tpl_wrap)
        twl.setContentsMargins(6, 6, 6, 6)
        load_tpl_btn = QPushButton("⬇ 将此 Python 3 模板载入右侧编辑器")
        load_tpl_btn.clicked.connect(self._load_template_to_editor)
        self.txt_tpl = QTextBrowser()
        twl.addWidget(load_tpl_btn)
        twl.addWidget(self.txt_tpl, 1)

        sol_wrap = QWidget()
        swl = QVBoxLayout(sol_wrap)
        swl.setContentsMargins(6, 6, 6, 6)
        self.load_pysol_btn = QPushButton("🐍 将本题 Python 3 参考题解载入右侧编辑器实测")
        self.load_pysol_btn.clicked.connect(self._load_pysol_to_editor)
        self.txt_sol = QTextBrowser()
        swl.addWidget(self.load_pysol_btn)
        swl.addWidget(self.txt_sol, 1)

        self.prob_tabs.addTab(self.txt_zh, "中文题意与思路")
        self.prob_tabs.addTab(self.txt_en, "官方英文原题")
        self.prob_tabs.addTab(tpl_wrap, "Python3 对应模板")
        self.prob_tabs.addTab(sol_wrap, "AC 参考题解")
        inner_split.addWidget(self.prob_tabs)

        # Python 3 Code Editor & Judge Output
        ide_box = QWidget()
        il = QVBoxLayout(ide_box)
        il.setContentsMargins(4, 0, 0, 0)
        il.setSpacing(8)

        ide_bar = QHBoxLayout()
        ide_bar.setSpacing(6)
        ide_bar.addWidget(QLabel("<b>Python 3 沙箱</b>"))
        ide_bar.addStretch(1)
        rst_btn = QPushButton("重置底座")
        rst_btn.clicked.connect(lambda: self.code_editor.setPlainText(STARTER_PY_CODE))
        save_btn = QPushButton("保存草稿")
        save_btn.clicked.connect(self._save_current_draft)
        self.run_btn = QPushButton("▶ 运行样例")
        self.run_btn.setObjectName("PrimaryBtn")
        self.run_btn.setToolTip("快捷键 Ctrl+Enter 运行全部官方样例")
        self.run_btn.clicked.connect(lambda: self._execute_judge(False))
        ide_bar.addWidget(rst_btn)
        ide_bar.addWidget(save_btn)
        ide_bar.addWidget(self.run_btn)
        il.addLayout(ide_bar)

        self.code_editor = PythonCodeEditor()
        self.code_editor.runRequested.connect(lambda: self._execute_judge(False))
        il.addWidget(self.code_editor, 3)

        note_row = QHBoxLayout()
        self.prob_note_edit = QLineEdit()
        self.prob_note_edit.setPlaceholderText("本题避坑笔记（如 N=1 边界、末尾英文句号、孤立废节点）...")
        self.custom_in_edit = QLineEdit()
        self.custom_in_edit.setPlaceholderText("单行/多行自定义输入（用 \\n 表示换行）...")
        run_cus_btn = QPushButton("跑自定义")
        run_cus_btn.clicked.connect(lambda: self._execute_judge(True))
        note_row.addWidget(self.prob_note_edit, 1)
        note_row.addWidget(self.custom_in_edit, 1)
        note_row.addWidget(run_cus_btn)
        il.addLayout(note_row)

        self.judge_browser = QTextBrowser()
        self.judge_browser.setMaximumHeight(205)
        self.judge_browser.setPlaceholderText("点击「▶ 运行官方样例」或按 Ctrl+Enter，在此查看评测结果、耗时与 PAT Python 3 静态风险扫描...")
        il.addWidget(self.judge_browser, 2)

        inner_split.addWidget(ide_box)
        inner_split.setSizes([540, 560])
        rl.addWidget(inner_split, 1)

        splitter.addWidget(right_card)
        splitter.setSizes([290, 1060])
        vbox.addWidget(splitter, 1)
        return page

    def _refresh_problem_list(self) -> None:
        kw = self.f_search.text().strip().lower()
        cat = self.f_cat.currentData()
        sc = self.f_score.currentData()
        py_s = self.f_py.currentData()
        st_f = self.f_status.currentData()
        recs = self.engine.user_state.get("problemRecords", {})

        self.prob_list.blockSignals(True)
        self.prob_list.clear()
        matched = 0
        select_row = 0
        for p in self.engine.problems:
            if cat != "all" and p["primaryCategory"] != cat:
                continue
            if sc != "all" and str(p["score"]) != sc:
                continue
            if py_s == "recent" and not p.get("isRecentExam"):
                continue
            if py_s not in ("all", "recent") and p["pythonStrategy"] != py_s:
                continue
            st = recs.get(p["id"], {}).get("status", "todo")
            if st_f != "all" and st != st_f:
                continue
            if kw and kw not in f"{p['id']} {p['title']} {p['summaryZh']} {p['primaryCategory']}".lower():
                continue

            prefix = "✅ " if st == "ac_python" else ("⚠️ " if st == "review_tle" else ("🔥 " if p["pythonStrategy"] == "advantage" else ""))
            item = QListWidgetItem(f"{prefix}{p['id']} · {p['title']} ({p['score']}分)")
            item.setData(Qt.UserRole, p["id"])
            if st == "ac_python":
                item.setForeground(QColor("#15803d"))
            self.prob_list.addItem(item)
            if p["id"] == self.selected_pid:
                select_row = matched
            matched += 1

        self.prob_count_lbl.setText(f"筛选结果：{matched} / 179 题")
        if matched > 0:
            self.prob_list.setCurrentRow(select_row)
            cur_pid = self.prob_list.item(select_row).data(Qt.UserRole)
            if cur_pid != self.selected_pid:
                self.selected_pid = cur_pid
        self.prob_list.blockSignals(False)
        self._load_problem_into_workspace(self.selected_pid)

    def _on_prob_list_selected(self, current: Optional[QListWidgetItem], _) -> None:
        if not current:
            return
        pid = current.data(Qt.UserRole)
        if pid and pid != self.selected_pid:
            self.selected_pid = pid
            self._load_problem_into_workspace(pid)

    def _load_problem_into_workspace(self, pid: str) -> None:
        p = self.engine.problem_map.get(pid)
        if not p:
            return
        tpl = self.engine.template_map.get(p["pythonTemplateId"])
        rec = self.engine.user_state.get("problemRecords", {}).get(pid, {})

        py_badge = {
            "advantage": "<span style='background:#dcfce7;color:#15803d;padding:2px 8px;border-radius:6px;'>🐍 Py3降维打击</span>",
            "fast_io": "<span style='background:#dbeafe;color:#1d4ed8;padding:2px 8px;border-radius:6px;'>⚡ 快读规范稳过</span>",
            "tight_limit": "<span style='background:#fef3c7;color:#b45309;padding:2px 8px;border-radius:6px;'>⚠️ <=200ms卡常</span>",
        }.get(p["pythonStrategy"], "")

        self.prob_title_lbl.setText(
            f"<span style='font-size:17px;font-weight:800;'>{p['id']}. {html.escape(p['title'])}</span> &nbsp;"
            f"<b>{p['score']} 分</b> · {p['timeLimitMs']}ms · 通过率 {p['passRate']*100:.1f}% &nbsp;{py_badge}"
        )

        st = rec.get("status", "todo")
        for i in range(self.prob_status_cb.count()):
            if self.prob_status_cb.itemData(i) == st:
                self.prob_status_cb.setCurrentIndex(i)

        samples_html = ""
        for sc in p.get("sampleCases", []):
            samples_html += (
                f"<h4>{html.escape(sc['label'])}</h4>"
                f"<b>输入：</b><pre style='background:#0f172a;color:#e2e8f0;padding:8px;border-radius:6px;'>{html.escape(sc['input'].rstrip())}</pre>"
                f"<b>期望输出：</b><pre style='background:#0f172a;color:#86efac;padding:8px;border-radius:6px;'>{html.escape(sc['output'])}</pre>"
            )

        self.txt_zh.setHtml(
            f"<div style='line-height:1.6;'>"
            f"<div style='background:#eff6ff;border-left:4px solid #2563eb;padding:8px 10px;margin-bottom:10px;'>"
            f"<b>Python 3 考场策略：</b>{html.escape(p['pythonTip'])}</div>"
            f"<h3>中文题意提炼</h3><p>{html.escape(p['summaryZh']).replace(chr(10), '<br/>')}</p>"
            f"<h3>算法与数据结构核心思路（{html.escape(p['zhSource'])}）</h3>"
            f"<p>{html.escape(p.get('analysisZh') or '结合右侧对应模板直接建模求解。').replace(chr(10), '<br/>')}</p>"
            f"{samples_html}</div>"
        )

        self.txt_en.setHtml(
            f"<p><a href='{html.escape(p['pintiaUrl'])}'>在 Pintia 官网打开本题 ↗</a> &nbsp;|&nbsp; "
            f"<span style='color:#64748b;'>建议限速 4 分钟内通读并圈出破平局与无解输出词</span></p>"
            f"<pre style='white-space:pre-wrap;font-family:Consolas,Microsoft YaHei;line-height:1.55;'>{html.escape(p['contentEn'])}</pre>"
        )

        if tpl:
            pits = "".join(f"<li>{html.escape(x)}</li>" for x in tpl.get("pitfalls", []))
            self.txt_tpl.setHtml(
                f"<h3>{html.escape(tpl['title'])}</h3>"
                f"<p><b>适用场景：</b>{html.escape(tpl['whenToUse'])}</p>"
                f"<ul style='color:#b45309;'>{pits}</ul>"
                f"<pre style='background:#0f172a;color:#f8fafc;padding:10px;border-radius:6px;'>{html.escape(tpl['code'])}</pre>"
            )

        sol = p.get("solutions", {})
        py_sol = sol.get("python3", "")
        self.load_pysol_btn.setVisible(bool(py_sol))
        sol_html = ""
        if py_sol:
            sol_html += (
                f"<h3>🐍 {html.escape(sol.get('python3Source', 'Python 3 AC 题解'))}</h3>"
                f"<pre style='background:#0f172a;color:#86efac;padding:10px;border-radius:6px;'>{html.escape(py_sol)}</pre>"
            )
        sol_html += (
            f"<h3>📘 {html.escape(sol.get('cppPrimarySource', 'C++ AC 题解'))}</h3>"
            f"<pre style='background:#0f172a;color:#e2e8f0;padding:10px;border-radius:6px;'>{html.escape(sol.get('cppPrimary', ''))}</pre>"
        )
        if sol.get("cppAlt"):
            sol_html += (
                f"<h3>📗 {html.escape(sol.get('cppAltSource', '第二种 C++ 写法'))}</h3>"
                f"<pre style='background:#0f172a;color:#e2e8f0;padding:10px;border-radius:6px;'>{html.escape(sol['cppAlt'])}</pre>"
            )
        self.txt_sol.setHtml(sol_html)

        self.code_editor.setPlainText(rec.get("draftCode") or py_sol or STARTER_PY_CODE)
        self.prob_note_edit.setText(rec.get("note", ""))
        self.judge_browser.clear()

    def _load_template_to_editor(self) -> None:
        p = self.engine.problem_map.get(self.selected_pid)
        tpl = self.engine.template_map.get(p["pythonTemplateId"]) if p else None
        if tpl:
            self.code_editor.setPlainText(tpl["code"])

    def _load_pysol_to_editor(self) -> None:
        p = self.engine.problem_map.get(self.selected_pid)
        if p and p["solutions"].get("python3"):
            self.code_editor.setPlainText(p["solutions"]["python3"])

    def _on_prob_status_changed(self) -> None:
        self._save_current_draft()

    def _save_current_draft(self) -> None:
        self.engine.update_problem_record(
            self.selected_pid,
            status=self.prob_status_cb.currentData(),
            draft_code=self.code_editor.toPlainText(),
            note=self.prob_note_edit.text(),
        )
        self.refresh_all(keep_editor=True)

    def _execute_judge(self, use_custom: bool) -> None:
        if self._worker and self._worker.isRunning():
            return
        self.run_btn.setEnabled(False)
        self.run_btn.setText("评测运行中...")
        custom_in = self.custom_in_edit.text().replace("\\n", "\n") if use_custom else None
        self._worker = _JudgeWorker(
            self.engine, self.selected_pid, self.code_editor.toPlainText(), custom_in
        )
        self._worker.finishedJudge.connect(self._on_judge_finished)
        self._worker.start()

    def _on_judge_finished(self, res: Dict) -> None:
        self.run_btn.setEnabled(True)
        self.run_btn.setText("▶ 运行官方样例")

        parts = []
        for w in res.get("warnings", []):
            parts.append(f"<div style='background:#fef3c7;color:#b45309;padding:6px 8px;margin-bottom:6px;'>⚠️ {html.escape(w)}</div>")

        all_ac = res["mode"] == "samples" and all(r["verdict"] == "AC" for r in res["results"])
        if all_ac and res["results"]:
            parts.append(
                "<div style='background:#dcfce7;color:#15803d;padding:6px 8px;font-weight:700;margin-bottom:6px;'>"
                "🎉 全部官方样例评测通过 (AC)！可右上角切换状态为「Python 已 AC」同步更新冲刺课表。</div>"
            )

        for r in res["results"]:
            color = "#15803d" if r["verdict"] == "AC" else ("#b45309" if r["verdict"] == "PE" else "#dc2626")
            parts.append(
                f"<div style='border:1px solid #cbd5e1;padding:6px 8px;margin-bottom:6px;'>"
                f"<b>{html.escape(r['label'])}</b> — "
                f"<span style='color:{color};font-weight:800;'>{r['verdict']}</span> "
                f"({r['elapsedMs']} ms / 时限 {r['timeLimitMs']} ms)"
                f"<pre style='background:#0f172a;color:#e2e8f0;padding:6px;margin:4px 0;'>{html.escape(r['actual'] or '(无输出)')}</pre>"
                + (
                    f"<div style='color:#64748b;font-size:12px;'>期望输出：<code>{html.escape(r['expected'])}</code></div>"
                    if r["verdict"] != "AC" and r.get("expected")
                    else ""
                )
                + (
                    f"<pre style='background:#450a0a;color:#fecaca;padding:6px;'>{html.escape(r['stderr'])}</pre>"
                    if r.get("stderr")
                    else ""
                )
                + "</div>"
            )
        self.judge_browser.setHtml("".join(parts))

    # ================= Page 3: PAT English Emergency Cabin =================
    def _create_english_page(self) -> QWidget:
        page = QWidget()
        vbox = QVBoxLayout(page)
        vbox.setContentsMargins(18, 14, 18, 16)
        vbox.setSpacing(12)

        banner = QFrame()
        banner.setProperty("class", "AccentCard")
        bl = QHBoxLayout(banner)
        bl.setContentsMargins(14, 10, 14, 10)
        bl.addWidget(
            QLabel(
                "<b>PAT 英语急救舱（针对摸底 20→85+ 分定制）</b>：全库 179 题场均仅 <b>204 词/题</b>！"
                "无需盲背六级大纲，吃透下方 <b>8 大生死规范句式 + 63 个高频核心词</b> 即可 16 分钟无障碍拆读整卷 4 题。"
            ),
            1,
        )
        hud_trigger = QPushButton("📌 弹出桌面置顶闪卡小窗")
        hud_trigger.setObjectName("PrimaryBtn")
        hud_trigger.clicked.connect(self.toggle_floating_hud)
        bl.addWidget(hud_trigger)
        vbox.addWidget(banner)

        # 8 Sentence patterns table
        sp_table = QTableWidget(len(self.engine.english_analysis["sentencePatterns"]), 3)
        sp_table.setHorizontalHeaderLabels(["PAT 英文原句生死规范模式", "中文精准释义", "Python 3 代码直译条件映射"])
        sp_table.horizontalHeader().setSectionResizeMode(0, QHeaderView.ResizeToContents)
        sp_table.horizontalHeader().setSectionResizeMode(1, QHeaderView.Stretch)
        sp_table.horizontalHeader().setSectionResizeMode(2, QHeaderView.Stretch)
        sp_table.verticalHeader().setVisible(False)
        sp_table.setMaximumHeight(225)
        for row, sp in enumerate(self.engine.english_analysis["sentencePatterns"]):
            it0 = QTableWidgetItem(sp["pattern"])
            it0.setForeground(QColor("#1d4ed8"))
            it0.setFont(QFont("Consolas", 10, QFont.Bold))
            sp_table.setItem(row, 0, it0)
            sp_table.setItem(row, 1, QTableWidgetItem(sp["translation"]))
            sp_table.setItem(row, 2, QTableWidgetItem(sp["codingMapping"]))
        vbox.addWidget(sp_table)

        # Lexicon filters
        wf = QHBoxLayout()
        self.w_search = QLineEdit()
        self.w_search.setPlaceholderText("搜索英文术语、中文含义或考场避坑提示...")
        self.w_search.textChanged.connect(self._render_word_table)

        self.w_mod = QComboBox()
        self.w_mod.addItem("全部 5 大词汇领域 (63词)", "all")
        for m in self.engine.english_analysis["lexiconModules"]:
            self.w_mod.addItem(f"{m['module']} ({m['count']}词)", m["module"])
        self.w_mod.currentIndexChanged.connect(self._render_word_table)

        self.w_status = QComboBox()
        self.w_status.addItem("仅看未掌握（优先攻克）", "unmastered")
        self.w_status.addItem("全部核心词", "all")
        self.w_status.addItem("已掌握词汇", "mastered")
        self.w_status.currentIndexChanged.connect(self._render_word_table)

        wf.addWidget(self.w_search, 2)
        wf.addWidget(self.w_mod, 1)
        wf.addWidget(self.w_status, 1)
        vbox.addLayout(wf)

        self.word_table = QTableWidget(0, 6)
        self.word_table.setHorizontalHeaderLabels(
            ["核心英文术语", "中文精准释义", "真题频次", "考场代码映射与避坑提示", "典型真题 (点击做题)", "掌握状态 (点击切换)"]
        )
        self.word_table.horizontalHeader().setSectionResizeMode(0, QHeaderView.ResizeToContents)
        self.word_table.horizontalHeader().setSectionResizeMode(1, QHeaderView.ResizeToContents)
        self.word_table.horizontalHeader().setSectionResizeMode(2, QHeaderView.ResizeToContents)
        self.word_table.horizontalHeader().setSectionResizeMode(3, QHeaderView.Stretch)
        self.word_table.horizontalHeader().setSectionResizeMode(4, QHeaderView.ResizeToContents)
        self.word_table.horizontalHeader().setSectionResizeMode(5, QHeaderView.ResizeToContents)
        self.word_table.verticalHeader().setVisible(False)
        vbox.addWidget(self.word_table, 1)
        return page

    def _render_word_table(self) -> None:
        kw = self.w_search.text().strip().lower()
        mod_f = self.w_mod.currentData()
        st_f = self.w_status.currentData()
        mastered = set(self.engine.user_state.get("masteredWords", []))

        rows = []
        for w in self.engine.all_words:
            if mod_f != "all" and w["moduleName"] != mod_f:
                continue
            is_m = w["word"] in mastered
            if st_f == "unmastered" and is_m:
                continue
            if st_f == "mastered" and not is_m:
                continue
            if kw and kw not in f"{w['word']} {w['meaningZh']} {w['examTip']}".lower():
                continue
            rows.append((w, is_m))

        self.word_table.setRowCount(len(rows))
        for r_idx, (w, is_m) in enumerate(rows):
            it_w = QTableWidgetItem(w["word"])
            it_w.setFont(QFont("Consolas", 10, QFont.Bold))
            it_w.setForeground(QColor("#15803d" if is_m else "#1d4ed8"))
            self.word_table.setItem(r_idx, 0, it_w)
            self.word_table.setItem(r_idx, 1, QTableWidgetItem(w["meaningZh"]))
            self.word_table.setItem(r_idx, 2, QTableWidgetItem(f"{w['corpusCount']} 次"))
            self.word_table.setItem(r_idx, 3, QTableWidgetItem(w["examTip"]))

            ex_pids = w.get("exampleProblems", [])[:2]
            if ex_pids:
                ex_btn = QPushButton(" / ".join(ex_pids))
                ex_btn.clicked.connect(lambda _, p=ex_pids[0]: self.jump_to_problem(p))
                self.word_table.setCellWidget(r_idx, 4, ex_btn)
            else:
                self.word_table.setItem(r_idx, 4, QTableWidgetItem("—"))

            m_btn = QPushButton("✓ 已掌握" if is_m else "标记已掌握")
            if is_m:
                m_btn.setObjectName("SuccessBtn")
            m_btn.clicked.connect(lambda _, word=w["word"]: self._toggle_word_from_table(word))
            self.word_table.setCellWidget(r_idx, 5, m_btn)

    def _toggle_word_from_table(self, word: str) -> None:
        self.engine.toggle_word_mastered(word)
        self.hud.refresh_card()
        self.refresh_all()

    # ================= Page 4: 12 Algo Modules & 12 Python 3 Templates =================
    def _create_algo_page(self) -> QWidget:
        page = QWidget()
        vbox = QVBoxLayout(page)
        vbox.setContentsMargins(18, 14, 18, 16)
        vbox.setSpacing(12)

        cats = self.engine.algo_analysis["categories"]
        self.algo_table = QTableWidget(len(cats), 5)
        self.algo_table.setHorizontalHeaderLabels(
            ["算法与数据结构模块", "主考点题量与占比", "分值分布与官方通过率", "Python 3 适性分布", "最高优先级必刷真题"]
        )
        self.algo_table.horizontalHeader().setSectionResizeMode(0, QHeaderView.Stretch)
        self.algo_table.horizontalHeader().setSectionResizeMode(1, QHeaderView.ResizeToContents)
        self.algo_table.horizontalHeader().setSectionResizeMode(2, QHeaderView.ResizeToContents)
        self.algo_table.horizontalHeader().setSectionResizeMode(3, QHeaderView.ResizeToContents)
        self.algo_table.horizontalHeader().setSectionResizeMode(4, QHeaderView.ResizeToContents)
        self.algo_table.verticalHeader().setVisible(False)
        for i, c in enumerate(cats):
            self.algo_table.setItem(i, 0, QTableWidgetItem(f"{c['category']}"))
            self.algo_table.setItem(
                i, 1, QTableWidgetItem(f"{c['primaryCount']} 题 ({c['sharePercent']}%) · 含交叉 {c['totalInvolvedCount']} 题")
            )
            sb = c["scoreBreakdown"]
            self.algo_table.setItem(
                i, 2, QTableWidgetItem(f"20分:{sb['20']} / 25分:{sb['25']} / 30分:{sb['30']} (通过率{c['avgPassRate']*100:.1f}%)")
            )
            pb = c["pythonBreakdown"]
            self.algo_table.setItem(
                i, 3, QTableWidgetItem(f"降维:{pb['advantage']} | 快读:{pb['fast_io']} | 卡常:{pb['tight_limit']}")
            )
            must_ids = c.get("mustPracticeIds", [])[:3]
            btn = QPushButton("▶ " + " / ".join(must_ids))
            if must_ids:
                btn.clicked.connect(lambda _, p=must_ids[0]: self.jump_to_problem(p))
            self.algo_table.setCellWidget(i, 4, btn)
        vbox.addWidget(self.algo_table, 2)

        # Template Viewer
        tpl_card = QFrame()
        tpl_card.setProperty("class", "Card")
        tl = QVBoxLayout(tpl_card)
        tl.setContentsMargins(12, 10, 12, 10)
        top_t = QHBoxLayout()
        top_t.addWidget(QLabel("<b>12 套 PAT 甲级 Python 3 考场即用防坑模板库：</b>"))
        self.tpl_selector = QComboBox()
        for t in self.engine.algo_analysis["pythonTemplates"]:
            self.tpl_selector.addItem(f"{t['title']} — {t['whenToUse']}", t["id"])
        self.tpl_selector.currentIndexChanged.connect(self._render_selected_template)
        top_t.addWidget(self.tpl_selector, 1)
        copy_btn = QPushButton("📋 复制当前模板代码")
        copy_btn.setObjectName("PrimaryBtn")
        copy_btn.clicked.connect(self._copy_selected_template)
        top_t.addWidget(copy_btn)
        tl.addLayout(top_t)

        self.tpl_code_view = PythonCodeEditor()
        self.tpl_code_view.setReadOnly(True)
        tl.addWidget(self.tpl_code_view, 1)
        vbox.addWidget(tpl_card, 3)

        self._render_selected_template()
        return page

    def _render_selected_template(self) -> None:
        tid = self.tpl_selector.currentData()
        tpl = self.engine.template_map.get(tid)
        if tpl:
            header = "# " + "\n# ".join(tpl.get("pitfalls", [])) + "\n\n"
            self.tpl_code_view.setPlainText(header + tpl["code"])

    def _copy_selected_template(self) -> None:
        tid = self.tpl_selector.currentData()
        tpl = self.engine.template_map.get(tid)
        if tpl:
            QApplication.clipboard().setText(tpl["code"])
            QMessageBox.information(self, "复制成功", f"已复制「{tpl['title']}」到系统剪贴板！")

    # ================= Page 5: Diagnostic Placement Exam =================
    def _create_diag_page(self) -> QWidget:
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QFrame.NoFrame)

        wrap = QWidget()
        vbox = QVBoxLayout(wrap)
        vbox.setContentsMargins(20, 16, 20, 24)
        vbox.setSpacing(12)

        intro = QFrame()
        intro.setProperty("class", "AccentCard")
        il = QHBoxLayout(intro)
        il.setContentsMargins(14, 10, 14, 10)
        self.diag_top_lbl = QLabel("")
        self.diag_top_lbl.setWordWrap(True)
        il.addWidget(self.diag_top_lbl, 1)
        submit_btn = QPushButton("提交重测并校准计划")
        submit_btn.setObjectName("PrimaryBtn")
        submit_btn.clicked.connect(self._submit_diag_exam)
        il.addWidget(submit_btn)
        vbox.addWidget(intro)

        self.quiz_groups: Dict[str, QButtonGroup] = {}
        self.quiz_exp_labels: Dict[str, QLabel] = {}
        saved_ans = (self.engine.user_state.get("diagnosticResult") or {}).get("answers", {})

        for idx, q in enumerate(self.engine.diagnostic["questions"]):
            q_card = QFrame()
            q_card.setProperty("class", "Card")
            ql = QVBoxLayout(q_card)
            ql.setContentsMargins(14, 12, 14, 12)
            ql.setSpacing(6)

            dim_txt = "Part A · PAT 英语审题排雷" if q["dimension"] == "english" else "Part B · 算法与 Python3 实战"
            ql.addWidget(QLabel(f"<b>第 {idx + 1} / 10 题 · {dim_txt}（{html.escape(q['subSkill'])}）</b>"))
            p_lbl = QLabel(q["prompt"])
            p_lbl.setWordWrap(True)
            p_lbl.setStyleSheet("background:#f8fafc;padding:8px;border-radius:6px;font-family:Consolas,'Microsoft YaHei UI';")
            ql.addWidget(p_lbl)

            grp = QButtonGroup(self)
            for oi, opt in enumerate(q["options"]):
                rb = QRadioButton(opt)
                if str(saved_ans.get(q["id"])) == str(oi):
                    rb.setChecked(True)
                grp.addButton(rb, oi)
                ql.addWidget(rb)
            self.quiz_groups[q["id"]] = grp

            exp_lbl = QLabel("")
            exp_lbl.setWordWrap(True)
            ql.addWidget(exp_lbl)
            self.quiz_exp_labels[q["id"]] = exp_lbl

            vbox.addWidget(q_card)

        scroll.setWidget(wrap)
        return scroll

    def _submit_diag_exam(self) -> None:
        answers: Dict[str, int] = {}
        for qid, grp in self.quiz_groups.items():
            cid = grp.checkedId()
            if cid < 0:
                QMessageBox.warning(self, "尚有未作答题目", "请先完成全部 10 道摸底诊断题再提交！")
                return
            answers[qid] = cid
        self.engine.submit_diagnostic(answers)
        self.refresh_all()
        QMessageBox.information(
            self,
            "摸底诊断已更新",
            f"最新摸底得分：英语 {self.engine.user_state['diagnosticResult']['englishScore']} / 100 · "
            f"算法与Py3 {self.engine.user_state['diagnosticResult']['algoScore']} / 100。\n"
            f"你的每日动态冲刺课表已完成重新校准！",
        )

    def _render_diag_feedback(self) -> None:
        res = self.engine.user_state.get("diagnosticResult")
        if not res:
            return
        self.diag_top_lbl.setText(
            f"<b>当前摸底档案：{html.escape(res['tierLabel'])}</b><br/>"
            f"PAT 英语规范审题力：<b>{res['englishScore']} / 100</b> &nbsp;|&nbsp; "
            f"算法与 Python 3 考场实战力：<b>{res['algoScore']} / 100</b>（阶段性训练后可随时重测验收）"
        )
        detail_map = {d["id"]: d for d in res.get("details", [])}
        for q in self.engine.diagnostic["questions"]:
            d = detail_map.get(q["id"])
            lbl = self.quiz_exp_labels[q["id"]]
            if not d:
                lbl.hide()
                continue
            lbl.show()
            ans_letter = ["A", "B", "C", "D"][q["answerIndex"]]
            if d["correct"]:
                lbl.setStyleSheet("background:#dcfce7;color:#15803d;padding:6px 10px;border-radius:6px;")
                lbl.setText(f"✅ 作答正确（{ans_letter}）：{q['explanation']}")
            else:
                lbl.setStyleSheet("background:#fef3c7;color:#b45309;padding:6px 10px;border-radius:6px;")
                lbl.setText(f"❌ 标准答案 {ans_letter}：{q['explanation']}")

    # ================= Global Refresh =================
    def refresh_all(self, keep_editor: bool = False) -> None:
        plan = self.engine.build_adaptive_plan()
        self.sb_countdown.setText(f"距冬考 {plan['daysLeft']} 天 ({plan['examDate']})")
        self.sb_score.setText(f"预期考分：{plan['currentPredictedScore']} → {plan['examDayPredictedScore']} 分")
        self.sb_progress.setText(
            f"已AC：{plan['acCount']}/179 题  |  核心词：{plan['masteredWordsCount']}/{plan['totalCoreWords']}"
        )

        self._render_plan_page(plan)
        if not keep_editor:
            self._refresh_problem_list()
        self._render_word_table()
        self._render_diag_feedback()
