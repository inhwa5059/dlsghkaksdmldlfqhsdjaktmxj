import assert from 'node:assert/strict'
import test from 'node:test'
import { OX_PENALTY_SECONDS, OX_RECORD_LIMIT, OX_SECONDS, addOxRecord, answerOx, isOxOver, isSafeWrongMeaning, makeOxQuestion, meaningTokens, newOxSession, normalizeOxRecords, oxAccuracy, pickWrongMeaning, remainingMs, shuffleWords } from '../src/ox-quiz.ts'
import type { OxWord } from '../src/ox-quiz.ts'

const w = (id: number, word: string, reading: string, meaning: string, partOfSpeech: string): OxWord => ({ id, word, reading, meaning, partOfSpeech })
const WORDS: OxWord[] = [
  w(1, '食べる', 'たべる', '먹다', '동사'),
  w(2, '飲む', 'のむ', '마시다, 먹다', '동사'),
  w(3, '歩く', 'あるく', '걷다', '복합동사'),
  w(4, '高い', 'たかい', '높다, 비싸다', '형용사'),
  w(5, '安い', 'やすい', '싸다', '형용사'),
  w(6, '犬', 'いぬ', '개', '명사'),
]

test('meaning tokens ignore numbering and common endings', () => {
  assert.deepEqual([...meaningTokens('1. 먹다, 마시다 2. 하다')].sort(), ['마시다', '먹다'])
})

test('wrong meanings never overlap with the real meaning', () => {
  assert.equal(isSafeWrongMeaning(WORDS[0], WORDS[1]), false) // 둘 다 "먹다"
  assert.equal(isSafeWrongMeaning(WORDS[0], WORDS[0]), false)
  assert.equal(isSafeWrongMeaning(WORDS[0], WORDS[2]), true)
  for (let round = 0; round < 200; round += 1) {
    const wrong = pickWrongMeaning(WORDS[0], WORDS, Math.random)
    assert.ok(wrong !== null && !wrong.includes('먹다'))
  }
})

test('verbs and compound verbs count as the same part of speech', () => {
  for (let round = 0; round < 100; round += 1) assert.equal(pickWrongMeaning(WORDS[0], WORDS, Math.random), '걷다')
})

test('falls back to another part of speech when no same-POS meaning is left', () => {
  const pool = [WORDS[0], WORDS[5]]
  assert.equal(pickWrongMeaning(pool[0], pool, () => 0), '개')
})

test('question is a match about half of the time and the shown meaning is consistent', () => {
  let matches = 0
  for (let round = 0; round < 2000; round += 1) {
    const question = makeOxQuestion(WORDS[3], WORDS)
    if (question.isMatch) { matches += 1; assert.equal(question.shown, WORDS[3].meaning) }
    else assert.notEqual(question.shown, WORDS[3].meaning)
  }
  assert.ok(matches > 850 && matches < 1150, `matches=${matches}`)
})

test('question becomes a match when no safe wrong meaning exists', () => {
  const lonely = [WORDS[0], WORDS[1]]
  for (let round = 0; round < 50; round += 1) assert.equal(makeOxQuestion(lonely[0], lonely, () => 0.9).isMatch, true)
})

test('shuffleWords keeps every item exactly once', () => {
  const shuffled = shuffleWords(WORDS)
  assert.deepEqual(shuffled.map((word) => word.id).sort(), WORDS.map((word) => word.id).sort())
})

test('a wrong answer costs 10 seconds and the session ends on time', () => {
  const start = 1_000_000
  const session = newOxSession(start)
  assert.equal(remainingMs(session, start), OX_SECONDS * 1000)
  const match = { word: WORDS[0], shown: WORDS[0].meaning, isMatch: true }
  assert.equal(answerOx(session, match, true, start + 1000), true)
  assert.equal(answerOx(session, match, false, start + 2000), false)
  assert.equal(session.endAt, start + (OX_SECONDS - OX_PENALTY_SECONDS) * 1000)
  assert.deepEqual([session.answered, session.correct, session.wrong, oxAccuracy(session)], [2, 1, 1, 50])
  assert.deepEqual([session.misses[0].word, session.misses[0].reading], ['食べる', 'たべる'])
})

test('penalties can end the session early and ignore later answers', () => {
  const session = newOxSession(0)
  const match = { word: WORDS[0], shown: WORDS[0].meaning, isMatch: true }
  for (let index = 0; index < OX_SECONDS / OX_PENALTY_SECONDS + 5; index += 1) answerOx(session, match, false, 1000)
  assert.equal(session.wrong, OX_SECONDS / OX_PENALTY_SECONDS)
  assert.equal(isOxOver(session, 1000), true)
  assert.equal(answerOx(session, match, true, 1000), null)
})

test('streak counts consecutive right answers', () => {
  const session = newOxSession(0)
  const q = { word: WORDS[0], shown: '걷다', isMatch: false }
  answerOx(session, q, false, 0); answerOx(session, q, false, 0); answerOx(session, q, true, 0); answerOx(session, q, false, 0)
  assert.deepEqual([session.streak, session.bestStreak], [1, 2])
})

test('records sort by score then fewer misses and keep the top ten', () => {
  let list: ReturnType<typeof normalizeOxRecords> = []
  for (let score = 1; score <= 12; score += 1) list = addOxRecord(list, { score, answered: score, at: 'a' }).list
  assert.equal(list.length, OX_RECORD_LIMIT)
  assert.equal(list[0].score, 12)
  assert.equal(addOxRecord(list, { score: 12, answered: 20, at: 'b' }).rank, 2)
  assert.equal(addOxRecord(list, { score: 1, answered: 1, at: 'c' }).rank, null)
})

test('normalizeOxRecords drops malformed saved data', () => {
  assert.deepEqual(normalizeOxRecords('x'), [])
  assert.deepEqual(normalizeOxRecords([{ score: 'a' }, null, { score: 5, answered: 6, at: 'z' }]), [{ score: 5, answered: 6, at: 'z' }])
})
