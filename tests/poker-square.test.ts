import assert from 'node:assert/strict'
import test from 'node:test'
import { PS_CELLS, PS_DECK, PS_HANDS, PS_LINES, PS_RECORD_LIMIT, addPsRecord, cardLabel, cardOf, currentCard, evaluateHand, isPsOver, lineResult, newPsState, normalizePsRecords, normalizePsState, partialHand, placeCard, shuffledDeck, totalPsScore } from '../src/poker-square.ts'
import type { Card, PsState } from '../src/poker-square.ts'

// 카드 표기: 숫자(1=A, 11=J, 12=Q, 13=K) + 무늬(0 ♠ 1 ♥ 2 ♦ 3 ♣)
const c = (rank: number, suit: number): Card => ({ rank, suit })
const hand = (...cards: Array<[number, number]>) => evaluateHand(cards.map(([rank, suit]) => c(rank, suit)))
const id = (rank: number, suit: number) => suit * 13 + rank - 1

/** 지정한 카드들을 앞에서부터 뽑히도록 덱을 짜고, 나머지는 순서대로 채운다. */
function rigged(first: number[]): PsState {
  const rest = Array.from({ length: PS_DECK }, (_, i) => i).filter((card) => !first.includes(card))
  return { deck: [...first, ...rest], grid: Array(PS_CELLS).fill(null), placed: 0 }
}

test('evaluateHand recognizes every poker hand', () => {
  assert.equal(hand([1, 0], [13, 0], [12, 0], [11, 0], [10, 0]), 'royalFlush')
  assert.equal(hand([9, 2], [8, 2], [7, 2], [6, 2], [5, 2]), 'straightFlush')
  assert.equal(hand([7, 0], [7, 1], [7, 2], [7, 3], [2, 0]), 'fourKind')
  assert.equal(hand([7, 0], [7, 1], [7, 2], [2, 3], [2, 0]), 'fullHouse')
  assert.equal(hand([2, 1], [5, 1], [9, 1], [11, 1], [13, 1]), 'flush')
  assert.equal(hand([4, 0], [5, 1], [6, 2], [7, 3], [8, 0]), 'straight')
  assert.equal(hand([4, 0], [4, 1], [4, 2], [7, 3], [9, 0]), 'threeKind')
  assert.equal(hand([4, 0], [4, 1], [9, 2], [9, 3], [12, 0]), 'twoPair')
  assert.equal(hand([4, 0], [4, 1], [6, 2], [9, 3], [12, 0]), 'pair')
  assert.equal(hand([2, 0], [4, 1], [6, 2], [9, 3], [12, 0]), 'highCard')
})

test('ace plays low and high in straights but never wraps around', () => {
  assert.equal(hand([1, 0], [2, 1], [3, 2], [4, 3], [5, 0]), 'straight') // A-2-3-4-5
  assert.equal(hand([10, 0], [11, 1], [12, 2], [13, 3], [1, 0]), 'straight') // 10-J-Q-K-A
  assert.equal(hand([12, 0], [13, 1], [1, 2], [2, 3], [3, 0]), 'highCard') // Q-K-A-2-3 은 스트레이트가 아니다
  assert.equal(hand([1, 3], [2, 3], [3, 3], [4, 3], [5, 3]), 'straightFlush') // A-2-3-4-5 같은 무늬는 로열이 아니다
  assert.equal(hand([10, 3], [11, 3], [12, 3], [13, 3], [1, 3]), 'royalFlush')
})

test('hand scores follow the American table', () => {
  assert.deepEqual(PS_HANDS.map((h) => h.points), [100, 75, 50, 25, 20, 15, 10, 5, 2, 0])
  assert.throws(() => evaluateHand([c(1, 0)]))
})

test('partialHand only reports matched ranks', () => {
  assert.equal(partialHand([]), null)
  assert.equal(partialHand([c(2, 0), c(5, 0), c(9, 0), c(11, 0)]), null) // 같은 무늬 4장이라도 5장이 차야 플러시
  assert.equal(partialHand([c(2, 0), c(2, 1)]), 'pair')
  assert.equal(partialHand([c(2, 0), c(2, 1), c(7, 0), c(7, 1)]), 'twoPair')
  assert.equal(partialHand([c(2, 0), c(2, 1), c(2, 2)]), 'threeKind')
  assert.equal(partialHand([c(2, 0), c(2, 1), c(2, 2), c(2, 3)]), 'fourKind')
})

test('a shuffled deck has all 52 cards once and cards map back to rank and suit', () => {
  const deck = shuffledDeck()
  assert.equal(deck.length, 52)
  assert.equal(new Set(deck).size, 52)
  assert.deepEqual(cardOf(0), { suit: 0, rank: 1 })
  assert.deepEqual(cardOf(51), { suit: 3, rank: 13 })
  assert.equal(cardLabel(id(12, 1)), '♥Q')
  assert.deepEqual(shuffledDeck(() => 0).slice(0, 3), [1, 2, 3]) // 난수가 0이면 뒤에서부터 앞쪽 카드와 바뀐다
})

