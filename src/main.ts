import './style.css'

type Word = {
  id: number
  word: string
  reading: string
  meaning: string
  partOfSpeech: string
  source: string
  category: string
  importance: number | null
}
type Data<T> = { version?: string; count?: number; items: T[] }
type Example = { id: number; word: string; example: string; meaning: string }
type Mark = 'again' | 'hard' | 'good' | 'perfect'
type RecordMark = { mark: Mark; at: number }
type QuizMode = 'jp-ko' | 'ko-jp'
type Question = { answer: Word; options: Word[] }

const MARKS_KEY = 'iinwha-jlpt.learning-marks.v1'
const STATE_KEY = 'iinwha-jlpt.selection.v1'
const delays: Record<Mark, number> = { again: 10 * 60_000, hard: 10 * 60_000, good: 24 * 60 * 60_000, perfect: Infinity }
const root = document.querySelector<HTMLDivElement>('#app')!
const openingNames = ['倉木麻衣', '天野愛', 'ベルダンディー']
const openingName = openingNames[Math.floor(Math.random() * openingNames.length)]

root.innerHTML = `
  <section id="opening" class="opening" aria-label="이인화와 ${openingName}의 JLPT 시작 화면">
    <div class="opening-content">
      <img class="opening-icon" src="${import.meta.env.BASE_URL}img/${encodeURIComponent(openingName)}.jpg" alt="${openingName} 일러스트" />
      <h1>이인화와 "${openingName}"의 JLPT</h1>
    </div>
  </section>
  <main class="shell">
    <header class="topbar"><a class="brand" href="./"><span class="brand-mark">日</span> 이인화의 JLPT 단어 암기장</a></header>
    <section id="home" class="home-view">
      <div class="intro"><p class="eyebrow">JAPANESE VOCABULARY</p><h1>오늘은 어떤 단어를 익혀볼까요?</h1><p class="subtitle">출처와 분류를 골라 나만의 학습 세트를 시작해요.</p></div>
      <div class="selector-card">
        <label class="field-label" for="source-select">출처</label><select id="source-select"><option value="">불러오는 중…</option></select>
        <label class="field-label" for="category-select">분류</label><select id="category-select"><option value="">출처를 먼저 선택해 주세요</option></select>
        <p id="group-count" class="group-count"></p>
        <button id="start-study" class="primary-button" type="button" disabled>단어 학습 시작</button>
      </div>
      <div class="quiz-launcher"><p class="eyebrow">선택한 범위에서 퀴즈 풀기</p><div class="quiz-launch-buttons"><button id="quiz-jp-ko" class="quiz-launch-button" type="button" disabled>일본어 → 한국어</button><button id="quiz-ko-jp" class="quiz-launch-button" type="button" disabled>한국어 → 일본어</button></div></div>
      <p class="home-note">학습 결과는 이 브라우저에 저장돼요.</p>
    </section>
    <section id="study" class="study-view" hidden>
      <button id="back-home" class="back-button" type="button">← 선택 화면</button>
      <div class="intro study-intro"><p class="eyebrow">FLASHCARDS</p><h1 id="study-heading">단어를 하나씩 익혀봐요</h1><p class="subtitle">일본어 단어를 누르면 발음과 뜻을 확인할 수 있어요.</p></div>
      <div class="progress-row"><span id="counter" class="counter"></span><span id="group-label" class="group-label"></span></div>
      <div id="card-shell" class="card-shell"><button id="flashcard" class="flashcard" type="button" aria-expanded="false"><span class="flashcard-inner"><span class="face front"><span class="card-top"><span class="card-dot"></span><span>눌러서 발음과 뜻 보기</span><span id="importance" class="importance" hidden></span></span><span class="word-block"><span id="word" class="word"></span><span id="reading" class="reading" hidden></span></span><span class="card-meta"><span id="part-of-speech"></span></span></span><span class="face back" aria-hidden="true"><span id="back-word" class="back-word"></span><span id="back-reading" class="back-reading"></span><span id="meaning" class="meaning"></span><span id="back-pos" class="back-pos"></span><span class="back-hint">눌러서 단어 보기</span></span></span></button><section id="examples-panel" class="examples-panel" hidden><div class="examples-heading"><span>예문</span><span id="examples-count"></span></div><ol id="examples-list" class="examples-list"></ol></section></div>
      <div class="study-tools"><button id="speak" class="tool-button" type="button">◖))) 발음 듣기</button><button id="toggle-examples" class="tool-button" type="button" aria-expanded="false">☰ 예문과 해석</button></div>
      <div class="mark-controls" aria-label="학습 결과 표시"><button class="mark-button again" data-mark="again" type="button"><b>↻</b>다시<small>10분 후</small></button><button class="mark-button hard" data-mark="hard" type="button"><b>⚡</b>어려움<small>10분 후</small></button><button class="mark-button good" data-mark="good" type="button"><b>✓</b>좋음<small>1일 후</small></button><button class="mark-button perfect" data-mark="perfect" type="button"><b>✦</b>완벽<small>다시 안 나옴</small></button></div>
      <section id="empty-state" class="empty-state" hidden><span>✦</span><h2>이 학습 세트를 다 봤어요</h2><p>선택 화면으로 돌아가 다른 단어를 고르거나 퀴즈를 풀어보세요.</p><button id="empty-home" class="primary-button" type="button">선택 화면으로</button></section>
    </section>
    <section id="quiz" class="quiz-view" hidden><button id="quiz-home" class="back-button" type="button">← 선택 화면</button><div id="quiz-play"><p class="eyebrow">RANDOM QUIZ</p><h1 id="quiz-title"></h1><div class="quiz-progress"><span id="quiz-counter"></span><span id="quiz-total"></span></div><p id="quiz-instruction" class="subtitle"></p><div class="question-card"><p id="question" class="quiz-question"></p></div><div id="options" class="quiz-options"></div><p id="feedback" class="quiz-feedback" aria-live="polite">보기를 선택하세요.</p><button id="quiz-next" class="primary-button" type="button" disabled>다음 문제</button></div><div id="quiz-result" hidden><p class="eyebrow">QUIZ RESULT</p><h1>퀴즈 결과</h1><p id="quiz-score" class="quiz-score"></p><p id="quiz-message" class="subtitle"></p><div id="quiz-review" class="quiz-review"></div><button id="quiz-retry" class="primary-button" type="button">같은 퀴즈 다시 풀기</button><button id="quiz-result-home" class="secondary-button" type="button">선택 화면</button></div></section>
    <footer class="footer">✦ 한 단어씩, 차근차근 JLPT를 준비해요</footer><p id="status" class="sr-only" aria-live="polite"></p>
  </main>`

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const home = $('#home')
const study = $('#study')
const quiz = $('#quiz')
const sourceSelect = $('#source-select') as HTMLSelectElement
const categorySelect = $('#category-select') as HTMLSelectElement
const startButton = $('#start-study') as HTMLButtonElement
const quizJpKoButton = $('#quiz-jp-ko') as HTMLButtonElement
const quizKoJpButton = $('#quiz-ko-jp') as HTMLButtonElement
const flashcard = $('#flashcard') as HTMLButtonElement
const examplesPanel = $('#examples-panel')
const examplesList = $('#examples-list') as HTMLOListElement
const emptyState = $('#empty-state')
const quizPlay = $('#quiz-play')
const quizResult = $('#quiz-result')

