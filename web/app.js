import { voiceSession } from './voice.js'

const $ = (id) => document.getElementById(id)
const canvas = $('screen')
const ctx = canvas.getContext('2d')
const labels = {
  dismiss: ['清除预览', 'Clear preview'],
  focusDemo: [
    '点击输入框或按 Enter 聚焦模拟输入框',
    'Click the field or press Enter to focus the demo field',
  ],
  stop: ['停止', 'Stop'],
  guide: ['使用指南', 'Quick guide'],
  screen: ['桌面预览', 'Desktop'],
  watch: ['连续预览', 'Watch'],
  snapshot: ['截取一帧', 'Capture one frame'],
  reset: ['重置演示', 'Reset demo'],
  goal: ['任务指令', 'Task'],
  dictate: ['语音', 'Voice'],
  run: ['运行', 'Run'],
  readAloud: ['朗读结果', 'Speak results'],
  activity: ['任务记录', 'Activity'],
  try: ['试试一个任务', 'Try a task'],
  clear: ['清空记录', 'Clear activity'],
  settings: ['会话设置', 'Session'],
  model: ['模型', 'Model'],
  destination: ['任务发送至', 'Task destination'],
  limit: ['步数上限', 'Step limit'],
  rate: ['预览帧率 (fps)', 'Preview rate (fps)'],
  realtime: ['任务中连续预览 · 60 秒', 'Live task preview · 60 s'],
  close: ['关闭', 'Close'],
  auto: ['直接运行识别出的指令，最多 60 秒', 'Run recognized commands for up to 60 seconds'],
  online: ['本机已连接', 'Connected locally'],
  connecting: ['正在连接', 'Connecting'],
  disconnected: ['连接失败', 'Disconnected'],
  demo: ['模拟桌面', 'Demo'],
  observe: ['只读', 'View only'],
  control: ['需确认操作', 'Control'],
  local: ['仅本机', 'This computer'],
  offline: ['离线演示', 'Offline demo'],
  none: ['未配置', 'Not configured'],
  demoPrivacy: ['模拟桌面不会操作你的电脑。', 'The demo cannot control your computer.'],
  privacy: [
    '完整主屏可能包含隐私。每次真实输入都需要本机确认。',
    'Your primary screen may contain private data. Confirm each live input locally.',
  ],
  intro: [
    '选择示例，观察助手如何点击、输入和核对。',
    'Run a sample to see how the assistant clicks, types and checks the result.',
  ],
  goalDemo: ['输入 你好，DeskPilot', 'Type Hello, DeskPilot'],
  goalLive: ['描述你希望助手完成的事', 'Describe what you want the assistant to do'],
  noModel: [
    '尚未配置视觉模型。可使用截图和连续预览。打开使用指南查看配置方式。',
    'Connect a vision model to run tasks. You can still capture or watch the screen. See the quick guide.',
  ],
  introLive: [
    '输入任务后，当前画面会发送至下方的模型服务。请先关闭敏感窗口。',
    'Running a task shares screenshots with the model service below. Close private windows first.',
  ],
  cover: [
    '尚未共享屏幕。点击相机按钮截取一帧，或开始 10 秒连续预览。',
    'Screen sharing is off. Capture one frame or watch for ten seconds.',
  ],
  idle: ['等待画面', 'No capture'],
  ready: ['预览就绪', 'Last frame'],
  focused: ['输入框已聚焦', 'Field focused'],
  unfocused: ['输入框未聚焦', 'Field idle'],
  empty: ['空', 'Empty'],
  observing: ['观察画面', 'Observe screen'],
  thinking: ['分析画面', 'Inspect screen'],
  click: ['点击', 'Click'],
  type_text: ['输入', 'Type'],
  press: ['按键', 'Press'],
  wait: ['等待', 'Wait'],
  applied: ['已执行', 'Applied'],
  done: ['任务完成', 'Task complete'],
  ask: ['需要帮助', 'Help needed'],
  limitReached: [
    '已达到步数上限，最后一步用于核对。',
    'Step limit reached. Last step reserved for verification.',
  ],
  stopped: ['已停止', 'Stopped'],
  watching: ['连续预览中', 'Watching'],
  watchEnd: ['预览结束', 'Preview ended'],
  noVoice: [
    '当前浏览器不支持语音识别，请使用键盘输入。',
    'Speech recognition is unavailable in this browser. Use the keyboard.',
  ],
  speechError: [
    '语音不可用，请检查权限、网络或浏览器支持。',
    'Speech unavailable. Check permissions, connection or browser support.',
  ],
  voiceNotice: [
    '麦克风由浏览器管理。浏览器可能将音频发送到语音服务。默认听写最多 20 秒，确认文字后再运行。',
    'Your browser handles the microphone and may send audio to a speech service. Dictation lasts up to 20 seconds. Review the text before running.',
  ],
  voiceAuto: [
    '勾选下方选项会自动提交识别结果。可说“停止”、按 Esc 或点击停止。使用真实桌面时仍需本机授权。',
    'With voice commands enabled, recognized speech starts tasks. Say “stop”, press Esc or click Stop. Live actions still require approval.',
  ],
  speechNotice: [
    '浏览器或系统的朗读服务可能接收任务结果。仅在确认内容可分享时开启。',
    'Your browser or operating system may send result text to a speech service. Enable only for content you can share.',
  ],
  enable: ['开启', 'Enable'],
  listening: ['正在聆听', 'Listening'],
  speaking: ['朗读中', 'Speaking'],
  acknowledge: ['知道了', 'Got it'],
  invalid: [
    '请用终端中显示的完整链接打开控制台。',
    'Open the complete private URL shown in the terminal.',
  ],
  interrupted: [
    '连接中断，请检查终端后再试。',
    'Connection interrupted. Check the terminal before retrying.',
  ],
  guideA: [
    '用下列命令启动不同会话。模式在启动时锁定。演示模式不会读取真实桌面，observe 只允许查看，control 的每个输入动作都要求确认。',
    'Launch a session using a command below. The mode stays fixed. Demo is simulated, observe is read-only and control requires confirmation for each input.',
  ],
  guideB: [
    '要接入视觉模型，在启动前设置 DESKPILOT_ENDPOINT 和 DESKPILOT_MODEL。请查看项目 docs/MODELS.md 了解请求格式、密钥和费用。',
    'For vision tasks, set DESKPILOT_ENDPOINT and DESKPILOT_MODEL before launching. See docs/MODELS.md for request formats, credentials and costs.',
  ],
  guideC: [
    '按 Enter 运行，按 Esc 停止。任务结束后请核实结果。关闭网页会取消进行中的请求，终端按 Ctrl+C 可退出服务。请勿分享控制台链接。',
    'Enter runs a task. Esc stops it. Check the result. Closing the page cancels a pending request. Ctrl+C stops the server. Keep the console URL private.',
  ],
}
let language =
  sessionStorage.getItem('lang') ?? (navigator.language.startsWith('zh') ? 'zh-CN' : 'en-US')
