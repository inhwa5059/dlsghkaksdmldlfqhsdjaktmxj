// 어순 배열 퀴즈: 예문을 어절(문절)로 나누고, 연속된 4어절 중 ★ 자리에 들어갈 어절을 고른다.
import type { Token } from './scripts/furigana'

const CONTENT_POS = new Set(['名詞', '動詞', '形容詞', '副詞', '連体詞', '接続詞', '感動詞', 'フィラー'])

/** 형태소 분석 결과를 어절(문절) 단위로 묶는다. 조사·조동사·접미사는 앞 말에 붙고, 명사끼리는 합친다. */
export function splitBunsetsu(tokens: Token[]): string[] {
  const chunks: string[] = []
  let prev: Token | null = null
  for (const token of tokens) {
    const pos = token.pos ?? ''
    const detail = token.pos_detail_1 ?? ''
    const attach = !prev
      ? false
      : !CONTENT_POS.has(pos) && pos !== '接頭詞' // 조사·조동사·기호 등은 앞에 붙는다
        ? true
        : pos === '動詞' && token.basic_form === 'する' && prev.pos === '名詞' // 勉強+する 처럼 명사+する는 한 어절
          ? true
          : detail === '非自立' || detail === '接尾' || (pos === '名詞' && detail === '数' && prev.pos === '名詞' && prev.pos_detail_1 === '数')
          ? true
          : prev.pos === '接頭詞'
            ? true
            : pos === '名詞' && prev.pos === '名詞' && prev.pos_detail_1 !== '代名詞' && detail !== '代名詞'
    if (attach && chunks.length) chunks[chunks.length - 1] += token.surface_form
    else chunks.push(token.surface_form)
    prev = token
  }
  return chunks
}

export type OrderPuzzle = { prefix: string; chunks: string[]; star: number; suffix: string }

/** 어절 목록에서 연속 4어절을 무작위로 골라 퍼즐로 만든다. 만들 수 없으면 null. */
export function makeOrderPuzzle(chunks: string[], random: () => number = Math.random): OrderPuzzle | null {
  if (chunks.length < 4) return null
  const start = Math.floor(random() * (chunks.length - 3))
  const window = chunks.slice(start, start + 4)
  if (new Set(window).size !== 4) return null // 같은 어절이 겹치면 정답이 둘이 된다
  if (window.some((chunk) => chunk.trim() === '')) return null
  return { prefix: chunks.slice(0, start).join(''), chunks: window, star: Math.floor(random() * 4), suffix: chunks.slice(start + 4).join('') }
}

/** 문장 앞뒤의 [표시]·읽기 주석·종결 부호를 정리해 퀴즈에 쓸 수 있는 문장으로 만든다. */
export function cleanSentence(text: string) {
  return text.replace(/[（(][ぁ-ゖァ-ヺー・]+[）)]/g, '').replace(/^\s*\[[^\]]*\]\s*/, '').replace(/\s+/g, '').replace(/[。！？!?]+$/, '')
}
