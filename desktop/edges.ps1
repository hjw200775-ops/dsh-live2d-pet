$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Threading;
public static class EdgeWatch {
 [StructLayout(LayoutKind.Sequential)] public struct Rect { public int l,t,r,b; }
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
 [DllImport("user32.dll")] static extern bool IsWindow(IntPtr w);
 [DllImport("user32.dll")] static extern bool IsIconic(IntPtr w);
 [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr w);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w,out uint pid);
 [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr w,out Rect r);
 [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
 [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr w,int attr,out Rect r,int size);
 [DllImport("dwmapi.dll",EntryPoint="DwmGetWindowAttribute")] static extern int Cloak(IntPtr w,int attr,out int value,int size);
 // EnumWindows walks topmost first. Subtract higher windows from this
 // top strip, excluding our own surface even during pointer capture.
 static string Visible(Rect r,System.Collections.Generic.List<Rect> above){
  var ends=new System.Collections.Generic.List<int>{r.l,r.r};
  foreach(Rect a in above){
   if(a.b<=r.t||a.t>=r.t+10)continue;
   for(int i=ends.Count-2;i>=0;i-=2){
    int l=ends[i],right=ends[i+1];
    if(a.l>=right||a.r<=l)continue;
    ends.RemoveRange(i,2);
    if(a.r<right)ends.InsertRange(i,new int[]{a.r,right});
    if(a.l>l)ends.InsertRange(i,new int[]{l,a.l});
   }
  }
  return String.Join(" ",ends);
 }
 delegate bool Callback(IntPtr h,IntPtr arg);
 [DllImport("user32.dll")] static extern bool EnumWindows(Callback cb,IntPtr arg);
 [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr w,uint flags);
 [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(long pt);
 [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr w,int index);
 [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
 static IntPtr At(int x,int y){return GetAncestor(WindowFromPoint(((long)y<<32)|(uint)x),2);}
 // A process-local high resolution wait avoids changing the global timer period.
 [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern IntPtr CreateWaitableTimerEx(IntPtr sa,string name,uint flags,uint access);
 [DllImport("kernel32.dll")] static extern bool SetWaitableTimer(IntPtr timer,ref long due,int period,IntPtr cb,IntPtr arg,bool resume);
 [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h,uint ms);
 [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
 static volatile bool dragging;
 static AutoResetEvent wake=new AutoResetEvent(false);
 // Only while held, wake the pet directly for a fresh position. Never
 // pass pointer coordinates across processes or move a foreign window.
 [DllImport("user32.dll")] static extern bool GetCursorPos(out long position);
 [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr window,uint message,IntPtr w,IntPtr l,uint flags,uint ms,out IntPtr result);
 static IntPtr owner;
 static void Pulse(){
  IntPtr timer=CreateWaitableTimerEx(IntPtr.Zero,null,2,0x100002);
  if(timer==IntPtr.Zero)return;
  try{
   while(true){
    wake.WaitOne();
    long seen=0;
    bool direct=owner!=IntPtr.Zero;
    var still=System.Diagnostics.Stopwatch.StartNew();
    while(dragging){
     // High resolution timer runs only during a stroke; idle hands back off.
     long due=direct?(still.ElapsedMilliseconds<20?-1000:still.ElapsedMilliseconds<65?-4000:-16000):-50000;
     if(!SetWaitableTimer(timer,ref due,0,IntPtr.Zero,IntPtr.Zero,false)||WaitForSingleObject(timer,100)!=0)return;
     if(!dragging)break;
     long position;
     if(!direct){Console.WriteLine("tick");continue;}
     if(!GetCursorPos(out position)||seen==position)continue;
     seen=position;still.Restart();
     IntPtr result;
     // WM_APP + 0x229. A blocked owner still has its normal timer.
     SendMessageTimeout(owner,0x8229,IntPtr.Zero,IntPtr.Zero,3,8,out result);
    }
   }
  }finally{CloseHandle(timer);}
 }
 static void Commands(){
  string line;
  while((line=Console.ReadLine())!=null){
   dragging=line=="hold";
   if(dragging)wake.Set();
  }
  dragging=false;
 }
 public static void Run(long ignore,bool precise,bool direct,uint isolatePid){
  if(direct)owner=new IntPtr(ignore);
  if(precise){
   new Thread(Commands){IsBackground=true}.Start();
   new Thread(Pulse){IsBackground=true}.Start();
  }
  SetThreadDpiAwarenessContext(new IntPtr(-4));
  string last="";int n=0;
  while(true){
   var lines=new System.Text.StringBuilder();
   IntPtr front=GetForegroundWindow();
   lines.Append(front.ToInt64()).Append(" ").Append(GetAsyncKeyState(1)<0?1:0);
   var above=new System.Collections.Generic.List<Rect>();
   EnumWindows(delegate(IntPtr h,IntPtr arg){
    if(h.ToInt64()==ignore||!IsWindowVisible(h)||IsIconic(h))return true;
    // Optional QA filter for the test process's own HWNDs only.
    if(isolatePid!=0){uint pid;GetWindowThreadProcessId(h,out pid);if(pid!=isolatePid)return true;}
    Rect r;int cloaked;
    if(Cloak(h,14,out cloaked,4)==0&&cloaked!=0)return true;
    if(DwmGetWindowAttribute(h,9,out r,16)!=0&&!GetWindowRect(h,out r))return true;
    if(r.r<=r.l||r.b<=r.t)return true;
    int style=GetWindowLong(h,-20);
    if(IsZoomed(h)||(style&128)!=0||r.r-r.l<230||r.b-r.t<100){
     if((style&32)==0)above.Add(r);
     return true;
    }
    int x=r.l+(int)((r.r-r.l)*.54);
    bool clear=At(x,r.t+8)==h&&At(x-80,r.t+8)==h&&At(x+80,r.t+8)==h;
    lines.AppendFormat("|{0} {1} {2} {3} {4} {5}",h.ToInt64(),r.l,r.t,r.r,r.b,clear?1:0);
    if(direct)lines.Append(" ").Append(Visible(r,above));
    above.Add(r);
    return true;
   },IntPtr.Zero);
   string next=lines.ToString();
   if(last!=next||n++%30==0){Console.WriteLine(next);last=next;}
   Thread.Sleep(25);
  }
 }
}
"@
[EdgeWatch]::Run([long]$args[0],($args[1] -in 'contact','direct'),($args[1] -eq 'direct'),[uint32]$args[2])