const t = (key) => labels[key]?.[language === 'zh-CN' ? 0 : 1] ?? key
const token = location.hash.slice(1) || sessionStorage.getItem('deskpilot')
if (token) sessionStorage.setItem('deskpilot', token)
history.replaceState(null, '', location.pathname)
let info,
  job,
  lastShot,
  playback = false,
  failed = false,
  dialogAction,
  sequence = -1

function warn(message = '') {
  $('notice').textContent = message
  $('notice').hidden = !message
}
function element(tag, text) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}
function modal(title, paragraphs, ok, action, commands = false) {
  $('dialog-title').textContent = title
  $('details').replaceChildren(
    ...paragraphs.map((s) => element(s.startsWith('node ') ? 'pre' : 'p', s)),
  )
  $('handsfree').hidden = !commands
  $('auto').checked = false
  $('agree').textContent = ok
  dialogAction = action
  $('dialog').showModal()
}
$('guide').onclick = () =>
  modal(
    t('guide'),
    [
      t('guideA'),
      'node index.js ui demo\nnode index.js ui observe\nnode index.js ui control',
      t('guideB'),
      t('guideC'),
    ],
    t('acknowledge'),
  )
$('close').onclick = () => $('dialog').close()
$('agree').onclick = () => {
  $('dialog').close()
  dialogAction?.()
}

