import { execFile } from 'node:child_process'
import { existsSync, unlinkSync, rmdirSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const source = (name) => fileURLToPath(new URL('../native/' + name, import.meta.url))
let compiled

export function helperEnvironment(env = process.env) {
  const allowed =
    /^(SystemRoot|windir|TEMP|TMP|TMPDIR|USERPROFILE|LOCALAPPDATA|APPDATA|ProgramFiles|ProgramFiles\(x86\)|ProgramData|HOMEDRIVE|HOMEPATH|HOME|LOGNAME|USER|LANG|LC_[A-Z_]+|DISPLAY|XAUTHORITY|WAYLAND_DISPLAY|XDG_SESSION_TYPE|XDG_RUNTIME_DIR|DBUS_SESSION_BUS_ADDRESS|PATH)$/i
  return Object.fromEntries(Object.entries(env).filter(([key]) => allowed.test(key)))
}

async function build() {
  if (process.platform === 'linux') return ['/usr/bin/python3', '-I', source('linux.py')]
  const windows = process.platform === 'win32'
  if (!windows && process.platform !== 'darwin') throw Error('Unsupported desktop platform')
  // Every process owns a new private directory. Never run an existing binary
  // from the checkout or from a shared cache.
  const dir = await mkdtemp(join(tmpdir(), 'deskpilot-'))
  const bin = join(dir, windows ? 'DeskPilot.exe' : 'DeskPilot')
  process.once('exit', () => {
    try {
      unlinkSync(bin)
    } catch {}
    try {
      rmdirSync(dir)
    } catch {}
  })
  const options = { env: helperEnvironment(), windowsHide: true, timeout: 60000 }
  try {
    if (windows) {
      const csc = ['Framework64', 'Framework']
        .map((f) => join(process.env.SystemRoot, 'Microsoft.NET', f, 'v4.0.30319', 'csc.exe'))
        .find(existsSync)
      if (!csc) throw Error()
      const wpf = join(csc, '..', 'WPF')
      await exec(
        csc,
        [
          '/nologo',
          '/target:exe',
          '/out:' + bin,
          '/reference:System.Web.Extensions.dll',
          '/reference:System.Drawing.dll',
          '/reference:System.Windows.Forms.dll',
          '/reference:' + join(wpf, 'WindowsBase.dll'),
          '/reference:' + join(wpf, 'UIAutomationClient.dll'),
          '/reference:' + join(wpf, 'UIAutomationTypes.dll'),
          source('Native.cs'),
          source('WindowTarget.cs'),
          source('Windows.cs'),
        ],
        options,
      )
    } else {
      await exec(
        '/usr/bin/xcrun',
        [
          'clang',
          '-fobjc-arc',
          '-framework',
          'Cocoa',
          '-framework',
          'ApplicationServices',
          source('macos.m'),
          '-o',
          bin,
        ],
        options,
      )
    }
  } catch (e) {
    const error = Error(
      windows
        ? 'Could not compile Windows helper. Check .NET Framework 4.x and application policies.'
        : 'Could not build Mac helper. Install Xcode Command Line Tools.',
    )
    if (process.env.GITHUB_ACTIONS === 'true') console.error(e.stdout, e.stderr)
    throw error
  }
  return [bin]
}

export function helperCommand() {
  compiled ??= build().catch((e) => {
    compiled = undefined
    throw e
  })
  return compiled
}

export async function checkHelper() {
  const [command, ...args] = await helperCommand()
  const { stdout } = await exec(command, [...args, '--check'], {
    windowsHide: true,
    timeout: 15000,
    env: helperEnvironment(),
  })
  return JSON.parse(stdout)
}
