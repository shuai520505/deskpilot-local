export function voiceSession({ transcript, command, stop, error, change }, platform = window) {
  const Recognition = platform.SpeechRecognition || platform.webkitSpeechRecognition
  const synthesis = platform.speechSynthesis
  let current,
    timer,
    speaking = false
  function silence() {
    if (speaking) synthesis?.cancel()
    speaking = false
    change()
  }
  function end() {
    clearTimeout(timer)
    const previous = current
    current = undefined
    previous?.abort()
    change()
  }
  function start(lang, automatic) {
    if (!Recognition) return error('unsupported')
    silence()
    if (current) end()
    const input = new Recognition()
    current = input
    input.lang = lang
    input.continuous = automatic
    input.interimResults = true
    input.onresult = (event) => {
      if (current !== input) return
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        const text = result[0].transcript.trim()
        if (!text) continue
        if (/^(stop|cancel|停止|停下|取消)[.。！!？?]?$/iu.test(text)) {
          end()
          stop()
          return
        }
        transcript(text)
        if (result.isFinal) {
          if (automatic) command(text)
          else {
            end()
            return
          }
        }
      }
    }
    input.onerror = (e) => {
      if (current !== input) return
      end()
      if (e.error !== 'aborted') error(e.error)
    }
    input.onend = () => {
      if (current === input) end()
    }
    try {
      timer = setTimeout(end, automatic ? 60000 : 20000)
      input.start()
      change()
    } catch {
      end()
      error('unavailable')
    }
  }
  function speak(text, lang) {
    if (!synthesis || current) return
    silence()
    const utterance = new platform.SpeechSynthesisUtterance(text)
    utterance.lang = lang
    utterance.onend = utterance.onerror = () => {
      speaking = false
      change()
    }
    speaking = true
    try {
      synthesis.speak(utterance)
    } catch {
      speaking = false
      error('unavailable')
    }
    change()
  }
  return {
    start,
    speak,
    silence,
    end,
    get listening() {
      return Boolean(current)
    },
    get speaking() {
      return speaking
    },
    get inputAvailable() {
      return Boolean(Recognition)
    },
    get outputAvailable() {
      return Boolean(synthesis && platform.SpeechSynthesisUtterance)
    },
  }
}
