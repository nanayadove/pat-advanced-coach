#!/usr/bin/env python3
"""
PAT 甲级 2026 冬考冲刺教练 · Python 3 独立桌面端主程序
运行方式:
  1. Windows 双击 `PAT甲级冲刺教练.exe` (原生无黑框 GUI 启动)
  2. 或命令行执行 `python desktop_app.py`
"""
from __future__ import annotations

import argparse
import ctypes
import sys
from pathlib import Path

from PyQt5.QtCore import Qt, QTimer
from PyQt5.QtWidgets import QApplication

from pat_coach_desktop.engine import ROOT_DIR, PatCoachEngine
from pat_coach_desktop.main_window import PatCoachMainWindow


def main() -> int:
    parser = argparse.ArgumentParser(description="PAT Advanced Level (Python 3) Standalone Desktop Coach")
    parser.add_argument(
        "--capture-preview",
        type=str,
        default="",
        help="Render the real desktop UI, capture a PNG preview to the given path, and exit cleanly.",
    )
    args = parser.parse_args()

    # Bind Windows Taskbar AppUserModelID so the custom app.ico displays cleanly on the taskbar
    if sys.platform == "win32":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("nanayadove.pat.advanced.coach.v2")
        except Exception:
            pass

    QApplication.setAttribute(Qt.AA_EnableHighDpiScaling, True)
    QApplication.setAttribute(Qt.AA_UseHighDpiPixmaps, True)

    app = QApplication(sys.argv)
    app.setApplicationName("PAT 甲级冲刺教练")

    engine = PatCoachEngine(ROOT_DIR)
    win = PatCoachMainWindow(engine)
    win.show()

    if args.capture_preview:
        out_path = Path(args.capture_preview)
        out_path.parent.mkdir(parents=True, exist_ok=True)

        def _do_capture() -> None:
            app.processEvents()
            win.grab().save(str(out_path), "PNG")
            # Also capture Focused Problem Sandbox tab for README showcase
            win.open_problem_focused("1001", collapse_library=True)
            app.processEvents()
            sandbox_out = out_path.with_name(out_path.stem + "_sandbox.png")
            win.grab().save(str(sandbox_out), "PNG")
            if win.tray:
                win.tray.hide()
            app.quit()

        QTimer.singleShot(450, _do_capture)

    return app.exec_()


if __name__ == "__main__":
    raise SystemExit(main())
