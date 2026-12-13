// 포커 스퀘어(솔리테어): 섞은 트럼프 카드에서 25장을 한 장씩 뽑아 5×5 칸에 놓고,
// 가로 5줄 · 세로 5줄 · 대각선 2줄(모두 12줄)을 포커 족보로 점수 매기는 게임. 화면과 무관한 규칙만 둔다.
//  - 카드는 한 장씩 뽑히고, 뽑은 카드는 빈 칸 중 한 곳에 반드시 놓아야 한다 (한 번 놓으면 옮길 수 없다).
//  - 5장이 다 찬 줄만 점수가 된다. A는 1(A-2-3-4-5)로도, 14(10-J-Q-K-A)로도 쓰이지만 K-A-2 처럼 이어 돌지는 않는다.

export const PS_SIZE = 5
export const PS_CELLS = PS_SIZE * PS_SIZE
export const PS_DECK = 52
export const PS_RECORD_LIMIT = 10
export const PS_RECORD_KEY = 'iinwha-jlpt.poker-square-scores.v1'
export const PS_GAME_KEY = 'iinwha-jlpt.poker-square-game.v1'

export type Rng = () => number
export type Card = { rank: number; suit: number } // rank 1(A)~13(K), suit 0~3 (♠ ♥ ♦ ♣)

export const PS_SUITS = ['♠', '♥', '♦', '♣'] as const
export const PS_RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const

export type HandId = 'royalFlush' | 'straightFlush' | 'fourKind' | 'fullHouse' | 'flush' | 'straight' | 'threeKind' | 'twoPair' | 'pair' | 'highCard'

/** 족보별 점수 (미국식). 한 줄(5장)이 완성될 때 이 점수를 얻는다. */
export const PS_HANDS: ReadonlyArray<{ id: HandId; label: string; points: number }> = [
  { id: 'royalFlush', label: '로열 플러시', points: 100 },
  { id: 'straightFlush', label: '스트레이트 플러시', points: 75 },
  { id: 'fourKind', label: '포카드', points: 50 },
  { id: 'fullHouse', label: '풀하우스', points: 25 },
  { id: 'flush', label: '플러시', points: 20 },
  { id: 'straight', label: '스트레이트', points: 15 },
  { id: 'threeKind', label: '트리플', points: 10 },
  { id: 'twoPair', label: '투페어', points: 5 },
  { id: 'pair', label: '원페어', points: 2 },
  { id: 'highCard', label: '노페어', points: 0 },
]

const HAND_BY_ID = new Map(PS_HANDS.map((hand) => [hand.id, hand]))
export const handInfo = (id: HandId) => HAND_BY_ID.get(id)!

export type PsState = {
  deck: number[] // 섞인 카드 52장(id = suit * 13 + rank - 1). 앞에서부터 한 장씩 뽑는다.
  grid: Array<number | null> // 25칸, 칸 번호 = 행 * 5 + 열. 놓인 카드 id
  placed: number // 놓은 카드 수 (= 지금까지 뽑은 카드 수)
}

export type PsRecord = { score: number; at: string }

export type PsLine = { id: string; label: string; cells: number[]; kind: 'row' | 'col' | 'diag' }

const range = (n: number) => Array.from({ length: n }, (_, i) => i)

/** 점수 매기는 12줄: 가로 5 · 세로 5 · 대각선 2(↘ ↗). */
export const PS_LINES: PsLine[] = [
  ...range(PS_SIZE).map((r) => ({ id: `row${r}`, label: `가로 ${r + 1}`, kind: 'row' as const, cells: range(PS_SIZE).map((c) => r * PS_SIZE + c) })),
  ...range(PS_SIZE).map((c) => ({ id: `col${c}`, label: `세로 ${c + 1}`, kind: 'col' as const, cells: range(PS_SIZE).map((r) => r * PS_SIZE + c) })),
  { id: 'diagDown', label: '대각선 ↘', kind: 'diag', cells: range(PS_SIZE).map((i) => i * PS_SIZE + i) },
  { id: 'diagUp', label: '대각선 ↗', kind: 'diag', cells: range(PS_SIZE).map((i) => (PS_SIZE - 1 - i) * PS_SIZE + i) },
]

export function cardOf(id: number): Card {
  return { suit: Math.floor(id / 13), rank: (id % 13) + 1 }
}

export function cardLabel(id: number): string {
  const card = cardOf(id)
  return `${PS_SUITS[card.suit]}${PS_RANK_LABELS[card.rank]}`
}