const voice = voiceSession({
  transcript(text) {
    if (!job) $('task').value = text
  },
  command(text) {
    if (!job) beginTask(text)
  },
  stop: cancel,
  error(code) {
    warn(t(code === 'unsupported' ? 'noVoice' : 'speechError'))
  },
  change: controls,
})
$('dictate').onclick = () => {
  if (voice.listening) return voice.end()
  if (!voice.inputAvailable) return warn(t('noVoice'))
  modal(
    t('dictate'),
    [t('voiceNotice'), t('voiceAuto')],
    t('enable'),
    () => voice.start(language, $('auto').checked),
    true,
  )
}
$('read-aloud').onclick = () => {
  if (playback) {
    playback = false
    voice.silence()
    return
  }
  modal(t('readAloud'), [t('speechNotice')], t('enable'), () => {
    playback = true
    controls()
  })
}
function canTask() {
  return info && (info.mode === 'demo' || info.provider)
}
function controls() {
  const busy = Boolean(job)
  for (const id of ['snapshot', 'watch', 'rate', 'reset', 'limit', 'clear', 'language', 'realtime'])
    $(id).disabled = busy || !info
  $('run').disabled = busy || !canTask()
  $('task').disabled = busy || !canTask()
  $('dictate').disabled = !canTask()
  $('dictate').setAttribute('aria-pressed', voice.listening)
  $('read-aloud').disabled = !voice.outputAvailable || !canTask()
  $('read-aloud').setAttribute('aria-pressed', playback)
  $('voice-state').textContent = voice.listening
    ? t('listening')
    : voice.speaking
      ? t('speaking')
      : ''
  $('stop').disabled = !busy && !voice.listening && !voice.speaking
  $('screen').classList.toggle('interactive', info?.mode === 'demo' && !busy)
  $('examples')
    .querySelectorAll('button')
    .forEach((button) => {
      button.disabled = busy
    })
}
function translate() {
  document.documentElement.lang = language
  $('language').querySelector('span').textContent = language === 'zh-CN' ? 'EN' : '中文'
  document.querySelectorAll('[data-i]').forEach((node) => {
    node.textContent = t(node.dataset.i)
  })
  document.querySelectorAll('[data-label]').forEach((node) => {
    node.setAttribute('aria-label', t(node.dataset.label))
    node.title = t(node.dataset.label)
  })
  $('dictate').setAttribute('aria-label', t('dictate'))
  $('log').setAttribute('aria-label', t('activity'))
  $('connection').textContent = t(info ? 'online' : failed ? 'disconnected' : 'connecting')
  $('connection').classList.toggle('online', Boolean(info))
  $('cover-copy').textContent = failed ? t('invalid') : t('cover')
  controls()
  if (!info) return
  const demo = info.mode === 'demo'
  $('mode').textContent = t(info.mode)
  $('mode').dataset.mode = info.mode
  $('privacy').textContent = t(demo ? 'demoPrivacy' : 'privacy')
  $('model-name').textContent = info.provider?.name ?? t(demo ? 'offline' : 'none')
  $('destination').textContent = info.provider?.origin ?? t('local')
  $('version').textContent = 'v' + info.version
  $('task').placeholder = t(demo ? 'goalDemo' : 'goalLive')
  $('reset').title = t(demo ? 'reset' : 'dismiss')
  $('reset').setAttribute('aria-label', $('reset').title)
  if (demo) {
    canvas.tabIndex = 0
    canvas.setAttribute('role', 'button')
    canvas.setAttribute('aria-label', t('focusDemo'))
  }
  $('live-option').hidden = !canTask()
  $('intro').textContent = t(info.provider ? 'introLive' : demo ? 'intro' : 'noModel')
  $('examples').replaceChildren()
  if (demo) {
    const samples =
      language === 'zh-CN'
        ? ['输入 你好，DeskPilot', '读取内容', '删除最后一个字']
        : ['Type Hello, DeskPilot', 'Read the field', 'Backspace']
    samples.forEach((value, i) => {
      const button = element('button', value)
      button.dataset.index = '0' + (i + 1)
      button.onclick = () => {
        $('task').value = value
        beginTask(value)
      }
      $('examples').append(button)
    })
  }
  status()
}
$('language').onclick = () => {
  voice.end()
  voice.silence()
  language = language === 'zh-CN' ? 'en-US' : 'zh-CN'
  sessionStorage.setItem('lang', language)
  translate()
}

