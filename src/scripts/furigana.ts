// 후리가나: 형태소 분석(kuromoji) 결과를 {漢字|かんじ} 표기로 바꾸고, 화면에 <ruby>로 그린다.

export type RubySegment = { text: string; ruby: string }
export type Token = { surface_form: string; reading?: string; pos?: string; pos_detail_1?: string; basic_form?: string }
export type Tokenizer = { tokenize(text: string): Token[] }
export type AsyncTokenizer = { tokenize(text: string): Promise<Token[]> }

const KANJI_CLASS = '\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff々〆ヶ'
const KANJI_TEST = new RegExp(`[${KANJI_CLASS}]`)
const RUN_PATTERN = new RegExp(`[${KANJI_CLASS}]+|[^${KANJI_CLASS}]+`, 'g')
const MARKUP_PATTERN = /\{([^{}|]+)\|([^{}|]+)\}/g

export function hasKanji(text: string) { return KANJI_TEST.test(text) }

export function katakanaToHiragana(text: string) {
  return text.replace(/[ァ-ヶ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60))
}

function escapeRegExp(text: string) { return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }

/** {漢字|かんじ} 표기를 조각으로 나눈다. 표기가 없는 부분은 ruby가 빈 조각이 된다. */
export function parseRuby(markup: string): RubySegment[] {
  const segments: RubySegment[] = []
  let last = 0
  for (const match of markup.matchAll(MARKUP_PATTERN)) {
    if (match.index > last) segments.push({ text: markup.slice(last, match.index), ruby: '' })
    segments.push({ text: match[1], ruby: match[2] })
    last = match.index + match[0].length
  }
  if (last < markup.length) segments.push({ text: markup.slice(last), ruby: '' })
  return segments
}

export function stripRuby(markup: string) { return parseRuby(markup).map((segment) => segment.text).join('') }

export function toRubyMarkup(segments: RubySegment[]) {
  return segments.map((segment) => (segment.ruby ? `{${segment.text}|${segment.ruby}}` : segment.text)).join('')
}

/** 표기가 문장과 같은 글자로 이루어져 있을 때만 유효하다(문장을 고친 뒤 옛 표기가 남는 것을 막는다). */
export function isValidRuby(markup: string, sentence: string) { return markup !== '' && stripRuby(markup) === sentence }

/** 한 단어(표면형 + 가타카나 읽기)를 한자 부분에만 읽기가 붙는 조각으로 나눈다. 예) 食べる/タベル → {食|た}べる */
export function rubySegmentsForToken(surface: string, readingKatakana: string | undefined): RubySegment[] {
  const plain = [{ text: surface, ruby: '' }]
  if (!hasKanji(surface) || !readingKatakana || readingKatakana === '*') return plain
  const reading = katakanaToHiragana(readingKatakana)
  if (reading === katakanaToHiragana(surface)) return plain
  const runs = surface.match(RUN_PATTERN) ?? [surface]
  const pattern = `^${runs.map((run) => (hasKanji(run) ? '(.+?)' : escapeRegExp(katakanaToHiragana(run)))).join('')}$`
  const match = new RegExp(pattern).exec(reading)
  if (!match) return [{ text: surface, ruby: reading }] // 오쿠리가나를 맞출 수 없으면 단어 전체에 읽기를 붙인다
  let group = 1
  return runs.map((run) => (hasKanji(run) ? { text: run, ruby: match[group++] } : { text: run, ruby: '' }))
}

/** 문장 하나의 후리가나 표기를 만든다. 분석 결과가 원문과 어긋나면 표기 없이 원문 그대로 돌려준다. */
export function markupFromTokens(sentence: string, tokens: Token[]): string {
  const segments: RubySegment[] = []
  for (const token of tokens) segments.push(...rubySegmentsForToken(token.surface_form, token.reading))
  const markup = toRubyMarkup(segments)
  return stripRuby(markup) === sentence ? markup : sentence
}

export function buildRubyMarkup(sentence: string, tokenizer: Tokenizer): string { return markupFromTokens(sentence, tokenizer.tokenize(sentence)) }

export async function buildRubyMarkupAsync(sentence: string, tokenizer: AsyncTokenizer): Promise<string> { return markupFromTokens(sentence, await tokenizer.tokenize(sentence)) }

/** 표기(없으면 원문)를 <ruby> 요소로 그린다. 사용자 글은 textContent로만 넣는다. */
export function renderRuby(parent: HTMLElement, markupOrText: string) {
  parent.replaceChildren()
  for (const segment of parseRuby(markupOrText)) {
    if (!segment.ruby) { parent.append(document.createTextNode(segment.text)); continue }
    const ruby = document.createElement('ruby')
    ruby.append(document.createTextNode(segment.text))
    const rt = document.createElement('rt')
    rt.textContent = segment.ruby
    ruby.append(rt)
    parent.append(ruby)
  }
}

// ---- 형태소 분석기 불러오기 ----
// 패키지를 추가하면 package-lock 갱신과 큰 사전 파일 번들이 필요해서, 처음 필요할 때 CDN에서 불러온다(브라우저가 캐시한다).
const KUROMOJI_VERSION = '0.1.2'
export const KUROMOJI_JS_URL = `https://cdn.jsdelivr.net/npm/kuromoji@${KUROMOJI_VERSION}/build/kuromoji.js`
export const KUROMOJI_DICT_URL = `https://cdn.jsdelivr.net/npm/kuromoji@${KUROMOJI_VERSION}/dict/`

