// Fixture for the temporary Windows VM only. The production consent helper
// does not contain a test or approval bypass. Exercise the event adapter on
// this process's own TextBox and refuse to act if another app has focus.
using System;
using System.Drawing;
using System.Diagnostics;
using System.Collections;
using System.Linq;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

static class WindowsFixture {
    static Form form;
    static TextBox editor;
    static bool clicked;
    static bool useModel;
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

    static int FindEditor(object observation,string expected) {
        var type=observation.GetType();
        var image=Convert.FromBase64String((string)type.GetProperty("data").GetValue(observation,null));
        if(image.Length<100 || image[0]!=255 || image[1]!=216)throw new Exception("Expected window JPEG");
        foreach(var el in (IEnumerable)type.GetProperty("elements").GetValue(observation,null)){
            var kind=(string)el.GetType().GetProperty("kind").GetValue(el,null);
            if(kind=="Edit"){
                var value=(string)el.GetType().GetProperty("value").GetValue(el,null);
                if(value.TrimEnd('\r','\n')!=expected)throw new Exception("Editor value missing from observation");
                return (int)el.GetType().GetProperty("id").GetValue(el,null);
            }
            Console.Error.WriteLine("Other control in fixture: "+kind);
        }
        throw new Exception("No accessible editor on the fixture window");
    }

    // Optional real-model run. Keep the transport local to this test executable.
    // No model action is allowed outside the fixture's single empty text box.
    static async Task ModelRun(WindowTarget.Entry mine,Point point) {
        var codec=new JavaScriptSerializer();
        clicked=false;
        editor.Clear();
        int id=0;
        bool typed=false;
        using(var target=new WindowTarget(mine.window,mine.pid,mine.title)){
            Console.WriteLine("model-ready");
            for(int turn=0;turn<16;turn++){
                string line=await Task.Run(()=>Console.ReadLine());
                if(line==null)throw new Exception("Model test disconnected");
                var action=codec.Deserialize<Request>(line);
                AssertTarget(point);
                if(action.action=="inspect"){
                    var frame=await Task.Run(()=>target.Inspect());
                    id=FindEditor(frame,editor.Text);
                    Console.WriteLine(codec.Serialize(frame));
                    continue;
                }
                if(action.action=="done"){
                    if(!clicked||!typed||editor.Text!="Tea")throw new Exception("Model did not complete the task");
                    return;
                }
                if(action.action=="click"&&!clicked&&id>0&&action.id==id){
                    await Task.Run(()=>target.Send(action.action,id,0,0,0,null,1,null,0));
                    for(int i=0;i<30&&!clicked;i++)await Task.Delay(50);
                    if(!clicked||!editor.Focused)throw new Exception("No model click received");
                } else if(action.action=="type_text"&&clicked&&editor.Focused&&!typed&&action.text=="Tea"){
                    await Task.Run(()=>target.Send(action.action,0,0,0,0,null,1,action.text,0));
                    await ExpectText("Tea");
                    typed=true;
                } else throw new Exception("Model requested an unexpected operation");
                Console.WriteLine(codec.Serialize(new {sent=true}));
            }
            throw new Exception("Model did not finish");
        }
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
            editor.Clear();
            clicked=false;
            var mine=WindowTarget.List().Single(w=>w.pid==Process.GetCurrentProcess().Id && w.title==form.Text);
            using(var scoped=new WindowTarget(mine.window,mine.pid,mine.title)) {
                int id=await Task.Run(()=>FindEditor(scoped.Inspect(),""));
                AssertTarget(point);
                await Task.Run(()=>scoped.Send("click",id,0,0,0,null,1,null,0));
                await Task.Delay(200);
                if(!clicked)throw new Exception("Window-scoped click not received");
                await Task.Run(()=>scoped.Send("type_text",0,0,0,0,null,1,"Tea\u8336",0));
                await ExpectText("Tea\u8336");
                await Task.Run(()=>FindEditor(scoped.Inspect(),"Tea\u8336"));
                form.Left+=10;
                try {
                    await Task.Run(()=>scoped.Send("press",0,0,0,0,null,1,null,8));
                    throw new Exception("A moved target must be rejected");
                } catch(InvalidOperationException){}
                await ExpectText("Tea\u8336");
            }
            // The VM is disposable. Keep the primary frame in memory and
            // only touch a point verified to belong to our own TextBox.
            point=editor.PointToScreen(new Point(38,24));
            AssertTarget(point);
            clicked=false;
            using(var primary=WindowTarget.PrimaryScreen()){
                var shot=await Task.Run(()=>primary.Inspect());
                int w=(int)shot.GetType().GetProperty("width").GetValue(shot,null);
                int h=(int)shot.GetType().GetProperty("height").GetValue(shot,null);
                var display=Screen.PrimaryScreen.Bounds;
                int x=point.X*w/display.Width;
                int y=point.Y*h/display.Height;
                AssertTarget(new Point((int)(x*(double)display.Width/w),(int)(y*(double)display.Height/h)));
                await Task.Run(()=>primary.Send("click",0,x,y,0,"left",1,null,0));
                await Task.Delay(200);
                if(!clicked)throw new Exception("Primary-screen click not received");
            }
            if(useModel)await ModelRun(mine,point);
            Console.WriteLine("verified");
            Environment.ExitCode=0;
        } catch(Exception ex) {
            Console.Error.WriteLine(ex.ToString());
        }
        form.Close();
    }

    [STAThread]
    static int Main(string[] args) {
        if(Environment.GetEnvironmentVariable("GITHUB_ACTIONS")!="true" ||
           Environment.GetEnvironmentVariable("RUNNER_ENVIRONMENT")!="github-hosted") return 2;
        Environment.ExitCode=1;
        useModel=args.Length==1&&args[0]=="--model";
        Console.OutputEncoding=new System.Text.UTF8Encoding(false);
        Native.SetProcessDPIAware();
        using(form=new Form()){
            form.Text="DeskPilot CI fixture";
            form.StartPosition=FormStartPosition.CenterScreen;
            form.TopMost=true;
            form.ClientSize=new Size(460,190);
            editor=new TextBox {Multiline=true, Dock=DockStyle.Fill, AccessibleName="Task"};
            editor.MouseClick += delegate {clicked=true;};
            form.Controls.Add(editor);
            form.Shown+=Exercise;
            Application.Run(form);
        }
        return Environment.ExitCode;
    }
}