let words: Word[] = []
let examplesById = new Map<number, Example[]>()
let selectedWords: Word[] = []
let deck: Word[] = []
let cardIndex = 0
let revealed = false
let examplesVisible = false
let marks: Record<number, RecordMark> = {}
let quizMode: QuizMode = 'jp-ko'
let questions: Question[] = []
let answers: Array<number | null> = []
let quizIndex = 0
let quizDone = false

function currentSource() { return sourceSelect.value }
function currentCategory() { return categorySelect.value }
function filteredWords() { return words.filter((word) => word.source === currentSource() && word.category === currentCategory()) }
function saveMarks() { try { localStorage.setItem(MARKS_KEY, JSON.stringify(marks)) } catch { $('#status').textContent = '학습 기록을 저장하지 못했습니다.' } }
function saveSelection() { try { localStorage.setItem(STATE_KEY, JSON.stringify({ source: currentSource(), category: currentCategory() })) } catch { /* selection is optional */ } }
function shuffled<T>(items: T[]) { return [...items].sort(() => Math.random() - 0.5) }

function renderCategories() {
  const source = currentSource()
  const saved = JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}') as { category?: string }
  const cats = [...new Set(words.filter((word) => word.source === source).map((word) => word.category).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }))
  categorySelect.replaceChildren(new Option('분류를 선택하세요', ''), ...cats.map((name) => new Option(name, name)))
  if (cats.includes(saved.category ?? '')) categorySelect.value = saved.category!
  updateSelection()
}

