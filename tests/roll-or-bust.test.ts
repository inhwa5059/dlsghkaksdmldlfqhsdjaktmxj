import assert from 'node:assert/strict'
import test from 'node:test'
import { AI_ADJUST_MAX, AI_ADJUST_MIN, RB_RECORD_LIMIT, RB_ROUNDS, addRbRecord, aiAdjust, aiBaseRolls, aiPlan, aiShouldBank, bankRb, canBank, canRoll, isRbOver, newRbState, nextRoundRb, normalizeRbRecords, normalizeRbVersus, rbOutcome, rollDie, rollRb, sumWays } from '../src/roll-or-bust.ts'
import type { RbState, Rng } from '../src/roll-or-bust.ts'

// 주사위 눈을 차례로 돌려주는 가짜 난수 (눈 v는 (v - 0.5) / 6)
const dice = (...faces: number[]): Rng => { let i = 0; return () => (faces[i++] - 0.5) / 6 }
const roll = (state: RbState, a: number, b: number): RbState => rollRb(state, dice(a, b))!

test('rollDie stays within 1..6', () => {
  assert.equal(rollDie(() => 0), 1)
  assert.equal(rollDie(() => 0.999999), 6)
  assert.equal(rollDie(() => 1), 6)
})

test('sumWays matches the two-dice distribution', () => {
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(sumWays), [1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1])
  assert.equal([...Array(11)].reduce((total, _, i) => total + sumWays(i + 2), 0), 36)
  assert.equal(sumWays(1), 0)
})

test('the first roll sets the bust number without scoring', () => {
  const state = roll(newRbState(), 3, 4)
  assert.deepEqual([state.phase, state.bustNumber, state.roundScore, state.rolls, state.dice], ['play', 7, 0, 0, [3, 4]])
  assert.equal(canBank(state), false)
})

test('other sums add to the round score and the player can bank', () => {
  let state = roll(newRbState(), 3, 4) // bust 7
  state = roll(state, 5, 4)
  state = roll(state, 1, 6 - 0) // 7 은 bust 이므로 아래에서 따로 확인
  assert.equal(state.phase, 'busted')
  let ok = roll(roll(newRbState(), 3, 4), 5, 4) // +9
  ok = roll(ok, 2, 2) // +4
  assert.deepEqual([ok.roundScore, ok.rolls, canBank(ok)], [13, 2, true])
  const banked = bankRb(ok)!
  assert.deepEqual([banked.total, banked.phase, banked.results[0].outcome, banked.results[0].points], [13, 'banked', 'bank', 13])
})

test('rolling the bust number loses the round score only', () => {
  let state = roll(roll(newRbState(), 3, 4), 5, 4) // bust 7, +9
  state = bankRb(state)!
  state = nextRoundRb(state)!
  assert.deepEqual([state.round, state.phase, state.bustNumber, state.roundScore], [2, 'start', null, 0])
  state = roll(state, 1, 1) // bust 2
  state = roll(state, 6, 6) // +12
  const busted = roll(state, 1, 1) // 2 → bust
  assert.deepEqual([busted.phase, busted.roundScore, busted.total], ['busted', 0, 9])
  assert.deepEqual([busted.results[1].outcome, busted.results[1].lost, busted.results[1].points], ['bust', 12, 0])
  assert.equal(canRoll(busted), false)
  assert.equal(rollRb(busted), null)
  assert.equal(bankRb(busted), null)
})

test('cannot bank with nothing to bank', () => {
  assert.equal(bankRb(newRbState()), null)
  assert.equal(bankRb(roll(newRbState(), 3, 4)), null)
})

test('the game is over after the last round resolves', () => {
  let state = newRbState()
  for (let round = 1; round <= RB_ROUNDS; round += 1) {
    assert.equal(state.round, round)
    state = roll(roll(state, 1, 1), 3, 3) // bust 2, +6
    state = bankRb(state)!
    if (round < RB_ROUNDS) { assert.equal(isRbOver(state), false); state = nextRoundRb(state)! }
  }
  assert.equal(isRbOver(state), true)
  assert.equal(state.total, 6 * RB_ROUNDS)
  assert.equal(nextRoundRb(state), null)
  assert.equal(state.results.length, RB_ROUNDS)
})

