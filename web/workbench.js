import { voiceSession } from './voice.js'

const $ = (id) => document.getElementById(id)
const token = location.hash.slice(1) || sessionStorage.getItem('deskpilot')
if (token) sessionStorage.setItem('deskpilot', token)
history.replaceState(null, '', location.pathname)
let zh = (sessionStorage.getItem('lang') || navigator.language).startsWith('zh')
const copy = {
  help: ['使用指南', 'Guide'],
  stop: ['停止', 'Stop'],
  model: ['连接模型', 'Connect a model'],
  preset: ['服务商', 'Provider'],
  custom: ['自定义 · OpenAI 兼容', 'Custom · OpenAI compatible'],
  endpoint: ['API 地址 · Base URL', 'Base URL or full endpoint'],
  format: ['接口协议', 'API format'],
  modelId: ['模型 ID', 'Model ID'],
  connect: ['测试并连接', 'Test & connect'],
  keyHint: [
    '密钥仅在本机服务内存中使用，不写入项目。',
    'Your key stays in server memory and is sent only to this endpoint.',
  ],
  probe: [
    '连接测试会发起一次模型请求，可能产生费用。',
    'The connection test makes one potentially billable request.',
  ],
  target: ['操作目标', 'Control target'],
  browser: ['浏览器', 'Browser'],
  window: ['单窗口', 'Window'],
  desktop: ['主屏', 'Desktop'],
  startUrl: ['起始网址', 'Start URL'],
  selectWindow: ['选择一个已打开的窗口', 'Choose a visible window'],
  resume: ['继续上次的浏览器窗口', 'Continue in the previous browser window'],
  vision: ['同时发送截图给视觉模型', 'Include screenshots for vision models'],
  limit: ['模型调用上限', 'Max model calls'],
  task: ['你希望模型做什么？', 'What should the model do?'],
  finishWhen: ['完成条件', 'Finish when'],
  goalAuto: ['自动核对', 'Automatic check'],
  goalText: ['出现指定文字', 'Text appears'],
  goalItem: ['列表中有一条匹配项', 'One matching list item'],
  goalField: ['输入框的值等于', 'Field equals'],
  goalChecked: ['复选框已勾选', 'Checkbox selected'],
  goalUnchecked: ['复选框未勾选', 'Checkbox cleared'],
  goalRead: ['只读问答', 'Read only'],
  fieldName: ['输入框名称（可选）', 'Field name (optional)'],
  check: ['设置勾选状态', 'Set checkbox'],
  answer: ['只读回答', 'Answer'],
  unverified: ['待核实', 'Needs review'],
  example: ['填入示例', 'Use example'],
  run: ['开始执行', 'Run task'],
  voice: ['语音', 'Dictate'],
  preview: ['执行画面', 'Preview'],
  release: ['关闭浏览器', 'Close browser'],
  activity: ['执行记录', 'Activity'],
  clear: ['清空', 'Clear'],
  edit: ['更换模型', 'Change model'],
  disconnect: ['断开并清除', 'Disconnect & clear'],
  cancel: ['取消', 'Cancel'],
  footer: [
    '控制台仅限本机。请勿分享访问链接，操作前请关闭敏感内容。',
    'Private local console. Keep the link private and close sensitive content before running.',
  ],
  logHint: [
    '这里将显示每一步操作、模型耗时和最终结果。',
    'Actions, model latency and the final result will appear here.',
  ],
  online: ['本机服务在线', 'Local server online'],
  offline: ['连接失败', 'Disconnected'],
  connecting: ['连接本机', 'Connecting'],
  linked: ['已连接', 'Connected'],
  unlinked: ['待配置', 'Set up'],
  testing: ['测试中', 'Testing'],
  idle: ['待命', 'Idle'],
  ready: ['准备就绪', 'Ready'],
  starting: ['正在启动', 'Starting'],
  reading: ['正在读取', 'Reading'],
  thinking: ['模型决策中', 'Thinking'],
  running: ['正在执行', 'Acting'],
  stopped: ['已停止', 'Stopped'],
  done: ['已完成', 'Completed'],
  ask: ['需要接手', 'Needs help'],
  limitHit: ['达到上限', 'Limit reached'],
  error: ['出现问题', 'Error'],
  editing: ['正在修改', 'Editing'],
  emptyBrowser: ['等待浏览器任务', 'Ready for a browser task'],
  emptyWindow: ['等待窗口任务', 'Ready for a window task'],
  browserHint: [
    '可填起始网址，也可在指令中写完整网址。没有网址时会在独立浏览器打开本地待办清单。',
    'Set a URL here or in your task. With no URL the separate browser opens a local task list.',
  ],
  windowHint: [
    '选择窗口并开始执行。确认系统提示后，模型将在这个窗口内连续操作。按 F8 可随时停止。',
    'Choose a window and run. Approve once to grant control of this window. Press F8 to stop.',
  ],
  placeholder: ['可选 · https://…', 'Optional · https://…'],
  browserTask: [
    '例如，在待办清单中添加“周五整理报告”，再勾选完成。',
    'For example, add “Review notes” to the task list and mark it complete.',
  ],
  windowTask: [
    '描述要点击的按钮、输入的文字和预期结果。',
    'Describe what to click, what to enter and what to verify.',
  ],
  pick: ['请选择窗口', 'Select a window'],
  refresh: ['刷新窗口列表', 'Refresh window list'],
  zoom: ['放大预览', 'Enlarge preview'],
  wait: ['等待', 'Wait'],
  click: ['点击', 'Click'],
  move: ['移动', 'Move'],
  press: ['按键', 'Press'],
  fill: ['填写', 'Fill'],
  type_text: ['输入', 'Type'],
  select: ['选择', 'Select'],
  scroll: ['滚动', 'Scroll'],
  back: ['返回', 'Back'],
  more: ['已达模型调用上限。请检查最后画面。', 'Model call limit reached. Check the last frame.'],
  noKey: ['请先连接模型', 'Connect a model first'],
  noWindow: ['请先选择目标窗口', 'Choose a window first'],
  noFrame: ['尚未采集画面', 'No frame captured'],
  frame: ['最近一次观察', 'Last observation'],
  invalid: [
    '模型格式有误，未执行。下一轮重新观察。',
    'Invalid decision. No input sent. Observing again.',
  ],
  localKey: ['仅本机服务可留空', 'Optional on loopback'],
  voiceNote: [
    '浏览器可能会将音频传给语音服务。只听写，核对指令后点击开始执行。',
    'Your browser may send audio to its speech service. Review your dictation before running.',
  ],
  enable: ['开始听写', 'Dictate'],
  listening: ['聆听中…', 'Listening…'],
  ok: ['知道了', 'Got it'],
}
const tr = (a, b) => (zh ? a : b)
const t = (k) => (copy[k] ? tr(...copy[k]) : k)
const presets = {
  custom: ['', 'chat', ''],
  openai: ['https://api.openai.com/v1', 'responses', 'gpt-4.1-mini'],
  mimo: ['https://api.xiaomimimo.com/v1', 'chat', 'mimo-v2.6-flash'],
  qwen: ['https://dashscope.aliyuncs.com/compatible-mode/v1', 'chat', 'qwen3-vl-plus'],
  anthropic: ['https://api.anthropic.com/v1', 'anthropic', ''],
  ollama: ['http://127.0.0.1:11434/v1', 'chat', ''],
  local: ['http://127.0.0.1:1234/v1', 'chat', ''],
}
const formatError = (message) => {
  if (!zh) return message
  const http = message.match(/endpoint returned HTTP (\d+)/)?.[1]
  if (http)
    return (
      'HTTP ' +
      http +
      ' · ' +
      ({
        400: '检查模型 ID、协议和图片支持。',
        401: '请检查 API Key 和服务地址。',
        403: '请检查密钥权限、模型和区域。',
        404: '请检查 API 地址和模型 ID。',
        429: '请求过多或额度不足。',
      }[http] ?? '模型服务请求失败，请检查服务状态。')
    )
  return (
    {
      'Invalid request': '参数有误，请检查密钥、地址、任务和步数。',
      'Open the private link printed by DeskPilot.': '请从终端重新打开完整的私有链接。',
      'Invalid DESKPILOT_ENDPOINT': 'API 地址无效。',
      'Use HTTPS or a loopback HTTP endpoint': '远程服务必须使用 HTTPS。本机地址可用 HTTP。',
      'Endpoint does not match the selected protocol':
        '地址与协议不匹配。请检查 Chat、Responses 或 Messages。',
      'Could not reach the model endpoint. Check its URL and connection.':
        '无法连接模型，请检查服务地址与网络。',
      'Model must return one JSON decision': '模型没有返回有效的 JSON 动作，请检查协议和模型能力。',
      'Connection test expected a JSON decision':
        '模型未通过结构化回复测试，请更换模型或检查协议。',
      'Model request timed out': '模型请求超时，请检查网络或改用更快的模型。',
      'Window session stopped': '窗口控制已停止。请检查目标是否保持在前台。',
      'Window changed or lost focus': '窗口已变化或失去焦点，已停止操作。',
      'Protected field': '检测到受保护的输入框，已停止。',
      'Choose a window again': '请刷新并重新选择窗口。',
      Denied: '已拒绝窗口授权。',
      'Browser closed': '浏览器已关闭。',
      'Could not open the start page. Check the URL and connection.':
        '起始页面打开失败，请检查网址和网络。',
      'Use a public HTTP or HTTPS page without credentials':
        '请使用不含账号信息的公开 HTTP 或 HTTPS 地址。',
      'No accessible controls. Use vision for this window.':
        '未能读取此窗口的控件，请使用支持视觉的模型并开启截图。',
      'Invalid model decision. Nothing was sent.': '模型动作格式错误，本步没有操作。',
      'Complete the required fields before submitting this form.':
        '表单还有未填或格式有误的必填项，已停止提交。',
      'Repeated action on an unchanged screen. Inspect it before continuing.':
        '画面没有变化，已阻止重复操作。请检查任务进度。',
      'Model changed. Reload the console.': '另一页面改变了模型，请刷新控制台。',
      'Task exceeded five minutes': '任务已运行五分钟，已停止。',
      Stopped: '已停止。',
      'Failed to fetch': '本机服务连接中断，请检查启动窗口。',
    }[message] ?? message
  )
}
let info,
  job,
  editing = false,
  mode = 'browser',
  phase = 'idle',
  timer,
  started,
  exampleGoal = false,
  actions = 0,
  calls = 0,
  failed = false
