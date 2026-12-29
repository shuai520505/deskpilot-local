import { checkHelper } from './platform.js'
import { loadCapture } from './native.js'
import { providerFromEnv } from './provider.js'

export async function diagnose() {
  const result = {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    issues: [],
  }
  try {
    const provider = providerFromEnv()
    result.model = provider ? { format: provider.format, origin: provider.origin } : null
  } catch (e) {
    result.issues.push(e.message)
  }
  try {
    result.capture = Boolean(loadCapture())
  } catch (e) {
    result.capture = false
    result.issues.push(e.message)
  }
  try {
    result.helper = await checkHelper()
    if (result.helper.platform === 'linux') {
      if (!result.helper.tkinter || !result.helper.tools)
        result.issues.push('Install python3-tk, xdotool and x11-xserver-utils')
      if (!result.helper.x11) result.issues.push('Live mode needs a local X11 session')
    }
  } catch (e) {
    result.issues.push(
      e.message.startsWith('Could not')
        ? e.message
        : 'Native helper unavailable. Check docs/PLATFORMS.md.',
    )
  }
  return result
}
