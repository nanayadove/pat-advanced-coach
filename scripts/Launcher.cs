using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

internal static class PatCoachLauncher
{
    [STAThread]
    private static int Main(string[] args)
    {
        string appDir = AppDomain.CurrentDomain.BaseDirectory;
        string electronExe = Path.Combine(appDir, "node_modules", "electron", "dist", "electron.exe");
        string mainCjs = Path.Combine(appDir, "electron", "main.cjs");
        string distHtml = Path.Combine(appDir, "dist", "index.html");

        if (!File.Exists(mainCjs))
        {
            MessageBox.Show(
                "未找到主程序文件 electron\\main.cjs，请确保 PAT甲级冲刺教练.exe 位于项目根目录。",
                "PAT 甲级冲刺教练 Studio v3.0",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error
            );
            return 1;
        }

        if (!File.Exists(electronExe))
        {
            MessageBox.Show(
                "未检测到本地 Electron 桌面引擎 (node_modules\\electron\\dist\\electron.exe)。\n\n请先在项目目录执行：\npnpm install",
                "PAT 甲级冲刺教练 Studio v3.0",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning
            );
            return 2;
        }

        if (!File.Exists(distHtml))
        {
            MessageBox.Show(
                "未检测到前端构建产物 dist\\index.html。\n\n请先在项目目录执行：\npnpm run build",
                "PAT 甲级冲刺教练 Studio v3.0",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning
            );
            return 3;
        }

        try
        {
            ProcessStartInfo psi = new ProcessStartInfo
            {
                FileName = electronExe,
                Arguments = ".",
                WorkingDirectory = appDir,
                UseShellExecute = false,
                CreateNoWindow = true
            };
            psi.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");
            Process.Start(psi);
            return 0;
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                "启动 PAT 甲级冲刺教练 (Electron + React + TypeScript) 失败：\n" + ex.Message,
                "PAT 甲级冲刺教练 Studio v3.0",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error
            );
            return 4;
        }
    }
}
