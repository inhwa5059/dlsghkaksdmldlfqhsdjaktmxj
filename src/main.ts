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
type QuizMode = 'meaning' | 'word' | 'listening'
type StudyMode = 'today' | 'review' | 'weak'
type Question = { answer: Word; options: Word[] }

const MARKS_KEY = 'iinwha-jlpt.learning-marks.v1'
const delays: Record<Mark, number> = { again: 10 * 60_000, hard: 10 * 60_000, good: 24 * 60 * 60_000, perfect: Infinity }
const root = document.querySelector<HTMLDivElement>('#app')!
const openingNames = ['倉木麻衣', '天野愛', 'ベルダンディー']
const openingName = openingNames[Math.floor(Math.random() * openingNames.length)]

root.innerHTML = `
  <section id="opening" class="opening" aria-label="이인화와 ${openingName}의 JLPT 시작 화면">
    <div class="opening-content">
      <img class="opening-icon" src="${import.meta.env.BASE_URL}img/${encodeURIComponent(openingName)}.jpg" alt="${openingName} 일러스트" />
      <h1>이인화와${openingName}의JLPT</h1>
    </div>
  </section>
  <main class="shell">
    <header class="topbar"><a class="brand" href="./"><span class="brand-mark">日</span> 이인화의 JLPT 단어 암기장</a></header>
    <section id="home" class="home-view">
      <div class="intro"><p class="eyebrow">JAPANESE VOCABULARY</p><h1>오늘은 어떤 공부를 해볼까요?</h1><p class="subtitle">원하는 학습을 골라 바로 시작해요.</p></div>
      <div id="home-menu">
        <div class="home-tiles" aria-label="학습 메뉴">
          <button id="tile-today" class="home-tile tile-today" type="button"><span class="tile-icon">📖</span><span class="tile-title">오늘의 단어 학습</span><small>랜덤 단어 20개</small></button>
          <button id="tile-quiz" class="home-tile tile-quiz" type="button"><span class="tile-icon">✦</span><span class="tile-title">퀴즈 도전</span><small>세 가지 방식으로 풀기</small></button>
          <button id="tile-review" class="home-tile tile-review" type="button"><span class="tile-icon">↻</span><span class="tile-title">복습 세션</span><small id="review-tile-copy">복습할 단어 불러오는 중</small></button>
          <button id="tile-story" class="home-tile tile-story" type="button" disabled><span class="tile-icon">✧</span><span class="tile-title">마법 이야기 만들기</span><small>준비 중</small></button>
        </div>
        <p class="home-note">학습 결과는 이 브라우저에 저장돼요.</p>
      </div>
      <div id="home-subview" hidden>
        <button id="subview-back" class="back-button" type="button">← 메인 메뉴</button>
        <section id="quiz-modes" class="menu-panel" hidden>
          <p class="eyebrow">QUIZ CHALLENGE</p><h2>퀴즈 종류를 골라주세요</h2><p class="subtitle">전체 단어 중 무작위 20문제가 나와요.</p>
          <div class="menu-options">
            <button id="quiz-meaning" class="menu-option" type="button"><span>あ → 가</span><strong>뜻 고르기</strong><small>일본어 단어의 뜻 찾기</small></button>
            <button id="quiz-word" class="menu-option" type="button"><span>가 → あ</span><strong>단어 고르기</strong><small>뜻에 맞는 일본어 찾기</small></button>
            <button id="quiz-listening" class="menu-option" type="button"><span>♫</span><strong>듣기 퀴즈</strong><small>발음을 듣고 단어 찾기</small></button>
          </div>
        </section>
        <section id="review-modes" class="menu-panel" hidden>
          <p class="eyebrow">REVIEW SESSION</p><h2>복습 종류를 골라주세요</h2><p class="subtitle">학습하며 표시한 단어를 다시 확인해요.</p>
          <div class="menu-options">
            <button id="review-due" class="menu-option" type="button"><span>↻</span><strong>스마트 복습</strong><small id="due-review-copy">복습 예정 단어</small></button>
            <button id="review-weak" class="menu-option" type="button"><span>◎</span><strong>취약 단어</strong><small id="weak-review-copy">다시·어려움으로 표시한 단어</small></button>
          </div>
        </section>
      </div>
    </section>
    <section id="study" class="study-view" hidden>
      <button id="back-home" class="back-button" type="button">← 메인 메뉴</button>
      <div class="intro study-intro"><p class="eyebrow">FLASHCARDS</p><h1 id="study-heading">단어를 하나씩 익혀봐요</h1><p class="subtitle">일본어 단어를 누르면 발음과 뜻을 확인할 수 있어요.</p></div>
      <div class="progress-row"><span id="counter" class="counter"></span><span id="group-label" class="group-label"></span></div>
      <div id="card-shell" class="card-shell"><button id="flashcard" class="flashcard" type="button" aria-expanded="false"><span class="flashcard-inner"><span class="face front"><span class="card-top"><span class="card-dot"></span><span>눌러서 발음과 뜻 보기</span><span id="importance" class="importance" hidden></span></span><span class="word-block"><span id="word" class="word"></span><span id="reading" class="reading" hidden></span></span><span class="card-meta"><span id="part-of-speech"></span></span></span><span class="face back" aria-hidden="true"><span id="back-word" class="back-word"></span><span id="back-reading" class="back-reading"></span><span id="meaning" class="meaning"></span><span id="back-pos" class="back-pos"></span><span class="back-hint">눌러서 단어 보기</span></span></span></button><section id="examples-panel" class="examples-panel" hidden><div class="examples-heading"><span>예문</span><span id="examples-count"></span></div><ol id="examples-list" class="examples-list"></ol></section></div>
      <div class="study-tools"><button id="speak" class="tool-button" type="button">◖))) 발음 듣기</button><button id="toggle-examples" class="tool-button" type="button" aria-expanded="false">☰ 예문과 해석</button></div>
      <div class="mark-controls" aria-label="학습 결과 표시"><button class="mark-button again" data-mark="again" type="button"><b>↻</b>다시<small>10분 후</small></button><button class="mark-button hard" data-mark="hard" type="button"><b>⚡</b>어려움<small>10분 후</small></button><button class="mark-button good" data-mark="good" type="button"><b>✓</b>좋음<small>1일 후</small></button><button class="mark-button perfect" data-mark="perfect" type="button"><b>✦</b>완벽<small>다시 안 나옴</small></button></div>
      <section id="empty-state" class="empty-state" hidden><span>✦</span><h2 id="empty-title">이번 세션을 마쳤어요</h2><p id="empty-message">다음에 다시 만나요.</p><button id="empty-home" class="primary-button" type="button">메인 메뉴</button></section>
    </section>
    <section id="quiz" class="quiz-view" hidden><button id="quiz-home" class="back-button" type="button">← 메인 메뉴</button><div id="quiz-play"><p class="eyebrow">RANDOM QUIZ</p><h1 id="quiz-title"></h1><div class="quiz-progress"><span id="quiz-counter"></span><span id="quiz-total">무작위 20문제</span></div><p id="quiz-instruction" class="subtitle"></p><div class="question-card"><p id="question" class="quiz-question"></p><button id="listen-again" class="listen-button" type="button" hidden>🔊 다시 듣기</button></div><div id="options" class="quiz-options"></div><p id="feedback" class="quiz-feedback" aria-live="polite">보기를 선택하세요.</p><button id="quiz-next" class="primary-button" type="button" disabled>다음 문제</button></div><div id="quiz-result" hidden><p class="eyebrow">QUIZ RESULT</p><h1>퀴즈 결과</h1><p id="quiz-score" class="quiz-score"></p><p id="quiz-message" class="subtitle"></p><div id="quiz-review" class="quiz-review"></div><button id="quiz-retry" class="primary-button" type="button">같은 퀴즈 다시 풀기</button><button id="quiz-result-home" class="secondary-button" type="button">메인 메뉴</button></div></section>
    <footer class="footer">✦ 한 단어씩, 차근차근 JLPT를 준비해요</footer><p id="status" class="sr-only" aria-live="polite"></p>
  </main>`

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const home = $('#home')
const homeMenu = $('#home-menu')
const homeSubview = $('#home-subview')
const quizModes = $('#quiz-modes')
const reviewModes = $('#review-modes')
const study = $('#study')
const quiz = $('#quiz')
const flashcard = $('#flashcard') as HTMLButtonElement
const examplesPanel = $('#examples-panel')
const examplesList = $('#examples-list') as HTMLOListElement
const emptyState = $('#empty-state')
const quizPlay = $('#quiz-play')
const quizResult = $('#quiz-result')

