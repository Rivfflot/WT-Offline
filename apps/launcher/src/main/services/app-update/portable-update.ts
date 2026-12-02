/**
 * In-place updater for portable (unpacked ZIP) launcher builds on Windows.
 *
 * Extraction and path validation happen while the launcher is still running so a bad archive or
 * read-only folder fails cleanly before quitting. Once staged, a detached PowerShell helper waits
 * for this process to exit, overwrites only files listed in the new portable inventory, removes
 * only obsolete files listed in the previous portable inventory (never touching unrelated user
 * files in the same folder), and restarts the updated executable.
 */
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as nodeFs from 'node:fs';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';

const execute = promisify(execFile);
const require = createRequire(import.meta.url);

export const PORTABLE_MARKER_FILE = 'portable-mode';
export const PORTABLE_FILES_MANIFEST = 'portable-files.json';
export const PORTABLE_UPDATE_LOG_FILENAME = 'portable-update.log';
const LAUNCHER_EXECUTABLE = 'WTOffline Launcher.exe';
const UNINSTALLER_EXECUTABLE = 'Uninstall WTOffline Launcher.exe';

// Electron patches node:fs to expose .asar archives as virtual directories, which makes
// lstat().isFile() return false and recursive rm() fail on staged .asar files.
function rawFsPromises(): typeof nodeFs.promises {
  try {
    return (require('original-fs') as typeof nodeFs).promises;
  } catch {
    return nodeFs.promises;
  }
}

const PortableInventorySchema = z.object({
  format: z.literal(1),
  version: z.string().min(1),
  files: z.array(z.string().min(1)).min(1),
});

export interface PreparedPortableUpdate {
  readonly scriptPath: string;
  readonly planPath: string;
  readonly stagingDir: string;
}

export interface PortableUpdatePlan {
  readonly pid: number;
  readonly installDir: string;
  readonly stagingDir: string;
  readonly archivePath: string;
  readonly logPath: string;
  readonly executable: string;
  readonly newFiles: readonly string[];
  readonly staleFiles: readonly string[];
}

export function isPortableLauncher(isPackaged: boolean): boolean {
  if (!isPackaged || process.platform !== 'win32') return false;
  if (existsSync(join(process.resourcesPath, PORTABLE_MARKER_FILE))) return true;
  return !existsSync(join(dirname(process.execPath), UNINSTALLER_EXECUTABLE));
}

/** Validate a POSIX-style relative path from a portable inventory against traversal or drive prefixes. */
export function isSafePortableRelativePath(entry: string): boolean {
  if (!entry || entry.includes('\\') || entry.includes(':') || entry.startsWith('/')) return false;
  if (/[\0-\x1f]/.test(entry)) return false;
  const parts = entry.split('/');
  return parts.every((part) => part.length > 0 && part !== '.' && part !== '..');
}

function resolveInside(root: string, relPosix: string): string {
  if (!isSafePortableRelativePath(relPosix)) throw new Error(`Unsafe portable path: ${relPosix}`);
  const target = resolve(root, ...relPosix.split('/'));
  const rel = relative(root, target);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`Portable path escapes root: ${relPosix}`);
  }
  return target;
}

async function readPortableInventory(resourcesDir: string): Promise<readonly string[] | null> {
  try {
    const raw = await readFile(join(resourcesDir, PORTABLE_FILES_MANIFEST), 'utf8');
    const parsed = PortableInventorySchema.parse(JSON.parse(raw));
    return parsed.files.filter(isSafePortableRelativePath);
  } catch {
    return null;
  }
}

async function assertWritableFolder(folder: string): Promise<void> {
  const probe = join(folder, `.wto-update-probe-${randomUUID()}.tmp`);
  await writeFile(probe, '', { flag: 'wx' });
  await rm(probe, { force: true });
}

async function extractPortableArchive(zipPath: string, stagingDir: string, updatesRoot: string): Promise<void> {
  const extractScriptPath = join(updatesRoot, `extract-portable-${randomUUID()}.ps1`);
  const script = [
    'param([string]$ZipPath, [string]$DestDir)',
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.IO.Compression.FileSystem',
    '$destFull = [System.IO.Path]::GetFullPath($DestDir)',
    'if (-not $destFull.EndsWith([System.IO.Path]::DirectorySeparatorChar)) { $destFull += [System.IO.Path]::DirectorySeparatorChar }',
    '$zip = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)',
    'try {',
    '  foreach ($entry in $zip.Entries) {',
    '    $name = $entry.FullName',
    '    if ([string]::IsNullOrEmpty($name) -or $name.EndsWith("/") -or $name.EndsWith("\\")) { continue }',
    '    if ($name.Contains("..") -or $name.StartsWith("/") -or $name.StartsWith("\\") -or $name.Contains(":")) {',
    '      throw "Unsafe zip entry: $name"',
    '    }',
    '    $target = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($destFull, $name))',
    '    if (-not $target.StartsWith($destFull, [System.StringComparison]::OrdinalIgnoreCase)) {',
    '      throw "Zip entry escapes destination: $name"',
    '    }',
    '    $parent = [System.IO.Path]::GetDirectoryName($target)',
    '    if ($parent) { [System.IO.Directory]::CreateDirectory($parent) | Out-Null }',
    '    [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $true)',
    '  }',
    '} finally {',
    '  $zip.Dispose()',
    '}',
  ].join('\r\n');
  // UTF-8 BOM ensures Windows PowerShell 5.1 decodes non-ASCII paths properly.
  await writeFile(extractScriptPath, `\uFEFF${script}\r\n`, 'utf8');
  try {
    await execute('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', extractScriptPath, zipPath, stagingDir,
    ], { windowsHide: true, timeout: 180_000 });
  } finally {
    await rm(extractScriptPath, { force: true }).catch(() => undefined);
  }
}