const voice = voiceSession({
  transcript(s) {
    if (!job) {
      $('task').value = s
      clearExampleGoal()
    }
  },
  command() {},
  stop: cancel,
  error() {
    warn(
      tr(
        '当前浏览器无法听写，请检查语音权限或用键盘输入。',
        'Dictation unavailable. Check permissions or use the keyboard.',
      ),
    )
  },
  change: controls,
})
function warn(message = '') {
  $('notice').hidden = !message
  $('notice').textContent = message
  if (message) $('notice').scrollIntoView({ block: 'nearest' })
}
function clear() {
  $('log').replaceChildren()
  $('result').textContent = ''
  $('result').hidden = $('log').hidden = $('clear').hidden = true
  $('empty-log').hidden = false
  $('frame').hidden = true
  $('frame').removeAttribute('src')
  $('large-frame').removeAttribute('src')
  $('empty').hidden = false
  $('frame-status').classList.remove('active')
  $('metrics').textContent = $('elapsed').textContent = $('counter').textContent = ''
  actions = calls = 0
  phase = 'idle'
  warn()
  controls()
}
function log(text, meta = '') {
  const node = document.createElement('li')
  node.textContent = text
  if (meta) {
    const small = document.createElement('small')
    small.textContent = meta
    node.prepend(small)
  }
  $('log').append(node)
  $('log').hidden = $('clear').hidden = false
  $('empty-log').hidden = true
  $('log').scrollTop = $('log').scrollHeight
}
function dialog(title, content, ok, action) {
  $('dialog-title').textContent = title
  $('details').replaceChildren(
    ...content.map((text) => {
      const p = document.createElement('p')
      p.textContent = text
      return p
    }),
  )
  $('agree').textContent = ok
  $('dismiss').hidden = !action
  $('dismiss').onclick = () => $('dialog').close()
  $('agree').onclick = () => {
    $('dialog').close()
    action?.()
  }
  $('dialog').showModal()
}
async function request(path, input = {}, signal) {
  const res = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify(input),
    signal,
  })
  if (!res.ok) throw Error((await res.json()).error)
  return res
}
async function getInfo() {
  info = await (await request('info')).json()
}
function localKey() {
  let local = false
  try {
    local = ['127.0.0.1', 'localhost', '[::1]'].includes(new URL($('endpoint').value).hostname)
  } catch {}
  $('api-key').required = !local
  $('api-key').placeholder = local ? t('localKey') : 'sk-…'
}
function configureGoal(available) {
  $('goal-settings').disabled = !available
  for (const option of $('goal-kind').options) {
    option.disabled =
      (mode === 'desktop' && !['auto', 'read'].includes(option.value)) ||
      (option.value === 'item' && mode !== 'browser')
  }
  const kind = $('goal-kind').value
  const needsValue = !['auto', 'read'].includes(kind)
  $('goal-fields').hidden = !needsValue
  $('goal-value').disabled = !needsValue
  $('goal-value').required = needsValue
  $('name-wrap').hidden = kind !== 'field'
  $('goal-name').disabled = kind !== 'field'
  $('value-label').textContent =
    kind === 'field'
      ? tr('预期的完整值', 'Exact value')
      : kind === 'item'
        ? tr('列表项的完整文字', 'Exact item text')
        : kind === 'text'
          ? tr('需要出现的文字', 'Expected visible text')
          : tr('复选框的完整名称', 'Exact checkbox name')
  $('goal-note').textContent =
    kind === 'auto'
      ? mode === 'desktop'
        ? tr('主屏仅提供截图，结果需人工核实。', 'You will need to verify the desktop image.')
        : tr(
            '按界面变化核对，证据不足时提示你检查。',
            'Check the result locally. Unclear results need review.',
          )
      : kind === 'read'
        ? tr('只回答问题，禁止模型点击或输入。', 'Answer without clicking or typing.')
        : tr(
            '在本机核对，满足条件就停止。请把操作要求也写进任务。',
            'Checked locally. Stops on a match. Include the action in the task.',
          )
}
function resetGoal() {
  exampleGoal = false
  $('goal-kind').value = 'auto'
  $('goal-value').value = $('goal-name').value = ''
}
function clearExampleGoal() {
  if (!exampleGoal) return
  resetGoal()
  controls()
}
function controls() {
  const busy = Boolean(job)
  const available = Boolean(info && !busy)
  const model = info?.provider
  configureGoal(available)
  const needsWindow = mode === 'window' && !$('window-id').value
  $('configure').hidden = Boolean(model && !editing)
  $('connected').hidden = !$('configure').hidden
  $('cancel-edit').hidden = !model
  $('credentials').disabled = $('targets').disabled = !available
  for (const id of ['language', 'edit', 'disconnect', 'release', 'clear', 'example', 'help'])
    $(id).disabled = !available
  $('task').disabled = busy
  $('dictate').disabled = busy || !info
  $('dictate').setAttribute('aria-pressed', voice.listening)
  $('dictate').querySelector('span').textContent = t(voice.listening ? 'listening' : 'voice')
  const primary = mode === 'desktop'
  const needsVision = primary && !$('vision').checked
  $('run').disabled = busy || !model || editing || needsWindow || needsVision || voice.listening
  $('stop').disabled = !busy && !voice.listening
  $('window').disabled = !info?.windows
  $('window').title = info?.windows
    ? ''
    : tr('仅 Windows 支持窗口自动执行', 'Window automation is available on Windows')
  $('browser').setAttribute('aria-pressed', mode === 'browser')
  $('window').setAttribute('aria-pressed', mode === 'window')
  $('desktop').setAttribute('aria-pressed', primary)
  $('desktop').disabled = !info?.windows
  $('desktop').title = $('window').title
  $('browser-settings').hidden = mode !== 'browser'
  $('window-settings').hidden = mode !== 'window'
  $('resume-row').hidden = !info?.browserOpen
  if (!info?.browserOpen) $('resume').checked = false
  $('url').disabled = $('resume').checked
  $('release').hidden = !info?.browserOpen
  $('zoom-in').disabled = $('frame').hidden
  $('frame-status').textContent = t($('frame').hidden ? 'noFrame' : 'frame')
  $('model-name').textContent = model?.name ?? ''
  $('destination').textContent = model?.origin ?? ''
  $('model-state').textContent = t(
    job?.kind === 'connect' ? 'testing' : editing ? 'editing' : model ? 'linked' : 'unlinked',
  )
  $('model-state').dataset.state =
    job?.kind === 'connect' ? 'busy' : model && !editing ? 'good' : ''
  $('stage').textContent = t(phase === 'idle' && model && !editing ? 'ready' : phase)
  $('stage').dataset.state = busy
    ? 'busy'
    : ['unverified', 'ask', 'limitHit'].includes(phase)
      ? 'busy'
      : phase === 'done' || (model && phase === 'idle')
        ? 'good'
        : ''
  $('scope').textContent =
    mode === 'browser'
      ? tr(
          '独立浏览器，不读取日常浏览器的登录状态。',
          'Separate browser. No access to your existing browser profile.',
        )
      : tr(
          '仅控制所选窗口。一次授权，F8 或切换窗口停止。',
          'Approve once for the selected window. F8 or focus change stops.',
        )
  $('run-tip').textContent =
    !model || editing
      ? t('noKey')
      : needsWindow
        ? t('noWindow')
        : (zh
            ? '将任务、控件文字' + ($('vision').checked ? '和截图' : '') + '发至 '
            : 'Send task, controls' + ($('vision').checked ? ' and images' : '') + ' to ') +
          model.origin
  $('empty-title').textContent = t(mode === 'browser' ? 'emptyBrowser' : 'emptyWindow')
  $('empty-copy').textContent = t(mode === 'browser' ? 'browserHint' : 'windowHint')
  $('scope').classList.toggle('highlight', primary)
  if (primary) {
    $('scope').textContent = tr(
      '整张主屏截图将发送给模型。允许跨窗口点击和输入。按 F8 停止。',
      'Shares the entire primary display and allows cross-window input. F8 stops.',
    )
    $('empty-title').textContent = tr('主屏自动操作', 'Full desktop control')
    $('empty-copy').textContent = tr(
      '请先关闭隐私窗口和通知。确认本机授权后，在 12 秒内切到目标应用。',
      'Close private windows and notifications. After approval, switch to the target within 12 seconds.',
    )
    $('run-tip').textContent = needsVision
      ? tr('主屏操作需要勾选截图并使用视觉模型', 'Enable screenshots and use a vision model')
      : model
        ? tr('完整主屏将发送至 ', 'Send full display to ') + model.origin
        : t('noKey')
  }
  $('task').placeholder = t(mode === 'browser' ? 'browserTask' : 'windowTask')
}
function translate() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en-US'
  document.querySelectorAll('[data-i]').forEach((el) => {
    el.textContent = t(el.dataset.i)
  })
  $('language').querySelector('span').textContent = zh ? 'EN' : '中文'
  $('connection').textContent = t(info ? 'online' : failed ? 'offline' : 'connecting')
  $('connection').classList.toggle('online', Boolean(info))
  $('version').textContent = info ? 'v' + info.version : ''
  $('url').placeholder = t('placeholder')
  for (const [id, key] of [
    ['zoom-in', 'zoom'],
    ['reload', 'refresh'],
  ]) {
    $(id).title = t(key)
    $(id).setAttribute('aria-label', t(key))
  }
  if ($('window-id').options.length) $('window-id').options[0].text = t('pick')
  localKey()
  controls()
}

