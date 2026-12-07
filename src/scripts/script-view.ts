// 청해 스크립트 학습 화면: 관리 목록 / 등록·수정 / 학습(TTS) / 백업·복원
import {
  SCRIPT_LEVELS, SCRIPT_MAX_CHARS, SCRIPT_MAX_SENTENCES, createBackup, deleteScript, loadAllScripts, newScriptId,
  normalizeScriptText, parseBackup, putScripts, requestPersistentStorage, splitIntoSentences,
  type ScriptLevel, type ScriptRecord,
} from './script-store'

export const scriptViewHtml = `
    <section id="script-view" class="script-view page-view" hidden>
      <button id="script-back" class="back-button" type="button">← 청해 연습</button>

      <div id="script-list-panel">
        <div class="intro"><h1>스크립트 학습</h1><p class="subtitle">외부 스크립트를 붙여 넣어 저장하고, 문장마다 음성으로 들으며 연습해요.</p></div>
        <div class="script-toolbar">
          <button id="script-new" class="story-primary-button" type="button">＋ 새 스크립트</button>
          <button id="script-export" class="story-secondary-button" type="button">백업 내보내기</button>
          <button id="script-import" class="story-secondary-button" type="button">백업 가져오기</button>
          <input id="script-import-file" type="file" accept="application/json,.json" hidden />
        </div>
        <p id="script-message" class="script-message" role="status" aria-live="polite"></p>
        <div id="script-list" class="script-list"></div>
        <p class="script-note">스크립트는 이 브라우저 안에만 저장돼요. 브라우저 데이터를 지우면 사라질 수 있으니 가끔 백업 파일로 내보내 두세요.</p>
      </div>

      <div id="script-edit-panel" hidden>
        <div class="intro"><h1 id="script-edit-heading">새 스크립트</h1></div>
        <form id="script-form" class="script-form" autocomplete="off" novalidate>
          <label class="script-field"><span>제목</span><input id="script-title" type="text" maxlength="80" placeholder="예: NHK 뉴스 연습 1" /></label>
          <div class="script-field-row">
            <label class="script-field"><span>난이도</span><select id="script-level"></select></label>
            <label class="script-field"><span>주제</span><input id="script-topic" type="text" maxlength="40" placeholder="예: 일상, 뉴스, 여행" /></label>
          </div>
          <label class="script-field"><span>출처 URL</span><input id="script-url" type="url" maxlength="500" inputmode="url" placeholder="https://" /></label>
          <label class="script-field"><span>원문 (직접 붙여 넣기)</span><textarea id="script-original" rows="8" placeholder="스크립트 원문을 여기에 붙여 넣어 주세요."></textarea></label>
          <div class="script-split-row">
            <button id="script-split" class="story-secondary-button" type="button">원문을 문장으로 나누기</button>
            <span id="script-original-count" class="script-count"></span>
          </div>
          <div class="script-field">
            <span>문장 목록 <small id="script-sentence-count"></small></span>
            <p class="script-hint">문장을 직접 고칠 수 있어요. 한 칸에 줄바꿈을 넣으면 저장할 때 두 문장으로 나뉘어요.</p>
            <div id="script-sentence-editor" class="script-sentence-editor"></div>
            <button id="script-add-sentence" class="story-secondary-button" type="button">＋ 문장 추가</button>
          </div>
          <p id="script-form-message" class="script-message is-error" role="alert"></p>
          <div class="script-form-actions">
            <button id="script-cancel" class="story-secondary-button" type="button">취소</button>
            <button id="script-save" class="story-primary-button" type="submit">저장</button>
          </div>
        </form>
      </div>

      <div id="script-study-panel" hidden>
        <div class="intro"><h1 id="script-study-title"></h1><p id="script-study-meta" class="subtitle"></p></div>
        <section class="script-player" aria-label="음성 재생">
          <div class="script-player-buttons">
            <button id="script-play" class="story-primary-button" type="button">▶ 처음부터 듣기</button>
            <button id="script-pause" class="story-secondary-button" type="button" disabled>⏸ 일시정지</button>
            <button id="script-stop" class="story-secondary-button" type="button" disabled>■ 정지</button>
          </div>
          <div class="script-player-options">
            <label>속도 <select id="script-rate"><option value="0.7">느리게</option><option value="0.9" selected>보통</option><option value="1.1">빠르게</option></select></label>
            <label class="script-check"><input id="script-hide-text" type="checkbox" /> 문장 가리기 (듣기만)</label>
          </div>
          <p id="script-tts-status" class="script-message" role="status" aria-live="polite"></p>
        </section>
        <ol id="script-sentences" class="script-sentences"></ol>
        <p class="script-hint">문장을 누르면 그 문장부터 읽어 줘요.</p>
        <div class="script-form-actions">
          <button id="script-edit" class="story-secondary-button" type="button">수정</button>
          <button id="script-complete" class="story-primary-button" type="button">학습 완료로 표시</button>
        </div>
        <p id="script-history" class="script-note"></p>
        <details class="script-original"><summary>원문 보기</summary><div id="script-original-view"></div></details>
      </div>
    </section>`

