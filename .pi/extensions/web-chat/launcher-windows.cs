using System;
using System.Configuration;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal sealed class WorkbenchLauncher : Form
{
    private readonly Label status;
    private readonly Button browserButton;
    private Process service;
    private string startupError;
    private bool ready;
    private bool quitting;
    private bool mayClose;

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool first;
        using (var instance = new Mutex(true, @"Local\PiWorkbenchLauncher", out first))
        {
            if (first) Application.Run(new WorkbenchLauncher());
            else OpenBrowser();
        }
    }

    private WorkbenchLauncher()
    {
        Text = "Pi 工作台";
        ClientSize = new Size(390, 120);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.Dpi;

        status = new Label { Text = "正在启动工作台…", AutoSize = true, Location = new Point(16, 18) };
        browserButton = new Button { Text = "在浏览器中打开", Enabled = false, Bounds = new Rectangle(16, 62, 164, 34) };
        var quitButton = new Button { Text = "退出工作台", Bounds = new Rectangle(190, 62, 138, 34) };
        browserButton.Click += delegate { OpenBrowserAsync(); };
        quitButton.Click += delegate { Close(); };
        Controls.AddRange(new Control[] { status, browserButton, quitButton });
        Shown += delegate { StartService(); };
    }

    private static ProcessStartInfo StartInfo(string mode)
    {
        var settings = ConfigurationManager.AppSettings;
        var node = settings["PiNode"];
        var script = settings["PiWorkspaceScript"];
        var project = settings["PiProjectDirectory"];
        var cli = settings["PiCLI"];
        if (!File.Exists(node) || !File.Exists(script) || !Directory.Exists(project) || !File.Exists(cli))
            throw new InvalidOperationException("启动器路径已失效，请从项目目录重新安装。");

        var info = new ProcessStartInfo(node, Quote(script) + " " + mode + (mode == "app" ? " " + Quote(cli) : ""));
        info.WorkingDirectory = project;
        info.UseShellExecute = false;
        info.CreateNoWindow = true;
        info.EnvironmentVariables["PATH"] = settings["PiPath"] ?? "";
        if (!String.IsNullOrEmpty(settings["PiAgentDirectory"]))
            info.EnvironmentVariables["PI_CODING_AGENT_DIR"] = settings["PiAgentDirectory"];
        return info;
    }

    private static string Quote(string value)
    {
        // These are Windows file paths, which cannot contain quotes. Double any trailing backslashes.
        var trimmed = value.TrimEnd('\\');
        return "\"" + trimmed + new string('\\', 2 * (value.Length - trimmed.Length)) + "\"";
    }

    private void StartService()
    {
        try
        {
            var info = StartInfo("app");
            info.RedirectStandardInput = true;
            info.RedirectStandardOutput = true;
            info.StandardOutputEncoding = Encoding.UTF8;
            var child = new Process { StartInfo = info };
            child.OutputDataReceived += (_, record) => {
                if (record.Data != null) OnUiThread(() => Receive(record.Data));
            };
            child.Exited += delegate {
                // Process exit can arrive before the last line of startup output.
                child.WaitForExit();
                OnUiThread(ServiceExited);
            };
            child.Start();
            service = child;
            child.BeginOutputReadLine();
            child.EnableRaisingEvents = true;
        }
        catch (Exception error)
        {
            if (service != null) service.StandardInput.Close();
            ShowError(error.Message);
            mayClose = true;
            Close();
        }
    }

    private void Receive(string line)
    {
        if (quitting) return;
        if (line == "PI_WORKSPACE_READY" && !ready)
        {
            ready = true;
            status.Text = "工作台正在运行：localhost:3142";
            browserButton.Enabled = true;
            OpenBrowserAsync();
        }
        else if (line.StartsWith("PI_WORKSPACE_ERROR:", StringComparison.Ordinal))
        {
            try { startupError = new JavaScriptSerializer().Deserialize<string>(line.Substring("PI_WORKSPACE_ERROR:".Length)); }
            catch (ArgumentException) { /* Keep the default startup error. */ }
            catch (InvalidOperationException) { /* Keep the default startup error. */ }
        }
    }

    private void OnUiThread(Action action)
    {
        // Windows can dispose the window while a redirected output callback is pending.
        try { BeginInvoke(action); }
        catch (InvalidOperationException) { }
    }

    private static void OpenBrowserAsync()
    {
        ThreadPool.QueueUserWorkItem(delegate { OpenBrowser(); });
    }

    private static void OpenBrowser()
    {
        try
        {
            using (var browser = Process.Start(StartInfo("link")))
            {
                browser.WaitForExit();
                if (browser.ExitCode != 0) ShowError("未能打开浏览器。请确认工作台已启动，或重试「在浏览器中打开」。");
            }
        }
        catch (Exception error) { ShowError(error.Message); }
    }

    protected override void OnFormClosing(FormClosingEventArgs args)
    {
        base.OnFormClosing(args);
        if (mayClose || service == null || args.CloseReason == CloseReason.WindowsShutDown) return;
        args.Cancel = true;
        if (quitting) return;
        if (ready && MessageBox.Show(this, "退出会停止正在运行的会话。已保存的历史不会被删除。", "退出 Pi 工作台？",
            MessageBoxButtons.OKCancel, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.OK) return;
        if (service == null) return;
        quitting = true;
        status.Text = "正在关闭工作台…";
        browserButton.Enabled = false;
        // EOF is also delivered when Windows closes the launcher's process handles.
        service.StandardInput.Close();
    }

    private void ServiceExited()
    {
        service.Dispose();
        service = null;
        if (!quitting) ShowError(startupError ?? (ready ? "本地服务已停止，请重新打开工作台。" : "无法启动工作台，请确认 3142 端口空闲且项目可用。"));
        mayClose = true;
        Close();
    }

    private static void ShowError(string message)
    {
        MessageBox.Show(message, "Pi 工作台", MessageBoxButtons.OK, MessageBoxIcon.Warning);
    }
}