test('a bust in the last round also ends the game', () => {
  let state = newRbState()
  state.round = RB_ROUNDS
  state = roll(roll(state, 1, 1), 1, 1)
  assert.deepEqual([state.phase, state.total, isRbOver(state)], ['over', 0, true])
})

test('records keep the top ten, highest first, earlier first on ties', () => {
  let list: ReturnType<typeof normalizeRbRecords> = []
  for (let score = 1; score <= 12; score += 1) list = addRbRecord(list, { score, at: `2026-01-${String(score).padStart(2, '0')}` }).list
  assert.equal(list.length, RB_RECORD_LIMIT)
  assert.equal(list[0].score, 12)
  assert.equal(addRbRecord(list, { score: 12, at: '2027-01-01' }).rank, 2)
  assert.equal(addRbRecord(list, { score: 1, at: '2027-01-01' }).rank, null)
})

test('normalizeRbRecords drops malformed saved data', () => {
  assert.deepEqual(normalizeRbRecords('x'), [])
  assert.deepEqual(normalizeRbRecords([{ score: 'a' }, null, { score: 5, at: 'z' }]), [{ score: 5, at: 'z' }])
})

test('AI plans more rolls for rarer bust numbers', () => {
  assert.equal(aiBaseRolls(7), 5)
  assert.ok(aiBaseRolls(5) > aiBaseRolls(6) && aiBaseRolls(6) > aiBaseRolls(7))
  assert.ok(aiBaseRolls(2) >= aiBaseRolls(4) && aiBaseRolls(4) >= aiBaseRolls(5))
  assert.equal(aiBaseRolls(12), aiBaseRolls(2))
  assert.equal(aiBaseRolls(6), aiBaseRolls(8))
  assert.ok(aiBaseRolls(2) <= 8 && aiBaseRolls(7) >= 1)
})

test('AI gets more aggressive as the player leads and more careful when it leads', () => {
  assert.equal(aiAdjust(0), 0)
  assert.equal(aiAdjust(9), 1)
  assert.equal(aiAdjust(25), 3)
  assert.equal(aiAdjust(-14), -1)
  assert.equal(aiAdjust(500), AI_ADJUST_MAX)
  assert.equal(aiAdjust(-500), AI_ADJUST_MIN)
  const calm = aiPlan(7, -30).rolls
  const even = aiPlan(7, 0).rolls
  const behind = aiPlan(7, 30).rolls
  assert.ok(calm < even && even < behind)
  assert.deepEqual([aiPlan(7, 20).base, aiPlan(7, 20).adjust, aiPlan(7, 20).rolls], [5, 2, 7])
  assert.equal(aiPlan(7, -500).rolls, 3)
  assert.ok(aiPlan(2, 500).rolls <= 12 && aiPlan(7, -500).rolls >= 1)
})

test('AI banks once it has rolled its planned number of times', () => {
  const plan = aiPlan(7, 0) // 5번
  let state = roll(newRbState(), 3, 4) // bust 7
  for (let i = 0; i < plan.rolls; i += 1) {
    assert.equal(aiShouldBank(state, plan), false)
    state = roll(state, 6, 6)
  }
  assert.equal(aiShouldBank(state, plan), true)
  assert.equal(aiShouldBank(newRbState(), plan), false)
})

test('versus outcome and saved stats', () => {
  assert.deepEqual([rbOutcome(10, 5), rbOutcome(5, 10), rbOutcome(7, 7)], ['win', 'loss', 'draw'])
  assert.deepEqual(normalizeRbVersus({ win: 2, draw: -1, loss: 'x' }), { win: 2, draw: 0, loss: 0 })
  assert.deepEqual(normalizeRbVersus(null), { win: 0, draw: 0, loss: 0 })
})
