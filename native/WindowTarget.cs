using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Automation;
using System.Windows.Forms;

// One selected root window. Do not fall back to a monitor capture or to
// whatever happens to have focus when the model finishes reasoning.
public sealed class WindowTarget : IDisposable {
    delegate bool EnumProc(IntPtr window, IntPtr unused);
    [StructLayout(LayoutKind.Sequential)]
    struct Bounds { public int left, top, right, bottom; }
    [StructLayout(LayoutKind.Sequential)]
    struct GuiInfo {
        public int size, flags;
        public IntPtr active, focus, capture, menuOwner, moveSize, caret;
        public Bounds caretBounds;
    }
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr arg);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, EnumProc cb, IntPtr arg);
    [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint threadId, ref GuiInfo info);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Bounds bounds);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder name, int length);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr window);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Bounds bounds);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window, ref Point point);
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr window, IntPtr target, uint flags);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, uint kind);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder title, int length);

    static readonly HashSet<string> Excluded = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
        "cmd","powershell","pwsh","WindowsTerminal","conhost","OpenConsole","regedit","Taskmgr",
        "CredentialUIBroker","consent","LogonUI","LockApp","SecurityHealthSystray","SecHealthUI",
        "KeePass","KeePassXC","1Password","Bitwarden","DeskPilot"
    };
    static readonly HashSet<string> Interactive = new HashSet<string> {
        "Button","Edit","ComboBox","Hyperlink","CheckBox","ListItem","RadioButton","TabItem","MenuItem","TreeItem","Document","SplitButton"
    };
    readonly IntPtr window;
    readonly int pid;
    readonly bool primary;
    IntPtr observedForeground;
    Rectangle bounds;
    double scaleX, scaleY;
    readonly List<Point> points=new List<Point>();
    readonly List<string> kinds=new List<string>();
    Bitmap previous;
    int[] focus;
    bool needsObservation=true;
    bool allowEdit=false;

    public class Entry {
        public long window;
        public int pid;
        public string app, title;
    }

    static Entry Describe(IntPtr handle) {
        if(handle==IntPtr.Zero || !IsWindowVisible(handle) || IsIconic(handle) || !IsWindowEnabled(handle)
            || GetAncestor(handle,2)!=handle) return null;
        var text=new StringBuilder(512);
        if(GetWindowText(handle,text,text.Capacity)==0) return null;
        var title=text.ToString();
        if(title.IndexOf("DeskPilot Local",StringComparison.OrdinalIgnoreCase)>=0) return null;
        uint id;
        Native.GetWindowThreadProcessId(handle,out id);
        try {
            using(var proc=Process.GetProcessById((int)id)) {
                string name=proc.ProcessName;
                if(Excluded.Contains(name))return null;
                return new Entry {window=handle.ToInt64(),pid=(int)id,app=name,title=title};
            }
        } catch {return null;}
    }

    public static List<Entry> List() {
        var entries=new List<Entry>();
        EnumWindows(delegate(IntPtr handle,IntPtr unused) {
            var item=Describe(handle);
            if(item!=null) entries.Add(item);
            return entries.Count<120;
        },IntPtr.Zero);
        return entries;
    }

    public WindowTarget(long id,int process,string title) {
        window=new IntPtr(id);
        pid=process;
        var item=Describe(window);
        if(item==null || item.pid!=pid || item.title!=title)throw new InvalidOperationException("Choose a window again");
    }
    // The caller must present the separate whole-screen consent prompt.
    private WindowTarget() {primary=true;}
    public static WindowTarget PrimaryScreen(){return new WindowTarget();}

    static bool AllowedRoot(IntPtr root) {
        if(root==IntPtr.Zero || !IsWindowVisible(root) || IsIconic(root))return false;
        var title=new StringBuilder(512);
        GetWindowText(root,title,title.Capacity);
        if(title.ToString().IndexOf("DeskPilot Local",StringComparison.OrdinalIgnoreCase)>=0)return false;
        uint id;
        Native.GetWindowThreadProcessId(root,out id);
        try {
            using(var proc=Process.GetProcessById((int)id)){
                return !Excluded.Contains(proc.ProcessName);
            }
        }catch{return false;}
    }

    public bool Active {
        get {
            if(primary)return AllowedRoot(Native.GetForegroundWindow());
            uint id;
            Native.GetWindowThreadProcessId(window,out id);
            return id==pid && Native.GetForegroundWindow()==window && IsWindowVisible(window)
                && !IsIconic(window) && IsWindowEnabled(window);
        }
    }
    public void Activate(){ if(!primary)SetForegroundWindow(window); }

    Rectangle Current() {
        if(primary) {
            Rectangle area=Screen.PrimaryScreen.Bounds;
            if(!Active || area.Width<1 || area.Height<1 || ((long)area.Width)*area.Height>16777216)
                throw new InvalidOperationException("Window not available for desktop input");
            return area;
        }
        Bounds rect;
        var point=new Point(0,0);
        var item=Describe(window);
        if(!Active || item==null || item.pid!=pid || !GetClientRect(window,out rect)
            || !ClientToScreen(window,ref point) || rect.right<1 || rect.bottom<1
            || ((long)rect.right)*rect.bottom>16777216)
            throw new InvalidOperationException("Window changed or lost focus");
        return new Rectangle(point.X,point.Y,rect.right,rect.bottom);
    }

    Bitmap Capture() {
        var image=new Bitmap(bounds.Width,bounds.Height,PixelFormat.Format24bppRgb);
        try {
            using(var g=Graphics.FromImage(image)) {
                if(primary)g.CopyFromScreen(bounds.Location,Point.Empty,bounds.Size);
                else {
                var dc=g.GetHdc();
                try {
                    // PW_CLIENTONLY | PW_RENDERFULLCONTENT
                    if(!PrintWindow(window,dc,3))throw new InvalidOperationException("Window capture unavailable");
                } finally {g.ReleaseHdc(dc);}
                }
            }
            if(Current()!=bounds)throw new InvalidOperationException("Window changed or lost focus");
            return image;
        } catch {image.Dispose();throw;}
    }

    static IntPtr FocusedWindow() {
        uint process;
        uint thread=Native.GetWindowThreadProcessId(Native.GetForegroundWindow(),out process);
        var info=new GuiInfo {size=Marshal.SizeOf(typeof(GuiInfo))};
        return thread!=0 && GetGUIThreadInfo(thread,ref info)?info.focus:IntPtr.Zero;
    }
    // Classic multiline and RichEdit controls can appear as Document or
    // disappear from the UI Automation control tree on older WinForms apps.
    static bool NativeEditor(IntPtr handle) {
        if(handle==IntPtr.Zero)return false;
        var name=new StringBuilder(256);
        if(GetClassName(handle,name,name.Capacity)==0)return false;
        string value=name.ToString();
        if(!value.Equals("Edit",StringComparison.OrdinalIgnoreCase) &&
           !value.StartsWith("RichEdit",StringComparison.OrdinalIgnoreCase) &&
           !value.StartsWith("WindowsForms10.EDIT.",StringComparison.OrdinalIgnoreCase) &&
           !value.StartsWith("WindowsForms10.RichEdit",StringComparison.OrdinalIgnoreCase))return false;
        int style=GetWindowLong(handle,-16);
        if((style&0x20)!=0)throw new InvalidOperationException("Protected field");
        return style!=0 && (style&0x800)==0;
    }
    int[] Focus() {
        var handle=FocusedWindow();
        bool editor=NativeEditor(handle);
        var el=AutomationElement.FocusedElement;
        if(el==null)return editor?new int[]{-1,unchecked((int)handle.ToInt64())}:null;
        if(el.Current.IsPassword)throw new InvalidOperationException("Protected field");
        return el.GetRuntimeId();
    }
    static bool Same(int[] a,int[] b) {
        if(a==null||b==null||a.Length!=b.Length)return false;
        for(int i=0;i<a.Length;i++)if(a[i]!=b[i])return false;
        return true;
    }
    static string Short(string s,int n) {
        if(String.IsNullOrEmpty(s))return "";
        return s.Length>n?s.Substring(0,n):s;
    }
    static string EditorValue(AutomationElement el) {
        object pattern;
        if(el.TryGetCurrentPattern(ValuePattern.Pattern,out pattern))
            return Short(((ValuePattern)pattern).Current.Value,241);
        if(el.TryGetCurrentPattern(TextPattern.Pattern,out pattern))
            return Short(((TextPattern)pattern).DocumentRange.GetText(241),241);
        return "";
    }
    void AddMissingEditors(List<object> result,HashSet<IntPtr> found) {
        var handles=new List<IntPtr>();
        EnumChildWindows(window,delegate(IntPtr child,IntPtr unused){
            if(!found.Contains(child))handles.Add(child);
            return handles.Count<260;
        },IntPtr.Zero);
        var focused=FocusedWindow();
        foreach(var child in handles){
            if(result.Count>=85)break;
            uint process;
            Native.GetWindowThreadProcessId(child,out process);
            Bounds box;
            if(process!=pid || GetAncestor(child,2)!=window || !IsWindowVisible(child) ||
               !IsWindowEnabled(child) || !NativeEditor(child) || !GetWindowRect(child,out box))continue;
            var center=new Point((box.left+box.right)/2,(box.top+box.bottom)/2);
            if(!bounds.Contains(center) || Native.WindowFromPoint(center)!=child)continue;
            string name="", value="";
            try {
                var el=AutomationElement.FromHandle(child);
                if(el!=null && el.Current.NativeWindowHandle==unchecked((int)child.ToInt64())){
                    if(el.Current.IsPassword)throw new InvalidOperationException("Protected field");
                    name=Short(el.Current.Name,100);
                    value=EditorValue(el);
                }
            } catch(ElementNotAvailableException){continue;}
            points.Add(center);
            kinds.Add("Edit");
            result.Add(new {id=points.Count,kind="Edit",name=name,value=value,focused=child==focused});
        }
    }
    List<object> Elements(out string text) {
        points.Clear();kinds.Clear();
        var result=new List<object>();
        var editors=new HashSet<IntPtr>();
        var visible=new StringBuilder();
        var watch=Stopwatch.StartNew();
        var queue=new Queue<AutomationElement>();
        var root=AutomationElement.FromHandle(window);
        if(root!=null)queue.Enqueue(root);
        int budget=260;
        var walker=TreeWalker.ControlViewWalker;
        while(queue.Count>0 && result.Count<85 && watch.ElapsedMilliseconds<1200) {
            var el=queue.Dequeue();
            try {
                if(el.Current.IsOffscreen)continue;
                if(el.Current.IsPassword)throw new InvalidOperationException("Protected field");
                var kind=el.Current.ControlType.ProgrammaticName.Replace("ControlType.","");
                var box=el.Current.BoundingRectangle;
                string name=Short(el.Current.Name,100);
                if(kind=="Text" && name.Length>0 && visible.Length<2200)visible.Append(name).Append(" ");
                if(Interactive.Contains(kind) && el.Current.IsEnabled && !box.IsEmpty) {
                    var center=new Point((int)(box.X+box.Width/2),(int)(box.Y+box.Height/2));
                    if(bounds.Contains(center)){
                        var handle=new IntPtr(el.Current.NativeWindowHandle);
                        if(NativeEditor(handle))kind="Edit";
                        string value=kind=="Edit"?EditorValue(el):"";
                        if(kind=="Edit")editors.Add(handle);
                        points.Add(center);
                        kinds.Add(kind);
                        object toggle;
                        if(kind=="CheckBox" && el.TryGetCurrentPattern(TogglePattern.Pattern,out toggle)){
                            var state=((TogglePattern)toggle).Current.ToggleState;
                            bool? selected=state==ToggleState.Indeterminate?(bool?)null:state==ToggleState.On;
                            result.Add(new {id=points.Count,kind=kind,name=name,focused=el.Current.HasKeyboardFocus,@checked=selected});
                        }else {
                            result.Add(new {id=points.Count,kind=kind,name=name,value=value,focused=el.Current.HasKeyboardFocus});
                        }
                    }
                }
                if(budget>0 && kind!="Edit"){
                    var child=walker.GetFirstChild(el);
                    while(child!=null && budget-->0 && watch.ElapsedMilliseconds<1200){
                        queue.Enqueue(child);
                        child=walker.GetNextSibling(child);
                    }
                }
            } catch(ElementNotAvailableException) {}
        }
        AddMissingEditors(result,editors);
        text=visible.ToString();
        return result;
    }

    public object Inspect() {
        bounds=Current();
        observedForeground=Native.GetForegroundWindow();
        focus=Focus();
        string text="";
        var elements=primary?new List<object>():Elements(out text);
        if(previous!=null)previous.Dispose();
        previous=Capture();
        if(Native.GetForegroundWindow()!=observedForeground)throw new InvalidOperationException("Window changed or lost focus");
        double scale=Math.Min(1,Math.Min(1280.0/bounds.Width,960.0/bounds.Height));
        int w=Math.Max(1,(int)Math.Round(bounds.Width*scale));
        int h=Math.Max(1,(int)Math.Round(bounds.Height*scale));
        scaleX=(double)bounds.Width/w;
        scaleY=(double)bounds.Height/h;
        using(var encoded=new MemoryStream())
        using(var resized=new Bitmap(previous,w,h)){
            resized.Save(encoded,ImageFormat.Jpeg);
            needsObservation=false;
            allowEdit=false;
            return new {width=w,height=h,data=Convert.ToBase64String(encoded.ToArray()),elements=elements,text=text};
        }
    }

    void VerifyPoint(Point point) {
        var root=GetAncestor(Native.WindowFromPoint(point),2);
        if(!bounds.Contains(point)||(primary?!AllowedRoot(root):root!=window))
            throw new InvalidOperationException("Target covered or outside window");
        int changed=0,total=0;
        int x=point.X-bounds.Left,y=point.Y-bounds.Top;
        using(var latest=Capture()){
            for(int i=Math.Max(0,x-14);i<Math.Min(bounds.Width,x+15);i++)
                for(int j=Math.Max(0,y-14);j<Math.Min(bounds.Height,y+15);j++){
                    total++;
                    if(previous.GetPixel(i,j)!=latest.GetPixel(i,j))changed++;
                }
        }
        if(changed*5>total || GetAncestor(Native.WindowFromPoint(point),2)!=root)
            throw new InvalidOperationException("Window target changed");
    }
    public void Send(string action,int id,int x,int y,int amount,string button,int count,string text,ushort key) {
        if(previous==null || Current()!=bounds || Native.GetForegroundWindow()!=observedForeground ||
           (needsObservation && !(allowEdit&&action=="type_text")))
            throw new InvalidOperationException("Window changed or lost focus");
        foreach(int vk in new int[]{1,2,4,16,17,18,91,92,119})
            if(Native.GetAsyncKeyState(vk)<0)throw new InvalidOperationException("Release mouse buttons and modifier keys");
        needsObservation=true;
        if(action=="click"||action=="move"||action=="scroll"){
            if(id<0 || id>points.Count || (id!=0&&action!="click") || count<1 || count>2
                || (button!=null&&button!="left"&&button!="right")
                || (action=="scroll"&&(amount==0||amount>10||amount< -10)))
                throw new InvalidOperationException("Invalid window input");
            var p=id>0?points[id-1]:new Point(bounds.Left+(int)(x*scaleX),bounds.Top+(int)(y*scaleY));
            VerifyPoint(p);
            if(!Active||Native.GetForegroundWindow()!=observedForeground)throw new InvalidOperationException("Window changed or lost focus");
            Native.Pointer(p.X,p.Y,action,button,count,amount);
            allowEdit=id>0&&kinds[id-1]=="Edit";
            LastEdit=id-1;
            return;
        }
        var current=Focus();
        if(allowEdit) {
            var field=AutomationElement.FocusedElement;
            var focused=FocusedWindow();
            var point=points[LastEdit];
            bool native=NativeEditor(focused) && Native.WindowFromPoint(point)==focused && GetAncestor(focused,2)==window;
            if((field!=null && field.Current.IsPassword) || (!native && (field==null ||
                field.Current.ControlType!=ControlType.Edit || !field.Current.BoundingRectangle.Contains(point.X,point.Y))))
                throw new InvalidOperationException("Input focus changed");
        }else if(!Same(focus,current))throw new InvalidOperationException("Input focus changed");
        allowEdit=false;
        if(!Active||Native.GetForegroundWindow()!=observedForeground)throw new InvalidOperationException("Window changed or lost focus");
        if(action=="press"&&key!=0) Native.Type(" ",key);
        else if(action=="type_text" && !String.IsNullOrEmpty(text)&&text.Length<=500){
            foreach(char c in text)if(Char.IsControl(c))throw new InvalidOperationException("Invalid window input");
            Native.Type(text,0);
        }
        else throw new InvalidOperationException("Invalid window input");
    }
    int LastEdit;
    public void Dispose(){if(previous!=null)previous.Dispose();}
}
