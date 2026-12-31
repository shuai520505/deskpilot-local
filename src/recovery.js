// Only drivers that can establish that no input was sent may raise this.
// A generic timeout, a blocked native session or a failed response after a
// click is never a safe reason to repeat that click.
export class BeforeInputError extends Error {
  constructor(reason = 'stale') {
    super(
      reason === 'incomplete'
        ? 'Complete the required fields before submitting this form.'
        : 'Browser target changed',
    )
    this.reason = reason
  }
}

export class ModelBusyError extends Error {
  constructor(status, retryMs) {
    super('Model endpoint returned HTTP ' + status)
    this.retryMs = retryMs
  }
}

const guidance = {
  stale:
    'The previous target changed BEFORE input. Observe the NEW page and re-plan using only its current IDs. Earlier applied actions remain in effect. Do not repeat them.',
  incomplete:
    'The form is incomplete. No submit was sent. Fill missing required fields using their current IDs and user-provided values. Ask if information is missing.',
  early:
    'Your claimed result is not visible and no action has been applied. Complete the requested task on the current screen. If this is not possible, ask for help.',
  invalid:
    'The last response was invalid and caused no input. Return exactly one valid JSON decision with current numeric IDs and no extra fields.',
}
// Corrections are part of the original call budget. No two consecutive
// failures may cause an unbounded retry loop.
export function recoveryBudget() {
  let count = 0,
    busy = false,
    pending
  return {
    get count() {
      return count
    },
    get correction() {
      return guidance[pending]
    },
    progressed() {
      pending = undefined
    },
    allow(reason, step, limit) {
      if (count >= 2 || pending || step >= limit - 1 || (reason === 'busy' && busy)) return false
      if (reason === 'busy') busy = true
      count++
      pending = reason
      return true
    },
  }
}