export function buildPortableApplyScript(): string {
  return [
    'param([string]$PlanPath)',
    "$ErrorActionPreference = 'Stop'",
    '$utf8 = New-Object System.Text.UTF8Encoding($false)',
    '$plan = [System.IO.File]::ReadAllText($PlanPath, $utf8) | ConvertFrom-Json',
    'function Write-Log([string]$msg) {',
    '  try {',
    '    $line = "$(Get-Date -Format o) $msg`r`n"',
    '    [System.IO.File]::AppendAllText($plan.logPath, $line, $utf8)',
    '  } catch {}',
    '}',
    'try {',
    '  Write-Log "Starting portable update in $($plan.installDir) (waiting for pid $($plan.pid))"',
    '  $deadline = (Get-Date).AddSeconds(30)',
    '  while ((Get-Date) -lt $deadline) {',
    '    if (-not (Get-Process -Id $plan.pid -ErrorAction SilentlyContinue)) { break }',
    '    Start-Sleep -Milliseconds 200',
    '  }',
    '  Start-Sleep -Milliseconds 400',
    '  foreach ($rel in $plan.newFiles) {',
    '    $winRel = $rel -replace "/", "\\"',
    '    $src = [System.IO.Path]::Combine($plan.stagingDir, $winRel)',
    '    $dst = [System.IO.Path]::Combine($plan.installDir, $winRel)',
    '    $parent = [System.IO.Path]::GetDirectoryName($dst)',
    '    if ($parent) { [System.IO.Directory]::CreateDirectory($parent) | Out-Null }',
    '    $copied = $false',
    '    for ($attempt = 1; $attempt -le 20; $attempt++) {',
    '      try {',
    '        if ([System.IO.File]::Exists($dst)) { [System.IO.File]::SetAttributes($dst, [System.IO.FileAttributes]::Normal) }',
    '        [System.IO.File]::Copy($src, $dst, $true)',
    '        $copied = $true',
    '        break',
    '      } catch {',
    '        if ($attempt -eq 20) { throw }',
    '        Start-Sleep -Milliseconds 300',
    '      }',
    '    }',
    '    if (-not $copied) { throw "Failed to copy $rel" }',
    '  }',
    '  $installRoot = [System.IO.Path]::GetFullPath($plan.installDir).TrimEnd("\\")',
    '  foreach ($rel in $plan.staleFiles) {',
    '    $winRel = $rel -replace "/", "\\"',
    '    $old = [System.IO.Path]::Combine($plan.installDir, $winRel)',
    '    if ([System.IO.File]::Exists($old)) {',
    '      try {',
    '        [System.IO.File]::SetAttributes($old, [System.IO.FileAttributes]::Normal)',
    '        [System.IO.File]::Delete($old)',
    '      } catch { Write-Log "Could not remove stale file ${rel}: $_" }',
    '    }',
    '    $dir = [System.IO.Path]::GetDirectoryName($old)',
    '    while ($dir -and ($dir.TrimEnd("\\") -ne $installRoot)) {',
    '      if (-not [System.IO.Directory]::Exists($dir)) { break }',
    '      $entries = [System.IO.Directory]::GetFileSystemEntries($dir)',
    '      if ($entries.Length -gt 0) { break }',
    '      try { [System.IO.Directory]::Delete($dir) } catch { break }',
    '      $dir = [System.IO.Path]::GetDirectoryName($dir)',
    '    }',
    '  }',
    '  Write-Log "Replaced $($plan.newFiles.Count) files and cleaned $($plan.staleFiles.Count) obsolete files."',
    '  if ($plan.stagingDir -and [System.IO.Directory]::Exists($plan.stagingDir)) {',
    '    try { Remove-Item -LiteralPath $plan.stagingDir -Recurse -Force } catch {}',
    '  }',
    '  if ($plan.archivePath -and [System.IO.File]::Exists($plan.archivePath)) {',
    '    try { Remove-Item -LiteralPath $plan.archivePath -Force } catch {}',
    '  }',
    '  if ([System.IO.File]::Exists($PlanPath)) {',
    '    try { Remove-Item -LiteralPath $PlanPath -Force } catch {}',
    '  }',
    '  $exe = [System.IO.Path]::Combine($plan.installDir, $plan.executable)',
    '  if ([System.IO.File]::Exists($exe)) {',
    '    Start-Process -FilePath $exe -WorkingDirectory $plan.installDir',
    '    Write-Log "Relaunched $exe"',
    '  }',
    '} catch {',
    '  Write-Log "Portable update failed: $_"',
    '  exit 1',
    '}',
  ].join('\r\n');
}