async function request(path, input = {}, signal) {
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
    },
    body: JSON.stringify(input),
    signal,
  })
  if (!response.ok) {
    const { error } = await response.json()
    throw Error(response.status === 403 ? t('invalid') : error)
  }
  return response
}
async function events(response, signal, consume) {
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let line = '',
    ended = false
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      line += value
      let offset
      while ((offset = line.indexOf('\n')) !== -1) {
        signal.throwIfAborted()
        const event = JSON.parse(line.slice(0, offset))
        line = line.slice(offset + 1)
        if (event.type === 'error') throw Error(event.error)
        if (event.type === 'end') ended = true
        else await consume(event)
      }
    }
    if (!ended || line) throw Error(t('interrupted'))
  } finally {
    await reader.cancel().catch(() => {})
  }
}
function status() {
  $('capture-state').classList.remove('live')
  $('capture-state').textContent = t(
    !lastShot
      ? 'idle'
      : lastShot.mode === 'demo'
        ? lastShot.active
          ? 'focused'
          : 'unfocused'
        : 'ready',
  )
  $('dimensions').textContent = lastShot ? canvas.width + ' × ' + canvas.height : ''
  $('value').textContent = lastShot?.mode === 'demo' ? lastShot.value || t('empty') : ''
}
async function display(shot, signal) {
  if (shot.kind && shot.kind !== 'full' && shot.base !== sequence) throw Error(t('interrupted'))
  if (shot.data) {
    const img = new Image()
    img.src = 'data:image/png;base64,' + shot.data
    await img.decode()
    signal.throwIfAborted()
    if (!shot.rect) {
      canvas.width = shot.width
      canvas.height = shot.height
    }
    const { x, y } = shot.rect ?? { x: 0, y: 0 }
    ctx.clearRect(x, y, img.width, img.height)
    ctx.drawImage(img, x, y)
    $('cover').hidden = true
  }
  sequence = shot.seq ?? -1
  if (!shot.kind) lastShot = { mode: shot.mode, active: shot.active, value: shot.value }
  else if (!lastShot) lastShot = { mode: info.mode }
  status()
}
function clearActivity() {
  $('log').replaceChildren()
  $('log').hidden = true
  $('starter').hidden = false
  $('result').hidden = true
  $('clear').hidden = true
  $('counter').textContent = ''
}
let targetTimer
function target(event) {
  const overlay = $('target')
  clearTimeout(targetTimer)
  overlay.width = canvas.width
  overlay.height = canvas.height
  if (event?.x === undefined) return
  const c = overlay.getContext('2d')
  const radius = Math.max(9, canvas.width / 60)
  c.beginPath()
  c.arc(event.x, event.y, radius, 0, 2 * Math.PI)
  c.fillStyle = 'rgba(255,103,47,0.22)'
  c.fill()
  c.lineWidth = radius / 3
  c.strokeStyle = 'white'
  c.stroke()
  c.lineWidth = radius / 5
  c.strokeStyle = '#ca4617'
  c.stroke()
  c.beginPath()
  c.arc(event.x, event.y, radius / 4, 0, Math.PI * 2)
  c.fillStyle = '#ca4617'
  c.fill()
}
function log(text, meta = '') {
  const list = $('log')
  $('starter').hidden = true
  list.hidden = false
  $('clear').hidden = false
  const item = element('li', text)
  if (meta) item.prepend(element('small', meta))
  list.append(item)
  list.scrollTop = list.scrollHeight
}
function result(message, alert = false) {
  $('result').hidden = false
  $('result').textContent = message
  $('result').classList.toggle('warn', alert)
  $('clear').hidden = false
}
$('clear').onclick = clearActivity
async function cancel() {
  voice.end()
  voice.silence()
  if (!job || job.cancelled) return
  const stopping = job
  stopping.cancelled = true
  stopping.pending = request('stop', {}, AbortSignal.timeout(2000)).catch(() => {})
  stopping.controller.abort()
}

