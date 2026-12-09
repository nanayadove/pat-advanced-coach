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
        string entryScript = Path.Combine(appDir, "desktop_app.py");
        if (!File.Exists(entryScript))
        {
            MessageBox.Show(
                "未找到主程序文件 desktop_app.py，请确保 PAT甲级冲刺教练.exe 位于项目根目录。",
                "PAT 甲级冲刺教练",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error
            );
            return 1;
        }

        string[] candidates = new string[]
        {
            @"C:\Python313\pythonw.exe",
            @"C:\Python312\pythonw.exe",
            @"C:\Python311\pythonw.exe",
            "pythonw.exe",
            "python.exe"
        };

        string chosenExe = null;
        foreach (string c in candidates)
        {
            if (Path.IsPathRooted(c))
            {
                if (File.Exists(c))
                {
                    chosenExe = c;
                    break;
                }
            }
            else
            {
                chosenExe = c;
                break;
            }
        }

        try
        {
            ProcessStartInfo psi = new ProcessStartInfo
            {
                FileName = chosenExe,
                Arguments = "\"" + entryScript + "\"",
                WorkingDirectory = appDir,
                UseShellExecute = false,
                CreateNoWindow = true
            };
            Process.Start(psi);
            return 0;
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                "启动 Python 3 + PyQt5 桌面环境失败：\n" + ex.Message +
                "\n\n请先运行：pip install -r requirements.txt",
                "PAT 甲级冲刺教练",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error
            );
            return 2;
        }
    }
}