test('there are 12 scoring lines: 5 rows, 5 columns and 2 diagonals', () => {
  assert.equal(PS_LINES.length, 12)
  assert.deepEqual(PS_LINES.find((line) => line.id === 'row1')!.cells, [5, 6, 7, 8, 9])
  assert.deepEqual(PS_LINES.find((line) => line.id === 'col2')!.cells, [2, 7, 12, 17, 22])
  assert.deepEqual(PS_LINES.find((line) => line.id === 'diagDown')!.cells, [0, 6, 12, 18, 24])
  assert.deepEqual(PS_LINES.find((line) => line.id === 'diagUp')!.cells, [20, 16, 12, 8, 4])
  // 모든 칸은 가로 1줄 + 세로 1줄에 들고, 대각선에는 9칸이 든다
  const use = Array(PS_CELLS).fill(0)
  for (const line of PS_LINES) for (const cell of line.cells) use[cell] += 1
  assert.equal(use[12], 4) // 가운데 칸은 4줄
  assert.equal(use[1], 2)
  assert.equal(use[0], 3)
})

test('cards are drawn in deck order and placed one per cell', () => {
  const state = rigged([id(1, 0), id(13, 0)])
  assert.equal(currentCard(state), id(1, 0))
  const next = placeCard(state, 7)!
  assert.deepEqual([next.grid[7], next.placed, currentCard(next)], [id(1, 0), 1, id(13, 0)])
  assert.equal(state.placed, 0) // 원래 상태는 바뀌지 않는다
  assert.equal(placeCard(next, 7), null) // 이미 찬 칸
  assert.equal(placeCard(next, -1), null)
  assert.equal(placeCard(next, 25), null)
  assert.equal(placeCard(next, 1.5), null)
})

test('the game ends after 25 cards and only completed lines score', () => {
  // 첫 행에 ♠ A K Q J 10 (로열 플러시 100점)을 만들고, 나머지는 덱 순서대로 채운다.
  const royal = [id(1, 0), id(13, 0), id(12, 0), id(11, 0), id(10, 0)]
  let state = rigged(royal)
  assert.equal(totalPsScore(state), 0)
  for (let cell = 0; cell < 4; cell += 1) state = placeCard(state, cell)!
  assert.equal(lineResult(state, PS_LINES[0]).complete, false)
  assert.equal(totalPsScore(state), 0) // 4장째까지는 점수가 아니다
  state = placeCard(state, 4)!
  const first = lineResult(state, PS_LINES[0])
  assert.deepEqual([first.complete, first.hand, first.points], [true, 'royalFlush', 100])
  assert.equal(totalPsScore(state), 100)
  assert.equal(isPsOver(state), false)
  for (let cell = 5; cell < 25; cell += 1) state = placeCard(state, cell)!
  assert.equal(isPsOver(state), true)
  assert.equal(currentCard(state), null)
  assert.equal(placeCard(state, 0), null)
  assert.ok(totalPsScore(state) >= 100)
})

test('diagonals count toward the score', () => {
  // 대각선 ↘ (0, 6, 12, 18, 24)에 같은 숫자 4장 + 1장 = 포카드, 다른 줄은 점수가 나지 않게 흩어 놓는다.
  const four = [id(9, 0), id(9, 1), id(9, 2), id(9, 3), id(2, 0)]
  let state = rigged(four)
  for (const cell of [0, 6, 12, 18, 24]) state = placeCard(state, cell)!
  const diag = lineResult(state, PS_LINES.find((line) => line.id === 'diagDown')!)
  assert.deepEqual([diag.hand, diag.points], ['fourKind', 50])
  assert.equal(totalPsScore(state), 50)
})

test('newPsState starts empty with a full deck', () => {
  const state = newPsState()
  assert.equal(state.placed, 0)
  assert.equal(state.grid.length, 25)
  assert.ok(state.grid.every((cell) => cell === null))
  assert.equal(new Set(state.deck).size, 52)
})

test('normalizePsState accepts consistent saves and rejects broken ones', () => {
  const state = placeCard(placeCard(newPsState(), 3)!, 20)!
  assert.deepEqual(normalizePsState(JSON.parse(JSON.stringify(state))), state)
  assert.equal(normalizePsState(null), null)
  assert.equal(normalizePsState({ deck: [1, 2, 3], grid: [], placed: 0 }), null)
  assert.equal(normalizePsState({ ...state, placed: 5 }), null) // 놓은 수가 맞지 않는다
  const dup = { ...state, deck: [state.deck[0], ...state.deck.slice(0, 51)] }
  assert.equal(normalizePsState(dup), null) // 카드가 겹친다
  const wrong = { ...state, grid: state.grid.map((cell) => (cell === state.deck[0] ? state.deck[10] : cell)) }
  assert.equal(normalizePsState(wrong), null) // 아직 뽑지 않은 카드가 놓여 있다
})

test('records keep the top 10 scores and report the rank', () => {
  let list = [] as ReturnType<typeof normalizePsRecords>
  for (let score = 1; score <= 12; score += 1) list = addPsRecord(list, { score, at: `2026-01-${String(score).padStart(2, '0')}` }).list
  assert.equal(list.length, PS_RECORD_LIMIT)
  assert.equal(list[0].score, 12)
  assert.equal(list[9].score, 3)
  const mine = { score: 7, at: '2026-02-01' }
  const added = addPsRecord(list, mine)
  assert.equal(added.rank, 7) // 12~8점 다음, 먼저 기록한 7점 뒤
  assert.equal(addPsRecord(list, { score: 1, at: '2026-02-02' }).rank, null)
  assert.deepEqual(normalizePsRecords([{ score: 3, at: 'a' }, { score: 'x' }, null, { score: 9, at: 'b' }]).map((r) => r.score), [9, 3])
  assert.deepEqual(normalizePsRecords('nope'), [])
})