type Hooks = { onBack: () => void; onCountChange: (count: number) => void }
type Panel = 'list' | 'edit' | 'study'

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!

function pad(value: number) { return String(value).padStart(2, '0') }
function formatDate(iso: string | null) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`
}
function statusLabel(script: ScriptRecord) {
  if (script.status === 'done') return '학습 완료'
  return script.status === 'learning' ? '학습 중' : '미학습'
}
function safeUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null
  } catch { return null }
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

export function initScriptView(hooks: Hooks) {
  const view = $('#script-view')
  const panels: Record<Panel, HTMLElement> = { list: $('#script-list-panel'), edit: $('#script-edit-panel'), study: $('#script-study-panel') }
  const backButton = $<HTMLButtonElement>('#script-back')
  const listEl = $('#script-list')
  const messageEl = $('#script-message')
  const levelSelect = $<HTMLSelectElement>('#script-level')
  for (const level of SCRIPT_LEVELS) levelSelect.append(new Option(level, level))
  levelSelect.value = 'N2'

  let scripts: ScriptRecord[] = []
  let loaded = false
  let loadError = ''
  let panel: Panel = 'list'
  let editingId: string | null = null
  let draftSentences: string[] = []
  let studyId: string | null = null
  let studyFromList = true

  // ---------- 공통 ----------
  function showPanel(next: Panel) {
    if (next !== 'study') stopSpeech()
    panel = next
    for (const key of Object.keys(panels) as Panel[]) panels[key].hidden = key !== next
    backButton.textContent = next === 'list' ? '← 청해 연습' : '← 스크립트 목록'
    window.scrollTo({ top: 0 })
  }
  function setMessage(text: string, error = false) {
    messageEl.textContent = text
    messageEl.classList.toggle('is-error', error)
  }
  function sortedScripts() { return [...scripts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }
  function findScript(id: string | null) { return scripts.find((item) => item.id === id) }
  async function persist(record: ScriptRecord) {
    await putScripts([record])
    const index = scripts.findIndex((item) => item.id === record.id)
    if (index >= 0) scripts[index] = record
    else scripts.push(record)
    hooks.onCountChange(scripts.length)
  }

  async function ensureLoaded() {
    if (loaded) return
    try {
      scripts = await loadAllScripts()
      loaded = true
      loadError = ''
      requestPersistentStorage()
    } catch (error) {
      loadError = error instanceof Error ? error.message : '저장된 스크립트를 불러오지 못했어요.'
    }
    hooks.onCountChange(scripts.length)
  }

  // ---------- 관리 목록 ----------
  function renderList() {
    listEl.replaceChildren()
    if (loadError) { listEl.append(el('p', 'story-empty', loadError)); return }
    const items = sortedScripts()
    if (!items.length) { listEl.append(el('p', 'story-empty', '저장된 스크립트가 없어요. “새 스크립트”로 첫 스크립트를 추가해 보세요.')); return }
    for (const script of items) {
      const card = el('article', 'script-card')
      const head = el('div', 'script-card-head')
      head.append(el('strong', 'script-card-title', script.title), el('span', `script-level-badge level-${script.level}`, script.level))
      const status = el('span', `script-status status-${script.status}`, statusLabel(script) + (script.completions.length ? ` · ${script.completions.length}회` : ''))
      head.append(status)
      card.append(head)

      const meta = el('dl', 'script-meta')
      const addRow = (label: string, value: string | HTMLElement) => {
        const row = el('div')
        row.append(el('dt', undefined, label))
        const dd = el('dd')
        if (typeof value === 'string') dd.textContent = value
        else dd.append(value)
        row.append(dd)
        meta.append(row)
      }
      const url = safeUrl(script.sourceUrl)
      if (url) {
        const link = el('a', undefined, url.hostname.replace(/^www\./, ''))
        link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer'
        addRow('출처', link)
      } else addRow('출처', script.sourceUrl || '—')
      if (script.topic) addRow('주제', script.topic)
      addRow('등록일', formatDate(script.createdAt))
      addRow('최근 학습일', formatDate(script.lastStudiedAt))
      addRow('문장 수', `${script.sentences.length}문장`)
      card.append(meta)

      const actions = el('div', 'script-card-actions')
      const study = el('button', 'story-primary-button', '학습'); study.type = 'button'
      study.addEventListener('click', () => openStudy(script.id, true))
      const edit = el('button', 'story-secondary-button', '수정'); edit.type = 'button'
      edit.addEventListener('click', () => openEdit(script.id))
      const remove = el('button', 'story-delete', '삭제'); remove.type = 'button'
      remove.addEventListener('click', () => void removeScript(script.id))
      actions.append(study, edit, remove)
      card.append(actions)
      listEl.append(card)
    }
  }

  async function removeScript(id: string) {
    const script = findScript(id)
    if (!script) return
    if (!window.confirm(`“${script.title}” 스크립트를 삭제할까요? 되돌릴 수 없어요.`)) return
    try {
      await deleteScript(id)
      scripts = scripts.filter((item) => item.id !== id)
      hooks.onCountChange(scripts.length)
      setMessage('스크립트를 삭제했어요.')
      renderList()
    } catch (error) { setMessage(error instanceof Error ? error.message : '삭제하지 못했어요.', true) }
  }

  function exportBackup() {
    if (!scripts.length) { setMessage('내보낼 스크립트가 없어요.', true); return }
    const blob = new Blob([createBackup(sortedScripts())], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const stamp = new Date()
    const link = document.createElement('a')
    link.href = url
    link.download = `iinwha-jlpt-scripts-${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}.json`
    document.body.append(link); link.click(); link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    setMessage(`스크립트 ${scripts.length}개를 백업 파일로 내보냈어요.`)
  }

  async function importBackup(file: File) {
    try {
      if (file.size > 30 * 1024 * 1024) throw new Error('파일이 너무 커요.')
      const { scripts: incoming, skipped } = parseBackup(await file.text())
      if (!incoming.length) throw new Error('가져올 수 있는 스크립트가 없어요.')
      const existing = new Set(scripts.map((item) => item.id))
      const overlap = incoming.filter((item) => existing.has(item.id)).length
      if (overlap && !window.confirm(`이미 있는 스크립트 ${overlap}개는 백업 파일의 내용으로 덮어써요. 계속할까요?`)) { setMessage('가져오기를 취소했어요.'); return }
      await putScripts(incoming)
      const map = new Map(scripts.map((item) => [item.id, item]))
      for (const item of incoming) map.set(item.id, item)
      scripts = [...map.values()]
      hooks.onCountChange(scripts.length)
      setMessage(`스크립트 ${incoming.length}개를 가져왔어요.${overlap ? ` (덮어쓴 항목 ${overlap}개)` : ''}${skipped ? ` 읽을 수 없는 항목 ${skipped}개는 건너뛰었어요.` : ''}`)
      renderList()
    } catch (error) {
      setMessage(error instanceof SyntaxError ? '올바른 JSON 파일이 아니에요.' : error instanceof Error ? error.message : '가져오지 못했어요.', true)
    }
  }

  // ---------- 등록 / 수정 ----------
  const titleInput = $<HTMLInputElement>('#script-title')
  const topicInput = $<HTMLInputElement>('#script-topic')
  const urlInput = $<HTMLInputElement>('#script-url')
  const originalInput = $<HTMLTextAreaElement>('#script-original')
  const editorEl = $('#script-sentence-editor')
  const formMessage = $('#script-form-message')

  function updateCounts() {
    $('#script-original-count').textContent = `${originalInput.value.length.toLocaleString()} / ${SCRIPT_MAX_CHARS.toLocaleString()}자`
    $('#script-sentence-count').textContent = `(${draftSentences.filter((text) => text.trim()).length}문장)`
  }

  function renderSentenceEditor() {
    editorEl.replaceChildren()
    draftSentences.forEach((text, index) => {
      const row = el('div', 'script-sentence-row')
      row.append(el('span', 'script-sentence-number', String(index + 1)))
      const area = el('textarea', 'script-sentence-input')
      area.rows = Math.max(1, Math.ceil(text.length / 22))
      area.value = text
      area.setAttribute('aria-label', `${index + 1}번 문장`)
      area.addEventListener('input', () => { draftSentences[index] = area.value; area.rows = Math.max(1, area.value.split('\n').length, Math.ceil(area.value.length / 22)); updateCounts() })
      row.append(area)
      const tools = el('div', 'script-sentence-tools')
      const make = (label: string, title: string, disabled: boolean, action: () => void) => {
        const button = el('button', undefined, label); button.type = 'button'; button.title = title; button.setAttribute('aria-label', title); button.disabled = disabled
        button.addEventListener('click', action)
        tools.append(button)
      }
      make('↧', '다음 문장과 합치기', index >= draftSentences.length - 1, () => {
        draftSentences.splice(index, 2, `${draftSentences[index]}${draftSentences[index + 1]}`)
        renderSentenceEditor()
      })
      make('＋', '아래에 문장 추가', false, () => { draftSentences.splice(index + 1, 0, ''); renderSentenceEditor(); editorEl.querySelectorAll('textarea')[index + 1]?.focus() })
      make('🗑', '이 문장 삭제', false, () => { draftSentences.splice(index, 1); renderSentenceEditor() })
      row.append(tools)
      editorEl.append(row)
    })
    updateCounts()
  }

  function runSplit() {
    const text = normalizeScriptText(originalInput.value)
    if (!text) { formMessage.textContent = '원문을 먼저 붙여 넣어 주세요.'; return false }
    if (text.length > SCRIPT_MAX_CHARS) { formMessage.textContent = `원문이 너무 길어요. ${SCRIPT_MAX_CHARS.toLocaleString()}자 이하로 줄여 주세요.`; return false }
    formMessage.textContent = ''
    draftSentences = splitIntoSentences(text)
    renderSentenceEditor()
    return true
  }

  function openEdit(id: string | null) {
    editingId = id
    const script = findScript(id)
    $('#script-edit-heading').textContent = script ? '스크립트 수정' : '새 스크립트'
    titleInput.value = script?.title ?? ''
    levelSelect.value = script?.level ?? 'N2'
    topicInput.value = script?.topic ?? ''
    urlInput.value = script?.sourceUrl ?? ''
    originalInput.value = script?.originalText ?? ''
    draftSentences = script ? [...script.sentences] : []
    formMessage.textContent = ''
    renderSentenceEditor()
    showPanel('edit')
    if (!script) titleInput.focus()
  }

  async function saveForm() {
    formMessage.textContent = ''
    const title = titleInput.value.trim()
    if (!title) { formMessage.textContent = '제목을 입력해 주세요.'; titleInput.focus(); return }
    const urlText = urlInput.value.trim()
    if (urlText && !safeUrl(urlText)) { formMessage.textContent = '출처 URL은 http:// 또는 https:// 로 시작해야 해요.'; urlInput.focus(); return }
    const original = normalizeScriptText(originalInput.value)
    if (!original) { formMessage.textContent = '원문을 붙여 넣어 주세요.'; originalInput.focus(); return }
    if (original.length > SCRIPT_MAX_CHARS) { formMessage.textContent = `원문이 너무 길어요. ${SCRIPT_MAX_CHARS.toLocaleString()}자 이하로 줄여 주세요.`; return }
    let sentences = draftSentences.flatMap((text) => text.split('\n')).map((text) => text.trim()).filter(Boolean)
    if (!sentences.length) sentences = splitIntoSentences(original)
    if (!sentences.length) { formMessage.textContent = '문장이 하나도 없어요.'; return }
    if (sentences.length > SCRIPT_MAX_SENTENCES) { formMessage.textContent = `문장이 너무 많아요. ${SCRIPT_MAX_SENTENCES.toLocaleString()}문장 이하로 줄여 주세요.`; return }
    const previous = findScript(editingId)
    const record: ScriptRecord = {
      id: previous?.id ?? newScriptId(),
      title,
      level: levelSelect.value as ScriptLevel,
      topic: topicInput.value.trim(),
      sourceUrl: urlText,
      originalText: original,
      sentences,
      createdAt: previous?.createdAt ?? new Date().toISOString(),
      status: previous?.status ?? 'new',
      lastStudiedAt: previous?.lastStudiedAt ?? null,
      completions: previous?.completions ?? [],
    }
    const saveButton = $<HTMLButtonElement>('#script-save')
    saveButton.disabled = true
    try {
      await persist(record)
      setMessage(previous ? '수정 내용을 저장했어요.' : '스크립트를 저장했어요.')
      renderList()
      showPanel('list')
    } catch (error) {
      formMessage.textContent = error instanceof Error ? error.message : '저장하지 못했어요.'
    } finally { saveButton.disabled = false }
  }

  // ---------- 학습 / TTS ----------
  const playButton = $<HTMLButtonElement>('#script-play')
  const pauseButton = $<HTMLButtonElement>('#script-pause')
  const stopButton = $<HTMLButtonElement>('#script-stop')
  const rateSelect = $<HTMLSelectElement>('#script-rate')
  const hideText = $<HTMLInputElement>('#script-hide-text')
  const ttsStatus = $('#script-tts-status')
  const sentencesEl = $('#script-sentences')
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
  let ttsRun = 0 // 취소된 발화의 늦은 콜백을 무시하기 위한 토큰
  let ttsIndex = -1
  let ttsState: 'idle' | 'playing' | 'paused' = 'idle'

  function pickJapaneseVoice() {
    const voices = window.speechSynthesis.getVoices()
    return voices.find((voice) => voice.lang.replace('_', '-').toLowerCase() === 'ja-jp') ?? voices.find((voice) => voice.lang.toLowerCase().startsWith('ja')) ?? null
  }

  function renderTtsControls() {
    playButton.textContent = ttsState === 'paused' ? '▶ 이어서 듣기' : '▶ 처음부터 듣기'
    playButton.disabled = !ttsSupported || ttsState === 'playing'
    pauseButton.disabled = ttsState !== 'playing'
    stopButton.disabled = ttsState === 'idle'
    sentencesEl.querySelectorAll('li').forEach((li, index) => li.classList.toggle('is-current', index === ttsIndex && ttsState !== 'idle'))
  }

  function setTtsStatus(text: string, error = false) { ttsStatus.textContent = text; ttsStatus.classList.toggle('is-error', error) }

  function stopSpeech() {
    ttsRun += 1
    if (ttsSupported) { try { window.speechSynthesis.cancel() } catch { /* 무시 */ } }
    ttsState = 'idle'; ttsIndex = -1
    if (panel === 'study') { renderTtsControls(); setTtsStatus('') }
  }

  async function markStudied() {
    const script = findScript(studyId)
    if (!script) return
    const now = new Date().toISOString()
    const next: ScriptRecord = { ...script, lastStudiedAt: now, status: script.status === 'new' ? 'learning' : script.status }
    try { await persist(next); renderStudyMeta() } catch { /* 학습 기록 저장 실패는 재생을 막지 않는다 */ }
  }

  function speakFrom(start: number) {
    const script = findScript(studyId)
    if (!script || !ttsSupported) return
    const run = ++ttsRun
    window.speechSynthesis.cancel()
    ttsState = 'playing'
    if (start === 0 || ttsIndex < 0) void markStudied()
    const speakAt = (index: number) => {
      if (run !== ttsRun) return
      if (index >= script.sentences.length) { ttsState = 'idle'; ttsIndex = -1; renderTtsControls(); setTtsStatus('끝까지 들었어요. 마음에 들면 “학습 완료로 표시”를 눌러 주세요.'); return }
      ttsIndex = index
      const utterance = new SpeechSynthesisUtterance(script.sentences[index])
      utterance.lang = 'ja-JP'
      utterance.rate = Number(rateSelect.value) || 0.9
      const voice = pickJapaneseVoice()
      if (voice) utterance.voice = voice
      utterance.onend = () => { if (run === ttsRun) speakAt(index + 1) }
      utterance.onerror = (event) => {
        if (run !== ttsRun) return
        const code = (event as SpeechSynthesisErrorEvent).error
        if (code === 'canceled' || code === 'interrupted') return
        ttsRun += 1; ttsState = 'idle'; renderTtsControls()
        setTtsStatus(code === 'not-allowed' ? '브라우저가 음성 재생을 막았어요. 버튼을 다시 눌러 주세요.' : '음성을 재생하지 못했어요. 기기의 일본어 음성 설정을 확인해 주세요.', true)
      }
      renderTtsControls()
      setTtsStatus(`${index + 1} / ${script.sentences.length} 문장 재생 중`)
      sentencesEl.children[index]?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      window.speechSynthesis.speak(utterance)
    }
    speakAt(start)
  }

  function pauseSpeech() {
    // 일시정지는 현재 문장을 멈추고, 이어 들을 때 그 문장의 처음부터 다시 읽는다(브라우저별 pause 불안정 회피).
    if (ttsState !== 'playing') return
    const resumeAt = ttsIndex
    ttsRun += 1
    window.speechSynthesis.cancel()
    ttsState = 'paused'; ttsIndex = resumeAt
    renderTtsControls(); setTtsStatus(`${resumeAt + 1}번 문장에서 일시정지했어요.`)
  }

  function renderStudyMeta() {
    const script = findScript(studyId)
    if (!script) return
    $('#script-study-title').textContent = script.title
    $('#script-study-meta').textContent = [script.level, script.topic, statusLabel(script), `최근 학습 ${formatDate(script.lastStudiedAt)}`].filter(Boolean).join(' · ')
    const history = script.completions.slice(-5).reverse().map(formatDate)
    $('#script-history').textContent = script.completions.length ? `학습 완료 ${script.completions.length}회 (최근: ${history.join(', ')})` : '아직 학습 완료 이력이 없어요.'
    $('#script-complete').textContent = script.status === 'done' ? '한 번 더 완료로 표시' : '학습 완료로 표시'
  }

  function openStudy(id: string, fromList: boolean) {
    const script = findScript(id)
    if (!script) return
    studyId = id; studyFromList = fromList
    sentencesEl.replaceChildren()
    script.sentences.forEach((text, index) => {
      const li = el('li', 'script-sentence')
      const button = el('button', undefined, text); button.type = 'button'
      button.addEventListener('click', () => { if (ttsSupported) speakFrom(index) })
      li.append(button)
      sentencesEl.append(li)
    })
    $('#script-original-view').textContent = script.originalText
    sentencesEl.classList.toggle('is-hidden-text', hideText.checked)
    renderStudyMeta()
    showPanel('study')
    ttsState = 'idle'; ttsIndex = -1
    renderTtsControls()
    setTtsStatus(ttsSupported ? '' : '이 브라우저는 음성 읽기(TTS)를 지원하지 않아요.', !ttsSupported)
  }

  async function completeStudy() {
    const script = findScript(studyId)
    if (!script) return
    const now = new Date().toISOString()
    try {
      await persist({ ...script, status: 'done', lastStudiedAt: now, completions: [...script.completions, now].slice(-200) })
      renderStudyMeta(); setTtsStatus('학습 완료로 기록했어요.')
    } catch (error) { setTtsStatus(error instanceof Error ? error.message : '저장하지 못했어요.', true) }
  }

  // ---------- 이벤트 ----------
  backButton.addEventListener('click', () => {
    if (panel === 'list') { hooks.onBack(); return }
    if (panel === 'edit' && !studyFromList && findScript(editingId) && studyId === editingId) { openStudy(studyId!, studyFromList); return }
    renderList(); showPanel('list')
  })
  $('#script-new').addEventListener('click', () => { studyFromList = true; openEdit(null) })
  $('#script-export').addEventListener('click', exportBackup)
  const importFile = $<HTMLInputElement>('#script-import-file')
  $('#script-import').addEventListener('click', () => importFile.click())
  importFile.addEventListener('change', () => {
    const file = importFile.files?.[0]
    importFile.value = ''
    if (file) void importBackup(file)
  })
  $('#script-split').addEventListener('click', () => {
    if (draftSentences.some((text) => text.trim()) && !window.confirm('현재 문장 목록을 원문으로 다시 나눌까요? 직접 고친 내용은 사라져요.')) return
    runSplit()
  })
  originalInput.addEventListener('input', updateCounts)
  $('#script-add-sentence').addEventListener('click', () => { draftSentences.push(''); renderSentenceEditor(); editorEl.querySelectorAll('textarea')[draftSentences.length - 1]?.focus() })
  $('#script-form').addEventListener('submit', (event) => { event.preventDefault(); void saveForm() })
  $('#script-cancel').addEventListener('click', () => {
    if (studyId && editingId === studyId && !studyFromList) { openStudy(studyId, false); return }
    renderList(); showPanel('list')
  })
  playButton.addEventListener('click', () => { if (ttsState === 'paused') speakFrom(Math.max(0, ttsIndex)); else speakFrom(0) })
  pauseButton.addEventListener('click', pauseSpeech)
  stopButton.addEventListener('click', stopSpeech)
  rateSelect.addEventListener('change', () => { if (ttsState === 'playing') speakFrom(Math.max(0, ttsIndex)) })
  hideText.addEventListener('change', () => sentencesEl.classList.toggle('is-hidden-text', hideText.checked))
  $('#script-edit').addEventListener('click', () => { studyFromList = false; openEdit(studyId) })
  $('#script-complete').addEventListener('click', () => void completeStudy())
  if (ttsSupported) window.speechSynthesis.getVoices() // 일부 브라우저는 음성 목록을 미리 불러와야 한다

  return {
    /** 스크립트 화면으로 들어올 때(관리 목록부터 보여 준다). */
    async show() {
      showPanel('list')
      setMessage('')
      listEl.replaceChildren(el('p', 'story-empty', '불러오는 중…'))
      await ensureLoaded()
      renderList()
    },
    stop: stopSpeech,
    /** 홈 타일에 보여 줄 저장 개수를 위해 미리 불러온다. */
    preload: ensureLoaded,
    get element() { return view },
  }
}
