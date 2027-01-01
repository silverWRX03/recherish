/**
 * Before any browser test: nothing begins on a PC whose Explorer has little room left, or its desktop breaks. `aside.ts`
 * says how that comes about. Whoever starts Playwright by itself fills it up again, so this is asked each time.
 */
import { execFileSync } from 'node:child_process';

/** Of the 10,000 places to draw in that one program gets. At rest it is a few hundred. */
const MOST = 5000;
const ASK = `Add-Type -Namespace W -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern uint GetGuiResources(IntPtr h, uint which);'
(Get-Process explorer -ErrorAction SilentlyContinue | ForEach-Object { [W.U]::GetGuiResources($_.Handle, 0) } | Measure-Object -Maximum).Maximum`;

export default function explorerHasRoom(): void {
  if (process.platform !== 'win32' || process.env.CI) return;
  const held = Number(
    execFileSync('powershell', ['-NoProfile', '-Command', ASK], { windowsHide: true }),
  );
  if (held > MOST)
    throw new Error(
      `Explorer holds ${held} of its 10,000 places to draw in. Restart it (with the owner's word) before testing, and ` +
        'start the tests with "npm run test:browser" or "npm run test:app", which leave none behind.',
    );
}