function updateSelection() {
  const group = filteredWords()
  const eligible = group.filter((word) => {
    const record = marks[word.id]
    return !record || (record.mark !== 'perfect' && record.at + delays[record.mark] <= Date.now())
  })
  $('#group-count').textContent = currentCategory() ? `${group.length.toLocaleString()}개 단어 · 지금 학습할 단어 ${eligible.length.toLocaleString()}개` : '분류를 선택하면 단어 수가 표시돼요.'
  startButton.disabled = !group.length || !eligible.length
  startButton.textContent = group.length && !eligible.length ? '복습 대기 중' : '단어 학습 시작'
  quizJpKoButton.disabled = group.length < 2
  quizKoJpButton.disabled = group.length < 2
  saveSelection()
}

function renderCard() {
  const word = deck[cardIndex]
  const hasCards = Boolean(word)
  $('#card-shell').toggleAttribute('hidden', !hasCards)
  document.querySelector('.study-tools')!.toggleAttribute('hidden', !hasCards)
  document.querySelector('.mark-controls')!.toggleAttribute('hidden', !hasCards)
  emptyState.toggleAttribute('hidden', hasCards)
  if (!word) return
  $('#counter').textContent = `${String(cardIndex + 1).padStart(2, '0')} / ${deck.length}`
  $('#group-label').textContent = `${word.source} · ${word.category}`
  $('#word').textContent = word.word
  $('#reading').textContent = word.reading
  $('#reading').toggleAttribute('hidden', !revealed)
  $('#back-word').textContent = word.word
  $('#back-reading').textContent = word.reading
  $('#meaning').textContent = word.meaning
  $('#part-of-speech').textContent = word.partOfSpeech
  $('#back-pos').textContent = word.partOfSpeech
  $('#importance').textContent = word.importance ? `중요도 ${word.importance}` : ''
  $('#importance').toggleAttribute('hidden', !word.importance)
  flashcard.classList.toggle('is-revealed', revealed)
  flashcard.setAttribute('aria-expanded', String(revealed))
  flashcard.setAttribute('aria-label', `${word.word}, ${revealed ? '뜻이 표시됨' : '눌러서 뜻 보기'}`)
  examplesPanel.toggleAttribute('hidden', !examplesVisible)
  $('#toggle-examples').setAttribute('aria-expanded', String(examplesVisible))
  const examples = examplesById.get(word.id) ?? []
  $('#examples-count').textContent = `${examples.length}개`
  examplesList.replaceChildren(...examples.map((item) => {
    const li = document.createElement('li')
    const jp = document.createElement('p'); jp.className = 'example-jp'; jp.textContent = item.example
    const ko = document.createElement('p'); ko.className = 'example-ko'; ko.textContent = item.meaning
    li.append(jp, ko)
    return li
  }))
}

function startStudy() {
  selectedWords = filteredWords()
  const due = selectedWords.filter((word) => {
    const record = marks[word.id]
    return !record || (record.mark !== 'perfect' && record.at + delays[record.mark] <= Date.now())
  })
  deck = shuffled(due).slice(0, 20)
  cardIndex = 0; revealed = false; examplesVisible = false
  home.hidden = true; quiz.hidden = true; study.hidden = false
  $('#study-heading').textContent = `${currentCategory()} 단어를 익혀봐요`
  renderCard()
}