let words: Word[] = []
let examplesById = new Map<number, Example[]>()
let deck: Word[] = []
let studyMode: StudyMode = 'today'
let cardIndex = 0
let revealed = false
let examplesVisible = false
let marks: Record<number, RecordMark> = {}
let quizMode: QuizMode = 'meaning'
let questions: Question[] = []
let answers: Array<number | null> = []
let quizIndex = 0
let quizDone = false

function saveMarks() { try { localStorage.setItem(MARKS_KEY, JSON.stringify(marks)) } catch { $('#status').textContent = '학습 기록을 저장하지 못했습니다.' } }
function shuffled<T>(items: T[]) {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[swapIndex]] = [result[swapIndex], result[index]]
  }
  return result
}

function isDue(word: Word) {
  const record = marks[word.id]
  return Boolean(record && record.mark !== 'perfect' && record.at + delays[record.mark] <= Date.now())
}

function isWeak(word: Word) {
  const mark = marks[word.id]?.mark
  return mark === 'again' || mark === 'hard'
}

function updateMenuCounts() {
  const dueCount = words.filter(isDue).length
  const weakCount = words.filter(isWeak).length
  $('#review-tile-copy').textContent = `복습 예정 ${dueCount}개 · 취약 ${weakCount}개`
  $('#due-review-copy').textContent = `복습할 단어 ${dueCount}개`
  $('#weak-review-copy').textContent = `다시·어려움 표시 ${weakCount}개`
}

