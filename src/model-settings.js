import { z } from 'zod'
import { endpointURL, providerFromEnv } from './provider.js'
import { desktop } from '../desktop.js'

export const modelSettings = z.strictObject({
  endpoint: z.string().trim().min(1).max(1000),
  format: z.enum(['chat', 'responses', 'anthropic']),
  model: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .regex(/^[^\p{C}]+$/u),
  key: z
    .string()
    .trim()
    .max(4096)
    .regex(/^[\x21-\x7e]*$/)
    .default(''),
  vision: z.boolean().default(false),
})

export function resolveEndpoint(input, format) {
  const url = endpointURL(input)
  const path = url.pathname.replace(/\/+$/, '')
  const suffix = { chat: '/chat/completions', responses: '/responses', anthropic: '/messages' }[
    format
  ]
  if (!suffix) throw Error('Unknown format')
  if (!path || /\/v\d+(?:beta)?$/i.test(path)) url.pathname = (path || '/v1') + suffix
  else if (/\/(?:chat\/completions|responses|messages)$/.test(path) && !path.endsWith(suffix))
    throw Error('Endpoint does not match the selected protocol')
  return url
}

// The probe cannot see a user's windows, browser data or a previous task.
// It never executes model output. Discard the new provider if the probe fails.
export async function connectModel(input, signal, send) {
  const { endpoint, format, model, key, vision } = modelSettings.parse(input)
  const url = resolveEndpoint(endpoint, format)
  if (!key && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    throw Error('An API key is required for a remote service')
  const provider = providerFromEnv(
    {
      DESKPILOT_ENDPOINT: url.href,
      DESKPILOT_MODEL: model,
      DESKPILOT_FORMAT: format,
      DESKPILOT_API_KEY: key,
    },
    send,
  )
  const start = performance.now()
  const shot = vision ? await desktop()('screenshot', {}, signal) : { mode: 'connection-test' }
  const reply = await provider.plan(
    {
      instructions:
        'This is an API connectivity test. Return only the JSON object {"action":"done","message":"OK"}.',
      task: 'Reply with the JSON object exactly as instructed. No other text.',
      history: [],
      step: 1,
      limit: 1,
      shot,
    },
    signal,
  )
  signal?.throwIfAborted()
  if (
    !z
      .strictObject({ action: z.literal('done'), message: z.string().trim().min(1).max(120) })
      .safeParse(reply).success
  )
    throw Error('Connection test expected a JSON decision')
  return { provider, ms: Math.round(performance.now() - start) }
}