function makeQuestions(mode: QuizMode): Question[] {
  const pool = shuffled(filteredWords()).slice(0, 20)
  return pool.map((answer) => {
    const distractors = shuffled(filteredWords().filter((word) => word.id !== answer.id && (mode === 'jp-ko' ? word.meaning !== answer.meaning : word.word !== answer.word))).slice(0, 3)
    return { answer, options: shuffled([answer, ...distractors]) }
  }).filter((question) => question.options.length > 1)
}

function startQuiz(mode: QuizMode) {
  quizMode = mode; questions = makeQuestions(mode); answers = Array(questions.length).fill(null); quizIndex = 0; quizDone = false
  home.hidden = true; study.hidden = true; quiz.hidden = false
  renderQuiz()
}

function renderQuiz() {
  quizPlay.toggleAttribute('hidden', quizDone); quizResult.toggleAttribute('hidden', !quizDone)
  if (quizDone) {
    const correct = questions.reduce((sum, q, i) => sum + Number(answers[i] === q.answer.id), 0)
    $('#quiz-score').textContent = `${correct} / ${questions.length}`
    $('#quiz-message').textContent = correct === questions.length ? '완벽해요! 모든 문제를 맞혔어요.' : `${questions.length - correct}개 단어를 다시 확인해 봐요.`
    const missed = questions.flatMap((q, i) => answers[i] === q.answer.id ? [] : [{ q, selected: q.options.find((w) => w.id === answers[i]) }])
    const review = $('#quiz-review')
  review.replaceChildren(...(missed.length ? missed.map(({ q, selected }) => {
      const item = document.createElement('article'); item.className = 'review-item'
      const title = document.createElement('strong'); title.textContent = `${q.answer.word} (${q.answer.reading})`
      const your = document.createElement('p'); your.textContent = `내 답: ${selected ? (quizMode === 'jp-ko' ? selected.meaning : selected.word) : '선택하지 않음'}`
      const correctAnswer = document.createElement('p'); correctAnswer.textContent = `정답: ${quizMode === 'jp-ko' ? q.answer.meaning : `${q.answer.word} (${q.answer.reading})`}`
      item.append(title, your, correctAnswer); return item
    }) : [Object.assign(document.createElement('p'), { className: 'perfect-message', textContent: '모두 맞혔어요! 멋져요 ✦' })]))
    return
  }
  const question = questions[quizIndex]
  if (!question) return
  $('#quiz-title').textContent = quizMode === 'jp-ko' ? '일본어 → 한국어 퀴즈' : '한국어 → 일본어 퀴즈'
  $('#quiz-counter').textContent = `${quizIndex + 1} / ${questions.length}`
  $('#quiz-total').textContent = `${currentSource()} · ${currentCategory()}`
  $('#quiz-instruction').textContent = quizMode === 'jp-ko' ? '단어의 뜻을 고르세요.' : '뜻에 맞는 일본어 단어를 고르세요.'
  $('#question').textContent = quizMode === 'jp-ko' ? `${question.answer.word}　${question.answer.reading}` : question.answer.meaning
  const picked = answers[quizIndex]
  $('#options').replaceChildren(...question.options.map((option) => {
    const button = document.createElement('button'); button.className = `quiz-option${picked === option.id ? ' is-selected' : ''}`; button.type = 'button'
    button.textContent = quizMode === 'jp-ko' ? option.meaning : `${option.word}　${option.reading}`
    button.addEventListener('click', () => { answers[quizIndex] = option.id; renderQuiz() })
    return button
  }))
  $('#feedback').textContent = picked === null ? '보기를 선택하세요.' : '답을 골랐어요. 다음으로 넘어가세요.'
  const next = $('#quiz-next') as HTMLButtonElement; next.disabled = picked === null; next.textContent = quizIndex === questions.length - 1 ? '채점하기' : '다음 문제'
}

function goHome() { home.hidden = false; study.hidden = true; quiz.hidden = true; updateSelection() }