export async function preparePortableInstall(
  archivePath: string,
  expectedVersion: string,
  updatesRoot: string,
  installDir = dirname(process.execPath),
  resourcesDir = process.resourcesPath,
  parentPid = process.pid,
): Promise<PreparedPortableUpdate> {
  await assertWritableFolder(installDir);
  await mkdir(updatesRoot, { recursive: true });
  const rawFs = rawFsPromises();
  const stagingDir = join(updatesRoot, `portable-staging-${randomUUID()}`);
  await mkdir(stagingDir, { recursive: true });
  try {
    await extractPortableArchive(archivePath, stagingDir, updatesRoot);

    const stagedInventoryRaw = await readFile(join(stagingDir, 'resources', PORTABLE_FILES_MANIFEST), 'utf8');
    const stagedInventory = PortableInventorySchema.parse(JSON.parse(stagedInventoryRaw));
    if (stagedInventory.version !== expectedVersion) {
      throw new Error(`Portable archive inventory version ${stagedInventory.version} does not match ${expectedVersion}.`);
    }
    const newFiles = stagedInventory.files;
    const newSet = new Set(newFiles);
    const requiredEntries = [
      LAUNCHER_EXECUTABLE,
      `resources/${PORTABLE_MARKER_FILE}`,
      `resources/${PORTABLE_FILES_MANIFEST}`,
    ];
    for (const required of requiredEntries) {
      if (!newSet.has(required)) throw new Error(`Portable archive inventory is missing ${required}.`);
    }
    for (const rel of newFiles) {
      const stagedPath = resolveInside(stagingDir, rel);
      const stats = await rawFs.lstat(stagedPath);
      if (!stats.isFile()) throw new Error(`Staged portable entry is not a file: ${rel}`);
    }

    const oldFiles = await readPortableInventory(resourcesDir);
    const staleFiles = oldFiles
      ? oldFiles.filter((rel) => !newSet.has(rel) && isSafePortableRelativePath(rel))
      : [];

    const planPath = join(updatesRoot, `portable-plan-${randomUUID()}.json`);
    const scriptPath = join(updatesRoot, 'apply-portable-update.ps1');
    const plan: PortableUpdatePlan = {
      pid: parentPid,
      installDir: resolve(installDir),
      stagingDir,
      archivePath,
      logPath: join(updatesRoot, PORTABLE_UPDATE_LOG_FILENAME),
      executable: LAUNCHER_EXECUTABLE,
      newFiles,
      staleFiles,
    };
    await writeFile(planPath, `${JSON.stringify(plan, null, 2)}\n`, 'utf8');
    await writeFile(scriptPath, `\uFEFF${buildPortableApplyScript()}\r\n`, 'utf8');
    return { scriptPath, planPath, stagingDir };
  } catch (error) {
    await rawFs.rm(stagingDir, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }
}

export async function cleanupPreparedPortableInstall(prepared: PreparedPortableUpdate): Promise<void> {
  const rawFs = rawFsPromises();
  await rawFs.rm(prepared.stagingDir, { recursive: true, force: true }).catch(() => undefined);
  await rm(prepared.planPath, { force: true }).catch(() => undefined);
}

/**
 * Launch the portable apply script in a hidden PowerShell process that survives Electron exit.
 *
 * On Windows, spawning powershell.exe directly with Node's `detached: true` sets DETACHED_PROCESS
 * (no console), causing Windows PowerShell 5.1 ConsoleHost to exit silently with code 0 before
 * running `-File`. Spawning without `detached` lets PowerShell run, but Electron tears down
 * attached children on `app.quit()`. Using a short hidden PowerShell helper with `Start-Process`
 * gives the updater its own hidden console and cleanly detaches it before the launcher quits.
 */
export async function launchPortableUpdater(prepared: PreparedPortableUpdate): Promise<void> {
  const workDir = dirname(prepared.scriptPath);
  const launcherPath = join(workDir, `launch-portable-${randomUUID()}.ps1`);
  const script = [
    'param([string]$ScriptPath, [string]$PlanPath, [string]$WorkDir)',
    "$ErrorActionPreference = 'Stop'",
    '$argsList = @(',
    "  '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass',",
    '  \'-File\', "`"$ScriptPath`"", "`"$PlanPath`""',
    ')',
    "Start-Process -FilePath 'powershell.exe' -WorkingDirectory $WorkDir -WindowStyle Hidden -ArgumentList $argsList",
  ].join('\r\n');
  // UTF-8 BOM ensures Windows PowerShell 5.1 decodes non-ASCII paths properly.
  await writeFile(launcherPath, `\uFEFF${script}\r\n`, 'utf8');
  try {
    await execute('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', launcherPath, prepared.scriptPath, prepared.planPath, workDir,
    ], { cwd: workDir, windowsHide: true, timeout: 30_000 });
  } finally {
    await rm(launcherPath, { force: true }).catch(() => undefined);
  }
}
