using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

public class Request {
    public string action, key, text, button, destination;
    public int x, y, amount, frames, seconds;
    public int count = 1;
    public long window;
    public int pid, id, limit;
    public string title, task;
    public bool vision, primary;
}

sealed class ShareBar : Form {
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams {
        get {
            var cp = base.CreateParams;
            cp.ExStyle |= 0x08000000; // WS_EX_NOACTIVATE
            return cp;
        }
    }
}

static class DesktopHelper {
    static readonly JavaScriptSerializer Codec = new JavaScriptSerializer { MaxJsonLength=10*1024*1024 };
    static readonly Dictionary<string, ushort> Keys = new Dictionary<string, ushort> {
        {"Tab",9}, {"Enter",13}, {"Escape",27}, {"Backspace",8}, {"Space",32},
        {"PageUp",33}, {"PageDown",34}, {"End",35}, {"Home",36}, {"Left",37},
        {"Up",38}, {"Right",39}, {"Down",40}, {"Delete",46}
    };

    static void Reply(object response) {
        Console.WriteLine(Codec.Serialize(response));
        Console.Out.Flush();
    }

    static bool Allow(string prompt) {
        var answer = MessageBox.Show(prompt, "DeskPilot | Allow once?",
            MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2,
            MessageBoxOptions.DefaultDesktopOnly);
        if(answer == DialogResult.Yes) return true;
        Reply(new {error = "Denied"});
        return false;
    }

    static void Share(Request request) {
        if(request.frames < 1 || request.frames > 1200 || request.seconds < 1 || request.seconds > 60)
            throw new ArgumentOutOfRangeException();
        if(!Allow(String.Format("Share your entire primary screen with {0}?\nLimit: {1} frame(s), {2} seconds. Close private windows first.",
                request.destination, request.frames, request.seconds))) return;
        if(request.frames == 1) {
            Reply(new {sharing = true});
            Thread.Sleep(request.seconds * 1000);
            return;
        }
        using(var bar = new ShareBar())
        using(var clock = new System.Windows.Forms.Timer()) {
            bar.Text = "DeskPilot";
            bar.StartPosition = FormStartPosition.Manual;
            bar.Location = new Point(10,10);
            bar.ClientSize = new Size(220,42);
            bar.FormBorderStyle = FormBorderStyle.None;
            bar.TopMost = true;
            var stop = new Button {Text="DeskPilot  |  Stop sharing", Dock=DockStyle.Fill,
                BackColor=Color.DarkRed, ForeColor=Color.White};
            stop.Click += delegate { bar.Close(); };
            bar.Controls.Add(stop);
            clock.Interval = request.seconds * 1000;
            clock.Tick += delegate { bar.Close(); };
            bar.Shown += delegate { clock.Start(); Reply(new {sharing=true}); };
            Application.Run(bar);
        }
    }

    static string AppName(IntPtr window) {
        try {
            uint pid;
            Native.GetWindowThreadProcessId(window,out pid);
            using(var p = Process.GetProcessById((int)pid)) return p.ProcessName;
        } catch { return "unknown application"; }
    }