type KuromojiGlobal = { builder(options: { dicPath: string }): { build(callback: (error: unknown, tokenizer: Tokenizer) => void): void } }
let tokenizerPromise: Promise<Tokenizer> | null = null

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => { script.remove(); reject(new Error('형태소 분석기를 내려받지 못했어요.')) }
    document.head.append(script)
  })
}

export function loadTokenizer(): Promise<Tokenizer> {
  tokenizerPromise ??= (async () => {
    const existing = (window as unknown as { kuromoji?: KuromojiGlobal }).kuromoji
    if (!existing) await loadScript(KUROMOJI_JS_URL)
    const kuromoji = (window as unknown as { kuromoji?: KuromojiGlobal }).kuromoji
    if (!kuromoji) throw new Error('형태소 분석기를 사용할 수 없어요.')
    return new Promise<Tokenizer>((resolve, reject) => {
      kuromoji.builder({ dicPath: KUROMOJI_DICT_URL }).build((error, tokenizer) => (error ? reject(new Error('후리가나 사전을 내려받지 못했어요.')) : resolve(tokenizer)))
    })
  })().catch((error) => { tokenizerPromise = null; throw error })
  return tokenizerPromise
}


// ---- 작업 스레드(Web Worker)에서 돌리기 ----
// 사전을 풀고 검색 구조를 만드는 데 몇 초 이상 걸릴 수 있어서, 화면이 멈추지 않도록 별도 스레드에서 실행한다.
const WORKER_SOURCE = `
let tokenizer = null
self.onmessage = (event) => {
  const data = event.data
  if (data.type === 'init') {
    try { importScripts(data.js) } catch (error) { self.postMessage({ type: 'error', kind: 'script', message: String((error && error.message) || error) }); return }
    try {
      self.kuromoji.builder({ dicPath: data.dict }).build((error, built) => {
        if (error) { self.postMessage({ type: 'error', kind: 'dict', message: String((error && error.message) || error) }); return }
        tokenizer = built
        self.postMessage({ type: 'ready' })
      })
    } catch (error) { self.postMessage({ type: 'error', kind: 'script', message: String((error && error.message) || error) }) }
  } else if (data.type === 'tokenize') {
    try {
      const tokens = tokenizer.tokenize(data.text).map((token) => ({ surface_form: token.surface_form, reading: token.reading, pos: token.pos, pos_detail_1: token.pos_detail_1, basic_form: token.basic_form }))
      self.postMessage({ type: 'tokens', id: data.id, tokens })
    } catch (error) { self.postMessage({ type: 'error', kind: 'tokenize', id: data.id, message: String((error && error.message) || error) }) }
  }
}`

class WorkerUnavailable extends Error {}

function createWorkerTokenizer(): Promise<AsyncTokenizer> {
  return new Promise<AsyncTokenizer>((resolve, reject) => {
    let worker: Worker
    try {
      if (typeof Worker === 'undefined') throw new WorkerUnavailable('Worker 미지원')
      worker = new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' })))
    } catch (error) { reject(error instanceof WorkerUnavailable ? error : new WorkerUnavailable('작업 스레드를 만들지 못했어요.')); return }
    const pending = new Map<number, { resolve: (tokens: Token[]) => void; reject: (error: Error) => void }>()
    let nextId = 1
    let ready = false
    worker.onerror = (event) => {
      event.preventDefault()
      const error = ready ? new Error('후리가나 분석 중 오류가 났어요.') : new WorkerUnavailable('작업 스레드를 실행하지 못했어요.')
      if (!ready) reject(error)
      for (const item of pending.values()) item.reject(error)
      pending.clear()
    }
    worker.onmessage = (event: MessageEvent<{ type: string; id?: number; kind?: string; message?: string; tokens?: Token[] }>) => {
      const data = event.data
      if (data.type === 'ready') {
        ready = true
        resolve({ tokenize: (text) => new Promise<Token[]>((ok, fail) => { const id = nextId++; pending.set(id, { resolve: ok, reject: fail }); worker.postMessage({ type: 'tokenize', id, text }) }) })
      } else if (data.type === 'tokens' && data.id !== undefined) {
        pending.get(data.id)?.resolve(data.tokens ?? []); pending.delete(data.id)
      } else if (data.type === 'error') {
        if (data.id !== undefined) { pending.get(data.id)?.reject(new Error('후리가나 분석 중 오류가 났어요.')); pending.delete(data.id) }
        else reject(data.kind === 'script' ? new WorkerUnavailable('분석기를 작업 스레드에서 불러오지 못했어요.') : new Error('후리가나 사전을 내려받지 못했어요.'))
      }
    }
    worker.postMessage({ type: 'init', js: KUROMOJI_JS_URL, dict: KUROMOJI_DICT_URL })
  })
}

let asyncTokenizerPromise: Promise<AsyncTokenizer> | null = null
/** 후리가나 분석기를 준비한다(처음엔 사전을 내려받는다). 작업 스레드를 쓸 수 없는 환경에서만 화면 스레드로 대신한다. */
export function loadAsyncTokenizer(): Promise<AsyncTokenizer> {
  asyncTokenizerPromise ??= createWorkerTokenizer().catch(async (error) => {
    if (!(error instanceof WorkerUnavailable)) throw error
    const tokenizer = await loadTokenizer()
    return { tokenize: async (text: string) => tokenizer.tokenize(text) }
  }).catch((error) => { asyncTokenizerPromise = null; throw error })
  return asyncTokenizerPromise
}
