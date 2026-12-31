// Keeps a file open the way some Windows programs do: nobody else can read or replace it. On a busy machine PowerShell can
// take long to start, so the tests that use this need more time than the others
import { spawn } from "node:child_process";

export async function holdFile(file: string): Promise<() => Promise<void>> {
  const p = spawn("powershell", ["-NoProfile", "-Command", "$f = [IO.File]::Open($env:HOLD, 'Open', 'Read', 'None'); 'held'; Start-Sleep 60"], { env: { ...process.env, HOLD: file } });
  await new Promise((r) => p.stdout.once("data", r));
  return () => new Promise((r) => {
    p.once("exit", () => r());
    p.kill();
  });
}