    static void Input(Request r) {
        var bounds = Screen.PrimaryScreen.Bounds;
        bool pointer = r.action=="click" || r.action=="move" || r.action=="scroll";
        var point = new Point(r.x,r.y);
        if(pointer && !bounds.Contains(point)) {
            Reply(new {error="Outside screen"});
            return;
        }
        var foreground = Native.GetForegroundWindow();
        var target = pointer ? Native.WindowFromPoint(point) : foreground;
        if(target==IntPtr.Zero) { Reply(new {error="No target window"}); return; }
        string prompt;
        switch(r.action) {
            case "click":
                if(r.count<1 || r.count>2 || (r.button!="left" && r.button!="right")) throw new ArgumentException();
                prompt=String.Format("{0} click x{1} at ({2}, {3})?",r.button,r.count,r.x,r.y);
                break;
            case "move": prompt=String.Format("Move pointer to ({0}, {1})?",r.x,r.y); break;
            case "scroll":
                if(r.amount==0 || Math.Abs(r.amount)>10) throw new ArgumentException();
                prompt=String.Format("Scroll {0} by {1} at ({2}, {3})?",r.amount>0?"down":"up",Math.Abs(r.amount),r.x,r.y);
                break;
            case "type_text":
                if(String.IsNullOrEmpty(r.text) || r.text.Length>500) throw new ArgumentException();
                prompt="Insert the following text?\n\n"+r.text;
                break;
            case "press":
                if(!Keys.ContainsKey(r.key)) throw new ArgumentException();
                prompt="Press "+r.key+"?";
                break;
            default: throw new ArgumentException();
        }
        if(!Allow("Target: "+AppName(target)+"\n\n"+prompt)) return;
        Thread.Sleep(250);
        if(Native.GetForegroundWindow()!=foreground ||
            (pointer && (Native.WindowFromPoint(point)!=target || Screen.PrimaryScreen.Bounds!=bounds))) {
            Reply(new {error="Window changed. Focus the target and retry."});
            return;
        }
        foreach(int key in new int[]{1,2,4,16,17,18,91,92}) {
            if(Native.GetAsyncKeyState(key)<0) {
                Reply(new {error="Release mouse buttons and modifier keys"});
                return;
            }
        }
        if(pointer) Native.Pointer(r.x,r.y,r.action,r.button,r.count,r.amount);
        else if(r.action=="press") Native.Type(" ",Keys[r.key]);
        else Native.Type(r.text,0);
        Reply(new {sent=true, width=bounds.Width, height=bounds.Height});
    }