function showHomeSubview(view: 'quiz' | 'review') {
  homeMenu.hidden = true
  homeSubview.hidden = false
  quizModes.hidden = view !== 'quiz'
  reviewModes.hidden = view !== 'review'
}

function renderCard() {
  const word = deck[cardIndex]
  const hasCards = Boolean(word)
  $('#card-shell').toggleAttribute('hidden', !hasCards)
  document.querySelector('.study-tools')!.toggleAttribute('hidden', !hasCards)
  document.querySelector('.mark-controls')!.toggleAttribute('hidden', !hasCards)
  emptyState.toggleAttribute('hidden', hasCards)
  if (!word) {
    $('#empty-title').textContent = deck.length ? '이번 세션을 마쳤어요' : '복습할 단어가 없어요'
    $('#empty-message').textContent = deck.length
      ? '좋아요! 다음에 다시 랜덤 단어를 만나봐요.'
      : studyMode === 'review' ? '아직 복습 시간이 된 단어가 없어요.' : '아직 다시·어려움으로 표시한 단어가 없어요.'
    return
  }
  $('#counter').textContent = `${String(cardIndex + 1).padStart(2, '0')} / ${deck.length}`
  $('#group-label').textContent = studyMode === 'today' ? '랜덤 단어 학습' : studyMode === 'review' ? '스마트 복습' : '취약 단어'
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

function startStudy(mode: StudyMode = 'today') {
  studyMode = mode
  const pool = mode === 'today' ? words : words.filter(mode === 'review' ? isDue : isWeak)
  deck = shuffled(pool).slice(0, 20)
  cardIndex = 0; revealed = false; examplesVisible = false
  home.hidden = true; quiz.hidden = true; study.hidden = false
  $('#study-heading').textContent = mode === 'today' ? '오늘의 단어 학습' : mode === 'review' ? '스마트 복습' : '취약 단어 복습'
  renderCard()
}

function makeQuestions(mode: QuizMode): Question[] {
  const pool = shuffled(words).slice(0, 20)
  return pool.map((answer) => {
    const distractors = shuffled(words.filter((word) => word.id !== answer.id && (mode === 'meaning' ? word.meaning !== answer.meaning : word.word !== answer.word))).slice(0, 3)
    return { answer, options: shuffled([answer, ...distractors]) }
  }).filter((question) => question.options.length > 1)
}

function startQuiz(mode: QuizMode) {
  quizMode = mode; questions = makeQuestions(mode); answers = Array(questions.length).fill(null); quizIndex = 0; quizDone = false
  home.hidden = true; study.hidden = true; quiz.hidden = false
  renderQuiz(true)
}

function speakQuizQuestion() {
  const question = questions[quizIndex]
  if (!question || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(question.answer.reading || question.answer.word)
  utterance.lang = 'ja-JP'
  window.speechSynthesis.speak(utterance)
}

function renderQuiz(announceListening = false) {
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
      const your = document.createElement('p'); your.textContent = `내 답: ${selected ? (quizMode === 'meaning' ? selected.meaning : selected.word) : '선택하지 않음'}`
      const correctAnswer = document.createElement('p'); correctAnswer.textContent = `정답: ${quizMode === 'meaning' ? q.answer.meaning : `${q.answer.word} (${q.answer.reading})`}`
      item.append(title, your, correctAnswer); return item
    }) : [Object.assign(document.createElement('p'), { className: 'perfect-message', textContent: '모두 맞혔어요! 멋져요 ✦' })]))
    return
  }
  const question = questions[quizIndex]
  if (!question) return
  const title = quizMode === 'meaning' ? '뜻 고르기' : quizMode === 'word' ? '단어 고르기' : '듣기 퀴즈'
  $('#quiz-title').textContent = title
  $('#quiz-counter').textContent = `${quizIndex + 1} / ${questions.length}`
  $('#quiz-instruction').textContent = quizMode === 'meaning' ? '일본어 단어의 뜻을 고르세요.' : quizMode === 'word' ? '뜻에 맞는 일본어 단어를 고르세요.' : '발음을 듣고 해당하는 일본어 단어를 고르세요.'
  $('#question').textContent = quizMode === 'meaning' ? `${question.answer.word}　${question.answer.reading}` : quizMode === 'word' ? question.answer.meaning : '단어를 듣고 보기에서 골라보세요.'
  const listenAgain = $('#listen-again') as HTMLButtonElement
  listenAgain.hidden = quizMode !== 'listening'
  if (announceListening && quizMode === 'listening') speakQuizQuestion()
  const picked = answers[quizIndex]
  $('#options').replaceChildren(...question.options.map((option) => {
    const button = document.createElement('button'); button.className = `quiz-option${picked === option.id ? ' is-selected' : ''}`; button.type = 'button'
    button.textContent = quizMode === 'meaning' ? option.meaning : `${option.word}　${option.reading}`
    button.addEventListener('click', () => { answers[quizIndex] = option.id; renderQuiz() })
    return button
  }))
  $('#feedback').textContent = picked === null ? '보기를 선택하세요.' : '답을 골랐어요. 다음으로 넘어가세요.'
  const next = $('#quiz-next') as HTMLButtonElement; next.disabled = picked === null; next.textContent = quizIndex === questions.length - 1 ? '채점하기' : '다음 문제'
}

