from __future__ import annotations

from typing import Callable, Dict, List

from PyQt5.QtCore import Qt, QTimer
from PyQt5.QtWidgets import (
    QComboBox,
    QFrame,
    QHBoxLayout,
    QLabel,
    QPushButton,
    QVBoxLayout,
    QWidget,
)

from .engine import PatCoachEngine


class FloatingStudyHud(QWidget):
    """Always-on-top desktop companion HUD: PAT exam timer + unmastered English term flashcards."""

    def __init__(self, engine: PatCoachEngine, on_word_toggled: Callable[[], None]) -> None:
        super().__init__(None, Qt.Window | Qt.WindowStaysOnTopHint | Qt.Tool)
        self.engine = engine
        self.on_word_toggled = on_word_toggled
        self.setWindowTitle("PAT 置顶伴学浮窗 · 限时计时 & 高频词闪卡")
        self.setFixedWidth(380)

        self._remaining_sec = 38 * 60
        self._running = False
        self._word_idx = 0

        self._timer = QTimer(self)
        self._timer.setInterval(1000)
        self._timer.timeout.connect(self._tick)

        self._build_ui()
        self.refresh_card()

    def _build_ui(self) -> None:
        self.setStyleSheet(
            """
            QWidget {
                background-color: #0f172a;
                color: #f8fafc;
                font-family: 'Microsoft YaHei UI', 'PingFang SC', sans-serif;
            }
            QFrame#CardBox {
                background-color: #1e293b;
                border: 1px solid #334155;
                border-radius: 10px;
            }
            QPushButton {
                background-color: #1e293b;
                color: #e2e8f0;
                border: 1px solid #475569;
                border-radius: 6px;
                padding: 5px 10px;
                font-weight: 600;
            }
            QPushButton:hover {
                background-color: #334155;
            }
            QPushButton#PrimaryBtn {
                background-color: #2563eb;
                border-color: #2563eb;
                color: #ffffff;
            }
            QPushButton#OkBtn {
                background-color: #16a34a;
                border-color: #16a34a;
                color: #ffffff;
            }
            QComboBox {
                background-color: #1e293b;
                color: #f8fafc;
                border: 1px solid #475569;
                border-radius: 6px;
                padding: 4px 8px;
            }
            """
        )
        root = QVBoxLayout(self)
        root.setContentsMargins(12, 12, 12, 12)
        root.setSpacing(10)

        # Timer section
        top_row = QHBoxLayout()
        self.preset_cb = QComboBox()
        self.presets = [
            ("25分中坚题限时 (38:00)", 38 * 60),
            ("20分送分题限时 (18:00)", 18 * 60),
            ("30分压轴题限时 (50:00)", 50 * 60),
            ("开场4题英文审题 (15:00)", 15 * 60),
            ("3h全真套卷模考 (180:00)", 180 * 60),
        ]
        for label, _ in self.presets:
            self.preset_cb.addItem(label)
        self.preset_cb.currentIndexChanged.connect(self._on_preset_changed)

        self.time_lbl = QLabel("38:00")
        self.time_lbl.setStyleSheet("font-size: 22px; font-weight: 800; color: #38bdf8; font-family: Consolas;")
        top_row.addWidget(self.preset_cb, 1)
        top_row.addWidget(self.time_lbl)
        root.addLayout(top_row)

        btn_row = QHBoxLayout()
        self.start_btn = QPushButton("▶ 开始计时")
        self.start_btn.setObjectName("PrimaryBtn")
        self.start_btn.clicked.connect(self._toggle_timer)
        reset_btn = QPushButton("重置")
        reset_btn.clicked.connect(self._reset_timer)
        btn_row.addWidget(self.start_btn, 1)
        btn_row.addWidget(reset_btn)
        root.addLayout(btn_row)

        # Flashcard section
        card = QFrame()
        card.setObjectName("CardBox")
        cl = QVBoxLayout(card)
        cl.setContentsMargins(12, 10, 12, 10)
        cl.setSpacing(6)

        self.word_head = QLabel("")
        self.word_head.setStyleSheet("font-size: 17px; font-weight: 800; color: #fde047; background: transparent;")
        self.word_meaning = QLabel("")
        self.word_meaning.setWordWrap(True)
        self.word_meaning.setStyleSheet("font-size: 13.5px; font-weight: 600; color: #f8fafc; background: transparent;")
        self.word_tip = QLabel("")
        self.word_tip.setWordWrap(True)
        self.word_tip.setStyleSheet("font-size: 12px; color: #94a3b8; background: transparent;")

        cl.addWidget(self.word_head)
        cl.addWidget(self.word_meaning)
        cl.addWidget(self.word_tip)

        f_btns = QHBoxLayout()
        prev_btn = QPushButton("← 上一词")
        prev_btn.clicked.connect(lambda: self._step_word(-1))
        self.master_btn = QPushButton("✓ 标记掌握")
        self.master_btn.setObjectName("OkBtn")
        self.master_btn.clicked.connect(self._mark_current_word)
        next_btn = QPushButton("下一词 →")
        next_btn.clicked.connect(lambda: self._step_word(1))
        f_btns.addWidget(prev_btn)
        f_btns.addWidget(self.master_btn, 1)
        f_btns.addWidget(next_btn)
        cl.addLayout(f_btns)

        root.addWidget(card)

    def _pool(self) -> List[Dict]:
        mastered = set(self.engine.user_state.get("masteredWords", []))
        unmastered = [w for w in self.engine.all_words if w["word"] not in mastered]
        return unmastered if unmastered else self.engine.all_words

    def refresh_card(self) -> None:
        pool = self._pool()
        if not pool:
            return
        self._word_idx %= len(pool)
        w = pool[self._word_idx]
        mastered = w["word"] in set(self.engine.user_state.get("masteredWords", []))
        self.word_head.setText(f"{w['word']}   ({self._word_idx + 1}/{len(pool)})")
        self.word_meaning.setText(f"{w['meaningZh']}  [真题出现 {w['corpusCount']} 次]")
        self.word_tip.setText(f"考场映射：{w['examTip']}")
        self.master_btn.setText("✓ 已掌握 (点击撤销)" if mastered else "✓ 标记已掌握")

    def _step_word(self, delta: int) -> None:
        self._word_idx += delta
        self.refresh_card()

    def _mark_current_word(self) -> None:
        pool = self._pool()
        if not pool:
            return
        w = pool[self._word_idx % len(pool)]
        self.engine.toggle_word_mastered(w["word"])
        self.refresh_card()
        self.on_word_toggled()

    def _on_preset_changed(self, idx: int) -> None:
        self._running = False
        self._timer.stop()
        self.start_btn.setText("▶ 开始计时")
        self._remaining_sec = self.presets[idx][1]
        self._render_time()

    def _toggle_timer(self) -> None:
        if self._running:
            self._running = False
            self._timer.stop()
            self.start_btn.setText("▶ 继续计时")
        else:
            self._running = True
            self._timer.start()
            self.start_btn.setText("⏸ 暂停")

    def _reset_timer(self) -> None:
        self._on_preset_changed(self.preset_cb.currentIndex())

    def _tick(self) -> None:
        if self._remaining_sec > 0:
            self._remaining_sec -= 1
            self._render_time()
        else:
            self._timer.stop()
            self._running = False
            self.start_btn.setText("⏰ 时间到！")
            self.time_lbl.setStyleSheet("font-size: 22px; font-weight: 800; color: #f87171; font-family: Consolas;")

    def _render_time(self) -> None:
        m, s = divmod(self._remaining_sec, 60)
        h_part, m_part = divmod(m, 60)
        txt = f"{h_part:02d}:{m_part:02d}:{s:02d}" if h_part else f"{m_part:02d}:{s:02d}"
        self.time_lbl.setText(txt)
        color = "#f87171" if self._remaining_sec <= 180 else "#38bdf8"
        self.time_lbl.setStyleSheet(f"font-size: 22px; font-weight: 800; color: {color}; font-family: Consolas;")
