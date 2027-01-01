# Runs the command in RECHERISH_ASIDE on a desktop of its own, which nobody sees and Explorer knows nothing of. `aside.ts`
# says why. What the command says comes out here, this ends with its exit code, and whatever it started ends with this.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class Aside {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct Startup {
    public int size; public string reserved, desktop, title; public int x, y, width, height, across, down, fill, flags;
    public short show, more; public IntPtr reserved2, input, output, error;
  }
  [StructLayout(LayoutKind.Sequential)] struct Started { public IntPtr process, thread; public int pid, tid; }

  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern IntPtr CreateDesktop(string name, IntPtr device, IntPtr mode, int flags, uint access, IntPtr security);
  [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr desktop);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CreateProcess(string program, StringBuilder line, IntPtr a, IntPtr b, bool inherit, uint flags,
    IntPtr env, string folder, ref Startup how, out Started started);
  [DllImport("kernel32.dll")] static extern uint ResumeThread(IntPtr thread);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr handle, uint ms);
  [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr process, out uint code);
  [DllImport("kernel32.dll")] static extern IntPtr GetStdHandle(int which);
  [DllImport("kernel32.dll")] static extern bool SetHandleInformation(IntPtr handle, uint mask, uint flags);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr security, string name);
  [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int kind, IntPtr what, int size);

  const uint NO_WINDOW = 0x08000000, SUSPENDED = 4, ALL = 0x10000000;
  const int USE_HANDLES = 0x100, EXTENDED_LIMITS = 9, END_WITH_ME = 0x2000, LIMITS_SIZE = 144, FLAGS_AT = 16;

  public static int Run(string line, string folder) {
    string name = "recherish-" + System.Diagnostics.Process.GetCurrentProcess().Id;
    IntPtr desktop = CreateDesktop(name, IntPtr.Zero, IntPtr.Zero, 0, ALL, IntPtr.Zero);
    if (desktop == IntPtr.Zero) throw new Exception("no desktop: " + Marshal.GetLastWin32Error());
    IntPtr job = CreateJobObject(IntPtr.Zero, null), limits = Marshal.AllocHGlobal(LIMITS_SIZE);
    for (int i = 0; i < LIMITS_SIZE; i++) Marshal.WriteByte(limits, i, 0);
    Marshal.WriteInt32(limits, FLAGS_AT, END_WITH_ME);
    if (!SetInformationJobObject(job, EXTENDED_LIMITS, limits, LIMITS_SIZE)) throw new Exception("no job");

    var how = new Startup { desktop = "winsta0\\" + name, flags = USE_HANDLES };
    how.size = Marshal.SizeOf(how);
    how.input = GetStdHandle(-10); how.output = GetStdHandle(-11); how.error = GetStdHandle(-12);
    foreach (var handle in new[] { how.input, how.output, how.error }) SetHandleInformation(handle, 1, 1);
    Started it;
    if (!CreateProcess(null, new StringBuilder(line), IntPtr.Zero, IntPtr.Zero, true, NO_WINDOW | SUSPENDED, IntPtr.Zero, folder, ref how, out it))
      throw new Exception("not started: " + Marshal.GetLastWin32Error());
    AssignProcessToJobObject(job, it.process);
    ResumeThread(it.thread);
    while (WaitForSingleObject(it.process, 500) != 0) { }
    uint code;
    GetExitCodeProcess(it.process, out code);
    CloseDesktop(desktop);
    return (int)code;
  }
}
'@
exit [Aside]::Run($env:RECHERISH_ASIDE, (Get-Location).Path)
