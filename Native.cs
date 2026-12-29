using System;
using System.Runtime.InteropServices;
public static class Native {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")] static extern uint SendInput(uint n,Input[] inputs,int size);
  [StructLayout(LayoutKind.Sequential)]
  public struct Mouse {
    public int x,y,data,flags,time;
    public UIntPtr extra;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct Keyboard {
    public ushort key, scan;
    public uint flags,time;
    public UIntPtr extra;
  }
  [StructLayout(LayoutKind.Explicit)]
  public struct Union {
    [FieldOffset(0)] public Mouse mouse;
    [FieldOffset(0)] public Keyboard keyboard;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct Input {
    public uint type;
    public Union data;
  }
  static void Send(Input[] events) {
    if(SendInput((uint)events.Length,events,Marshal.SizeOf(typeof(Input)))!=events.Length)
      throw new Exception("Input blocked or incomplete");
  }
  public static void Click(int x,int y) {
    if(!SetCursorPos(x,y)) throw new Exception("Pointer blocked");
    var events = new Input[2];
    events[0].data.mouse.flags=2;
    events[1].data.mouse.flags=4;
    Send(events);
  }
  public static Input[] Build(string text, ushort key) {
    var events = new Input[2*text.Length];
    for(int i=0;i<events.Length;i++){
      events[i].type=1;
      events[i].data.keyboard.key=key;
      if(key==0) events[i].data.keyboard.scan=text[i/2];
      events[i].data.keyboard.flags=(uint)((key==0 ? 4 : key>=37 && key<=40 ? 1 : 0) + (i%2)*2);
    }
    return events;
  }
  public static void Type(string text, ushort key) { Send(Build(text,key)); }
}
