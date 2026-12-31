import { z } from 'zod'

const literal = z
  .string()
  .min(1)
  .max(240)
  .regex(/^[^\p{Cc}\p{Cf}\p{Cs}]+$/u)
  .refine((s) => s.trim().length > 0)
export const goalSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('auto') }),
  z.strictObject({ kind: z.literal('read') }),
  z.strictObject({ kind: z.literal('text'), value: literal }),
  z.strictObject({ kind: z.literal('item'), value: literal }),
  z.strictObject({ kind: z.literal('field'), value: literal, name: literal.optional() }),
  z.strictObject({ kind: z.literal('checked'), value: literal }),
  z.strictObject({ kind: z.literal('unchecked'), value: literal }),
])
const plain = (s) => (s ?? '').replace(/\s+/gu, ' ').trim()
const editable = new Set([
  'Edit',
  'text',
  'search',
  'tel',
  'url',
  'email',
  'number',
  'textarea',
  'textbox',
  'contenteditable',
])
export function isEditor(el) {
  return el.editable === true || (el.editable !== false && editable.has(el.kind))
}
const single = (matches) => (matches.length === 1 ? matches[0] : undefined)
const controls = (s) => s.elements ?? []
const boxes = (s) =>
  controls(s).filter(
    (el) => ['CheckBox', 'checkbox'].includes(el.kind) && typeof el.checked === 'boolean',
  )
const fields = (s) => controls(s).filter(isEditor)
const matchesValue = (el, value) => el && !el.valueCut && el.value === value
const oneItem = (s, value) =>
  (s.items ?? []).filter((item) => plain(item) === plain(value)).length === 1

// Comparisons run locally. The requested condition is never copied to the model
// payload or accepted as part of a model decision.
export function matchesGoal(goal, shot) {
  switch (goal.kind) {
    case 'text':
      return plain(shot.text).includes(plain(goal.value))
    case 'item':
      return oneItem(shot, goal.value)
    case 'field': {
      const candidates = fields(shot).filter(
        (el) => !goal.name || plain(el.name) === plain(goal.name),
      )
      return Boolean(matchesValue(single(candidates), goal.value))
    }
    case 'checked':
    case 'unchecked': {
      const box = single(boxes(shot).filter((el) => plain(el.name) === plain(goal.value)))
      return box?.checked === (goal.kind === 'checked')
    }
    default:
      return false
  }
}

const change =
  /\b(?:add|enter|type|fill|select|choose|click|check|uncheck|create|insert|write|turn on|turn off)\b|添加|新增|输入|填入|填写|选择|点击|勾选|新建|写入|取消选中|键入/iu
