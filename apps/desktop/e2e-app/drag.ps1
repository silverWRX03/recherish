# Drags a file or folder onto the point (X, Y) of the screen with the mouse, as from Explorer. For
# GitHub's machines only: it takes over the mouse and shows a small window to drag from.
param([string]$Path, [int]$X, [int]$Y, [switch]$OnlyCompile)

Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System;
using System.Collections.Specialized;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

public static class Hand
{
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern void mouse_event(uint what, int x, int y, uint data, UIntPtr extra);

    const uint Move = 1, Down = 2, Up = 4;

    public static string Drag(string path, int x, int y)
    {
        SetProcessDPIAware();
        var files = new StringCollection();
        files.Add(path);
        var from = new Form
        {
            FormBorderStyle = FormBorderStyle.None,
            StartPosition = FormStartPosition.Manual,
            Bounds = new Rectangle(0, 0, 60, 60),
            ShowInTaskbar = false,
            TopMost = true,
        };
        var result = DragDropEffects.None;
        from.MouseDown += delegate
        {
            var data = new DataObject();
            data.SetFileDropList(files);
            result = from.DoDragDrop(data, DragDropEffects.Copy | DragDropEffects.Link);
            from.Close();
        };
        from.Shown += delegate
        {
            var hand = new Thread(() =>
            {
                To(30, 30);
                Thread.Sleep(300);
                mouse_event(Down, 0, 0, 0, UIntPtr.Zero);
                for (var i = 1; i <= 30; i++) To(30 + (x - 30) * i / 30, 30 + (y - 30) * i / 30);
                Thread.Sleep(500);
                To(x + 2, y + 2);
                mouse_event(Up, 0, 0, 0, UIntPtr.Zero);
                // It never took hold: don't wait for ever.
                Thread.Sleep(5000);
                from.BeginInvoke(new Action(from.Close));
            });
            hand.IsBackground = true;
            hand.Start();
        };
        Application.Run(from);
        return result.ToString();
    }

    static void To(int x, int y)
    {
        SetCursorPos(x, y);
        mouse_event(Move, 0, 0, 0, UIntPtr.Zero);
        Thread.Sleep(25);
    }
}
'@

if (-not $OnlyCompile) { [Hand]::Drag($Path, $X, $Y) }