function goHome() {
  home.hidden = false; study.hidden = true; quiz.hidden = true
  homeMenu.hidden = false; homeSubview.hidden = true; quizModes.hidden = true; reviewModes.hidden = true
  updateMenuCounts()
}

$('#tile-today').addEventListener('click', () => startStudy('today'))
$('#tile-quiz').addEventListener('click', () => showHomeSubview('quiz'))
$('#tile-review').addEventListener('click', () => showHomeSubview('review'))
$('#subview-back').addEventListener('click', goHome)
$('#quiz-meaning').addEventListener('click', () => startQuiz('meaning'))
$('#quiz-word').addEventListener('click', () => startQuiz('word'))
$('#quiz-listening').addEventListener('click', () => startQuiz('listening'))
$('#review-due').addEventListener('click', () => startStudy('review'))
$('#review-weak').addEventListener('click', () => startStudy('weak'))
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
  updateMenuCounts()
  cardIndex += 1; revealed = false; examplesVisible = false; renderCard()
}))
$('#listen-again').addEventListener('click', speakQuizQuestion)
$('#quiz-home').addEventListener('click', goHome)
$('#quiz-result-home').addEventListener('click', goHome)
$('#quiz-retry').addEventListener('click', () => startQuiz(quizMode))
$('#quiz-next').addEventListener('click', () => { if (answers[quizIndex] === null) return; if (quizIndex === questions.length - 1) quizDone = true; else quizIndex++; renderQuiz(true) })

async function initialize() {
  const [wordResponse, exampleResponse] = await Promise.all([fetch(`${import.meta.env.BASE_URL}assets/4f8c2a91.bin`), fetch(`${import.meta.env.BASE_URL}assets/b731e0d4.bin`)] )
  if (!wordResponse.ok || !exampleResponse.ok) throw new Error('단어 데이터를 불러오지 못했습니다. DAT 파일을 public 폴더에 확인해 주세요.')
  const [wordData, exampleData] = await Promise.all([decodeData<Word>(wordResponse), decodeData<Example>(exampleResponse)])
  if (!Array.isArray(wordData.items) || wordData.items.length === 0) throw new Error('단어 데이터가 비어 있습니다.')
  words = wordData.items
  examplesById = new Map<number, Example[]>()
  for (const example of exampleData.items ?? []) examplesById.set(example.id, [...(examplesById.get(example.id) ?? []), example])
  try { marks = JSON.parse(localStorage.getItem(MARKS_KEY) ?? '{}') as Record<number, RecordMark> } catch { marks = {} }
  updateMenuCounts()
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
  $('#review-tile-copy').textContent = error instanceof Error ? error.message : '데이터를 불러오지 못했습니다.'
  $('#status').textContent = error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.'
})