const add = /\b(?:add|create|insert|append)\b|添加|新增|新建|加入|加到|插入/iu
const type = /\b(?:type|enter|fill|write|insert)\b|输入|填写|填入|写入|键入/iu
const toggle = /\b(?:check|uncheck|tick|untick|mark)\b|勾选|勾上|打勾|取消选中|取消勾选|标记为/iu
const uncheck = /\b(?:uncheck|untick)\b|取消选中|取消勾选|去掉勾/iu
const negative =
  /\b(?:do not|don['’]t|never|avoid|without|read[- ]only)\b|不要|请勿|禁止|不允许|只读|仅查看/iu
const other =
  /\b(?:submit|publish|save|send|delete|upload|download|email|post|purchase|pay|remove)\b|提交|发布|保存|发送|删除|上传|下载|付款|购买|下单/iu

// Only consider a literal from the operator's own instruction. In particular,
// a model cannot invent text, type it and certify itself with that value.
function requested(task, value) {
  const quoted = [...task.matchAll(/["“「『]([^"”」』]+)["”」』]/gu)].map((m) => m[1])
  if (quoted.length) return quoted.every((s) => s === value)
  // Do not promote an arbitrary substring of a task to its expected value.
  // Without quotes, only a simple, delimited instruction is unambiguous.
  const start = task.match(
    /\b(?:fill\b[^,.;\n]{1,80}?\bwith|type|enter|write|add|insert|append|create)\s+(?:exactly\s+)?|(?:输入|填写|填入|键入|添加|新增|写入)\s*/iu,
  )
  if (!start) return false
  const rest = task.slice(start.index + start[0].length)
  if (!rest.startsWith(value)) return false
  const tail = rest.slice(value.length)
  return /^(?:\s+(?:to|into|in)\s+(?:the |this |a |an )?(?:empty )?(?:task )?(?:list|field|input))?(?:[.!。！]?\s*$|[,.，。]\s*(?:(?:then )?(?:click add|say done|finish|when the field contains)\b|(?:再|然后)?点击添加|完成))/iu.test(
    tail,
  )
}

function sameField(a, b) {
  return a && b && a.kind === b.kind && a.name === b.name && a.id === b.id
}
function checkedTransition(task, initial, shot) {
  const before = boxes(initial),
    after = boxes(shot)
  const generic =
    /^(?:(?:check|uncheck|tick|untick) (?:the )?(?:only )?(?:item|box|checkbox)|(?:勾选|取消勾选)(?:唯一的|这个|该)?(?:复选框|条目|任务))[.!。！]?$/iu.test(
      task.trim(),
    )
  const target = single(
    after.filter((el) => (generic && after.length === 1) || (el.name && task.includes(el.name))),
  )
  if (!target || target.checked === uncheck.test(task)) return false
  return before.some((el) => sameField(el, target) && el.checked !== target.checked)
}

// Auto accepts only narrow, observable state transitions. Changes in pixels,
// focus, URL, timestamps, model prose and event counts alone are insufficient.
export function outcomeVerifier(task, goal) {
  const wantsChange = change.test(task) && !negative.test(task)
  let baseline
  const entries = []
  let activated = false,
    editedBoxes = false
  function observe(shot) {
    if (!baseline) baseline = { elements: shot.elements, items: shot.items }
    if (goal.kind !== 'auto') return matchesGoal(goal, shot) ? goal.kind : null
    if (shot.mode === 'desktop' || negative.test(task) || other.test(task)) return null
    if (
      entries.length > 1 ||
      /\band (?:mark|check|uncheck|add|create|choose|select|call)\b|并(?:标记|勾选|添加|选择)/iu.test(
        task,
      )
    )
      return null
    const value = single(entries)?.text
    if (!value) {
      if (editedBoxes && toggle.test(task) && checkedTransition(task, baseline, shot))
        return uncheck.test(task) ? 'unchecked' : 'checked'
      return null
    }
    if (!requested(task, value)) return null
    if (shot.mode === 'browser' && add.test(task)) {
      if (
        !activated ||
        baseline.items?.some((item) => plain(item) === plain(value)) ||
        !oneItem(shot, value)
      )
        return null
      if (toggle.test(task) && !/\bcheck (?:the )?(?:result|list|value|that)\b/iu.test(task))
        return null
      return 'item'
    }
    if (
      !type.test(task) ||
      activated ||
      editedBoxes ||
      add.test(task) ||
      /\b(?:and then|then) (?:click|press|select)\b|再(?:点|按|选)|然后(?:点|按|选)/iu.test(task)
    )
      return null
    const old = entries[0].editor
    if (!old || old.valueCut || old.value === value) return null
    if (fields(baseline).length > 1 && (!old.name || !task.includes(old.name))) return null
    const current = single(fields(shot).filter((el) => sameField(old, el)))
    return matchesValue(current, value) ? 'field' : null
  }
  let clicked
  function applied(action, shot) {
    const el = controls(shot).find((e) => e.id === action.id)
    if (action.action === 'fill' || action.action === 'type_text') {
      const editor =
        action.action === 'fill' ? el : (clicked ?? single(fields(shot).filter((e) => e.focused)))
      entries.push({ text: action.text, editor })
    }
    if (action.action === 'click' || action.action === 'check') {
      if (el && typeof el.checked === 'boolean') editedBoxes = true
      else if (!el || !isEditor(el)) activated = true
    }
    if (action.action === 'press' && action.key === 'Enter') activated = true
    clicked = action.action === 'click' && el && isEditor(el) ? el : undefined
  }
  return { observe, applied, wantsChange }
}