sourceSelect.addEventListener('change', () => { localStorage.removeItem(STATE_KEY); renderCategories() })
categorySelect.addEventListener('change', updateSelection)
startButton.addEventListener('click', startStudy)
$('#back-home').addEventListener('click', goHome)
$('#empty-home').addEventListener('click', goHome)
flashcard.addEventListener('click', () => { if (deck[cardIndex]) { revealed = !revealed; renderCard() } })
$('#toggle-examples').addEventListener('click', () => { examplesVisible = !examplesVisible; renderCard() })
$('#speak').addEventListener('click', () => {
  const word = deck[cardIndex]
  if (!word || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(word.reading || word.word); utterance.lang = 'ja-JP'; window.speechSynthesis.speak(utterance)
})
document.querySelectorAll<HTMLButtonElement>('[data-mark]').forEach((button) => button.addEventListener('click', () => {
  const word = deck[cardIndex]; if (!word) return
  marks[word.id] = { mark: button.dataset.mark as Mark, at: Date.now() }; saveMarks()
  cardIndex += 1; revealed = false; examplesVisible = false; renderCard()
}))
quizJpKoButton.addEventListener('click', () => startQuiz('jp-ko'))
quizKoJpButton.addEventListener('click', () => startQuiz('ko-jp'))
$('#quiz-home').addEventListener('click', goHome)
$('#quiz-result-home').addEventListener('click', goHome)
$('#quiz-retry').addEventListener('click', () => startQuiz(quizMode))
$('#quiz-next').addEventListener('click', () => { if (answers[quizIndex] === null) return; if (quizIndex === questions.length - 1) quizDone = true; else quizIndex++; renderQuiz() })

async function initialize() {
  const [wordResponse, exampleResponse] = await Promise.all([fetch(`${import.meta.env.BASE_URL}assets/4f8c2a91.bin`), fetch(`${import.meta.env.BASE_URL}assets/b731e0d4.bin`)] )
  if (!wordResponse.ok || !exampleResponse.ok) throw new Error('단어 데이터를 불러오지 못했습니다. DAT 파일을 public 폴더에 확인해 주세요.')
  const [wordData, exampleData] = await Promise.all([decodeData<Word>(wordResponse), decodeData<Example>(exampleResponse)])
  if (!Array.isArray(wordData.items) || wordData.items.length === 0) throw new Error('단어 데이터가 비어 있습니다.')
  words = wordData.items
  examplesById = new Map<number, Example[]>()
  for (const example of exampleData.items ?? []) examplesById.set(example.id, [...(examplesById.get(example.id) ?? []), example])
  try { marks = JSON.parse(localStorage.getItem(MARKS_KEY) ?? '{}') as Record<number, RecordMark> } catch { marks = {} }
  const sources = [...new Set(words.map((word) => word.source).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'))
  const saved = JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}') as { source?: string }
  sourceSelect.replaceChildren(new Option('출처를 선택하세요', ''), ...sources.map((name) => new Option(name, name)))
  sourceSelect.value = sources.includes(saved.source ?? '') ? saved.source! : ''
  if (sourceSelect.value) renderCategories()
  else { categorySelect.replaceChildren(new Option('출처를 먼저 선택해 주세요', '')); updateSelection() }
  window.setTimeout(() => $('#opening').classList.add('opening-done'), 1400)
}

async function decodeData<T>(response: Response): Promise<Data<T>> {
  const packed = new Uint8Array(await response.arrayBuffer())
  const key = new TextEncoder().encode('iinwha-jlpt-data-v1')
  for (let index = 0; index < packed.length; index++) packed[index] ^= key[index % key.length]
  const stream = new Blob([packed.buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream('gzip'))
  return JSON.parse(await new Response(stream).text()) as Data<T>
}

initialize().catch((error: unknown) => {
  window.setTimeout(() => $('#opening').classList.add('opening-done'), 1400)
  home.hidden = false
  $('#group-count').textContent = error instanceof Error ? error.message : '데이터를 불러오지 못했습니다.'
  $('#status').textContent = error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.'
})
