// 롤 오어 버스트: 주사위 두 개를 굴리는 배짱 게임. 화면과 무관한 규칙만 둔다.
//  - 라운드의 첫 굴림에서 나온 합이 그 라운드의 BUST 번호가 된다 (이 굴림은 점수가 되지 않는다).
//  - 이후 굴림의 합이 BUST 번호와 같으면 BUST: 이번 라운드에 모은 점수를 모두 잃고 라운드가 끝난다.
//  - 그 밖의 합은 그 숫자만큼 이번 라운드 점수에 더해진다. 언제든 '저장'하면 라운드 점수가 총점에 더해지고 라운드가 끝난다.
//  - 총 RB_ROUNDS 라운드를 마치면 총점이 최종 점수다.

export const RB_ROUNDS = 5
export const RB_RECORD_LIMIT = 10
export const RB_RECORD_KEY = 'iinwha-jlpt.roll-or-bust-scores.v1'

export type Rng = () => number
export type RbPhase = 'start' | 'play' | 'busted' | 'banked' | 'over'
export type RbRoundResult = { round: number; bustNumber: number; outcome: 'bank' | 'bust'; points: number; lost: number; rolls: number }
export type RbState = {
  round: number // 1부터
  phase: RbPhase // start: 라운드 첫 굴림 전 · play: BUST 번호가 정해짐 · busted/banked: 라운드 종료(다음 라운드 대기) · over: 게임 종료
  bustNumber: number | null
  roundScore: number
  rolls: number // 이번 라운드의 점수가 되는 굴림 수
  total: number
  dice: [number, number] | null // 가장 최근에 굴린 주사위
  results: RbRoundResult[]
}
export type RbRecord = { score: number; at: string }

export function rollDie(rng: Rng = Math.random): number {
  return 1 + Math.min(5, Math.floor(rng() * 6))
}

/** 주사위 두 개의 합이 n이 되는 경우의 수 (36가지 중). */
export function sumWays(n: number): number {
  if (n < 2 || n > 12) return 0
  return 6 - Math.abs(7 - n)
}

export function newRbState(): RbState {
  return { round: 1, phase: 'start', bustNumber: null, roundScore: 0, rolls: 0, total: 0, dice: null, results: [] }
}

export function canRoll(state: RbState): boolean {
  return state.phase === 'start' || state.phase === 'play'
}

export function canBank(state: RbState): boolean {
  return state.phase === 'play' && state.roundScore > 0
}

export function isRbOver(state: RbState): boolean {
  return state.phase === 'over'
}

function finishRound(state: RbState, result: RbRoundResult): RbState {
  const last = state.round >= RB_ROUNDS
  return { ...state, results: [...state.results, result], phase: last ? 'over' : result.outcome === 'bust' ? 'busted' : 'banked' }
}

/** 주사위를 굴린다. 굴릴 수 없는 상태면 null. */
export function rollRb(state: RbState, rng: Rng = Math.random): RbState | null {
  if (!canRoll(state)) return null
  const dice: [number, number] = [rollDie(rng), rollDie(rng)]
  const sum = dice[0] + dice[1]
  if (state.phase === 'start') return { ...state, phase: 'play', bustNumber: sum, dice }
  if (sum === state.bustNumber) {
    const lost = state.roundScore
    return finishRound({ ...state, dice, roundScore: 0 }, { round: state.round, bustNumber: sum, outcome: 'bust', points: 0, lost, rolls: state.rolls })
  }
  return { ...state, dice, roundScore: state.roundScore + sum, rolls: state.rolls + 1 }
}

/** 이번 라운드 점수를 총점에 저장하고 라운드를 끝낸다. 저장할 점수가 없으면 null. */
export function bankRb(state: RbState): RbState | null {
  if (!canBank(state)) return null
  const next = { ...state, total: state.total + state.roundScore }
  return finishRound(next, { round: state.round, bustNumber: state.bustNumber!, outcome: 'bank', points: state.roundScore, lost: 0, rolls: state.rolls })
}

/** 라운드가 끝난 뒤 다음 라운드를 시작한다. */
export function nextRoundRb(state: RbState): RbState | null {
  if (state.phase !== 'busted' && state.phase !== 'banked') return null
  return { ...state, round: state.round + 1, phase: 'start', bustNumber: null, roundScore: 0, rolls: 0, dice: null }
}

const byScore = (a: RbRecord, b: RbRecord) => b.score - a.score || a.at.localeCompare(b.at)

/** 새 기록을 넣고 TOP 10만 남긴다. 순위(1부터)를 함께 돌려준다 (TOP 밖이면 null). */
export function addRbRecord(list: RbRecord[], record: RbRecord): { list: RbRecord[]; rank: number | null } {
  const kept = [...list, record].sort(byScore).slice(0, RB_RECORD_LIMIT)
  const index = kept.indexOf(record)
  return { list: kept, rank: index >= 0 ? index + 1 : null }
}

export function normalizeRbRecords(value: unknown): RbRecord[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is RbRecord => !!item && Number.isFinite(item.score) && typeof item.at === 'string').sort(byScore).slice(0, RB_RECORD_LIMIT)
}
