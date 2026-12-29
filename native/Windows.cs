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
    static readonly JavaScriptSerializer Codec = new JavaScriptSerializer();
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

    [STAThread]
    static void Main(string[] args) {
        try {
            Native.SetProcessDPIAware();
            if(args.Length==1 && args[0]=="--check") {
                Reply(new {platform="win32", inputSize=Marshal.SizeOf(typeof(Native.Input)),
                    scan=Native.Build("\u4e2d",0)[0].data.keyboard.scan,
                    extended=Native.Build(" ",37)[0].data.keyboard.flags});
                return;
            }
            var json = Encoding.UTF8.GetString(Convert.FromBase64String(Console.ReadLine()));
            var request = Codec.Deserialize<Request>(json);
            if(request.action=="capture") Share(request);
            else Input(request);
        } catch {
            Reply(new {error="Windows operation failed. Check the interactive desktop and permissions."});
        }
    }
}