/** 카드 52장을 섞는다 (Fisher-Yates). */
export function shuffledDeck(rng: Rng = Math.random): number[] {
  const deck = range(PS_DECK)
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

export function newPsState(rng: Rng = Math.random): PsState {
  return { deck: shuffledDeck(rng), grid: Array<number | null>(PS_CELLS).fill(null), placed: 0 }
}

export function isPsOver(state: PsState): boolean {
  return state.placed >= PS_CELLS
}

/** 지금 뽑아 둔(놓을 차례인) 카드. 게임이 끝났으면 null. */
export function currentCard(state: PsState): number | null {
  return isPsOver(state) ? null : state.deck[state.placed]
}

/** 지금 카드를 cell 칸에 놓는다. 이미 찬 칸이거나 게임이 끝났으면 null. */
export function placeCard(state: PsState, cell: number): PsState | null {
  const card = currentCard(state)
  if (card === null || !Number.isInteger(cell) || cell < 0 || cell >= PS_CELLS || state.grid[cell] !== null) return null
  const grid = state.grid.slice()
  grid[cell] = card
  return { ...state, grid, placed: state.placed + 1 }
}

/** 5장 카드의 족보. */
export function evaluateHand(cards: Card[]): HandId {
  if (cards.length !== PS_SIZE) throw new Error('카드는 5장이어야 해요.')
  const counts = new Map<number, number>()
  for (const card of cards) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1)
  const groups = [...counts.values()].sort((a, b) => b - a)
  const flush = cards.every((card) => card.suit === cards[0].suit)
  const ranks = [...counts.keys()].sort((a, b) => a - b)
  const straightLow = ranks.length === 5 && ranks[4] - ranks[0] === 4 // A는 1로 (A-2-3-4-5 포함)
  const straightHigh = ranks.length === 5 && ranks.join() === '1,10,11,12,13' // 10-J-Q-K-A
  const straight = straightLow || straightHigh
  if (flush && straightHigh) return 'royalFlush'
  if (flush && straight) return 'straightFlush'
  if (groups[0] === 4) return 'fourKind'
  if (groups[0] === 3 && groups[1] === 2) return 'fullHouse'
  if (flush) return 'flush'
  if (straight) return 'straight'
  if (groups[0] === 3) return 'threeKind'
  if (groups[0] === 2 && groups[1] === 2) return 'twoPair'
  if (groups[0] === 2) return 'pair'
  return 'highCard'
}

/** 아직 덜 찬 줄에서 지금까지 만들어진 같은 숫자 족보 (페어·투페어·트리플·포카드). 없으면 null. 스트레이트·플러시는 5장이 차야 알 수 있다. */
export function partialHand(cards: Card[]): HandId | null {
  const counts = new Map<number, number>()
  for (const card of cards) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1)
  const groups = [...counts.values()].sort((a, b) => b - a)
  if (groups[0] === 4) return 'fourKind'
  if (groups[0] === 3) return 'threeKind' // 5장이 차면 풀하우스가 될 수도 있다
  if (groups[0] === 2 && groups[1] === 2) return 'twoPair'
  if (groups[0] === 2) return 'pair'
  return null
}

export type LineResult = { line: PsLine; complete: boolean; hand: HandId | null; points: number }

/** 한 줄의 현재 상태: 5장이 다 찼으면 족보·점수, 아니면 만들어진 같은 숫자 족보(점수 없음). */
export function lineResult(state: PsState, line: PsLine): LineResult {
  const ids = line.cells.map((cell) => state.grid[cell]).filter((id): id is number => id !== null)
  const cards = ids.map(cardOf)
  if (cards.length === PS_SIZE) {
    const hand = evaluateHand(cards)
    return { line, complete: true, hand, points: handInfo(hand).points }
  }
  return { line, complete: false, hand: partialHand(cards), points: 0 }
}

export function lineResults(state: PsState): LineResult[] {
  return PS_LINES.map((line) => lineResult(state, line))
}

/** 완성된 줄의 점수 합계 (대각선 포함). */
export function totalPsScore(state: PsState): number {
  return lineResults(state).reduce((total, result) => total + result.points, 0)
}

// ---- 기록 / 저장 ----

const byScore = (a: PsRecord, b: PsRecord) => b.score - a.score || a.at.localeCompare(b.at)

/** 새 기록을 넣고 TOP 10만 남긴다. 순위(1부터)를 함께 돌려준다 (TOP 밖이면 null). */
export function addPsRecord(list: PsRecord[], record: PsRecord): { list: PsRecord[]; rank: number | null } {
  const kept = [...list, record].sort(byScore).slice(0, PS_RECORD_LIMIT)
  const index = kept.indexOf(record)
  return { list: kept, rank: index >= 0 ? index + 1 : null }
}

export function normalizePsRecords(value: unknown): PsRecord[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is PsRecord => !!item && Number.isFinite(item.score) && typeof item.at === 'string').sort(byScore).slice(0, PS_RECORD_LIMIT)
}

/** 저장해 둔 진행 중 게임을 검사해서 되살린다. 앞뒤가 맞지 않으면 null. */
export function normalizePsState(value: unknown): PsState | null {
  const item = value as Partial<PsState> | null
  if (!item || !Array.isArray(item.deck) || !Array.isArray(item.grid) || typeof item.placed !== 'number') return null
  const { deck, grid, placed } = item
  if (deck.length !== PS_DECK || !deck.every((id) => Number.isInteger(id) && id >= 0 && id < PS_DECK) || new Set(deck).size !== PS_DECK) return null
  if (grid.length !== PS_CELLS || !grid.every((id) => id === null || (Number.isInteger(id) && id >= 0 && id < PS_DECK))) return null
  const filled = grid.filter((id): id is number => id !== null)
  if (!Number.isInteger(placed) || placed !== filled.length) return null
  // 놓인 카드는 덱 앞쪽 placed장과 정확히 같아야 한다.
  const drawn = new Set(deck.slice(0, placed))
  if (filled.length !== new Set(filled).size || !filled.every((id) => drawn.has(id))) return null
  return { deck: deck.slice(), grid: grid.slice(), placed }
}
