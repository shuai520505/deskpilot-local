import { setTimeout as delay } from 'node:timers/promises'
import { z } from 'zod'
import { tools } from '../desktop.js'
import { interruptible } from './cancellation.js'

const sentence = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .regex(/^[^\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]+$/u)
export const taskOptions = z.strictObject({
  task: sentence,
  limit: z.number().int().min(1).max(24).default(8),
})
const choices = z.discriminatedUnion('action', [
  ...Object.entries(tools)
    .filter(([action]) => action !== 'screenshot')
    .map(([action, [, schema]]) => schema.extend({ action: z.literal(action) })),
  z.strictObject({ action: z.literal('wait'), ms: z.number().int().min(100).max(2000) }),
  z.strictObject({ action: z.literal('done'), message: sentence }),
  z.strictObject({ action: z.literal('ask'), message: sentence }),
])

export function validateDecision(raw, shot) {
  const decision = choices.safeParse(raw)
  if (!decision.success) throw Error('Invalid model decision. Nothing was sent.')
  const { action, x, y } = decision.data
  if (shot.mode === 'observe' && !['wait', 'ask', 'done'].includes(action))
    throw Error('Read only. Model requested input.')
  if (x >= shot.width || y >= shot.height) throw Error('Model selected a point outside the screen')
  return decision.data
}

// This intentionally small offline lesson uses the simulated field's state.
// It never falls back to a real desktop or an external service.
export function lesson({ shot, task, history }) {
  if (shot.mode !== 'demo') throw Error('Configure a vision provider before using live tasks')
  const zh = /[\u3400-\u9fff]/u.test(task)
  const done = (message) => ({ action: 'done', message })
  const focus = () => ({ action: 'click', x: 240, y: 120 })
  if (/^(read|show|读取|查看)( the field|内容)?$/iu.test(task))
    return done((zh ? '输入框内容为「' : 'Field contains “') + shot.value + (zh ? '」' : '”'))
  if (/^(focus|click|聚焦|点击)( the field|输入框)?$/iu.test(task))
    return shot.active ? done(zh ? '输入框已聚焦' : 'Field focused') : focus()
  if (/^(delete|backspace|退格|删除最后一个字)$/iu.test(task)) {
    if (history.some((h) => h.action === 'press') || !shot.value)
      return done(zh ? '已检查输入框' : 'Field checked')
    return shot.active ? { action: 'press', key: 'Backspace' } : focus()
  }
  const match = task.match(/^(?:type\s+|输入\s*)(.+)$/iu)
  if (!match)
    return {
      action: 'ask',
      message: zh
        ? '离线演示支持“输入 你好”、“读取”、“聚焦”和“退格”。'
        : 'Try “Type Hello”, “Read”, “Focus” or “Backspace” in the offline demo.',
    }
  const text = match[1]
  if (history.some((h) => h.action === 'type_text')) {
    if (!shot.value.endsWith(text)) throw Error('Could not verify the field')
    return done(zh ? '已输入并核对文字' : 'Text entered and verified')
  }
  return shot.active ? { action: 'type_text', text } : focus()
}

export async function* taskEvents(run, provider, options, signal) {
  const { task, limit } = taskOptions.parse(options)
  if (!provider && run.mode !== 'demo')
    throw Error('Configure a vision provider before using live tasks')
  const budget = AbortSignal.timeout(5 * 60 * 1000)
  const stop = signal ? AbortSignal.any([signal, budget]) : budget
  const history = []
  let previous
  for (let step = 1; step <= limit; step++) {
    stop.throwIfAborted()
    yield { type: 'observing', step, limit }
    stop.throwIfAborted()
    const shot = await run('screenshot', {}, stop)
    stop.throwIfAborted()
    yield { type: 'frame', step, shot }
    stop.throwIfAborted()
    const context = { task, limit, step, history, shot }
    const raw = provider
      ? await interruptible(stop, () => provider.plan(context, stop))
      : lesson(context)
    stop.throwIfAborted()
    const decision = validateDecision(raw, shot)
    const { action, ...args } = decision
    if (action === 'done' || action === 'ask') {
      yield { type: action, step, message: args.message }
      return
    }
    if (step === limit) break
    if (
      action !== 'wait' &&
      previous?.image === shot.data &&
      previous.action === JSON.stringify(decision)
    )
      throw Error('Repeated action on an unchanged screen. Inspect it before continuing.')
    previous = { image: shot.data, action: JSON.stringify(decision) }
    yield {
      type: 'proposal',
      step,
      action,
      ...(args.text ? { characters: [...args.text].length } : args),
    }
    stop.throwIfAborted()
    if (action === 'wait') await delay(args.ms, undefined, { signal: stop })
    else await run(action, args, stop)
    stop.throwIfAborted()
    history.push(decision)
    yield { type: 'applied', step, action }
    if (action !== 'wait') await delay(run.mode === 'demo' ? 180 : 350, undefined, { signal: stop })
  }
  yield {
    type: 'limit',
    step: limit,
    message: 'Step limit reached. The last observation was reserved for verification.',
  }
}
