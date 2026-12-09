from __future__ import annotations

from PyQt5.QtCore import QRect, QRegExp, QSize, Qt, pyqtSignal
from PyQt5.QtGui import (
    QColor,
    QFont,
    QPainter,
    QSyntaxHighlighter,
    QTextCharFormat,
    QTextFormat,
)
from PyQt5.QtWidgets import QPlainTextEdit, QTextEdit, QWidget


class PythonHighlighter(QSyntaxHighlighter):
    """Crisp dark-theme Python 3 syntax highlighter for PAT competitive coding."""

    def __init__(self, document) -> None:
        super().__init__(document)
        self.rules = []

        def fmt(color: str, bold: bool = False, italic: bool = False) -> QTextCharFormat:
            f = QTextCharFormat()
            f.setForeground(QColor(color))
            if bold:
                f.setFontWeight(QFont.Bold)
            if italic:
                f.setFontItalic(True)
            return f

        kw_fmt = fmt("#7dd3fc", bold=True)
        keywords = [
            "and", "as", "assert", "break", "class", "continue", "def", "del",
            "elif", "else", "except", "False", "finally", "for", "from", "global",
            "if", "import", "in", "is", "lambda", "None", "nonlocal", "not", "or",
            "pass", "raise", "return", "True", "try", "while", "with", "yield",
        ]
        for w in keywords:
            self.rules.append((QRegExp(rf"\b{w}\b"), kw_fmt))

        builtin_fmt = fmt("#c4b5fd")
        builtins = [
            "abs", "all", "any", "bin", "bool", "chr", "dict", "divmod", "enumerate",
            "filter", "float", "format", "frozenset", "hex", "int", "len", "list",
            "map", "max", "min", "oct", "ord", "pow", "print", "range", "reversed",
            "round", "set", "sorted", "str", "sum", "tuple", "zip",
        ]
        for w in builtins:
            self.rules.append((QRegExp(rf"\b{w}\b"), builtin_fmt))

        self.rules.append((QRegExp(r"\bdef\s+([A-Za-z_][A-Za-z0-9_]*)"), fmt("#fde047", bold=True)))
        self.rules.append((QRegExp(r"\b[0-9]+(\.[0-9]+)?\b"), fmt("#fda4af")))
        self.rules.append((QRegExp(r'"[^"\\]*(\\.[^"\\]*)*"'), fmt("#86efac")))
        self.rules.append((QRegExp(r"'[^'\\]*(\\.[^'\\]*)*'"), fmt("#86efac")))
        self.rules.append((QRegExp(r"#[^\n]*"), fmt("#94a3b8", italic=True)))

    def highlightBlock(self, text: str) -> None:
        for pattern, char_format in self.rules:
            idx = pattern.indexIn(text)
            while idx >= 0:
                length = pattern.matchedLength()
                self.setFormat(idx, length, char_format)
                idx = pattern.indexIn(text, idx + max(1, length))


class _LineNumberArea(QWidget):
    def __init__(self, editor: "PythonCodeEditor") -> None:
        super().__init__(editor)
        self._editor = editor

    def sizeHint(self) -> QSize:
        return QSize(self._editor.line_number_area_width(), 0)

    def paintEvent(self, event) -> None:
        self._editor.line_number_area_paint_event(event)


class PythonCodeEditor(QPlainTextEdit):
    """Python 3 code editor with line numbers, 4-space indentation, and Ctrl+Enter run signal."""

    runRequested = pyqtSignal()

    def __init__(self, parent=None) -> None:
        super().__init__(parent)
        font = QFont("Cascadia Code", 10)
        font.setStyleHint(QFont.Monospace)
        self.setFont(font)
        self.setLineWrapMode(QPlainTextEdit.NoWrap)
        self.setStyleSheet(
            """
            QPlainTextEdit {
                background-color: #0f172a;
                color: #f8fafc;
                border: 1px solid #334155;
                border-radius: 8px;
                selection-background-color: #1d4ed8;
            }
            """
        )
        self._line_area = _LineNumberArea(self)
        self._highlighter = PythonHighlighter(self.document())

        self.blockCountChanged.connect(self._update_line_area_width)
        self.updateRequest.connect(self._update_line_area)
        self.cursorPositionChanged.connect(self._highlight_current_line)
        self._update_line_area_width(0)
        self._highlight_current_line()

    def line_number_area_width(self) -> int:
        digits = max(2, len(str(max(1, self.blockCount()))))
        return 14 + self.fontMetrics().horizontalAdvance("9") * digits

    def _update_line_area_width(self, _) -> None:
        self.setViewportMargins(self.line_number_area_width(), 0, 0, 0)

    def _update_line_area(self, rect: QRect, dy: int) -> None:
        if dy:
            self._line_area.scroll(0, dy)
        else:
            self._line_area.update(0, rect.y(), self._line_area.width(), rect.height())
        if rect.contains(self.viewport().rect()):
            self._update_line_area_width(0)

    def resizeEvent(self, event) -> None:
        super().resizeEvent(event)
        cr = self.contentsRect()
        self._line_area.setGeometry(QRect(cr.left(), cr.top(), self.line_number_area_width(), cr.height()))

    def _highlight_current_line(self) -> None:
        sel = QTextEdit.ExtraSelection()
        sel.format.setBackground(QColor("#1e293b"))
        sel.format.setProperty(QTextFormat.FullWidthSelection, True)
        sel.cursor = self.textCursor()
        sel.cursor.clearSelection()
        self.setExtraSelections([sel])

    def line_number_area_paint_event(self, event) -> None:
        painter = QPainter(self._line_area)
        painter.fillRect(event.rect(), QColor("#0b1120"))
        block = self.firstVisibleBlock()
        block_num = block.blockNumber()
        top = round(self.blockBoundingGeometry(block).translated(self.contentOffset()).top())
        bottom = top + round(self.blockBoundingRect(block).height())

        painter.setPen(QColor("#64748b"))
        while block.isValid() and top <= event.rect().bottom():
            if block.isVisible() and bottom >= event.rect().top():
                painter.drawText(
                    0,
                    top,
                    self._line_area.width() - 6,
                    self.fontMetrics().height(),
                    Qt.AlignRight,
                    str(block_num + 1),
                )
            block = block.next()
            top = bottom
            bottom = top + round(self.blockBoundingRect(block).height())
            block_num += 1

    def keyPressEvent(self, event) -> None:
        if (event.modifiers() & Qt.ControlModifier) and event.key() in (Qt.Key_Return, Qt.Key_Enter):
            self.runRequested.emit()
            return
        if event.key() == Qt.Key_Tab and not (event.modifiers() & Qt.ShiftModifier):
            self.insertPlainText("    ")
            return
        if event.key() in (Qt.Key_Return, Qt.Key_Enter):
            cursor = self.textCursor()
            line_text = cursor.block().text()
            indent = len(line_text) - len(line_text.lstrip(" "))
            if line_text.rstrip().endswith(":"):
                indent += 4
            super().keyPressEvent(event)
            self.insertPlainText(" " * indent)
            return
        super().keyPressEvent(event)
