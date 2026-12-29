// Fixture for the temporary Windows VM only. The production consent helper
// does not contain a test or approval bypass. Exercise the event adapter on
// this process's own TextBox and refuse to act if another app has focus.
using System;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

static class WindowsFixture {
    static Form form;
    static TextBox editor;
    static bool clicked;
    static async Task ExpectText(string expected) {
        for(int i=0; i<40; i++) {
            await Task.Delay(50);
            if(editor.Text==expected) return;
        }
        var units=Array.ConvertAll(editor.Text.ToCharArray(),ch=>((int)ch).ToString("X4"));
        throw new Exception("Unexpected fixture text, UTF-16 code units: "+String.Join(",",units));
    }

    static void AssertTarget(Point point) {
        if(Native.GetForegroundWindow()!=form.Handle ||
           Native.WindowFromPoint(point)!=editor.Handle)
            throw new Exception("Fixture is not in the foreground");
    }

    static async void Exercise(object sender,EventArgs args) {
        try {
            form.Activate();
            await Task.Delay(800);
            Point point=editor.PointToScreen(new Point(36,20));
            AssertTarget(point);
            Console.WriteLine("ready");
            Console.Out.Flush();
            var input=Task.Run(()=>Console.ReadLine());
            if(await Task.WhenAny(input,Task.Delay(15000))!=input || input.Result!="captured")
                throw new Exception("Fixture capture not confirmed");
            AssertTarget(point);
            Native.Pointer(point.X,point.Y,"click","left",1,0);
            await Task.Delay(250);
            if(!clicked || !editor.Focused) throw new Exception("No TextBox click received");
            AssertTarget(point);
            // Keep the application's message pump independent of the sender.
            await Task.Run(()=>Native.Type("A\u4e2dB",0));
            await ExpectText("A\u4e2dB");
            AssertTarget(point);
            await Task.Run(()=>Native.Type(" ",8));
            await ExpectText("A\u4e2d");
            Console.WriteLine("verified");
            Environment.ExitCode=0;
        } catch(Exception ex) {
            Console.Error.WriteLine(ex.Message);
        }
        form.Close();
    }

    [STAThread]
    static int Main() {
        if(Environment.GetEnvironmentVariable("GITHUB_ACTIONS")!="true" ||
           Environment.GetEnvironmentVariable("RUNNER_ENVIRONMENT")!="github-hosted") return 2;
        Environment.ExitCode=1;
        Native.SetProcessDPIAware();
        using(form=new Form()){
            form.Text="DeskPilot CI fixture";
            form.StartPosition=FormStartPosition.CenterScreen;
            form.TopMost=true;
            form.ClientSize=new Size(460,190);
            editor=new TextBox {Multiline=true, Dock=DockStyle.Fill};
            editor.MouseClick += delegate {clicked=true;};
            form.Controls.Add(editor);
            form.Shown+=Exercise;
            Application.Run(form);
        }
        return Environment.ExitCode;
    }
}
