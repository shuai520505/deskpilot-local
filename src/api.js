// Public ESM entry point. Importing this module never opens a port or reads
// the screen. Consumers choose access mode when they create a session.
export { desktop } from '../desktop.js'
export { providerFromEnv } from './provider.js'
export { taskEvents } from './agent.js'
export { FrameDecoder } from './decoder.js'
export { startConsole } from './console.js'
export { diagnose } from './doctor.js'