async function cancel() {
  voice.end()
  if (!job || job.stopped) return
  job.stopped = true
  job.stopping = request('stop', {}, AbortSignal.timeout(8000)).catch(() => {})
  job.controller.abort()
}
async function perform(kind, work) {
  if (job || !info) return
  voice.end()
  warn()
  const active = { kind, controller: new AbortController() }
  job = active
  controls()
  try {
    await work(active.controller.signal)
  } catch (e) {
    if (!active.stopped) {
      if (kind === 'execute') phase = 'error'
      warn(formatError(e.message))
    }
  } finally {
    if (active.stopped) {
      await active.stopping
      phase = 'stopped'
      log(t('stopped'))
    }
    if (kind === 'execute' || active.stopped) {
      clearInterval(timer)
      try {
        await getInfo()
      } catch {
        info = null
        failed = true
      }
    }
    job = null
    translate()
  }
}
function updatePreset() {
  const [endpoint, format, model] = presets[$('preset').value]
  $('api-key').value = ''
  $('endpoint').value = endpoint
  $('format').value = format
  $('model-id').value = model
  localKey()
}
$('preset').onchange = updatePreset
$('endpoint').oninput = () => {
  // Never forward a key typed for another host when the destination changes.
  $('api-key').value = ''
  localKey()
}
$('configure').onsubmit = (event) => {
  event.preventDefault()
  const input = {
    endpoint: $('endpoint').value.trim(),
    format: $('format').value,
    model: $('model-id').value.trim(),
    key: $('api-key').value.trim(),
    vision: $('vision').checked,
  }
  $('api-key').value = ''
  perform('connect', async (signal) => {
    const response = await request('connect', input, signal)
    info = await response.json()
    editing = false
    clear()
    log(tr('模型连接成功', 'Model connected'), info.ms + ' ms')
    $('task').focus()
  })
}
$('edit').onclick = () => {
  editing = true
  $('api-key').value = ''
  controls()
  $('preset').focus()
}
$('cancel-edit').onclick = () => {
  editing = false
  $('api-key').value = ''
  controls()
  warn()
}
function changeSession(kind) {
  perform(kind, async (signal) => {
    info = await (await request(kind, {}, signal)).json()
    if (kind === 'disconnect') {
      editing = false
      resetGoal()
      clear()
      $('api-key').value = ''
    }
  })
}
$('disconnect').onclick = () => changeSession('disconnect')
$('release').onclick = () => changeSession('release')
function loadWindows() {
  $('window-id').replaceChildren(new Option(t('pick'), ''))
  perform('windows', async (signal) => {
    const { windows } = await (await request('windows', {}, signal)).json()
    for (const w of windows) $('window-id').add(new Option(w.app + ' · ' + w.title, w.id))
    if (!windows.length)
      warn(
        tr('没有可选窗口，请打开目标应用后刷新。', 'Open the target window and refresh the list.'),
      )
  })
}
function setMode(next) {
  if (next === mode || job) return
  mode = next
  resetGoal()
  clear()
  if (mode === 'window') loadWindows()
}
$('browser').onclick = () => setMode('browser')
$('window').onclick = () => setMode('window')
$('desktop').onclick = () => setMode('desktop')
$('reload').onclick = loadWindows
for (const id of ['vision', 'window-id', 'resume']) $(id).onchange = controls
$('task').oninput = $('url').oninput = clearExampleGoal
$('goal-value').oninput = () => {
  exampleGoal = false
}
$('goal-kind').onchange = () => {
  exampleGoal = false
  $('goal-value').value = $('goal-name').value = ''
  controls()
  if (!$('goal-value').disabled) $('goal-value').focus()
}
$('example').onclick = () => {
  resetGoal()
  if (mode === 'browser') {
    $('resume').checked = false
    $('url').value = ''
    $('goal-kind').value = 'item'
    $('goal-value').value = tr('买茶', 'Buy tea')
    exampleGoal = true
    $('task').value = tr(
      '在新任务输入框填入“买茶”，点击添加。清单中出现“买茶”后报告完成。',
      'Fill the New task field with Buy tea, then click Add. Once the task Buy tea is listed, say done.',
    )
  } else {
    $('task').value = tr(
      '在当前窗口的空白编辑框输入“你好，DeskPilot”，核对文字后停止。',
      'Enter Hello DeskPilot in the empty editor. Verify the text and stop.',
    )
  }
  controls()
  $('task').focus()
}
$('language').onclick = () => {
  voice.end()
  zh = !zh
  sessionStorage.setItem('lang', zh ? 'zh-CN' : 'en-US')
  translate()
}
$('dictate').onclick = () => {
  if (voice.listening) return voice.end()
  dialog(t('voice'), [t('voiceNote')], t('enable'), () =>
    voice.start(zh ? 'zh-CN' : 'en-US', false),
  )
}
$('help').onclick = () =>
  dialog(
    t('help'),
    [
      tr(
        '1. 选择服务商，核对 API 地址和模型 ID，填写密钥后点击「测试并连接」。本机服务可以不填密钥。测试只发一条指令，开启截图时附一张合成图片。',
        '1. Choose a provider, check the URL and model ID, and enter your key. Test & connect sends one request, with a synthetic image if vision is on. Local servers can omit a key.',
      ),
      tr(
        '2. 浏览器模式可填网址或试用本地待办页。单窗口模式只控制选中的 Windows 应用。主屏模式可以跨应用，需授权整屏截图并使用视觉模型。',
        '2. Use a browser with a URL or the practice page. Window mode controls one Windows app. Desktop mode requires a vision model and explicit approval of full-display sharing and cross-window input.',
      ),
      tr(
        '3. 明确写出目标和验收条件。任务会自动执行，单次最长 5 分钟。请勿操作敏感账户、购买或发布。控制台按 Esc 停止，Windows 窗口控制还可以按 F8。',
        '3. Specify the task and finish condition. Actions run automatically for up to five minutes. Avoid sensitive accounts, purchases or publishing. Esc stops from the console. F8 stops Windows control.',
      ),
      tr(
        '4. 指定完成条件后，程序每次观察时都会在本机核对，已满足时不调用模型。自动核对仅覆盖部分简单操作。“待核实”表示没有足够证据，请查看实际画面。',
        '4. An explicit condition is checked locally at each observation. An initial match needs no inference. Automatic checks cover simple edits. Inspect the application whenever a result needs review.',
      ),
      tr(
        '会话密钥保留至断开或关闭服务。断开、更换模型或开始新浏览器会话会关闭旧的独立浏览器。',
        'The key stays in memory until you disconnect or stop the server. Disconnecting, replacing a model or starting a new session closes the previous browser.',
      ),
    ],
    t('ok'),
  )
