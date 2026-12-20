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
 public static void Run(long handle){
  SetThreadDpiAwarenessContext(new IntPtr(-4));
  IntPtr w=handle==0?GetForegroundWindow():new IntPtr(handle);uint pid;GetWindowThreadProcessId(w,out pid);
  string last="";
  while(true){
   uint now;GetWindowThreadProcessId(w,out now);
   if(!IsWindow(w)||now!=pid){Console.WriteLine("closed");return;}
   if(IsIconic(w)){Console.WriteLine("minimized");return;}
   if(!IsWindowVisible(w)||IsZoomed(w)){Console.WriteLine("hidden");return;}
   Rect r;
   if(DwmGetWindowAttribute(w,9,out r,16)!=0&&!GetWindowRect(w,out r)){Console.WriteLine("lost");return;}
   string line=w.ToInt64()+" "+r.l+" "+r.t+" "+r.r+" "+r.b;
   if(line!=last){Console.WriteLine(line);last=line;}
   Thread.Sleep(16);
  }
 }
}
"@
[EdgeWatch]::Run([long]$args[0])