    static void Session(Request start) {
        if(start.limit<2 || start.limit>40 || String.IsNullOrWhiteSpace(start.task) ||
            String.IsNullOrWhiteSpace(start.destination))throw new ArgumentException();
        if(start.primary && (!start.vision || start.window!=0))throw new ArgumentException();
        using(var target=start.primary?WindowTarget.PrimaryScreen():new WindowTarget(start.window,start.pid,start.title)) {
            string app=start.primary?"":AppName(new IntPtr(start.window));
            var zh=System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName=="zh";
            string prompt=zh
                ? "允许模型在以下窗口自动点击、滚动和输入？\n\n"+app+" — "+start.title+
                  "\n\n任务\n"+start.task+"\n\n模型服务\n"+start.destination+
                  (start.vision?"\n发送窗口截图和控件文字。":"\n发送控件文字，截图只在本机预览。")+
                  "\n最多 "+start.limit+" 轮，5 分钟。F8 或切换窗口可停止。请先关闭敏感内容。"
                : "Allow automatic clicks, scrolling and typing in this window?\n\n"+app+" — "+start.title+
                  "\n\nTask\n"+start.task+"\n\nModel destination\n"+start.destination+
                  (start.vision?"\nSends window images and controls.":"\nSends controls. Images stay local.")+
                  "\nUp to "+start.limit+" turns, 5 minutes. F8 or focus change stops. Close private content first.";
            if(start.primary) {
                prompt=zh?
                  "允许自动控制整个主屏并向模型发送整屏截图？\n\n任务\n"+start.task+
                  "\n\n模型服务\n"+start.destination+"\n\n可跨应用点击、输入及滚动。请先关闭隐私内容和通知。最多 "+
                  start.limit+" 轮，5 分钟。允许后请在 12 秒内切到目标应用。按 F8 立即停止。":
                  "Allow automatic cross-window input and sharing of your ENTIRE primary display?\n\nTask\n"+start.task+
                  "\n\nModel destination\n"+start.destination+"\n\nIncludes clicks, typing and scrolling across applications. Close private content and notifications first. Up to "+
                  start.limit+" turns, 5 minutes. Switch to the target within 12 s of accepting. F8 stops.";
            }
            if(!Allow(prompt))return;
            target.Activate();
            using(var bar=new ShareBar())
            using(var clock=new System.Windows.Forms.Timer()){
                var stopped=new CancellationTokenSource();
                var elapsed=Stopwatch.StartNew();
                int ready=0;
                bar.TopMost=true;
                bar.FormBorderStyle=FormBorderStyle.None;
                bar.ShowInTaskbar=false;
                bar.StartPosition=FormStartPosition.Manual;
                var area=Screen.PrimaryScreen.WorkingArea;
                bar.ClientSize=new Size(260,40);
                bar.Location=new Point(area.Right-270,area.Bottom-50);
                var stop=new Button {Text=zh?"请切到目标窗口 · F8 停止":"Focus target · F8 stops",
                    BackColor=Color.DarkRed,ForeColor=Color.White,Dock=DockStyle.Fill};
                bar.Controls.Add(stop);
                stop.Click+=delegate {stopped.Cancel();bar.Close();};
                bar.FormClosing+=delegate {stopped.Cancel();};
                clock.Interval=60;
                clock.Tick+=delegate {
                    if(Native.GetAsyncKeyState(119)<0 || elapsed.Elapsed.TotalSeconds>=300 ||
                        (ready==1&&!target.Active) || (ready==0&&elapsed.Elapsed.TotalSeconds>=12)){
                        stopped.Cancel();bar.Close();return;
                    }
                    if(ready==0&&target.Active&&(!start.primary||elapsed.Elapsed.TotalSeconds>=3)){
                        ready=1;
                        stop.Text=start.primary?(zh?"主屏自动控制中 · 停止 F8":"Full screen  ·  Stop F8"):(zh?"DeskPilot  ·  停止操作  F8":"DeskPilot  ·  Stop task  F8");
                        var worker=new Thread(delegate(){
                            try{
                                int frames=0,inputs=0;
                                Reply(new {granted=true});
                                while(!stopped.IsCancellationRequested){
                                    string line=Console.ReadLine();
                                    if(line==null||stopped.IsCancellationRequested)break;
                                    var data=Encoding.UTF8.GetString(Convert.FromBase64String(line));
                                    var r=Codec.Deserialize<Request>(data);
                                    if(r.action=="inspect"){
                                        if(++frames>start.limit)break;
                                        var shot=target.Inspect();
                                        if(!stopped.IsCancellationRequested)Reply(shot);
                                    }else{
                                        if(++inputs>start.limit*2 || stopped.IsCancellationRequested)break;
                                        ushort key=0;
                                        if(r.action=="press"&&!Keys.TryGetValue(r.key,out key))break;
                                        if(r.id==0&&!start.vision&&(r.action=="click"||r.action=="scroll"||r.action=="move"))break;
                                        target.Send(r.action,r.id,r.x,r.y,r.amount,r.button,r.count,r.text,key);
                                        Reply(new {sent=true});
                                    }
                                }
                            }catch(InvalidOperationException ex){
                                Reply(new {error=ex.Message.StartsWith("Window ")||ex.Message=="Protected field"||
                                    ex.Message=="Input focus changed"||ex.Message=="Target covered or outside window"
                                    ?ex.Message:"Window input unavailable"});
                            }catch {Reply(new {error="Window capture or input unavailable"});}
                            finally {try{bar.BeginInvoke(new Action(bar.Close));}catch{}}
                        });
                        worker.IsBackground=true;
                        worker.SetApartmentState(ApartmentState.MTA);
                        worker.Start();
                    }
                };
                bar.Shown+=delegate {clock.Start();};
                Application.Run(bar);
            }
        }
    }

    [STAThread]
    static void Main(string[] args) {
        try {
            Console.OutputEncoding = new UTF8Encoding(false);
            Native.SetProcessDPIAware();
            if(args.Length==1 && args[0]=="--check") {
                Reply(new {platform="win32", inputSize=Marshal.SizeOf(typeof(Native.Input)),
                    scan=Native.Build("\u4e2d",0)[0].data.keyboard.scan,
                    extended=Native.Build(" ",37)[0].data.keyboard.flags});
                return;
            }
            var json = Encoding.UTF8.GetString(Convert.FromBase64String(Console.ReadLine()));
            var request = Codec.Deserialize<Request>(json);
            if(request.action=="windows") Reply(new { windows=WindowTarget.List() });
            else if(request.action=="session") Session(request);
            else if(request.action=="capture") Share(request);
            else Input(request);
        } catch {
            Reply(new {error="Windows operation failed. Check the interactive desktop and permissions."});
        }
    }
}