$('stop').onclick = cancel
$('clear').onclick = clear
$('zoom-in').onclick = () => {
  $('large-frame').src = $('frame').src
  $('enlarged').showModal()
}
$('enlarged').onclose = () => $('large-frame').removeAttribute('src')
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') cancel()
})
function resultText(e) {
  if (e.type === 'limit') return t('more')
  if (e.type === 'done') {
    const proof = {
      text: tr('已找到指定文字', 'Expected text found'),
      item: tr('已核对列表中有一条匹配项', 'Exactly one matching list item'),
      field: tr('已读回并核对输入框的值', 'Field value read back and matched'),
      checked: tr('已确认复选框已勾选', 'Checkbox is selected'),
      unchecked: tr('已确认复选框未勾选', 'Checkbox is clear'),
    }[e.proof]
    log(proof)
    if (e.already) return tr('条件已满足，无需操作。', 'Condition already met. No input needed.')
    return e.message || proof
  }
  if (e.type === 'unverified') {
    const reason = {
      'no-action': tr(
        '没有执行操作，也没有确认目标已经达成。',
        'No action was taken and the result is unconfirmed.',
      ),
      'no-proof': tr(
        '无法从界面确认结果，请检查实际应用。',
        'Could not confirm the result. Check the application.',
      ),
      condition: tr('没有观察到指定的完成条件。', 'The requested condition was not observed.'),
      visual: tr(
        '主屏只有图像，请查看实际画面核实结果。',
        'Inspect the primary display to check this result.',
      ),
      'read-only': tr('只读模式已拦截模型的操作请求。', 'Input was blocked in read-only mode.'),
    }[e.reason]
    return (
      reason +
      (e.report ? '\n' + tr('模型回复（未核实） · ', 'Unverified model reply · ') + e.report : '')
    )
  }
  return e.message
}
function progress(e) {
  const { type, step, action } = e
  if (step) {
    calls = e.calls ?? step
    $('counter').textContent = calls + ' / ' + $('limit').value
  }
  if (type === 'starting') {
    phase = 'starting'
    log(
      mode === 'browser'
        ? tr('打开独立浏览器', 'Opening separate browser')
        : tr(
            '等待本机授权，请核对目标和接收方',
            'Check the target and destination in the approval prompt',
          ),
    )
  } else if (type === 'observing') phase = 'reading'
  else if (type === 'frame') {
    const shot = e.shot
    if (!e.unchanged) {
      const src = 'data:' + shot.mime + ';base64,' + shot.data
      $('empty').hidden = true
      $('frame').hidden = false
      $('frame').src = src
      if ($('enlarged').open) $('large-frame').src = src
    }
    $('frame-status').classList.add('active')
    $('metrics').textContent =
      shot.width + ' × ' + shot.height + ' · ' + e.elements + tr(' 个控件', ' controls')
    phase = 'thinking'
  } else if (type === 'verifying') {
    phase = 'thinking'
    log(
      e.missedTarget
        ? tr(
            '点击目标为空或受保护，正在只读核对。',
            'Empty or protected click target. Checking the result without input.',
          )
        : tr(
            '已拦截重复操作，正在只读核对结果。',
            'Blocked a repeated action. Checking the result without input.',
          ),
    )
  } else if (type === 'recovery') {
    phase = 'reading'
    const why = {
      invalid: t('invalid'),
      early: tr('模型提前报告完成，正在重新观察。', 'Early completion claim. Checking again.'),
      busy: tr('模型服务暂时繁忙，稍后重试。', 'Provider busy. Retrying shortly.'),
      stale: tr(
        '操作前目标已改变，重新识别剩余步骤。',
        'Target changed before input. Replanning remaining steps.',
      ),
      incomplete: tr(
        '表单未填完整，已阻止提交并提醒模型补填。',
        'Submission blocked. Asked the model to complete the form.',
      ),
    }[e.reason]
    log(why, tr('恢复 ', 'Recovery ') + e.attempt + ' / 2')
  } else if (type === 'proposal') {
    phase = 'running'
  } else if (type === 'applied') {
    const what =
      e.target ??
      (e.x != null ? '(' + e.x + ', ' + e.y + ')' : e.ms && action === 'wait' ? e.ms + ' ms' : '')
    const extra =
      action === 'check'
        ? e.checked
          ? tr(' · 勾选', ' · on')
          : tr(' · 取消勾选', ' · off')
        : e.characters
          ? ' · ' + e.characters + tr(' 字符', ' chars')
          : e.key
            ? ' · ' + e.key
            : e.amount
              ? ' · ' + e.amount
              : ''
    log(t(action) + ' ' + what + extra, e.modelMs != null ? e.modelMs + ' ms' : '')
    if (action !== 'wait') actions++
    $('counter').textContent =
      calls + ' / ' + $('limit').value + ' · ' + actions + tr(' 步', ' actions')
  } else if (['done', 'answer', 'unverified', 'ask', 'limit'].includes(type)) {
    phase = type === 'limit' ? 'limitHit' : type
    $('result').hidden = false
    $('result').classList.toggle('warn', !['done', 'answer'].includes(type))
    $('result').textContent = resultText(e)
    $('counter').textContent = calls + ' / ' + $('limit').value + tr(' 次调用', ' calls')
    const batch = e.batches
      ? ' · ' + e.batches + tr(' 批', e.batches === 1 ? ' batch' : ' batches')
      : ''
    const recovered = e.recoveries ? ' · ' + tr('恢复 ', 'Recoveries ') + e.recoveries : ''
    log(
      t(phase) +
        ' · ' +
        e.actions +
        tr(' 步', e.actions === 1 ? ' action' : ' actions') +
        batch +
        recovered,
      tr('模型 ', 'Model ') + (e.modelMs / 1000).toFixed(1) + ' s',
    )
  }
  controls()
}
async function consume(response, signal) {
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = '',
    end = false
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += value
      let index
      while ((index = buffer.indexOf('\n')) !== -1) {
        signal.throwIfAborted()
        const event = JSON.parse(buffer.slice(0, index))
        buffer = buffer.slice(index + 1)
        if (event.type === 'error') throw Error(event.error)
        if (event.type === 'end') end = true
        else progress(event)
      }
    }
    if (!end) throw Error('Failed to fetch')
  } finally {
    await reader.cancel().catch(() => {})
  }
}
$('composer').onsubmit = (e) => {
  e.preventDefault()
  if (job || $('run').disabled) return
  if (!$('limit').reportValidity()) return
  const web = mode === 'browser',
    resume = web && $('resume').checked
  if (web && !resume && !$('url').reportValidity()) return
  const task = $('task')
    .value.trim()
    .replace(/[\r\n\t]+/g, ' ')
  if (!task) return
  const goal = { kind: $('goal-kind').value }
  if (!['auto', 'read'].includes(goal.kind)) {
    goal.value = $('goal-value').value
    if (!goal.value.trim()) {
      $('goal-value').focus()
      return warn(tr('请填写要核对的内容。', 'Enter the value to check.'))
    }
    if (goal.kind === 'field' && $('goal-name').value.trim())
      goal.name = $('goal-name').value.trim()
  }
  const options = {
    task,
    goal,
    target: mode,
    resume,
    startUrl: web && !resume ? $('url').value.trim() : '',
    windowId: mode === 'window' ? $('window-id').value : '',
    vision: $('vision').checked,
    revision: info.revision,
    limit: Number($('limit').value),
  }
  clear()
  log(task)
  started = performance.now()
  $('elapsed').textContent = '0 s'
  timer = setInterval(() => {
    $('elapsed').textContent = Math.floor((performance.now() - started) / 1000) + ' s'
  }, 500)
  perform('execute', async (signal) => consume(await request('execute', options, signal), signal))
}
window.addEventListener('pagehide', () => {
  voice.end()
  $('api-key').value = ''
  job?.controller.abort()
})
translate()
try {
  await getInfo()
} catch (e) {
  failed = true
  warn(formatError(e.message))
}
translate()