async function operate(path, params = {}, consume) {
  if (job || !info) return
  voice.silence()
  warn()
  const active = { controller: new AbortController() }
  job = active
  const { signal } = active.controller
  controls()
  try {
    const response = await request(path, params, signal)
    if (consume) await events(response, signal, consume)
    else await display(await response.json(), signal)
  } catch (e) {
    if (!active.cancelled) warn(e.message)
  } finally {
    target()
    if (active.cancelled) {
      await active.pending
      result(t('stopped'), true)
    }
    job = null
    controls()
    status()
  }
}
function beginTask(task) {
  if (job || !canTask() || !task.trim()) return
  if (!$('limit').reportValidity()) return
  clearActivity()
  log(task)
  const limit = Number($('limit').value)
  const live = $('realtime').checked
  const options = live ? { task, limit, fps: Number($('rate').value) } : { task, limit }
  sequence = -1
  return operate(live ? 'live' : 'task', options, async (event) => {
    const { type, step, shot, action } = event
    if (type === 'sample') {
      await display(event.frame, job.controller.signal)
      $('capture-state').classList.add('live')
      $('capture-state').textContent = t('watching')
      return
    }
    if (type === 'analysis') {
      lastShot = event.state
      status()
      $('capture-state').textContent = t('thinking')
    }
    $('counter').textContent = step + ' / ' + limit
    if (type === 'observing') log(t(type), String(step).padStart(2, '0'))
    if (type === 'frame') {
      await display(shot, job.controller.signal)
      $('capture-state').textContent = t('thinking')
    }
    if (type === 'proposal') {
      target(event)
      const detail =
        event.x != null
          ? '(' + event.x + ', ' + event.y + ')'
          : event.characters
            ? event.characters + (language === 'zh-CN' ? ' 个字符' : ' characters')
            : (event.key ?? event.ms + ' ms')
      log(t(action) + ' ' + detail)
    }
    if (type === 'applied') {
      targetTimer = setTimeout(() => target(), 480)
      log(t(type) + ' · ' + t(action))
    }
    if (['done', 'ask', 'limit'].includes(type)) {
      const text = type === 'limit' ? t('limitReached') : event.message
      result(text, type !== 'done')
      if (playback) voice.speak(text, language)
    }
  })
}
$('composer').onsubmit = (event) => {
  event.preventDefault()
  beginTask($('task').value)
}
$('stop').onclick = cancel
$('snapshot').onclick = () => operate('snapshot')
$('reset').onclick = () => {
  clearActivity()
  $('task').value = ''
  warn()
  target()
  if (info.mode === 'demo') return operate('reset')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  lastShot = undefined
  sequence = -1
  $('cover').hidden = false
  status()
}
$('watch').onclick = () => {
  const fps = Number($('rate').value)
  sequence = -1
  operate('frames', { fps, frames: fps * 10 }, async ({ frame }) => {
    await display(frame, job.controller.signal)
    $('capture-state').classList.add('live')
    $('capture-state').textContent = t('watching') + ' · ' + (frame.seq + 1) + '/' + fps * 10
  })
}
canvas.onkeydown = (event) => {
  if (!job && info?.mode === 'demo' && ['Enter', ' '].includes(event.key)) {
    event.preventDefault()
    operate('click', { x: 240, y: 120 })
  }
}
canvas.onclick = (event) => {
  if (job || info?.mode !== 'demo') return
  const box = canvas.getBoundingClientRect()
  const x = Math.floor(((event.clientX - box.left) * canvas.width) / box.width)
  const y = Math.floor(((event.clientY - box.top) * canvas.height) / box.height)
  operate('click', { x, y })
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') cancel()
})
window.addEventListener('pagehide', () => {
  voice.end()
  voice.silence()
  job?.controller.abort()
})
translate()
try {
  info = await (await request('info')).json()
  $('realtime').checked = info.mode === 'demo'
  translate()
  if (info.mode === 'demo') await operate('snapshot')
} catch (e) {
  failed = true
  translate()
  warn(e.message)
}
