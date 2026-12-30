export type Mode = 'demo' | 'observe' | 'control'
export type Key =
  | 'Enter'
  | 'Escape'
  | 'Tab'
  | 'Space'
  | 'Backspace'
  | 'Delete'
  | 'Left'
  | 'Right'
  | 'Up'
  | 'Down'
  | 'Home'
  | 'End'
  | 'PageUp'
  | 'PageDown'
export interface Point {
  x: number
  y: number
}
export interface Size {
  width: number
  height: number
}
export interface OperationArgs {
  click: Point & { button?: 'left' | 'right'; count?: 1 | 2 }
  move: Point
  scroll: Point & { amount: number }
  type_text: { text: string }
  press: { key: Key }
}
export type Operation = keyof OperationArgs
export type Decision =
  | { [K in Operation]: { action: K } & OperationArgs[K] }[Operation]
  | { action: 'wait'; ms: number }
  | { action: 'ask' | 'done'; message: string }
export interface Screen extends Size {
  mode: Mode
  active?: boolean
  value?: string
  cursor?: number
  pointer?: Point | null
  wheel?: number
}
export interface Screenshot extends Screen {
  data: string
}
export type Frame = Size & { seq: number; time: number } & (
    | { kind: 'full'; data: string }
    | { kind: 'patch'; base: number; rect: Point & Size; data: string }
    | { kind: 'same'; base: number }
  )
export interface StreamOptions {
  frames?: number
  fps?: number
}
export class FrameDecoder {
  readonly seq: number | undefined
  push(frame: Frame): Size & { data: Uint8Array }
  png(): Uint8Array
}
export interface TaskOptions {
  task: string
  limit?: number
}
export interface PlanningContext extends Required<TaskOptions> {
  step: number
  history: readonly Decision[]
  shot: Screenshot
}
export interface Provider {
  name: string
  origin: string
  format?: string
  plan(context: PlanningContext, signal: AbortSignal): Decision | Promise<Decision>
}
type Progress =
  | { type: 'observing'; step: number; limit: number }
  | {
      type: 'proposal'
      step: number
      action: Operation | 'wait'
      x?: number
      y?: number
      amount?: number
      key?: Key
      characters?: number
      ms?: number
      button?: string
      count?: number
    }
  | { type: 'applied'; step: number; action: Operation | 'wait' }
  | { type: 'done' | 'ask' | 'limit'; step: number; message: string }
export type TaskEvent = Progress | { type: 'frame'; step: number; shot: Screenshot }
export type LiveEvent =
  Progress | { type: 'sample'; frame: Frame } | { type: 'analysis'; step: number; state: Screen }
export interface DesktopSession {
  readonly mode: Mode
  (action: 'screenshot', args?: Record<string, never>, signal?: AbortSignal): Promise<Screenshot>
  <K extends Operation>(
    action: K,
    args: OperationArgs[K],
    signal?: AbortSignal,
  ): Promise<Screen & { sent?: boolean }>
  frames(options?: StreamOptions, signal?: AbortSignal): AsyncGenerator<Frame, void>
  live(
    provider: Provider | null,
    options: TaskOptions & { fps?: number },
    emit: (event: LiveEvent, signal: AbortSignal) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<void>
}
export function desktop(mode?: Mode, options?: { destination?: string }): DesktopSession
export function taskEvents(
  run: DesktopSession,
  provider: Provider | null,
  options: TaskOptions,
  signal?: AbortSignal,
): AsyncGenerator<TaskEvent, void>
export function providerFromEnv(env?: Record<string, string | undefined>): Provider | null
export function startConsole(options?: {
  mode?: Mode | 'agent'
  headless?: boolean
  provider?: Provider | null
  version?: string
  port?: number
  signal?: AbortSignal
}): Promise<{ url: string; origin: string; close(): void }>
export function diagnose(): Promise<{
  node: string
  platform: string
  arch: string
  issues: string[]
  capture: boolean
  model?: { format: string; origin: string } | null
  helper?: Record<string, unknown>
}>
