# dsh-file-share 0.1.9 - reveal a tray-hidden WeChat via its REAL notification-area icon.
# Path A: the visible notification-area ToolbarWindow32 already contains exactly one WeChat button -> click it once.
# Path B (icon moved into the hidden-icons overflow): click the one visible TrayNotifyWnd expand Button once,
#         wait for NotifyIconOverflowWindow to become visible, find exactly one WeChat in its ToolbarWindow32,
#         validate rect + hit-test + actual cursor position, click it once, then close our leftover overflow flyout.
# Every click is a single SendInput left down/up at a script-computed point after PID/owner/hit-test/GetCursorPos gates.
# No keyboard, no right click, no raw ShowWindow, no clicking any other icon; any failure -> JSON ok:false without that click.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Diagnostics;
public static class DshTrayWeChat {
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr FindWindow(string c,string n);
 public delegate bool EnumProc(IntPtr h,IntPtr l);
 [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p,EnumProc cb,IntPtr l);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] static extern bool IsChild(IntPtr p,IntPtr c);
 [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr h);
 [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out RECT r);
 [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h,ref POINT p);
 [DllImport("user32.dll")] static extern bool SetCursorPos(int x,int y);
 [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
 [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
 [DllImport("user32.dll")] static extern int GetSystemMetrics(int n);
 [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);
 [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint a,bool i,int pid);
 [DllImport("kernel32.dll")] static extern IntPtr VirtualAllocEx(IntPtr p,IntPtr a,UIntPtr s,uint t,uint pr);
 [DllImport("kernel32.dll")] static extern bool VirtualFreeEx(IntPtr p,IntPtr a,UIntPtr s,uint t);
 [DllImport("kernel32.dll")] static extern bool ReadProcessMemory(IntPtr p,IntPtr a,byte[] b,UIntPtr s,out UIntPtr r);
 [DllImport("kernel32.dll")] static extern bool WriteProcessMemory(IntPtr p,IntPtr a,byte[] b,UIntPtr s,out UIntPtr r);
 [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
 [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,IntPtr l,uint f,uint t,out IntPtr r);
 [StructLayout(LayoutKind.Sequential)] struct RECT {public int L,T,R,B;}
 [StructLayout(LayoutKind.Sequential)] struct POINT {public int X,Y;}
 [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT {public int dx,dy;public uint mouseData,dwFlags,time;public IntPtr dwExtraInfo;}
 [StructLayout(LayoutKind.Explicit)] struct INPUT {[FieldOffset(0)] public uint type;[FieldOffset(8)] public MOUSEINPUT mi;}
 [DllImport("user32.dll",SetLastError=true)] static extern uint SendInput(uint n,INPUT[] a,int cb);
 class Match { public IntPtr Tb; public int Pid; public int Index; public int Id; public int State; public RECT Rect; public string Text; }
 static string Fail(string why){return "{\"ok\":false,\"reason\":\""+why+"\"}";}
 static string[] ReadUnicode(IntPtr p,IntPtr addr,int maxBytes){string s=ReadWide(p,addr,maxBytes);if(s.Length>0)return new string[]{s};return new string[0];}
 static string ReadWide(IntPtr p,IntPtr addr,int maxBytes){byte[] b=new byte[maxBytes];UIntPtr rd;if(addr==IntPtr.Zero||!ReadProcessMemory(p,addr,b,(UIntPtr)maxBytes,out rd))return "";int len=0;while(len+1<b.Length&&(b[len]!=0||b[len+1]!=0))len+=2;return Encoding.Unicode.GetString(b,0,len);}
 static string ProcName(int pid){try{return Process.GetProcessById(pid).ProcessName;}catch{return "";}}
 static uint ClickDownUp(){INPUT[] a=new INPUT[1];a[0].type=0;a[0].mi.dx=0;a[0].mi.dy=0;a[0].mi.dwFlags=0x0002;uint r1=SendInput(1,a,Marshal.SizeOf(typeof(INPUT)));System.Threading.Thread.Sleep(110);a[0].mi.dwFlags=0x0004;uint r2=SendInput(1,a,Marshal.SizeOf(typeof(INPUT)));return r1|(r2<<8);}
 static bool SameTarget(IntPtr hit,IntPtr target,int pid,out string why){why="";uint hp;GetWindowThreadProcessId(hit,out hp);if(hp!=(uint)pid||!((hit==target)||IsChild(target,hit))){why="hit_not_target:"+hit.ToInt64()+":pid"+hp;return false;}return true;}
 // At most one left down/up. Caller has already verified rect/owner. This method also verifies actual cursor location and hit-test after moving.
 static bool SafeClick(IntPtr target,int pid,RECT rc,out string err){
  err="";int w=rc.R-rc.L,h=rc.B-rc.T;if(w<16||h<16){err="invalid_rect";return false;}int cx=(rc.L+rc.R)/2,cy=(rc.T+rc.B)/2;if(cx<0||cy<0||cx>=GetSystemMetrics(0)||cy>=GetSystemMetrics(1)){err="center_outside_primary_screen";return false;}
  POINT cp=new POINT{X=cx,Y=cy};string why;if(!SameTarget(WindowFromPoint(cp),target,pid,out why)){err="pre_hittest_"+why;return false;}
  POINT oldPos;GetCursorPos(out oldPos);if(!SetCursorPos(cx,cy)){err="set_cursor_failed";return false;}System.Threading.Thread.Sleep(280);POINT ap;GetCursorPos(out ap);if(Math.Abs(ap.X-cx)>1||Math.Abs(ap.Y-cy)>1){SetCursorPos(oldPos.X,oldPos.Y);err="cursor_not_at_target";return false;}
  POINT cp2=new POINT{X=cx,Y=cy};if(!SameTarget(WindowFromPoint(cp2),target,pid,out why)){SetCursorPos(oldPos.X,oldPos.Y);err="hover_hittest_"+why;return false;}
  uint send=ClickDownUp();System.Threading.Thread.Sleep(420);SetCursorPos(oldPos.X,oldPos.Y);if(send!=257){err="send_input_failed_"+send;return false;}return true;
 }
 static List<IntPtr> VisibleToolbars(IntPtr root){var list=new List<IntPtr>();EnumChildWindows(root,(h,l)=>{var c=new StringBuilder(128);GetClassName(h,c,128);if(c.ToString()=="ToolbarWindow32"&&IsWindowVisible(h)){RECT r;GetWindowRect(h,out r);if(r.R-r.L>0&&r.B-r.T>0){uint pid;GetWindowThreadProcessId(h,out pid);if(ProcName((int)pid).Equals("explorer",StringComparison.OrdinalIgnoreCase))list.Add(h);}}return true;},IntPtr.Zero);return list;}
 static IntPtr FindVisibleChild(IntPtr root,string cls){IntPtr found=IntPtr.Zero;EnumChildWindows(root,(h,l)=>{if(found!=IntPtr.Zero)return false;var c=new StringBuilder(128);GetClassName(h,c,128);if(c.ToString()==cls&&IsWindowVisible(h)){found=h;return false;}return true;},IntPtr.Zero);return found;}
 static List<Match> ReadMatches(IntPtr tb){var matches=new List<Match>();uint upid;GetWindowThreadProcessId(tb,out upid);int pid=(int)upid;
  IntPtr p=OpenProcess(0x0008|0x0010|0x0020|0x0400,false,pid);if(p==IntPtr.Zero)return matches;IntPtr mem=VirtualAllocEx(p,IntPtr.Zero,(UIntPtr)4096,0x3000,0x04);if(mem==IntPtr.Zero){CloseHandle(p);return matches;}
  try{IntPtr rr;if(SendMessageTimeout(tb,0x0418,IntPtr.Zero,IntPtr.Zero,2,1500,out rr)==IntPtr.Zero)return matches;int count=rr.ToInt32();
   for(int i=0;i<count;i++){
    IntPtr res;if(SendMessageTimeout(tb,0x0417,(IntPtr)i,mem,2,1500,out res)==IntPtr.Zero)continue;byte[] raw=new byte[32];UIntPtr rd;if(!ReadProcessMemory(p,mem,raw,(UIntPtr)32,out rd))continue;int id=BitConverter.ToInt32(raw,4);byte state=raw[8];IntPtr istr=new IntPtr(BitConverter.ToInt64(raw,24));string text=ReadWide(p,istr,512);
    if(text.Length==0){byte[] z=new byte[512];UIntPtr wr;WriteProcessMemory(p,mem,z,(UIntPtr)512,out wr);IntPtr tx;if(SendMessageTimeout(tb,0x044B,(IntPtr)id,mem,2,1500,out tx)!=IntPtr.Zero&&tx!=IntPtr.Zero)text=ReadWide(p,mem,512);}
    text=text.Trim();if(!(text=="\u5FAE\u4FE1"||text=="Weixin"||text=="WeChat"))continue;if((state&0x08)!=0)continue; // TBSTATE_HIDDEN excluded
    Match m=new Match();m.Tb=tb;m.Pid=pid;m.Index=i;m.Id=id;m.State=state;m.Text=text;m.Rect=new RECT();
    byte[] zero=new byte[16];UIntPtr wr2;WriteProcessMemory(p,mem,zero,(UIntPtr)16,out wr2);IntPtr gr;bool sent=SendMessageTimeout(tb,0x041D,(IntPtr)i,mem,2,1500,out gr)!=IntPtr.Zero&&gr!=IntPtr.Zero;byte[] rb=new byte[16];if(sent&&ReadProcessMemory(p,mem,rb,(UIntPtr)16,out rd)){RECT rc=new RECT{L=BitConverter.ToInt32(rb,0),T=BitConverter.ToInt32(rb,4),R=BitConverter.ToInt32(rb,8),B=BitConverter.ToInt32(rb,12)};POINT origin=new POINT{X=0,Y=0};ClientToScreen(tb,ref origin);m.Rect=new RECT{L=origin.X+rc.L,T=origin.Y+rc.T,R=origin.X+rc.R,B=origin.Y+rc.B};}
    matches.Add(m);
   }
  }finally{VirtualFreeEx(p,mem,(UIntPtr)0,0x8000);CloseHandle(p);}return matches;
 }
 static List<Match> MatchesIn(IntPtr root){var all=new List<Match>();foreach(IntPtr tb in VisibleToolbars(root))all.AddRange(ReadMatches(tb));return all;}
 static string Success(string mode,Match m,IntPtr expand,long over,long expandHwnd){return "{\"ok\":true,\"clicked\":true,\"mode\":\""+mode+"\",\"toolbarHwnd\":"+m.Tb.ToInt64()+",\"toolbarPid\":"+m.Pid+",\"buttonIndex\":"+m.Index+",\"buttonId\":"+m.Id+",\"buttonState\":"+m.State+",\"left\":"+m.Rect.L+",\"top\":"+m.Rect.T+",\"right\":"+m.Rect.R+",\"bottom\":"+m.Rect.B+",\"centerX\":"+((m.Rect.L+m.Rect.R)/2)+",\"centerY\":"+((m.Rect.T+m.Rect.B)/2)+",\"expandHwnd\":"+expandHwnd+",\"overflowHwnd\":"+over+"}";}
 public static string Run(){
  IntPtr tray=FindWindow("Shell_TrayWnd",null);if(tray==IntPtr.Zero)return Fail("shell_tray_not_found");
  List<Match> visible=MatchesIn(tray);
  if(visible.Count==1){string errVisible;if(!SafeClick(visible[0].Tb,visible[0].Pid,visible[0].Rect,out errVisible))return Fail("tray_"+errVisible);return Success("visible",visible[0],IntPtr.Zero,0,0);}
  if(visible.Count>1)return Fail("tray_wechat_not_unique");
  // An already-open overflow flyout (not opened by us) is used only if it contains exactly one valid WeChat; never click expand to toggle it closed.
  IntPtr existingOverflow=FindWindow("NotifyIconOverflowWindow",null);
  if(existingOverflow!=IntPtr.Zero&&IsWindowVisible(existingOverflow)){List<Match> om=MatchesIn(existingOverflow);if(om.Count!=1)return Fail("overflow_already_open_without_unique_wechat");string errExisting;if(!SafeClick(om[0].Tb,om[0].Pid,om[0].Rect,out errExisting))return Fail("overflow_"+errExisting);return Success("overflow",om[0],IntPtr.Zero,existingOverflow.ToInt64(),0);}
  // Path B: visible tray has no WeChat. Locate the single visible direct Button under TrayNotifyWnd (hidden-icons chevron).
  IntPtr notify=FindVisibleChild(tray,"TrayNotifyWnd");if(notify==IntPtr.Zero)return Fail("tray_notify_not_found");
  var expandButtons=new List<IntPtr>();EnumChildWindows(notify,(h,l)=>{var c=new StringBuilder(64);GetClassName(h,c,64);if(c.ToString()=="Button"&&IsWindowVisible(h)&&GetParent(h)==notify){RECT r;GetWindowRect(h,out r);if(r.R-r.L>=16&&r.R-r.L<=48&&r.B-r.T>=20&&r.B-r.T<=64)expandButtons.Add(h);}return true;},IntPtr.Zero);
  if(expandButtons.Count!=1)return Fail("tray_expand_button_not_unique");
  IntPtr expand=expandButtons[0];RECT exRect;GetWindowRect(expand,out exRect);uint epidRaw;GetWindowThreadProcessId(expand,out epidRaw);int epid=(int)epidRaw;if(!ProcName(epid).Equals("explorer",StringComparison.OrdinalIgnoreCase))return Fail("tray_expand_not_explorer");string errExpand;if(!SafeClick(expand,epid,exRect,out errExpand))return Fail("expand_"+errExpand);
  IntPtr overflow=IntPtr.Zero;for(int i=0;i<50;i++){IntPtr w=FindWindow("NotifyIconOverflowWindow",null);if(w!=IntPtr.Zero&&IsWindowVisible(w)){overflow=w;break;}System.Threading.Thread.Sleep(50);}if(overflow==IntPtr.Zero)return Fail("overflow_not_shown");
  System.Threading.Thread.Sleep(90);List<Match> omatches;try{omatches=MatchesIn(overflow);}catch{omatches=new List<Match>();}
  if(omatches.Count==0){if(IsWindowVisible(overflow))PostMessage(overflow,0x0010,IntPtr.Zero,IntPtr.Zero);return Fail("overflow_wechat_not_found");}
  if(omatches.Count>1){if(IsWindowVisible(overflow))PostMessage(overflow,0x0010,IntPtr.Zero,IntPtr.Zero);return Fail("overflow_wechat_not_unique");}
  Match target=omatches[0];string errOverflow;if(!SafeClick(target.Tb,target.Pid,target.Rect,out errOverflow)){if(IsWindowVisible(overflow))PostMessage(overflow,0x0010,IntPtr.Zero,IntPtr.Zero);return Fail("overflow_"+errOverflow);}
  System.Threading.Thread.Sleep(260); // Let Windows close its overflow flyout itself after selecting the icon; do NOT send WM_CLOSE on the success path.
  return Success("overflow",target,expand,overflow.ToInt64(),expand.ToInt64());
 }
}
"@
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; [DshTrayWeChat]::Run() } catch { Write-Output ((@{ ok = $false; reason = 'helper_exception'; message = $_.Exception.Message } | ConvertTo-Json -Compress)) }
