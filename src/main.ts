import './style.css'
import { generateLocalStory } from './stories/story-generation'
import type { GeneratedStory, StoryDifficulty, StoryGenerationRequest, StoryGenre, StoryLength, StoryWordInput } from './stories/story-generation'
import { loadStories, persistStories, toStoredStory } from './stories/story-storage'
import type { StoredStory } from './stories/story-storage'
import { initScriptView, scriptViewHtml } from './scripts/script-view'
import { buildRubyMarkupAsync, hasKanji, katakanaToHiragana, loadAsyncTokenizer, parseRuby } from './scripts/furigana'
import { cleanSentence, makeOrderPuzzle, splitBunsetsu } from './quiz-order'
import type { OrderPuzzle } from './quiz-order'
import { YACHT_CATEGORIES, YACHT_ROLLS, YACHT_UPPER_BONUS_AT, YACHT_UPPER_BONUS, isYachtFinished, newYachtState, normalizeYachtState, recordYacht, rollYacht, scoreYacht, toggleHold, totalScore, upperBonus, upperTotal } from './yacht'
import type { YachtCategory, YachtState } from './yacht'
import { MINES_LEVELS, chordCell, flagsPlaced, newMinesGame, openCell as openMinesCell, toggleFlag as toggleMinesFlag } from './mines'
import type { MinesGame, MinesLevel } from './mines'
import { OX_MIN_WORDS, OX_PENALTY_SECONDS, OX_RECORD_KEY, OX_SECONDS, addOxRecord, answerOx, isOxOver, makeOxQuestion, newOxSession, normalizeOxRecords, oxAccuracy, remainingMs, shuffleWords } from './ox-quiz'
import type { OxQuestion, OxRecord, OxSession, OxWord } from './ox-quiz'
import { RB_RECORD_KEY, RB_ROUNDS, RB_VERSUS_KEY, addRbRecord, aiPlan, aiShouldBank, bankRb, canBank, canRoll, newRbState, nextRoundRb, normalizeRbRecords, normalizeRbVersus, rbOutcome, rollRb, sumWays } from './roll-or-bust'
import type { AiPlan, RbRecord, RbState, RbVersus } from './roll-or-bust'
import { PS_CELLS, PS_GAME_KEY, PS_HANDS, PS_RANK_LABELS, PS_RECORD_KEY, PS_RECORD_LIMIT, PS_SIZE, PS_SUITS, addPsRecord, cardLabel, cardOf, currentCard, handInfo, isPsOver, lineResults, newPsState, normalizePsRecords, normalizePsState, placeCard, totalPsScore } from './poker-square'
import type { LineResult, PsRecord, PsState } from './poker-square'
import { LAST_BACKUP_KEY, createFullBackup, parseFullBackup, restoreFullBackup } from './backup'
import { EXAM_DAILY_LIMIT, EXAM_KEY, EXAM_MINUTES, EXAM_QUESTIONS, buildExamChart, emptyExamStore, formatExamDate, loadExamStore, saveExamStore } from './exam'
import type { ExamStore } from './exam'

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
type Example = { id: number; word: string; example: string; meaning: string; spans?: number[][] }
type Mark = 'hard' | 'good' | 'easy'
type RecordMark = { mark: Mark; at: number }
type ScopeKey = 'sources' | 'categories' | 'partsOfSpeech'
type ScopeSelection = Record<ScopeKey, string[]> & { sourceCategories: Record<string, string[]>; patternCategories: string[] }
type QuizMode = 'meaning' | 'word' | 'listening' | 'kanjiReading' | 'kanjiWriting' | 'context' | 'pattern1' | 'pattern2' | 'order'
type StudyMode = 'today' | 'pattern' | 'review' | 'weak' | 'star'
type OrderInfo = { puzzle: OrderPuzzle; meaning: string; sentence: string }
type Question = { answer: Word; options: Word[]; example?: Example; order?: OrderInfo; mode?: QuizMode }
type DailySession = { wordIds: number[]; completedIds: number[] }
type AppSettings = { autoPlayWord: boolean; autoShowExamples: boolean; showExampleReading: boolean; darkMode: boolean; jpopFontSize: number; exampleFontSize: number; readingFontSize: number; listeningFontSize: number; quizCounts: Record<QuizMode, number> }
type QuizHistoryEntry = { id: string; mode: QuizMode; completedAt: string; score: number; total: number }
type GameState = { totalXp: number; attendanceDays: string[]; wordMissionDays: string[]; quizMissionDays: string[]; patternMissionDays: string[]; quizAnswersByDay: Record<string, number>; achievements: Record<string, string> }
type PatternData = { version?: number; patterns: Array<{ pattern: string; meaning: string; example: string; exampleKo: string; category: string; spans: number[][] | null }> }
type RadioState = 'idle' | 'loading' | 'playing' | 'buffering' | 'paused' | 'error'
type RadioStats = { byDay: Record<string, number>; totalSeconds: number; xpBlocks: number }
type HlsErrorData = { fatal?: boolean; type?: string; details?: string }
type HlsInstance = { loadSource(url: string): void; attachMedia(media: HTMLMediaElement): void; on(event: string, handler: (event: string, data: HlsErrorData) => void): void; startLoad(): void; recoverMediaError(): void; destroy(): void }
type HlsConstructor = { new (config?: Record<string, unknown>): HlsInstance; isSupported(): boolean; Events: { ERROR: string }; ErrorTypes: { NETWORK_ERROR: string; MEDIA_ERROR: string } }
type JpopSong = { id: string; artist: string; title: string; lyrics: string[] }
type JpopData = { version?: number; songs: JpopSong[] }

const MARKS_KEY = 'iinwha-jlpt.learning-marks.v1'
const SCOPE_KEY = 'iinwha-jlpt.learning-scope.v1'
const SCOPE_DEFAULT_MIGRATION_KEY = 'iinwha-jlpt.scope-defaults-v2'
const SETTINGS_KEY = 'iinwha-jlpt.settings.v1'
const DAILY_SESSIONS_KEY = 'iinwha-jlpt.daily-sessions.v1'
let examMode = false // 지금 화면의 퀴즈가 종합 테스트인지(끝난 뒤 결과 화면까지 유지)
let examRunning = false // 시험이 진행 중인지
let examStore: ExamStore = emptyExamStore()
let examTimerId = 0
let examXp = 0
let examDeadline = 0
const QUIZ_HISTORY_KEY = 'iinwha-jlpt.quiz-history.v1'
const GAME_STATE_KEY = 'iinwha-jlpt.game-state.v1'
const STARS_KEY = 'iinwha-jlpt.stars.v1'
const STAR_SCOPE_KEY = 'iinwha-jlpt.star-scope.v1'
const RADIO_STATS_KEY = 'iinwha-jlpt.radio-stats.v1'
const RADIO_URL = 'https://masterpl.hls.nhkworld.jp/hls/r1/live/master.m3u8' // NHK WORLD RADIO JAPAN 일본어 라이브(HLS)
const HLS_JS_URL = 'https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js' // HLS를 직접 재생하지 못하는 브라우저(Chrome 데스크톱 등)에서만 불러온다
const RADIO_XP_SECONDS = 600 // 청취 10분마다
const RADIO_XP = 5 // 경험치 +5
const APP_VERSION = __APP_VERSION__ // 빌드한 커밋 번호('dev'는 로컬 개발)
const APP_BUILT_AT = __APP_BUILT_AT__
const UPDATE_CHECK_MS = 10 * 60_000 // 새 버전 확인 주기
const delays: Record<Mark, number> = { hard: 10 * 60_000, good: 24 * 60 * 60_000, easy: 7 * 24 * 60 * 60_000 }
const WORD_GOAL = 30 // 하루 단어 학습 목표 개수
const QUIZ_GOAL = 50 // 하루 퀴즈 목표 문제 수
const GOAL_XP = 50 // 목표 달성 보상 XP
const PATTERN_GOAL = 10 // 하루 문형 학습 목표 개수
const PATTERN_XP = 20 // 문형 학습 목표 달성 보상 XP
const PATTERN_ID_BASE = 1_000_000 // 문형은 단어와 같은 형태(Word)로 다루되, id가 이 값 이상이면 문형이다
const QUIZ_COUNTS = [10, 15, 20, 25, 30]
const STAR_LEVELS = [1, 2, 3] // 필수 암기 별점 단계
const JPOP_FONT_MIN = 12
const JPOP_FONT_MAX = 36
// 현재 크기를 가장 작은 값(기본)으로 하고 최대 2배까지 키울 수 있다
const TEXT_SIZES = {
  example: { min: 13, max: 26, label: '예문·해석', cssVar: '--example-font-size', key: 'exampleFontSize' },
  reading: { min: 17, max: 34, label: '독해 스크립트', cssVar: '--reading-font-size', key: 'readingFontSize' },
  listening: { min: 15, max: 30, label: '청해 스크립트', cssVar: '--listening-font-size', key: 'listeningFontSize' },
} as const
type TextSizeKind = keyof typeof TEXT_SIZES
const JPOP_FONT_DEFAULT = 18 // 예전 고정값은 14px였다
const VERB_POS = ['동사', '복합동사']
const LEVEL_TITLES = ['이세계의 길 잃은 자', '히라가나 견습생', '낡은 두루마리 낭인', '한자 결계 해독가', '어휘의 요괴 사냥꾼', '비전의 서고 수호자', '언령술사 견습', '진언의 대음양사', '천년의 대현자', '언령의 수호신']
const QUIZ_MODE_LABELS: Record<QuizMode, string> = { meaning: '뜻 고르기', word: '단어 고르기', listening: '듣기 퀴즈', kanjiReading: '한자 읽기', kanjiWriting: '표기 공략', context: '문맥구성', pattern1: '문형 뜻 찾기', pattern2: '알맞은 문형 찾기', order: '어순 배열' }
function quizModeLabel(mode: QuizMode) { return QUIZ_MODE_LABELS[mode] }
const LEVEL_ACHIEVEMENTS = [5, 10, 15, 20, 25, 30]
const QUIZ_ACHIEVEMENT_SCORES = [90, 95, 100]
const QUIZ_ACHIEVEMENT_COUNT = 30 // 30문제 퀴즈만 인정
const STREAK_ACHIEVEMENTS = [10, 25, 50, 100, 200]
const SOURCE_ORDER = ['한끝 기출', '한끝 예상', '알짜 보카']
const CATEGORY_ORDER: Record<string, string[]> = {
  '한끝 기출': ['한자읽기', '표기공략', '단어형성', '문맥구성', '유의표현', '용법'],
  '한끝 예상': ['명사', '동사', 'い형용사', 'な형용사', '접두어', '접미어', '복합동사', '부사', '외래어', '유의어'],
}
const QUIZ_MODES: QuizMode[] = ['meaning', 'word', 'listening', 'kanjiReading', 'kanjiWriting', 'context', 'pattern1', 'pattern2', 'order']
const DEFAULT_SETTINGS: AppSettings = { autoPlayWord: true, autoShowExamples: false, showExampleReading: false, darkMode: false, jpopFontSize: JPOP_FONT_DEFAULT, exampleFontSize: TEXT_SIZES.example.min, readingFontSize: TEXT_SIZES.reading.min, listeningFontSize: TEXT_SIZES.listening.min, quizCounts: { meaning: 20, word: 20, listening: 20, kanjiReading: 20, kanjiWriting: 20, context: 20, pattern1: 20, pattern2: 20, order: 20 } }
const root = document.querySelector<HTMLDivElement>('#app')!
const openingNames = ['倉木麻衣', '天野愛', 'ベルダンディー']
const openingName = openingNames[Math.floor(Math.random() * openingNames.length)]

root.innerHTML = `
  <section id="opening" class="opening" aria-label="이인화와 ${openingName}의 日本語 시작 화면">
    <div class="opening-content">
      <img class="opening-icon" src="${import.meta.env.BASE_URL}img/${encodeURIComponent(openingName)}.jpg" alt="${openingName} 일러스트" />
      <h1>이인화와${openingName}의日本語</h1>
      <small id="opening-version" class="opening-version"></small>
    </div>
  </section>
  <main class="shell">
    <header class="topbar"><a class="brand" href="./"><img class="brand-img" src="${import.meta.env.BASE_URL}img/${encodeURIComponent(openingName)}.jpg" alt="" /> 이인화의 日本語</a><div class="topbar-actions"><button id="level-trigger" class="level-trigger" type="button" aria-label="레벨과 경험치 확인" aria-haspopup="dialog"><span id="level-trigger-title">Lv. 1 이세계의 길 잃은 자</span><span class="mini-xp-track"><i id="level-trigger-fill"></i></span><small id="level-trigger-xp">0 / 50 XP</small></button><img class="header-avatar" src="${import.meta.env.BASE_URL}img/level/1.png" alt="" /></div></header>
    <dialog id="level-dialog" class="level-dialog" aria-labelledby="level-dialog-title"><button id="level-dialog-close" class="dialog-close" type="button" aria-label="닫기">×</button><img class="level-dialog-avatar" src="${import.meta.env.BASE_URL}img/level/1.png" alt="" /><h2 id="level-dialog-title">레벨 1 · 이세계의 길 잃은 자</h2><p id="level-dialog-total" class="level-total-xp">누적 경험치 0 XP</p><div class="level-xp-track dialog-xp-track" role="progressbar" aria-label="다음 레벨까지 경험치"><span id="level-dialog-fill"></span></div><p id="level-dialog-progress" class="level-progress-copy">다음 레벨까지 50 XP</p><section class="xp-guide"><h3>경험치 획득 방법</h3><p>출석하기 <b>+5 XP</b></p><p>단어 ${WORD_GOAL}개 학습하기 <b>+${GOAL_XP} XP</b></p><p>퀴즈 ${QUIZ_GOAL}문제 풀기 <b>+${GOAL_XP} XP</b></p><p>문형 ${PATTERN_GOAL}개 학습하기 <b>+${PATTERN_XP} XP</b></p><p>라디오 10분 청취 <b>+${RADIO_XP} XP</b></p><p>퀴즈 정답 <b>+1 XP</b> · 오답 <b>-1 XP</b></p><p>S 등급 보너스 <b>퀴즈 XP +100%</b></p><p>A 등급 보너스 <b>퀴즈 XP +50%</b></p><p>문맥구성 고난이도 <b>XP ±2배</b></p></section></dialog>
    <section id="home" class="home-view">
      <div id="jlpt-dday" class="dday-top" aria-label="JLPT 시험까지 남은 날"></div>
      <section id="daily-goal" class="daily-goal" aria-label="오늘의 학습 목표"><div class="goal-heading"><h2>오늘의 학습 목표</h2></div><div id="daily-missions" class="daily-missions" aria-label="오늘의 미션"></div></section>
      <div id="home-menu">
        <div class="home-tiles" aria-label="학습 메뉴">
          <button id="tile-today" class="home-tile tile-today" type="button"><span class="tile-icon">📖</span><span class="tile-title">단어 학습</span><small id="today-tile-copy">학습 범위의 단어</small></button>
          <button id="tile-pattern" class="home-tile tile-pattern" type="button"><span class="tile-icon">文</span><span class="tile-title">문형 학습</span><small id="pattern-tile-copy">학습 범위의 문형</small></button>
          <button id="tile-quiz" class="home-tile tile-quiz" type="button"><span class="tile-icon">✦</span><span class="tile-title">퀴즈 도전</span><small>100점에 도전</small></button>
          <button id="tile-exam" class="home-tile tile-exam" type="button"><span class="tile-icon">📝</span><span class="tile-title">종합 테스트</span><small id="exam-tile-copy">오늘 3회 남음</small></button>
          <button id="tile-review" class="home-tile tile-review" type="button"><span class="tile-icon">↻</span><span class="tile-title">복습 세션</span><small id="review-tile-copy">복습할 단어 불러오는 중</small></button>
          <button id="tile-jpop" class="home-tile tile-jpop" type="button"><span class="tile-icon">♫</span><span class="tile-title">JPOP</span><small>가사 읽기</small></button>
          <button id="tile-listening" class="home-tile tile-listening" type="button"><span class="tile-icon">🎧</span><span class="tile-title">청해/독해</span><small id="listening-tile-copy">뉴스 · 라디오 · 스크립트</small></button>
          <button id="tile-stats" class="home-tile tile-stats" type="button"><span class="tile-icon">📊</span><span class="tile-title">학습 통계</span><small>주/월 별 기록 등</small></button>
          <button id="tile-games" class="home-tile tile-games" type="button"><span class="tile-icon">🎮</span><span class="tile-title">게임/퍼즐</span></button>
          <button id="tile-tobe" class="home-tile tile-tobe" type="button" disabled><span class="tile-icon">＋</span><span class="tile-title">tobe</span></button>
        </div>
      </div>
      <div id="home-subview" hidden>
        <button id="subview-back" class="back-button" type="button">← 메인 메뉴</button>
  <section id="learning-dashboard" class="learning-dashboard"><div class="dashboard-heading"><h2>이번 주 학습 기록</h2><button id="learned-summary-toggle" type="button" aria-expanded="false">학습한 단어 <strong id="learned-total">0개</strong>⌄</button></div><div id="weekly-chart" class="weekly-chart" aria-label="이번 주 요일별 학습 단어 수"></div><section id="daily-history" class="history-panel" hidden><div id="daily-history-list" class="history-list"></div></section><div class="dashboard-heading month-heading"><h2>이번 달 학습 기록</h2><span id="month-total" class="month-total"></span></div><div class="calendar-month-nav"><button id="calendar-prev" type="button" aria-label="이전 달">‹</button><h3 id="calendar-title"></h3><button id="calendar-next" type="button" aria-label="다음 달">›</button></div><div class="calendar-weekdays" aria-hidden="true"><span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span></div><div id="daily-calendar-grid" class="daily-calendar-grid" aria-label="날짜별 학습한 단어 수"></div><div class="dashboard-heading recent-heading"><h2>최근 퀴즈</h2><button id="quiz-summary-toggle" type="button" aria-expanded="false">전체 기록⌄</button></div><div id="dashboard-recent-quizzes" class="dashboard-recent-quizzes"></div><section id="quiz-history" class="history-panel" hidden><div id="recent-quiz-history" class="history-list"></div></section></section>
        <section id="quiz-modes" class="menu-panel" hidden>
          <h2>퀴즈 종류를 골라주세요</h2>
          <div class="menu-options">
            <button id="quiz-meaning" class="menu-option" type="button"><span>あ → 가</span><strong>뜻 고르기</strong></button>
            <button id="quiz-word" class="menu-option" type="button"><span>가 → あ</span><strong>단어 고르기</strong></button>
            <button id="quiz-listening" class="menu-option" type="button"><span>♫</span><strong>듣기 퀴즈</strong></button>
            <button id="quiz-kanji-reading" class="menu-option" type="button"><span>漢→あ</span><strong>한자 읽기</strong></button>
            <button id="quiz-kanji-writing" class="menu-option" type="button"><span>あ→漢</span><strong>표기 공략</strong></button>
            <button id="quiz-context" class="menu-option" type="button"><span>▢</span><strong>문맥구성</strong></button>
            <button id="quiz-pattern1" class="menu-option" type="button"><span>文→가</span><strong>문형 뜻 찾기</strong></button>
            <button id="quiz-pattern2" class="menu-option" type="button"><span>▢</span><strong>알맞은 문형 찾기</strong></button>
            <button id="quiz-order" class="menu-option" type="button"><span>★</span><strong>어순 배열</strong></button>
            <button id="quiz-ox" class="menu-option" type="button"><span>O/X</span><strong>스피드 O/X</strong></button>
          </div>
        </section>
        <section id="game-modes" class="menu-panel" hidden>
          <h2>게임/퍼즐</h2>
          <div class="menu-options">
            <button id="quiz-nonogram" class="menu-option" type="button"><span>▦</span><strong>네모네모로직</strong></button>
            <button id="quiz-yacht" class="menu-option" type="button"><span>🎲</span><strong>요트 다이스</strong></button>
            <button id="quiz-mines" class="menu-option" type="button"><span>💣</span><strong>지뢰찾기</strong></button>
            <button id="quiz-rollbust" class="menu-option" type="button"><span>💥</span><strong>롤 오어 버스트</strong></button>
            <button id="quiz-pokersq" class="menu-option" type="button"><span>🃏</span><strong>포커 스퀘어</strong></button>
          </div>
        </section>
        <section id="rollbust-panel" class="menu-panel rb-view" aria-labelledby="rb-title" hidden>
          <button id="rb-back" class="back-button" type="button">← 게임/퍼즐</button>
          <h2 id="rb-title">💥 롤 오어 버스트 <small class="rb-vs-tag">vs AI</small></h2>
          <p class="subtitle">주사위 두 개를 굴려요. 첫 굴림의 합이 그 라운드의 <b>BUST 번호</b>가 되고, 이후 BUST 번호가 아닌 합은 점수가 돼요. BUST 번호가 나오면 이번 라운드 점수를 모두 잃으니 적당할 때 <b>저장</b>하세요! 나와 AI가 번갈아 ${RB_ROUNDS}라운드를 하고 총점이 높은 쪽이 이겨요.</p>
          <div class="rb-scoreboard">
            <div><small>라운드</small><strong id="rb-round">1 / ${RB_ROUNDS}</strong></div>
            <div class="is-me"><small>나</small><strong id="rb-total">0</strong></div>
            <div class="is-ai"><small>🤖 AI</small><strong id="rb-ai-total">0</strong></div>
            <div><small>이번 라운드</small><strong id="rb-round-score">0</strong></div>
          </div>
          <p id="rb-turn" class="rb-turn"></p>
          <div id="rb-bust" class="rb-bust"></div>
          <p id="rb-plan" class="rb-plan" hidden></p>
          <div id="rb-dice" class="rb-dice" role="group" aria-label="주사위"></div>
          <p id="rb-message" class="rb-message" aria-live="polite"></p>
          <div class="rb-actions">
            <button id="rb-roll" class="yacht-roll" type="button"></button>
            <button id="rb-bank" class="yacht-record" type="button">저장하기</button>
          </div>
          <ol id="rb-history" class="rb-history"></ol>
          <div id="rb-result" class="yacht-result" hidden></div>
          <button id="rb-new" class="puzzle-ranking-open" type="button">새 게임</button>
          <h3 class="yacht-records-title">🏆 내 최고 기록 <small id="rb-versus" class="rb-versus"></small></h3>
          <ol id="rb-record-list" class="puzzle-rank-list"></ol>
        </section>
        <section id="pokersq-panel" class="menu-panel ps-view" aria-labelledby="ps-title" hidden>
          <button id="ps-back" class="back-button" type="button">← 게임/퍼즐</button>
          <h2 id="ps-title">🃏 포커 스퀘어</h2>
          <p class="subtitle">카드를 한 장씩 뽑아 5×5 칸 중 빈 곳에 놓아요. <b>가로 5줄 · 세로 5줄 · 대각선 2줄</b>이 포커 족보가 되면 점수를 얻어요. 한 번 놓은 카드는 옮길 수 없으니 신중하게!</p>
          <div class="ps-status">
            <div class="ps-next"><small>이번 카드</small><div id="ps-next" class="ps-card" aria-live="polite"></div></div>
            <div><small>남은 카드</small><strong id="ps-left">25</strong></div>
            <div><small>점수</small><strong id="ps-total">0</strong></div>
          </div>
          <div id="ps-board" class="ps-board" role="group" aria-label="5×5 카드판"></div>
          <div id="ps-diags" class="ps-diags"></div>
          <p id="ps-message" class="rb-message" aria-live="polite"></p>
          <div id="ps-result" class="yacht-result" hidden></div>
          <button id="ps-new" class="puzzle-ranking-open" type="button">새 게임</button>
          <details class="ps-table">
            <summary>족보 점수표</summary>
            <ul id="ps-hand-table"></ul>
            <p>A는 A-2-3-4-5 와 10-J-Q-K-A 모두 스트레이트로 쳐요. 5장이 다 찬 줄만 점수가 돼요.</p>
          </details>
          <h3 class="yacht-records-title">🏆 내 최고 기록</h3>
          <ol id="ps-record-list" class="puzzle-rank-list"></ol>
        </section>
        <section id="ox-panel" class="menu-panel ox-view" aria-labelledby="ox-title" hidden>
          <button id="ox-back" class="back-button" type="button">← 퀴즈 선택</button>
          <h2 id="ox-title">⭕❌ 스피드 O/X 퀴즈</h2>
          <div id="ox-intro">
            <p class="ox-rule">일본어 단어와 뜻이 <b>맞는 짝이면 O</b>, <b>아니면 X</b>를 눌러요.<br>제한 시간 <b>${OX_SECONDS / 60}분</b> 안에 최대한 많이 맞히세요. 틀리면 남은 시간이 <b>${OX_PENALTY_SECONDS}초</b> 줄어요.</p>
            <button id="ox-start" class="ox-primary" type="button">시작</button>
            <h3 class="yacht-records-title">🏆 내 최고 기록</h3>
            <ol id="ox-record-list" class="puzzle-rank-list"></ol>
          </div>
          <div id="ox-play" hidden>
            <div class="ox-hud"><strong id="ox-timer" class="puzzle-timer">⏱ 2:00.0</strong><span id="ox-count" class="ox-count"></span></div>
            <div class="ox-bar" aria-hidden="true"><i id="ox-bar-fill"></i></div>
            <div id="ox-card" class="ox-card"><span id="ox-penalty" class="ox-penalty" aria-hidden="true">-${OX_PENALTY_SECONDS}초</span><p id="ox-word" class="ox-word"></p><p id="ox-reading" class="ox-reading"></p><p id="ox-meaning" class="ox-meaning"></p></div>
            <div class="ox-buttons"><button id="ox-no" class="ox-btn is-no" type="button" aria-label="X 틀린 짝">✕</button><button id="ox-yes" class="ox-btn is-yes" type="button" aria-label="O 맞는 짝">◯</button></div>
            <p class="ox-hint">키보드: ← X · → O</p>
          </div>
          <div id="ox-result" class="ox-result" hidden></div>
        </section>
        <section id="puzzle-panel" class="menu-panel puzzle-view" aria-labelledby="puzzle-title" hidden>
          <button id="puzzle-back" class="back-button" type="button">← 게임/퍼즐</button>
          <div id="puzzle-menu" class="puzzle-menu">
          <h2 id="puzzle-title">네모네모로직</h2>
          <div class="puzzle-levels">
            <button class="puzzle-level-button" data-puzzle-level="easy" type="button"><strong>쉬움</strong><small>5 × 5</small></button>
            <button class="puzzle-level-button" data-puzzle-level="medium" type="button"><strong>중간</strong><small>10 × 10</small></button>
            <button class="puzzle-level-button" data-puzzle-level="hard" type="button"><strong>어려움</strong><small>15 × 15</small></button>
          </div>
          <button id="puzzle-ranking-open" class="puzzle-ranking-open" type="button">🏆 랭킹 보기</button>
        </div>
        <div id="puzzle-ranking" class="puzzle-ranking" hidden>
          <h2>🏆 네모네모로직 랭킹</h2>
          <div class="puzzle-rank-tabs" role="group" aria-label="난이도 선택">
            <button data-rank-level="easy" type="button">쉬움</button><button data-rank-level="medium" type="button">중간</button><button data-rank-level="hard" type="button">어려움</button>
          </div>
          <ol id="puzzle-rank-list" class="puzzle-rank-list"></ol>
          <p class="settings-description">빨리 푼 순서로 난이도마다 10위까지 기록돼요. 퍼즐 하나는 처음 완성했을 때만 기록돼요.</p>
          <button id="puzzle-ranking-back" class="puzzle-ranking-open" type="button">난이도 선택</button>
        </div>
        <div id="puzzle-game" class="puzzle-game" hidden>
          <div class="puzzle-toolbar">
            <strong id="puzzle-level-label"></strong>
            <span id="puzzle-timer" class="puzzle-timer" aria-label="풀이 시간">⏱ 00:00.0</span>
            <div class="puzzle-modes" role="group" aria-label="입력 방식">
              <button id="puzzle-mode-fill" class="puzzle-mode is-active" type="button" aria-pressed="true">■ 칠하기</button>
              <button id="puzzle-mode-mark" class="puzzle-mode" type="button" aria-pressed="false">✕ 표시</button>
            </div>
          </div>
          <div id="puzzle-board" class="nono-wrap"><div id="nono-grid" class="nono-grid" role="grid" aria-label="네모네모로직 판"></div></div>
          <p id="puzzle-status" class="puzzle-status" aria-live="polite"></p>
          <div class="puzzle-actions">
            <button id="puzzle-reset" type="button">처음부터</button>
            <button id="puzzle-new" type="button">새 퍼즐</button>
            <button id="puzzle-levels-back" type="button">난이도 선택</button>
          </div>
        </div>
        </section>
        <section id="yacht-panel" class="menu-panel yacht-view" aria-labelledby="yacht-title" hidden>
          <button id="yacht-back" class="back-button" type="button">← 게임/퍼즐</button>
          <h2 id="yacht-title">🎲 요트 다이스</h2>
          <p class="subtitle">주사위 5개를 최대 3번 굴려 12개 칸을 한 번씩 채워요. 상단(1~6) 합계가 63점 이상이면 +35점!</p>
          <p id="yacht-status" class="yacht-status" aria-live="polite"></p>
          <div id="yacht-dice" class="yacht-dice" role="group" aria-label="주사위"></div>
          <button id="yacht-roll" class="yacht-roll" type="button"></button>
          <p class="yacht-tip">굴린 뒤 주사위를 눌러 고정하면 다음에 다시 굴리지 않아요.</p>
          <div id="yacht-board" class="yacht-board"></div>
          <button id="yacht-record" class="yacht-record" type="button" disabled>기록할 칸을 골라 주세요</button>
          <div id="yacht-result" class="yacht-result" hidden></div>
          <button id="yacht-new" class="puzzle-ranking-open" type="button">새 게임</button>
          <h3 class="yacht-records-title">🏆 내 최고 기록</h3>
          <ol id="yacht-record-list" class="puzzle-rank-list"></ol>
        </section>
        <section id="mines-panel" class="menu-panel mines-view" aria-labelledby="mines-title" hidden>
          <button id="mines-back" class="back-button" type="button">← 게임/퍼즐</button>
          <h2 id="mines-title">💣 지뢰찾기</h2>
          <p class="subtitle">지뢰가 없는 칸을 모두 열면 성공! 숫자는 주변 8칸의 지뢰 수예요. 첫 번째 칸은 항상 안전해요.</p>
          <div class="puzzle-rank-tabs" id="mines-levels" role="group" aria-label="난이도">
            <button type="button" data-mines-level="easy">쉬움</button>
            <button type="button" data-mines-level="normal">보통</button>
            <button type="button" data-mines-level="hard">어려움</button>
          </div>
          <div class="puzzle-toolbar">
            <strong id="mines-flags" class="puzzle-timer">🚩 0</strong>
            <button id="mines-new" class="puzzle-mode" type="button">🙂 새 게임</button>
            <span id="mines-timer" class="puzzle-timer">⏱ 00:00.0</span>
          </div>
          <div class="puzzle-modes mines-modes" role="group" aria-label="입력 방식">
            <button type="button" class="puzzle-mode is-active" data-mines-mode="open">⛏ 열기</button>
            <button type="button" class="puzzle-mode" data-mines-mode="flag">🚩 깃발</button>
          </div>
          <div id="mines-board" class="mines-board" role="grid" aria-label="지뢰찾기 판"></div>
          <p id="mines-message" class="mines-message" aria-live="polite"></p>
          <p class="yacht-tip">길게 누르거나 마우스 오른쪽 버튼으로 깃발을 꽂아요. 깃발 수가 맞는 숫자 칸을 누르면 주변을 한꺼번에 열어요.</p>
          <h3 class="yacht-records-title">🏆 <span id="mines-rank-title">쉬움</span> 랭킹</h3>
          <ol id="mines-rank-list" class="puzzle-rank-list"></ol>
        </section>
        <section id="review-modes" class="menu-panel" hidden>
          <h2>복습 종류를 골라주세요</h2><p class="subtitle">학습하며 표시한 단어를 다시 확인해요.</p>
          <div class="menu-options">
            <button id="review-due" class="menu-option" type="button"><span>↻</span><strong>스마트 복습</strong><small id="due-review-copy">복습 예정 단어</small></button>
            <button id="review-weak" class="menu-option" type="button"><span>◎</span><strong>취약 단어</strong><small id="weak-review-copy">어려움으로 표시한 단어</small></button>
            <button id="review-star" class="menu-option" type="button"><span>★</span><strong>필수 암기</strong><small id="star-review-copy">별점을 준 단어·문형</small></button>
          </div>
        </section>
        <section id="listening-modes" class="menu-panel" hidden>
          <h2>청해/독해</h2><p class="subtitle">뉴스를 읽고 듣고, 스크립트로 연습해요.</p>
          <div class="menu-options">
            <a id="reading-nhk-easy" class="menu-option" href="https://www3.nhk.or.jp/news/easy/" target="_blank" rel="noopener noreferrer"><span>🗞️</span><strong>NHK 뉴스 EASY</strong><small>NHK NEWS WEB EASY 사이트 열기 ↗</small></a>
            <a id="reading-nhk-news" class="menu-option" href="https://www3.nhk.or.jp/news/" target="_blank" rel="noopener noreferrer"><span>📺</span><strong>NHK 뉴스</strong><small>NHK NEWS 사이트 열기 ↗</small></a>
            <button id="listening-radio" class="menu-option" type="button"><span>📻</span><strong>NHK 실시간 라디오</strong><small id="radio-tile-copy">NHK WORLD RADIO JAPAN 라이브</small></button>
            <button id="script-manage" class="menu-option" type="button"><span>🗂️</span><strong>스크립트 관리</strong><small id="script-manage-copy">스크립트 등록 · 수정 · 내보내기</small></button>
            <button id="reading-script" class="menu-option" type="button"><span>📖</span><strong>독해 연습</strong><small id="reading-script-copy">독해로 분류한 스크립트를 문장별로 읽기</small></button>
            <button id="listening-script" class="menu-option" type="button"><span>🎧</span><strong>청해 연습</strong><small id="script-tile-copy">청해로 분류한 스크립트를 TTS로 듣기</small></button>
          </div>
        </section>
        <section id="exam-panel" class="menu-panel" hidden>
          <h2>종합 테스트</h2><p class="subtitle">9가지 퀴즈 유형에서 총 ${EXAM_QUESTIONS}문제가 나와요. 제한 시간은 ${EXAM_MINUTES}분, 하루 최대 ${EXAM_DAILY_LIMIT}번까지 응시할 수 있어요.</p>
          <ul class="exam-rules"><li>유형은 퀴즈 메뉴 순서대로 묶여서 나오고, 유형별로 3문제씩, 듣기 퀴즈·문맥 구성·어순 배열은 1문제씩 더 나와요. (3문제 × 6유형 + 4문제 × 3유형)</li><li>시작하면 중간에 나갈 수 없고, 나가면 그 자리에서 시험이 종료돼요.</li><li>정답은 시험이 끝난 뒤에 알려 드려요.</li><li>80점 이상이면 점수 × 3 만큼 경험치를 받아요.</li></ul>
          <p id="exam-attempts" class="exam-attempts"></p>
          <button id="exam-start" class="primary-button" type="button">시험 시작</button>
          <h3 class="exam-heading">점수 향상 그래프</h3><div id="exam-chart" class="exam-chart"></div>
          <h3 class="exam-heading">점수판</h3><div id="exam-records" class="exam-records"></div>
        </section>
      </div>
    </section>
${scriptViewHtml}
    <section id="achievements-view" class="achievements-view page-view" hidden>
      <div class="intro"><h1>업적</h1><p class="subtitle">달성한 업적과 달성 날짜를 확인해요.</p></div>
      <p id="achievement-summary" class="achievement-summary"></p>
      <div id="achievement-list"></div>
    </section>
    <section id="radio-view" class="radio-view page-view" hidden>
      <button id="radio-back" class="back-button" type="button">← 청해/독해</button>
      <div class="intro"><h1>실시간 라디오</h1><p class="subtitle">NHK WORLD RADIO JAPAN 일본어 방송을 들으며 귀를 열어요.</p></div>
      <section class="radio-player" aria-label="라디오 플레이어">
        <div class="radio-status-row"><span id="radio-dot" class="radio-dot" aria-hidden="true"></span><strong id="radio-status" aria-live="polite">정지됨</strong></div>
        <button id="radio-toggle" class="radio-toggle" type="button">▶ 재생</button>
        <p id="radio-error" class="radio-error" role="alert" hidden></p>
        <div class="radio-next"><div id="radio-progress" class="radio-progress" role="progressbar" aria-label="다음 경험치까지 청취 시간" aria-valuemin="0" aria-valuemax="${RADIO_XP_SECONDS}" aria-valuenow="0"><span id="radio-progress-fill"></span></div><small id="radio-progress-text"></small></div>
        <p id="radio-xp-note" class="radio-xp-note" aria-live="polite"></p>
      </section>
      <section class="radio-stats" aria-label="청취 시간 통계"><h2>청취 시간</h2>
        <div class="radio-stat-grid"><div><small>오늘</small><strong id="radio-stat-today">0초</strong></div><div><small>이번 주</small><strong id="radio-stat-week">0초</strong></div><div><small>누적</small><strong id="radio-stat-total">0초</strong></div></div>
        <p class="radio-note">실제로 소리가 재생된 시간만 집계해요. 일시정지·버퍼링·오류로 멈춘 시간은 빠지고, 10분이 안 된 시간은 다음 청취에 이어서 쌓여요. 일시정지 후 다시 재생하면 현재 방송에 바로 연결돼요.</p>
        <p class="radio-note">방송 제공: NHK WORLD-JAPAN</p>
      </section>
    </section>
    <section id="jpop-view" class="jpop-view page-view" hidden>
      <button id="jpop-home" class="back-button" type="button">← 메인 메뉴</button>
      <div class="intro"><h1>JPOP 가사</h1></div>
      <section class="jpop-picker"><label for="jpop-artist">가수</label><select id="jpop-artist"><option value="">가수를 선택해 주세요</option></select><label for="jpop-song">노래 제목</label><select id="jpop-song" disabled><option value="">먼저 가수를 선택해 주세요</option></select><p id="jpop-song-count" class="jpop-song-count"></p></section>
      <section id="jpop-lyrics-panel" class="jpop-lyrics-panel" hidden><div class="jpop-lyrics-heading"><p id="jpop-lyrics-artist"></p><h2 id="jpop-lyrics-title"></h2></div><pre id="jpop-lyrics" class="jpop-lyrics"></pre></section>
      <p id="jpop-status" class="jpop-status" aria-live="polite"></p>
    </section>
    <section id="story-view" class="story-view" hidden>
      <div class="story-page-heading"><button id="story-home" class="back-button" type="button">← 메인 메뉴</button><h1>마법 이야기 만들기</h1></div>
      <nav id="story-tabs" class="story-tabs" aria-label="이야기 메뉴"><button id="story-tab-create" class="story-tab is-active" type="button" aria-selected="true">이야기 만들기</button><button id="story-tab-list" class="story-tab" type="button" aria-selected="false">내 이야기 목록</button></nav>
      <p class="story-provider-status">생성형 AI 없이 이 기기에서 만들어요. 선택한 단어와 단어장 예문·번역을 이야기 속에 넣습니다.</p>
      <section id="story-create-panel" class="story-panel"><h2>이야기 만들기</h2><p class="story-help">학습 범위의 단어를 3~15개 선택해 주세요. 선택한 단어의 저장된 예문과 번역을 활용합니다.</p>
        <div class="story-word-picker"><div><label class="story-search-label" for="story-word-search">단어 검색</label><input id="story-word-search" type="search" placeholder="일본어·읽기·뜻으로 검색" autocomplete="off"><label class="story-search-label story-category-label" for="story-category-filter">분류</label><select id="story-category-filter"><option value="all">전체 분류</option></select><div id="story-word-list" class="story-word-list" role="listbox" aria-label="이야기에 넣을 단어" aria-multiselectable="true"></div><button id="story-load-more" class="story-load-more" type="button" hidden>더 보기</button></div>
          <aside class="story-selected-panel"><h3>선택한 단어 <span id="story-selected-count">0 / 15</span></h3><div id="story-selected-words" class="story-selected-words"></div><p id="story-selection-hint" class="story-selection-hint">최소 3개, 최대 15개까지 선택할 수 있어요.</p></aside></div>
        <div class="story-settings"><label>장르<select id="story-genre"><option value="fantasy">판타지</option><option value="adventure" selected>모험</option><option value="mystery">미스터리</option><option value="daily">일상</option><option value="scifi">SF</option></select></label><label>난이도<select id="story-difficulty"><option value="easy">쉬움</option><option value="normal" selected>보통</option><option value="hard">어려움</option></select></label><label>이야기 길이<select id="story-length"><option value="short">짧게</option><option value="normal" selected>보통</option><option value="long">길게</option></select></label></div>
        <button id="story-generate" class="story-primary-button" type="button" disabled>이야기 생성하기</button><p id="story-generation-status" class="story-generation-status" aria-live="polite"></p>
      </section>
      <section id="story-list-panel" class="story-panel" hidden><div class="story-list-heading"><h2>내 이야기 목록</h2><input id="story-list-search" type="search" placeholder="제목 또는 사용 단어 검색" aria-label="저장한 이야기 검색"></div><div id="story-list" class="story-list"></div></section>
      <section id="story-reading-panel" class="story-panel" hidden><button id="story-reading-back" class="back-button" type="button">← 돌아가기</button><p id="story-reading-meta" class="story-reading-meta"></p><h2 id="story-reading-title" class="story-reading-title"></h2><article id="story-content" class="story-content"></article><section class="story-used-words"><h3>사용 단어</h3><div id="story-used-list"></div></section><div class="story-reading-actions"><button id="story-save" class="story-primary-button" type="button">이야기 저장</button><button id="story-regenerate" class="story-secondary-button" type="button">다시 생성</button></div><p id="story-save-status" class="story-generation-status" aria-live="polite"></p></section>
    </section>
    <dialog id="story-word-detail" class="story-word-detail"><button id="story-word-detail-close" class="dialog-close" type="button" aria-label="닫기">×</button><h2 id="story-word-detail-title"></h2><p id="story-word-detail-reading" class="story-word-detail-reading"></p><p id="story-word-detail-meaning" class="story-word-detail-meaning"></p><p id="story-word-detail-category" class="story-word-detail-category"></p><div id="story-word-detail-examples" class="story-word-detail-examples"></div><button id="story-word-detail-speak" class="story-secondary-button" type="button">🔊 발음 듣기</button></dialog>
    <section id="scope-view" class="page-view" hidden>
      <div class="intro"><h1>학습 범위</h1><p class="subtitle">선택한 출처·분류·품사의 단어만 학습과 퀴즈에 나와요.</p></div>
      <p id="scope-summary" class="scope-summary" aria-live="polite"></p>
      <div class="scope-groups">
        <div id="scope-source-categories" class="scope-groups"></div>
        <section class="scope-group"><div class="scope-heading"><h2>품사</h2><div><button data-scope-action="partsOfSpeech" data-action="all" type="button">전체</button><button data-scope-action="partsOfSpeech" data-action="none" type="button">해제</button></div></div><div id="scope-partsOfSpeech" class="scope-options"></div></section>
        <section class="scope-group"><div class="scope-heading"><h2>필수 암기</h2><div><button data-star-scope-action="all" type="button">전체</button><button data-star-scope-action="none" type="button">해제</button></div></div><p class="scope-note">복습 세션의 ‘필수 암기’에서 외울 별점을 골라요. 출처·분류·품사와 상관없이 별점을 준 단어와 문형이 모두 나와요.</p><div id="scope-starLevels" class="scope-options"></div></section>
      </div>
    </section>
    <section id="settings-view" class="page-view" hidden>
      <div class="intro"><h1>설정</h1><p class="subtitle">단어 학습 방식을 조정해요.</p></div>
      <section class="settings-group"><h2>화면</h2><label class="setting-row"><span><strong>다크 모드</strong><small>어두운 배경과 밝은 글씨를 사용해요.</small></span><input id="setting-dark-mode" type="checkbox" role="switch"></label></section>
      <section class="settings-group"><h2>단어 학습</h2>
        <label class="setting-row"><span><strong>단어 자동 재생</strong><small>학습 시작과 다음 단어에서 일본어 발음을 재생해요.</small></span><input id="setting-auto-play" type="checkbox" role="switch"></label>
        <label class="setting-row"><span><strong>예시 자동 보기</strong><small>각 단어 카드에서 예문을 자동으로 펼쳐요.</small></span><input id="setting-auto-examples" type="checkbox" role="switch"></label>
        <label class="setting-row"><span><strong>예문 요미가나 표시</strong><small>모든 플래시카드(복습·문형 학습 포함)의 예문 전체에서 한자 위에 읽기를 달아요. 처음 켤 때는 분석 사전을 내려받느라 잠시 걸려요.</small></span><input id="setting-example-reading" type="checkbox" role="switch"></label>
      </section>
      <section class="settings-group"><h2>JPOP 가사</h2>
        <label class="setting-row"><span><strong>가사 글꼴 크기</strong><small id="jpop-font-size-value"></small></span><input id="setting-jpop-font-size" class="range-input" type="range" min="${JPOP_FONT_MIN}" max="${JPOP_FONT_MAX}" step="1" aria-label="JPOP 가사 글꼴 크기"></label>
        <p id="jpop-font-preview" class="jpop-font-preview" lang="ja">今日も一日がんばろう<br>明日はきっといい天気</p>
      </section>
      <section class="settings-group"><h2>글자 크기</h2>
        ${(Object.keys(TEXT_SIZES) as TextSizeKind[]).map((kind) => `<label class="setting-row"><span><strong>${TEXT_SIZES[kind].label}</strong><small id="text-size-${kind}-value"></small></span><input id="setting-text-size-${kind}" class="range-input" type="range" min="${TEXT_SIZES[kind].min}" max="${TEXT_SIZES[kind].max}" step="1" aria-label="${TEXT_SIZES[kind].label} 글자 크기"></label>`).join('')}
      </section>
      <section class="settings-group"><h2>퀴즈 문제 수</h2>
        <label class="setting-row"><span><strong>뜻 고르기</strong></span><select data-quiz-count="meaning" aria-label="뜻 고르기 문제 수"></select></label>
        <label class="setting-row"><span><strong>단어 고르기</strong></span><select data-quiz-count="word" aria-label="단어 고르기 문제 수"></select></label>
        <label class="setting-row"><span><strong>듣기 퀴즈</strong></span><select data-quiz-count="listening" aria-label="듣기 퀴즈 문제 수"></select></label>
        <label class="setting-row"><span><strong>한자 읽기</strong></span><select data-quiz-count="kanjiReading" aria-label="한자 읽기 문제 수"></select></label>
        <label class="setting-row"><span><strong>표기 공략</strong></span><select data-quiz-count="kanjiWriting" aria-label="표기 공략 문제 수"></select></label>
        <label class="setting-row"><span><strong>문맥구성</strong></span><select data-quiz-count="context" aria-label="문맥구성 문제 수"></select></label>
        <label class="setting-row"><span><strong>문형 뜻 찾기</strong></span><select data-quiz-count="pattern1" aria-label="문형 뜻 찾기 문제 수"></select></label>
        <label class="setting-row"><span><strong>알맞은 문형 찾기</strong></span><select data-quiz-count="pattern2" aria-label="알맞은 문형 찾기 문제 수"></select></label>
        <label class="setting-row"><span><strong>어순 배열</strong></span><select data-quiz-count="order" aria-label="어순 배열 문제 수"></select></label>
      </section>
      <section class="settings-group backup-group"><h2>백업 · 복원</h2><p class="subtitle">학습 기록, 별점, 설정, 경험치·업적, 종합 테스트 점수, 스크립트까지 한 파일로 저장해요. 홈 화면 앱을 지우거나 기기를 바꾸기 전에 꼭 백업해 두세요.</p><p id="backup-last" class="backup-last"></p><div class="backup-actions"><button id="backup-export" class="story-primary-button" type="button">전체 백업 저장</button><button id="backup-import" class="story-secondary-button" type="button">백업 불러오기</button><input id="backup-file" type="file" accept="application/json,.json" hidden></div><p id="backup-status" class="subtitle" role="status"></p></section>
      <section class="settings-group reset-group"><h2>학습 데이터 초기화</h2><p class="subtitle">초기화한 기록은 복구할 수 없어요.</p><button class="reset-button" data-reset="marks" type="button">단어 학습 데이터 초기화</button><button class="reset-button" data-reset="daily" type="button">오늘의 단어 학습 초기화</button><button class="reset-button" data-reset="quiz" type="button">퀴즈 이력 초기화</button><button class="reset-button reset-all" data-reset="all" type="button">전체 데이터 초기화</button></section>
    </section>
    <section id="study" class="study-view" hidden>
      <button id="back-home" class="back-button" type="button">← 메인 메뉴</button>
      <div class="intro study-intro"><h1 id="study-heading">단어를 하나씩 익혀봐요</h1></div>
      <div class="progress-row"><span id="counter" class="counter"></span><span id="group-label" class="group-label"></span></div>
      <div id="card-shell" class="card-shell"><div class="card-stage"><button id="flashcard" class="flashcard" type="button" aria-expanded="false"><span class="flashcard-inner"><span class="face front"><span class="card-top"><span id="importance" class="importance" hidden></span></span><span class="word-block"><span id="word" class="word"></span><span id="reading" class="reading" hidden></span></span><span class="card-meta"><span id="part-of-speech"></span><span id="word-origin"></span></span></span><span class="face back" aria-hidden="true"><span class="back-line"><span id="back-word" class="back-word"></span><span id="back-reading" class="back-reading"></span></span><span id="meaning" class="meaning"></span><span class="back-meta"><span id="back-origin" class="back-origin"></span><span class="back-stars-slot"></span><span id="back-pos" class="back-pos"></span></span></span></span></button><div id="card-stars" class="card-stars"></div></div><section id="examples-panel" class="examples-panel" hidden><div class="examples-heading"><span>예문</span><span id="examples-count"></span></div><ol id="examples-list" class="examples-list"></ol></section></div>
      <div class="study-tools"><button id="speak" class="tool-button" type="button">◖))) 발음 듣기</button><button id="toggle-examples" class="tool-button" type="button" aria-expanded="false">☰ 예문과 해석</button></div>
      <div class="mark-controls" aria-label="학습 결과 표시"><button class="mark-button hard" data-mark="hard" type="button"><b>⚡</b>어려움<small>10분 후</small></button><button class="mark-button good" data-mark="good" type="button"><b>✓</b>좋음<small>1일 후</small></button><button class="mark-button easy" data-mark="easy" type="button"><b>✦</b>쉬움<small>7일 후</small></button></div>
      <section id="empty-state" class="empty-state" hidden><span>✦</span><h2 id="empty-title">이번 세션을 마쳤어요</h2><p id="empty-message">다음에 다시 만나요.</p><button id="empty-home" class="primary-button" type="button">메인 메뉴</button></section>
    </section>
    <section id="quiz" class="quiz-view" hidden><button id="quiz-home" class="back-button" type="button">← 퀴즈 선택</button><div id="quiz-play"><div class="quiz-title-row"><h1 id="quiz-title"></h1><span id="quiz-difficulty" class="quiz-difficulty" hidden>고난이도</span></div><p id="exam-timer" class="exam-timer" role="timer" hidden></p><div class="quiz-progress"><span id="quiz-counter"></span><span id="quiz-total"></span></div><div id="quiz-progress" class="quiz-answer-markers" aria-label="문제별 정답 여부"></div><p id="quiz-instruction" class="subtitle"></p><div class="question-card"><p id="question" class="quiz-question"></p><button id="listen-again" class="listen-button" type="button" hidden>🔊 다시 듣기</button></div><div id="options" class="quiz-options"></div><p id="feedback" class="quiz-feedback" aria-live="polite">보기를 선택하고 정답 확인을 눌러요.</p><button id="quiz-next" class="primary-button" type="button" disabled>정답 확인</button><div id="quiz-word-card" class="quiz-word-card" aria-label="방금 푼 단어 카드" hidden></div></div><div id="quiz-result" hidden><h1>퀴즈 결과</h1><p id="quiz-score" class="quiz-score"></p><p id="quiz-grade" class="quiz-grade"></p><p id="quiz-xp" class="quiz-xp"></p><p id="quiz-xp-detail" class="quiz-xp-detail"></p><p id="quiz-message" class="subtitle"></p><div id="quiz-review" class="quiz-review"></div><button id="quiz-retry" class="primary-button" type="button">같은 퀴즈 다시 풀기</button><button id="quiz-result-home" class="secondary-button" type="button">메인 메뉴</button></div></section>
    <p id="app-version" class="app-version"></p>
    <div id="update-banner" class="update-banner" role="status" hidden><span id="update-banner-text"></span><button id="update-banner-reload" type="button">새로고침</button></div>
    <nav class="bottom-nav" aria-label="주요 메뉴"><button id="nav-home" class="nav-item is-active" type="button" aria-current="page"><span aria-hidden="true">⌂</span>홈</button><button id="nav-scope" class="nav-item" type="button"><span aria-hidden="true">☷</span>학습 범위</button><button id="nav-achievements" class="nav-item" type="button"><span aria-hidden="true">🏆</span>업적</button><button id="nav-settings" class="nav-item" type="button"><span aria-hidden="true">⚙</span>설정</button></nav>
    <div id="achievement-toast" class="achievement-toast" role="status" aria-live="polite" hidden></div>
    <p id="status" class="sr-only" aria-live="polite"></p>
  </main>`

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const home = $('#home')
const homeMenu = $('#home-menu')
const homeSubview = $('#home-subview')
const homeGoal = $('#daily-goal')
const learningDashboard = $('#learning-dashboard')
const quizModes = $('#quiz-modes')
const gameModes = $('#game-modes')
const puzzlePanel = $('#puzzle-panel')
const yachtPanel = $('#yacht-panel')
const minesPanel = $('#mines-panel')
const oxPanel = $('#ox-panel')
const rbPanel = $('#rollbust-panel')
const psPanel = $('#pokersq-panel')
const examPanel = $('#exam-panel')
const reviewModes = $('#review-modes')
const dailyCalendarGrid = $('#daily-calendar-grid') as HTMLDivElement
const study = $('#study')
const quiz = $('#quiz')
const scopeView = $('#scope-view')
const settingsView = $('#settings-view')
const flashcard = $('#flashcard') as HTMLButtonElement
const examplesPanel = $('#examples-panel')
const examplesList = $('#examples-list') as HTMLOListElement
const emptyState = $('#empty-state')
const quizPlay = $('#quiz-play')
const quizResult = $('#quiz-result')
const storyView = $('#story-view')
const jpopView = $('#jpop-view')
const radioView = $('#radio-view')
const scriptView = $('#script-view')
const scripts = initScriptView({ onBack: () => showListeningMenu(), awardXp: (amount) => awardXp(amount), onCountChange: (counts) => { $('#script-manage-copy').textContent = counts.total ? `저장된 스크립트 ${counts.total}개 · 등록 · 수정 · 내보내기` : '스크립트 등록 · 수정 · 내보내기'; $('#script-tile-copy').textContent = counts.listening ? `청해 스크립트 ${counts.listening}개` : '청해로 분류한 스크립트를 TTS로 듣기'; $('#reading-script-copy').textContent = counts.reading ? `독해 스크립트 ${counts.reading}개` : '독해로 분류한 스크립트를 문장별로 읽기' } })
const listeningModes = $('#listening-modes')
const jlptDday = $('#jlpt-dday')
const achievementsView = $('#achievements-view')
const jpopLyricsPanel = $('#jpop-lyrics-panel')
const storyCreatePanel = $('#story-create-panel')
const storyListPanel = $('#story-list-panel')
const storyReadingPanel = $('#story-reading-panel')
const storyWordList = $('#story-word-list')
const storySelectedWords = $('#story-selected-words')
const storyGenerateButton = $('#story-generate') as HTMLButtonElement
const storyGenerationStatus = $('#story-generation-status')
const storyListContainer = $('#story-list')
const storyContent = $('#story-content')
const storyWordDetail = $('#story-word-detail') as HTMLDialogElement

let words: Word[] = []
let patterns: Word[] = []
let examplesById = new Map<number, Example[]>()
let deck: Word[] = []
let studyMode: StudyMode = 'today'
let cardIndex = 0
let revealed = false
let meaningSeen = false // 이 카드의 뜻을 한 번이라도 봤는지: 봐야 별점·난이도 표시를 할 수 있다
let examplesVisible = false
let marks: Record<number, RecordMark> = {}
let stars: Record<number, number> = {} // 필수 암기 별점(1~3). 단어·문형 id별
let starScope: number[] = [...STAR_LEVELS] // 필수 암기에서 외울 별점 단계
let scopeSelection: ScopeSelection = { sources: [], categories: [], partsOfSpeech: [], sourceCategories: {}, patternCategories: [] }
let settings: AppSettings = { ...DEFAULT_SETTINGS }
let dailySessions: Record<string, DailySession> = {}
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
let quizMode: QuizMode = 'meaning'
let quizFullScope = false // 퀴즈를 시작할 때 학습 범위가 '전체'였는지(업적 조건)
let questions: Question[] = []
let answers: Array<number | null> = []
let quizChecked: boolean[] = []
let quizIndex = 0
let quizDone = false
let quizResultProcessed = false
let quizXpChange = 0
let quizBaseXp = 0
let quizGradeBonus = 0
let quizHistory: QuizHistoryEntry[] = []
let gameState: GameState = { totalXp: 0, attendanceDays: [], wordMissionDays: [], quizMissionDays: [], patternMissionDays: [], quizAnswersByDay: {}, achievements: {} }
let savedStories: StoredStory[] = loadStories()
let selectedStoryWordIds = new Set<number>()
let currentStory: StoredStory | null = null
let currentStorySaved = false
let currentStoryReturn: 'create' | 'list' = 'create'
let currentDetailWord: Word | null = null
let storyWordLimit = 80
let jpopSongs: JpopSong[] = []

function saveMarks() { try { localStorage.setItem(MARKS_KEY, JSON.stringify(marks)) } catch { $('#status').textContent = '학습 기록을 저장하지 못했습니다.' } }
function saveScope() { try { localStorage.setItem(SCOPE_KEY, JSON.stringify(scopeSelection)) } catch { $('#status').textContent = '학습 범위를 저장하지 못했습니다.' } }
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) } catch { $('#status').textContent = '설정을 저장하지 못했습니다.' } }

function clampJpopFontSize(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(JPOP_FONT_MAX, Math.max(JPOP_FONT_MIN, Math.round(value))) : JPOP_FONT_DEFAULT
}

/** JPOP 가사 글꼴 크기를 화면(CSS 변수)과 설정 슬라이더에 반영한다. */
function clampTextSize(kind: TextSizeKind, value: unknown) {
  const { min, max } = TEXT_SIZES[kind]
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : min
}

function applyTextSizes() {
  for (const kind of Object.keys(TEXT_SIZES) as TextSizeKind[]) {
    const info = TEXT_SIZES[kind]
    const value = settings[info.key]
    document.documentElement.style.setProperty(info.cssVar, `${value}px`)
    ;($(`#setting-text-size-${kind}`) as HTMLInputElement).value = String(value)
    $(`#text-size-${kind}-value`).textContent = `${value}px${value === info.min ? ' (기본)' : ''}`
  }
}

function applyJpopFontSize() {
  document.documentElement.style.setProperty('--jpop-font-size', `${settings.jpopFontSize}px`)
  const slider = $('#setting-jpop-font-size') as HTMLInputElement
  slider.value = String(settings.jpopFontSize)
  $('#jpop-font-size-value').textContent = `${settings.jpopFontSize}px${settings.jpopFontSize === JPOP_FONT_DEFAULT ? ' (기본)' : ''}`
}

function applyTheme() {
  const theme = settings.darkMode ? 'dark' : 'light'
  document.documentElement.dataset.theme = theme
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', settings.darkMode ? '#111813' : '#f4f5ef')
}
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
  return Boolean(record && record.at + delays[record.mark] <= Date.now())
}

function isWeak(word: Word) {
  return marks[word.id]?.mark === 'hard'
}

function saveStars() { try { localStorage.setItem(STARS_KEY, JSON.stringify(stars)) } catch { $('#status').textContent = '별점을 저장하지 못했습니다.' } }
function saveStarScope() { try { localStorage.setItem(STAR_SCOPE_KEY, JSON.stringify(starScope)) } catch { $('#status').textContent = '필수 암기 설정을 저장하지 못했습니다.' } }

/** 필수 암기 대상: 선택한 별점이 있는 단어와 문형(학습 범위의 출처·분류와 무관). */
function starredItems() {
  return [...words, ...patterns].filter((item) => starScope.includes(stars[item.id] ?? 0))
}

/** 별을 누르면 그 개수로 정하고, 지금 개수와 같은 별을 다시 누르면 별점을 지운다. */
function setStars(word: Word, value: number) {
  if (stars[word.id] === value) delete stars[word.id]
  else stars[word.id] = value
  saveStars(); updateStarCounts()
}

/** 플래시카드 아래에 별점(★ 1~3) 버튼을 그린다. 학습 카드·퀴즈 단어 카드·필수 암기 모두 같은 별점을 쓴다. */
function renderStarRating(container: HTMLElement, word: Word) {
  const current = stars[word.id] ?? 0
  container.setAttribute('role', 'group')
  container.setAttribute('aria-label', `${word.word} 필수 암기 별점`)
  container.title = '필수 암기 별점 · 같은 별을 다시 누르면 해제'
  container.replaceChildren(...STAR_LEVELS.map((level) => {
    const button = document.createElement('button'); button.type = 'button'
    button.className = `star-button${level <= current ? ' is-on' : ''}`
    button.textContent = level <= current ? '★' : '☆'
    button.setAttribute('aria-label', `별 ${level}개${level === current ? ' (누르면 해제)' : ''}`)
    button.setAttribute('aria-pressed', String(level === current))
    button.addEventListener('click', () => { setStars(word, level); renderStarRating(container, word) })
    return button
  }))
}

function updateStarCounts() {
  const levels = [...starScope].sort((a, b) => a - b).map((level) => '★'.repeat(level)).join(' · ')
  $('#star-review-copy').textContent = starScope.length ? `${levels} · ${starredItems().length}개` : '학습 범위에서 외울 별을 선택해 주세요'
}

function renderStarScopeOptions() {
  const container = $<HTMLDivElement>('#scope-starLevels')
  const all = [...words, ...patterns]
  container.replaceChildren(...STAR_LEVELS.map((level) => {
    const label = document.createElement('label'); label.className = 'scope-option'
    const input = document.createElement('input'); input.type = 'checkbox'; input.value = String(level); input.checked = starScope.includes(level)
    input.addEventListener('change', () => { starScope = [...container.querySelectorAll<HTMLInputElement>('input:checked')].map((item) => Number(item.value)); saveStarScope(); updateMenuCounts() })
    label.append(input, document.createTextNode(`${'★'.repeat(level)} (${all.filter((item) => stars[item.id] === level).length}개)`)); return label
  }))
}

function getScopedWords() {
  return words.filter((word) => scopeSelection.sources.includes(word.source)
    && (word.source === '알짜 보카' || (scopeSelection.sourceCategories[word.source] ?? scopeSelection.categories).includes(word.category))
    && scopeSelection.partsOfSpeech.includes(word.partOfSpeech))
}

function isPattern(word: Word) { return word.id >= PATTERN_ID_BASE }

function patternCategoryList() {
  return [...new Set(patterns.map((pattern) => pattern.category))]
}

function getScopedPatterns() {
  return patterns.filter((pattern) => scopeSelection.patternCategories.includes(pattern.category))
}

/** 읽어 줄 글자. 문형은 ～ 와 괄호 속 읽기를 뺀다. */
function wordSpeech(word: Word) {
  return isPattern(word) ? hideReadingAnnotations(word.word).replace(/[～~]/g, '').replace(/\s*\/\s*.*$/, '') : word.reading || word.word
}

function getScopeValues(key: ScopeKey) {
  return [...new Set(words.filter((word) => key !== 'categories' || word.source !== '알짜 보카').map((word) => scopeValue(word, key)))]
}

function loadUserSettings() {
  const storedScopeText = localStorage.getItem(SCOPE_KEY) // 아래에서 범위를 다시 저장하기 전의 값(문형 분류 복원용)
  try {
    const savedScope = JSON.parse(localStorage.getItem(SCOPE_KEY) ?? 'null') as Partial<ScopeSelection> | null
    const migratedDefaults = localStorage.getItem(SCOPE_DEFAULT_MIGRATION_KEY) === 'true'
    const keys: ScopeKey[] = ['sources', 'categories', 'partsOfSpeech']
    for (const key of keys) {
      const values = getScopeValues(key)
      const defaults = key === 'sources' ? values.filter((value) => value !== '알짜 보카') : values
      const savedValues = Array.isArray(savedScope?.[key]) ? savedScope[key]!.filter((value) => values.includes(value)) : defaults
      scopeSelection[key] = key === 'sources' && !migratedDefaults ? savedValues.filter((value) => value !== '알짜 보카') : savedValues
    }
    const savedPairs = savedScope && typeof savedScope.sourceCategories === 'object' ? savedScope.sourceCategories : {}
    scopeSelection.sourceCategories = Object.fromEntries(getScopeValues('sources').filter((source) => source !== '알짜 보카').map((source) => {
      const categories = [...new Set(words.filter((word) => word.source === source).map((word) => word.category))]
      const saved = savedPairs[source]
      return [source, Array.isArray(saved) ? saved.filter((category) => categories.includes(category)) : categories.filter((category) => scopeSelection.categories.includes(category))]
    }))
    scopeSelection.categories = [...new Set(Object.values(scopeSelection.sourceCategories).flat())]
    if (!migratedDefaults) {
      localStorage.setItem(SCOPE_DEFAULT_MIGRATION_KEY, 'true')
      saveScope()
    }
  } catch {
    scopeSelection = { sources: [], categories: [], partsOfSpeech: [], sourceCategories: {}, patternCategories: [] }
    for (const key of ['sources', 'categories', 'partsOfSpeech'] as ScopeKey[]) {
      const values = getScopeValues(key)
      scopeSelection[key] = key === 'sources' ? values.filter((value) => value !== '알짜 보카') : values
    }
    scopeSelection.sourceCategories = Object.fromEntries(getScopeValues('sources').filter((source) => source !== '알짜 보카').map((source) => [source, [...new Set(words.filter((word) => word.source === source).map((word) => word.category))]]))
  }
  try {
    const savedPatternScope = (JSON.parse(storedScopeText ?? 'null') as Partial<ScopeSelection> | null)?.patternCategories
    const categories = patternCategoryList()
    scopeSelection.patternCategories = Array.isArray(savedPatternScope) ? savedPatternScope.filter((category) => categories.includes(category)) : categories
  } catch { scopeSelection.patternCategories = patternCategoryList() }
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<AppSettings>
    settings = {
      autoPlayWord: typeof saved.autoPlayWord === 'boolean' ? saved.autoPlayWord : DEFAULT_SETTINGS.autoPlayWord,
      autoShowExamples: typeof saved.autoShowExamples === 'boolean' ? saved.autoShowExamples : DEFAULT_SETTINGS.autoShowExamples,
      showExampleReading: typeof saved.showExampleReading === 'boolean' ? saved.showExampleReading : DEFAULT_SETTINGS.showExampleReading,
      darkMode: typeof saved.darkMode === 'boolean' ? saved.darkMode : DEFAULT_SETTINGS.darkMode,
      jpopFontSize: clampJpopFontSize(saved.jpopFontSize),
      exampleFontSize: clampTextSize('example', saved.exampleFontSize),
      readingFontSize: clampTextSize('reading', saved.readingFontSize),
      listeningFontSize: clampTextSize('listening', saved.listeningFontSize),
      quizCounts: Object.fromEntries(QUIZ_MODES.map((mode) => {
        const count = saved.quizCounts?.[mode]
        return [mode, QUIZ_COUNTS.includes(count ?? -1) ? count! : DEFAULT_SETTINGS.quizCounts[mode]]
      })) as Record<QuizMode, number>,
    }
  } catch { settings = { ...DEFAULT_SETTINGS, quizCounts: { ...DEFAULT_SETTINGS.quizCounts } } }
  const autoPlayControl = $('#setting-auto-play') as HTMLInputElement
  const autoExamplesControl = $('#setting-auto-examples') as HTMLInputElement
  autoPlayControl.checked = settings.autoPlayWord
  autoExamplesControl.checked = settings.autoShowExamples
  ;($('#setting-example-reading') as HTMLInputElement).checked = settings.showExampleReading
  if (settings.showExampleReading) void loadAsyncTokenizer().catch(() => {}) // 분석 사전을 미리 준비해 둔다
  ;($('#setting-dark-mode') as HTMLInputElement).checked = settings.darkMode
  applyTheme()
  applyJpopFontSize()
  applyTextSizes()
  renderSettings()
  renderScopeOptions()
}

function renderSettings() {
  for (const select of document.querySelectorAll<HTMLSelectElement>('[data-quiz-count]')) {
    const mode = select.dataset.quizCount as QuizMode
    select.replaceChildren(...QUIZ_COUNTS.map((count) => {
      const option = new Option(`${count}문제`, String(count), false, settings.quizCounts[mode] === count)
      return option
    }))
  }
}

function scopeValue(word: Word, key: ScopeKey) {
  return key === 'sources' ? word.source : key === 'categories' ? word.category : word.partOfSpeech
}

function renderScopeOptions() {
  const container = $<HTMLDivElement>('#scope-source-categories')
  const sources = getScopeValues('sources').sort((a, b) => {
    const aIndex = SOURCE_ORDER.indexOf(a); const bIndex = SOURCE_ORDER.indexOf(b)
    return aIndex !== bIndex ? (aIndex < 0 ? 1 : bIndex < 0 ? -1 : aIndex - bIndex) : a.localeCompare(b, 'ko')
  })
  const groups = sources.filter((source) => source !== '알짜 보카').map((source) => {
    const group = document.createElement('section'); group.className = 'scope-group'
    const heading = document.createElement('div'); heading.className = 'scope-heading'
    const title = document.createElement('h2')
    const sourceToggle = document.createElement('label'); sourceToggle.className = 'scope-source-toggle'
    const sourceInput = document.createElement('input'); sourceInput.type = 'checkbox'; sourceInput.checked = scopeSelection.sources.includes(source)
    sourceInput.addEventListener('change', () => {
      scopeSelection.sources = sourceInput.checked ? [...new Set([...scopeSelection.sources, source])] : scopeSelection.sources.filter((item) => item !== source)
      saveScope(); updateMenuCounts()
    })
    sourceToggle.append(sourceInput, document.createTextNode(source)); title.append(sourceToggle)
    const actions = document.createElement('div')
    for (const [action, text] of [['all', '전체'], ['none', '해제']] as const) {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = text
      button.addEventListener('click', () => {
        const categories = [...group.querySelectorAll<HTMLInputElement>('.scope-option input')].map((input) => input.value)
        scopeSelection.sourceCategories[source] = action === 'all' ? categories : []
        scopeSelection.sources = action === 'all' ? [...new Set([...scopeSelection.sources, source])] : scopeSelection.sources.filter((item) => item !== source)
        scopeSelection.categories = [...new Set(Object.values(scopeSelection.sourceCategories).flat())]
        saveScope(); renderScopeOptions(); updateMenuCounts()
      })
      actions.append(button)
    }
    heading.append(title, actions)
    const options = document.createElement('div'); options.className = 'scope-options'
    const categoryOrder = CATEGORY_ORDER[source] ?? []
    const categoryRank = (category: string) => categoryOrder.findIndex((name) => category === name || category.startsWith(`${name} -`) || category.startsWith(`${name}/`))
    const categories = [...new Set(words.filter((word) => word.source === source).map((word) => word.category))].sort((a, b) => {
      const aRank = categoryRank(a); const bRank = categoryRank(b)
      if (aRank !== bRank) return aRank < 0 ? 1 : bRank < 0 ? -1 : aRank - bRank
      return a.localeCompare(b, 'ko', { numeric: true })
    })
    options.replaceChildren(...categories.map((category) => {
      const label = document.createElement('label'); label.className = 'scope-option'
      const input = document.createElement('input'); input.type = 'checkbox'; input.value = category; input.checked = (scopeSelection.sourceCategories[source] ?? []).includes(category)
      const text = document.createElement('span'); text.textContent = category || '미지정'
      input.addEventListener('change', () => {
        scopeSelection.sourceCategories[source] = [...options.querySelectorAll<HTMLInputElement>('input:checked')].map((item) => item.value)
        scopeSelection.sources = scopeSelection.sourceCategories[source].length ? [...new Set([...scopeSelection.sources, source])] : scopeSelection.sources.filter((item) => item !== source)
        sourceInput.checked = scopeSelection.sources.includes(source)
        scopeSelection.categories = [...new Set(Object.values(scopeSelection.sourceCategories).flat())]
        saveScope(); updateMenuCounts()
      })
      label.append(input, text); return label
    }))
    group.append(heading, options); return group
  })
  const vocabGroup = document.createElement('section'); vocabGroup.className = 'scope-group'
  const vocabHeading = document.createElement('div'); vocabHeading.className = 'scope-heading'
  const vocabTitle = document.createElement('h2'); vocabTitle.textContent = '알짜 보카'
  const vocabActions = document.createElement('div')
  for (const [action, text] of [['all', '선택'], ['none', '해제']] as const) {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = text
    button.addEventListener('click', () => { scopeSelection.sources = action === 'all' ? [...new Set([...scopeSelection.sources, '알짜 보카'])] : scopeSelection.sources.filter((item) => item !== '알짜 보카'); saveScope(); renderScopeOptions(); updateMenuCounts() })
    vocabActions.append(button)
  }
  const vocabToggle = document.createElement('label'); vocabToggle.className = 'scope-option'
  const vocabInput = document.createElement('input'); vocabInput.type = 'checkbox'; vocabInput.checked = scopeSelection.sources.includes('알짜 보카')
  vocabInput.addEventListener('change', () => { scopeSelection.sources = vocabInput.checked ? [...new Set([...scopeSelection.sources, '알짜 보카'])] : scopeSelection.sources.filter((item) => item !== '알짜 보카'); saveScope(); updateMenuCounts() })
  vocabToggle.append(vocabInput, document.createTextNode('이 출처 포함'))
  vocabHeading.append(vocabTitle, vocabActions)
  vocabGroup.append(vocabHeading, vocabToggle)
  const patternCategories = patternCategoryList()
  const patternGroup = document.createElement('section'); patternGroup.className = 'scope-group'
  const patternHeading = document.createElement('div'); patternHeading.className = 'scope-heading'
  const patternTitle = document.createElement('h2'); patternTitle.textContent = '문형'
  const patternActions = document.createElement('div')
  for (const [action, text] of [['all', '전체'], ['none', '해제']] as const) {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = text
    button.addEventListener('click', () => { scopeSelection.patternCategories = action === 'all' ? patternCategories : []; saveScope(); renderScopeOptions(); updateMenuCounts() })
    patternActions.append(button)
  }
  patternHeading.append(patternTitle, patternActions)
  const patternOptions = document.createElement('div'); patternOptions.className = 'scope-options'
  patternOptions.replaceChildren(...patternCategories.map((category) => {
    const label = document.createElement('label'); label.className = 'scope-option'
    const input = document.createElement('input'); input.type = 'checkbox'; input.value = category; input.checked = scopeSelection.patternCategories.includes(category)
    input.addEventListener('change', () => { scopeSelection.patternCategories = [...patternOptions.querySelectorAll<HTMLInputElement>('input:checked')].map((item) => item.value); saveScope(); updateMenuCounts() })
    label.append(input, document.createTextNode(`${category} (${patterns.filter((pattern) => pattern.category === category).length})`)); return label
  }))
  patternGroup.append(patternHeading, patternOptions)
  container.replaceChildren(...groups, vocabGroup, ...(patternCategories.length ? [patternGroup] : []))
  const posContainer = $<HTMLDivElement>('#scope-partsOfSpeech')
  posContainer.replaceChildren(...getScopeValues('partsOfSpeech').sort((a, b) => a.localeCompare(b, 'ko', { numeric: true })).map((value) => {
    const label = document.createElement('label'); label.className = 'scope-option'
    const input = document.createElement('input'); input.type = 'checkbox'; input.value = value; input.checked = scopeSelection.partsOfSpeech.includes(value)
    input.addEventListener('change', () => { scopeSelection.partsOfSpeech = [...posContainer.querySelectorAll<HTMLInputElement>('input:checked')].map((item) => item.value); saveScope(); updateMenuCounts() })
    label.append(input, document.createTextNode(value || '미지정')); return label
  }))
  renderStarScopeOptions()
  updateScopeSummary()
}

function updateScopeSummary() {
  const selectedCategories = Object.values(scopeSelection.sourceCategories).reduce((sum, values) => sum + values.length, 0)
  const totalCategories = getScopeValues('sources').filter((source) => source !== '알짜 보카').reduce((sum, source) => sum + new Set(words.filter((word) => word.source === source).map((word) => word.category)).size, 0)
  const selectedCounts = [scopeSelection.sources.length, selectedCategories, scopeSelection.partsOfSpeech.length]
  const totalCount = [getScopeValues('sources').length, totalCategories, getScopeValues('partsOfSpeech').length]
  $('#scope-summary').textContent = `선택된 단어 ${getScopedWords().length.toLocaleString()}개 · 출처 ${selectedCounts[0]}/${totalCount[0]} · 출처별 분류 ${selectedCounts[1]}/${totalCount[1]} · 품사 ${selectedCounts[2]}/${totalCount[2]} · 문형 ${getScopedPatterns().length}개 · 필수 암기 ${starredItems().length}개`
}

function updateMenuCounts() {
  const scopedWords = getScopedWords()
  const dueCount = scopedWords.filter(isDue).length
  const weakCount = scopedWords.filter(isWeak).length
  renderDailyProgress()
  $('#review-tile-copy').textContent = `복습 ${dueCount}개 · 취약 ${weakCount}개`
  $('#due-review-copy').textContent = `복습할 단어 ${dueCount}개`
  $('#weak-review-copy').textContent = `어려움 표시 ${weakCount}개`
  updateStarCounts()
  updateScopeSummary()
  renderDailyGoal()
  renderDashboard()
}

function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatBuildTime(iso: string) {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
}

function renderAppVersion() {
  const text = `v ${APP_VERSION}${formatBuildTime(APP_BUILT_AT) ? ` · ${formatBuildTime(APP_BUILT_AT)} 빌드` : ''}`
  $('#app-version').textContent = text
  $('#opening-version').textContent = text
}

let latestVersion = ''

/** 서버의 version.json(배포 때 함께 올라감)과 지금 화면의 버전을 비교해, 다르면 새로고침 안내를 띄운다. */
async function checkForUpdate() {
  if (APP_VERSION === 'dev') return
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!response.ok) return
    const data = (await response.json()) as { version?: unknown }
    if (typeof data.version !== 'string' || !data.version || data.version === APP_VERSION) return
    latestVersion = data.version
    $('#update-banner-text').textContent = `새 버전이 있어요 (${data.version})`
    $('#update-banner').hidden = false
  } catch { /* 오프라인이거나 version.json이 없으면 조용히 넘어간다 */ }
}

function reloadForUpdate() {
  const url = new URL(window.location.href)
  if (latestVersion) url.searchParams.set('v', latestVersion) // 주소를 바꿔 홈 화면 앱의 캐시된 index.html도 새로 받게 한다
  window.location.replace(url.toString())
}

function renderJlptDday() {
  const today = new Date()
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const examDate = new Date(2027, 11, 5)
  const daysRemaining = Math.ceil((examDate.getTime() - todayMidnight.getTime()) / 86_400_000)
  const footer = $('#jlpt-dday')
  if (daysRemaining > 0) {
    const prefix = document.createElement('span'); prefix.textContent = '2027년 12월 5일 JLPT D-'
    const number = document.createElement('strong'); number.className = 'dday-count'; number.textContent = String(daysRemaining)
    const suffix = document.createElement('span'); suffix.textContent = '일'
    footer.replaceChildren(prefix, number, suffix)
  } else footer.textContent = daysRemaining === 0 ? '2027년 12월 5일 JLPT D-Day' : '2027년 12월 5일 JLPT 시험일이 지났어요.'
}

function saveDailySessions() {
  try { localStorage.setItem(DAILY_SESSIONS_KEY, JSON.stringify(dailySessions)) } catch { $('#status').textContent = '날짜별 학습 기록을 저장하지 못했습니다.' }
}

function saveGameState() {
  try { localStorage.setItem(GAME_STATE_KEY, JSON.stringify(gameState)) } catch { $('#status').textContent = '경험치 정보를 저장하지 못했습니다.' }
}

function loadGameState() {
  try {
    const saved = JSON.parse(localStorage.getItem(GAME_STATE_KEY) ?? '{}') as Partial<GameState>
    gameState = {
      totalXp: Number.isFinite(saved.totalXp) ? Math.max(0, Math.floor(saved.totalXp!)) : 0,
      attendanceDays: Array.isArray(saved.attendanceDays) ? saved.attendanceDays.filter((date): date is string => typeof date === 'string') : [],
      wordMissionDays: Array.isArray(saved.wordMissionDays) ? saved.wordMissionDays.filter((date): date is string => typeof date === 'string') : [],
      quizMissionDays: Array.isArray(saved.quizMissionDays) ? saved.quizMissionDays.filter((date): date is string => typeof date === 'string') : [],
      patternMissionDays: Array.isArray(saved.patternMissionDays) ? saved.patternMissionDays.filter((date): date is string => typeof date === 'string') : [],
      quizAnswersByDay: saved.quizAnswersByDay && typeof saved.quizAnswersByDay === 'object' ? saved.quizAnswersByDay : {},
      achievements: saved.achievements && typeof saved.achievements === 'object' ? Object.fromEntries(Object.entries(saved.achievements).filter(([, value]) => typeof value === 'string' && !Number.isNaN(Date.parse(value)))) : {},
    }
  } catch { gameState = { totalXp: 0, attendanceDays: [], wordMissionDays: [], quizMissionDays: [], patternMissionDays: [], quizAnswersByDay: {}, achievements: {} } }
}

function awardXp(amount: number) {
  gameState.totalXp = Math.max(0, gameState.totalXp + amount)
  saveGameState(); renderGameProfile()
}

function claimDailyMission(key: 'attendanceDays' | 'wordMissionDays' | 'quizMissionDays' | 'patternMissionDays', xp: number) {
  const today = localDateKey()
  if (gameState[key].includes(today)) return
  gameState[key].push(today)
  awardXp(xp)
  syncAchievements()
}

// ---------- 업적 ----------
let achievementToastsOn = false // 앱을 열 때 한꺼번에 소급 달성되는 업적은 알림을 띄우지 않는다
let achievementToastTimer = 0

function achievementLabels(id: string): { name: string } {
  const [kind, a, b] = id.split(':')
  if (kind === 'level') return { name: `레벨 ${a} 달성` }
  if (kind === 'quiz') return { name: `${quizModeLabel(a as QuizMode)} ${b}점 (30문제)` }
  if (kind === 'exam') return { name: a === 'perfect' ? '종합 테스트 100점 달성' : a === 'streak' ? `종합 테스트 연속 90점 이상 ${b}회` : `종합 테스트 누적 90점 이상 ${b}회` }
  return { name: `목표 ${a}일 연속 달성` }
}

const EXAM_STREAK_ACHIEVEMENTS = [1, 3, 5]
const EXAM_TOTAL_ACHIEVEMENTS = [5, 10, 20]
const EXAM_PASS_SCORE = 90
const EXAM_XP_MIN_SCORE = 80
const EXAM_XP_PER_POINT = 3

/** 종합 테스트 기록에서 현재 연속 90점 이상 횟수와 누적 90점 이상 횟수를 센다. */
function examStats() {
  const ordered = examStore.records.slice().sort((a, b) => a.at.localeCompare(b.at))
  let streak = 0
  for (let index = ordered.length - 1; index >= 0 && ordered[index].score >= EXAM_PASS_SCORE; index--) streak++
  return { streak, total: ordered.filter((record) => record.score >= EXAM_PASS_SCORE).length }
}

function checkExamAchievements(score: number, when: Date) {
  const { streak, total } = examStats()
  for (const target of EXAM_STREAK_ACHIEVEMENTS) if (streak >= target) unlockAchievement(`exam:streak:${target}`, when)
  for (const target of EXAM_TOTAL_ACHIEVEMENTS) if (total >= target) unlockAchievement(`exam:total:${target}`, when)
  if (score >= 100) unlockAchievement('exam:perfect', when)
}

function showAchievementToast(id: string) {
  if (!achievementToastsOn) return
  const toast = $('#achievement-toast')
  toast.textContent = `🏆 업적 달성: ${achievementLabels(id).name}`
  toast.hidden = false
  window.clearTimeout(achievementToastTimer)
  achievementToastTimer = window.setTimeout(() => { toast.hidden = true }, 4200)
}

function unlockAchievement(id: string, when = new Date()) {
  if (gameState.achievements[id]) return
  gameState.achievements[id] = when.toISOString()
  saveGameState()
  showAchievementToast(id)
}

function dayNumber(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000)
}

/** '오늘의 학습 목표'(단어 목표) 달성일을 연속 구간으로 묶는다. */
function goalRuns() {
  const days = [...new Set(gameState.wordMissionDays)].sort()
  const runs: string[][] = []
  for (const day of days) {
    const last = runs[runs.length - 1]
    if (last && dayNumber(day) - dayNumber(last[last.length - 1]) === 1) last.push(day)
    else runs.push([day])
  }
  return runs
}

/** 오늘(또는 어제)까지 이어지고 있는 연속 달성일 수. */
function currentGoalStreak() {
  const run = goalRuns().pop()
  if (!run) return 0
  const gap = dayNumber(localDateKey()) - dayNumber(run[run.length - 1])
  return gap <= 1 ? run.length : 0
}

function syncAchievements() {
  const { level } = levelInfo()
  for (const target of LEVEL_ACHIEVEMENTS) if (level >= target) unlockAchievement(`level:${target}`)
  // 연속 달성은 기록된 날짜로 소급해서, 달성한 그날을 달성일로 남긴다.
  for (const run of goalRuns()) {
    for (const target of STREAK_ACHIEVEMENTS) {
      const id = `streak:${target}`
      if (run.length >= target && !gameState.achievements[id]) {
        const [year, month, day] = run[target - 1].split('-').map(Number)
        unlockAchievement(id, new Date(year, month - 1, day, 12))
      }
    }
  }
}

/** 퀴즈 업적: 30문제를 학습 범위 '전체'로 풀어 90·95·100점 이상을 받으면 그 유형의 업적이 열린다. */
function isFullScope(mode: QuizMode) {
  if (mode === 'pattern1' || mode === 'pattern2') return patternCategoryList().every((category) => scopeSelection.patternCategories.includes(category))
  const sources = getScopeValues('sources')
  if (!sources.every((source) => scopeSelection.sources.includes(source))) return false
  if (!getScopeValues('partsOfSpeech').every((value) => scopeSelection.partsOfSpeech.includes(value))) return false
  return sources.filter((source) => source !== '알짜 보카').every((source) => {
    const selected = scopeSelection.sourceCategories[source] ?? scopeSelection.categories
    return [...new Set(words.filter((word) => word.source === source).map((word) => word.category))].every((category) => selected.includes(category))
  })
}

function checkQuizAchievements(mode: QuizMode, questionCount: number, score: number, fullScope: boolean) {
  if (!fullScope || questionCount !== QUIZ_ACHIEVEMENT_COUNT) return
  for (const target of QUIZ_ACHIEVEMENT_SCORES) if (score >= target) unlockAchievement(`quiz:${mode}:${target}`)
}

function formatAchievementDate(iso: string) {
  const date = new Date(iso)
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`
}

function renderAchievements() {
  const list = $('#achievement-list')
  const { level } = levelInfo()
  const streak = currentGoalStreak()
  let total = 0
  let done = 0
  const sections: HTMLElement[] = []
  const makeSection = (title: string, note: string, items: { id: string; name: string; progress: string }[]) => {
    const section = document.createElement('section'); section.className = 'achievement-section'
    const heading = document.createElement('h2'); heading.textContent = title; section.append(heading)
    if (note) { const small = document.createElement('p'); small.className = 'achievement-note'; small.textContent = note; section.append(small) }
    const grid = document.createElement('div'); grid.className = 'achievement-grid'
    for (const item of items) {
      const unlocked = gameState.achievements[item.id]
      total += 1; if (unlocked) done += 1
      const card = document.createElement('div'); card.className = `achievement-item${unlocked ? ' is-unlocked' : ''}`
      card.dataset.id = item.id
      const icon = document.createElement('span'); icon.className = 'achievement-icon'; icon.textContent = unlocked ? '🏆' : '🔒'
      const name = document.createElement('strong'); name.textContent = item.name
      const state = document.createElement('small'); state.textContent = unlocked ? `${formatAchievementDate(unlocked)} 달성` : item.progress
      card.append(icon, name, state); grid.append(card)
    }
    section.append(grid); sections.push(section)
  }
  makeSection('레벨', '', LEVEL_ACHIEVEMENTS.map((target) => ({ id: `level:${target}`, name: `레벨 ${target}`, progress: `현재 레벨 ${level}` })))
  const quizModes: QuizMode[] = QUIZ_MODES
  for (const mode of quizModes) {
    makeSection(`퀴즈 · ${quizModeLabel(mode)}`, '30문제 · 학습 범위 전체에서만 달성돼요', QUIZ_ACHIEVEMENT_SCORES.map((score) => ({ id: `quiz:${mode}:${score}`, name: `${score}점`, progress: '미달성' })))
  }
  const exam = examStats()
  makeSection('종합 테스트', '30문제 종합 테스트에서 90점 이상을 받아야 해요', [
    ...EXAM_STREAK_ACHIEVEMENTS.map((target) => ({ id: `exam:streak:${target}`, name: `연속 90점 이상 ${target}회`, progress: `현재 ${Math.min(exam.streak, target)} / ${target}회 연속` })),
    ...EXAM_TOTAL_ACHIEVEMENTS.map((target) => ({ id: `exam:total:${target}`, name: `누적 90점 이상 ${target}회`, progress: `현재 ${Math.min(exam.total, target)} / ${target}회` })),
    { id: 'exam:perfect', name: '100점 달성', progress: '미달성' },
  ])
  makeSection('매일 학습 목표', `오늘의 학습 목표(단어 ${WORD_GOAL}개)를 연속으로 달성해요 · 현재 ${streak}일 연속`, STREAK_ACHIEVEMENTS.map((target) => ({ id: `streak:${target}`, name: `연속 ${target}일`, progress: `현재 ${Math.min(streak, target)} / ${target}일` })))
  $('#achievement-summary').textContent = `달성 ${done} / ${total}`
  list.replaceChildren(...sections)
}

/** 3레벨마다 호칭과 이미지(/img/level/1.png ~ 10.png)가 바뀐다. 30레벨을 넘으면 마지막 단계를 쓴다. */
function levelTier(level: number) { return Math.min(LEVEL_TITLES.length, Math.floor((level - 1) / 3) + 1) }

function levelInfo() {
  let level = 1
  let progressXp = gameState.totalXp
  let nextLevelXp = 50
  while (progressXp >= nextLevelXp) { progressXp -= nextLevelXp; level += 1; nextLevelXp = level * 50 }
  const tier = levelTier(level)
  return { level, title: LEVEL_TITLES[tier - 1], tier, progressXp, nextLevelXp }
}

function renderGameProfile() {
  const { level, title, tier, progressXp, nextLevelXp } = levelInfo()
  const levelImage = `${import.meta.env.BASE_URL}img/level/${tier}.png`
  for (const image of document.querySelectorAll<HTMLImageElement>('.header-avatar, .level-dialog-avatar')) { image.src = levelImage; image.alt = `${title} (레벨 ${level})` }
  syncAchievements()
  $('#level-trigger-title').textContent = `Lv. ${level} ${title}`
  $('#level-trigger-xp').textContent = `${progressXp} / ${nextLevelXp} XP`
  $('#level-trigger-fill').style.width = `${Math.min(100, progressXp / nextLevelXp * 100)}%`
  $('#level-dialog-title').textContent = `레벨 ${level} · ${title}`
  $('#level-dialog-total').textContent = `누적 경험치 ${gameState.totalXp} XP`
  $('#level-dialog-progress').textContent = `다음 레벨까지 ${nextLevelXp - progressXp} XP (${progressXp} / ${nextLevelXp})`
  const fill = $('#level-dialog-fill')
  fill.style.width = `${Math.min(100, progressXp / nextLevelXp * 100)}%`
  fill.parentElement?.setAttribute('aria-valuemax', String(nextLevelXp))
  fill.parentElement?.setAttribute('aria-valuenow', String(progressXp))
}

function renderDailyGoal() {
  const today = getDailySession()
  const completed = learnedCount(today)
  const count = Math.min(WORD_GOAL, completed)
  if (count >= WORD_GOAL) claimDailyMission('wordMissionDays', GOAL_XP)
  renderDailyMissions(count)
}

function renderDailyMissions(learnedWords: number) {
  const today = localDateKey()
  const learnedPatterns = patternLearnedCount(getDailySession())
  const done = [gameState.attendanceDays.includes(today), gameState.wordMissionDays.includes(today), gameState.quizMissionDays.includes(today), gameState.patternMissionDays.includes(today)]
  const word = Math.min(WORD_GOAL, learnedWords)
  const quiz = Math.min(QUIZ_GOAL, gameState.quizAnswersByDay[today] ?? 0)
  const pattern = Math.min(PATTERN_GOAL, learnedPatterns)
  const missions: Array<{ title: string; complete: boolean; value: number; goal: number; unit: string }> = [
    { title: '단어 학습', complete: done[1], value: word, goal: WORD_GOAL, unit: '개' },
    { title: '퀴즈', complete: done[2], value: quiz, goal: QUIZ_GOAL, unit: '문제' },
    { title: '문형 학습', complete: done[3], value: pattern, goal: PATTERN_GOAL, unit: '개' },
  ]
  const attendance = document.createElement('div'); attendance.className = `daily-mission${done[0] ? ' is-complete' : ''}`
  const attendanceMark = document.createElement('span'); attendanceMark.className = 'mission-indicator'; attendanceMark.textContent = done[0] ? '✓' : '○'
  const attendanceTitle = document.createElement('strong'); attendanceTitle.textContent = '출석하기'
  const attendanceState = document.createElement('small'); attendanceState.textContent = done[0] ? '완료' : '방문하면 완료'
  attendance.append(attendanceMark, attendanceTitle, attendanceState)
  $('#daily-missions').replaceChildren(attendance, ...missions.map((mission) => {
    const row = document.createElement('div'); row.className = `daily-mission goal-mission${mission.complete ? ' is-complete' : ''}`
    const indicator = document.createElement('span'); indicator.className = 'mission-indicator'; indicator.textContent = mission.complete ? '✓' : '○'
    const title = document.createElement('strong'); title.textContent = mission.title
    const progress = document.createElement('small'); progress.textContent = `${mission.value} / ${mission.goal}${mission.unit}`
    const track = document.createElement('div'); track.className = 'mission-track'; track.setAttribute('role', 'progressbar'); track.setAttribute('aria-label', `${mission.title} 진행`)
    track.setAttribute('aria-valuemin', '0'); track.setAttribute('aria-valuemax', String(mission.goal)); track.setAttribute('aria-valuenow', String(mission.value))
    const fill = document.createElement('span'); fill.style.width = `${mission.value / mission.goal * 100}%`; track.append(fill)
    row.append(indicator, title, progress, track); return row
  }))
}

function formatHistoryDate(iso: string) {
  return new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function renderDashboard() {
  const today = new Date()
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  const days = ['월', '화', '수', '목', '금', '토', '일']
  const weekly = days.map((day, index) => {
    const date = new Date(monday); date.setDate(monday.getDate() + index)
    const session = dailySessions[localDateKey(date)]
    return { day, date, count: learnedCount(session) }
  })
  const weekTotal = weekly.reduce((sum, item) => sum + item.count, 0)
  $('#learned-total').textContent = `${weekTotal}개`
  const max = Math.max(1, ...weekly.map((item) => item.count))
  $('#weekly-chart').replaceChildren(...weekly.map((item) => {
    const column = document.createElement('div'); column.className = 'week-column'
    const count = document.createElement('span'); count.className = 'week-count'; count.textContent = String(item.count)
    const track = document.createElement('div'); track.className = 'week-bar-track'
    const bar = document.createElement('span'); bar.className = 'week-bar'; bar.style.height = `${item.count ? Math.max(8, item.count / max * 100) : 3}%`; track.append(bar)
    const label = document.createElement('span'); label.className = 'week-label'; label.textContent = item.day
    const date = document.createElement('small'); date.textContent = String(item.date.getDate())
    column.setAttribute('aria-label', `${item.date.toLocaleDateString('ko-KR')}: ${item.count}개 학습`)
    column.append(count, track, label, date); return column
  }))
  const dailyEntries = Object.entries(dailySessions).map(([date, session]) => ({ date, count: learnedCount(session) })).filter((item) => item.count > 0).sort((a, b) => b.date.localeCompare(a.date))
  $('#daily-history-list').replaceChildren(...(dailyEntries.length ? dailyEntries.map((item) => {
    const row = document.createElement('div'); row.className = 'daily-history-row'
    const date = document.createElement('span'); date.textContent = new Date(`${item.date}T00:00:00`).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })
    const count = document.createElement('strong'); count.textContent = `${item.count}개`; row.append(date, count); return row
  }) : [Object.assign(document.createElement('p'), { className: 'history-empty', textContent: '아직 학습 기록이 없어요.' })]))
  renderMonthlyCalendar()
  const modeLabels: Record<QuizMode, string> = { meaning: '뜻 고르기', word: '단어 고르기', listening: '듣기 퀴즈', kanjiReading: '한자 읽기', kanjiWriting: '표기 공략', context: '문맥구성', pattern1: '문형 뜻 찾기', pattern2: '알맞은 문형 찾기', order: '어순 배열' }
  const validHistory = quizHistory.slice().sort((a, b) => b.completedAt.localeCompare(a.completedAt))
  $('#dashboard-recent-quizzes').replaceChildren(...(validHistory.length ? validHistory.slice(0, 3).map((item) => {
    const row = document.createElement('div'); row.className = 'quiz-history-row'
    const name = document.createElement('strong'); name.textContent = modeLabels[item.mode]
    const score = document.createElement('span'); score.textContent = `${item.score} / ${item.total}`
    const date = document.createElement('small'); date.textContent = formatHistoryDate(item.completedAt)
    row.append(name, score, date); return row
  }) : [Object.assign(document.createElement('p'), { className: 'history-empty', textContent: '아직 퀴즈 기록이 없어요.' })]))
  $('#recent-quiz-history').replaceChildren(...(validHistory.length ? validHistory.map((item) => {
    const row = document.createElement('div'); row.className = 'quiz-history-row'
    const name = document.createElement('strong'); name.textContent = modeLabels[item.mode]
    const score = document.createElement('span'); score.textContent = `${item.score} / ${item.total}`
    const date = document.createElement('small'); date.textContent = formatHistoryDate(item.completedAt)
    row.append(name, score, date); return row
  }) : [Object.assign(document.createElement('p'), { className: 'history-empty', textContent: '아직 퀴즈 기록이 없어요.' })]))
}

function loadQuizHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(QUIZ_HISTORY_KEY) ?? '[]')
    quizHistory = Array.isArray(saved) ? saved.filter((item): item is QuizHistoryEntry => item && QUIZ_MODES.includes(item.mode) && Number.isFinite(item.score) && Number.isFinite(item.total) && typeof item.completedAt === 'string') : []
  } catch { quizHistory = [] }
}

function saveQuizResult() {
  quizHistory.unshift({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, mode: quizMode, completedAt: new Date().toISOString(), score: questions.reduce((sum, question, index) => sum + Number(answers[index] === question.answer.id), 0), total: questions.length })
  quizHistory = quizHistory.slice(0, 100)
  try { localStorage.setItem(QUIZ_HISTORY_KEY, JSON.stringify(quizHistory)) } catch { $('#status').textContent = '퀴즈 이력을 저장하지 못했습니다.' }
}

function resetLearningData(kind: 'marks' | 'daily' | 'quiz' | 'all') {
  const labels = { marks: '단어 학습 데이터', daily: '날짜별 단어 학습 기록', quiz: '퀴즈 이력', all: '전체 학습 데이터, 별점, 청취 기록, 경험치, 업적과 종합 테스트 기록' }
  if (!window.confirm(`${labels[kind]}을(를) 초기화할까요? 이 작업은 되돌릴 수 없습니다.`)) return
  if (kind === 'marks' || kind === 'all') { marks = {}; localStorage.removeItem(MARKS_KEY) }
  if (kind === 'daily' || kind === 'all') { dailySessions = {}; localStorage.removeItem(DAILY_SESSIONS_KEY) }
  if (kind === 'quiz' || kind === 'all') { quizHistory = []; localStorage.removeItem(QUIZ_HISTORY_KEY) }
  if (kind === 'all') {
    gameState = { totalXp: 0, attendanceDays: [], wordMissionDays: [], quizMissionDays: [], patternMissionDays: [], quizAnswersByDay: {}, achievements: {} }
    localStorage.removeItem(GAME_STATE_KEY)
    stars = {}; localStorage.removeItem(STARS_KEY); renderStarScopeOptions()
    radioStats = emptyRadioStats(); localStorage.removeItem(RADIO_STATS_KEY); renderRadioStats()
    savedStories = []; persistStories(savedStories)
    examStore = emptyExamStore(); localStorage.removeItem(EXAM_KEY)
  }
  saveMarks(); saveDailySessions(); saveGameState(); updateMenuCounts(); renderGameProfile()
  $('#status').textContent = `${labels[kind]}을(를) 초기화했습니다.`
}

const storyGenreLabels: Record<StoryGenre, string> = { fantasy: '판타지', adventure: '모험', mystery: '미스터리', daily: '일상', scifi: 'SF' }
const storyDifficultyLabels: Record<StoryDifficulty, string> = { easy: '쉬움', normal: '보통', hard: '어려움' }
const storyLengthLabels: Record<StoryLength, string> = { short: '짧게', normal: '보통', long: '길게' }

function storyWordPool() { return getScopedWords() }

function populateStoryCategories() {
  const select = $('#story-category-filter') as HTMLSelectElement
  const categories = [...new Set(storyWordPool().filter((word) => word.source !== '알짜 보카').map((word) => word.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }))
  select.replaceChildren(new Option('전체 분류', 'all'), ...categories.map((value) => new Option(value, value)))
}

function renderSelectedStoryWords() {
  const selected = [...selectedStoryWordIds].map((id) => words.find((word) => word.id === id)).filter((word): word is Word => Boolean(word))
  $('#story-selected-count').textContent = `${selected.length} / 15`
  storySelectedWords.replaceChildren(...selected.map((word) => {
    const row = document.createElement('div'); row.className = 'story-selected-word'
    const label = document.createElement('span'); label.textContent = `${word.word} · ${word.meaning}`
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '×'; remove.setAttribute('aria-label', `${word.word} 선택 해제`)
    remove.addEventListener('click', () => { selectedStoryWordIds.delete(word.id); renderSelectedStoryWords(); renderStoryWordList(false) })
    row.append(label, remove); return row
  }))
  const hint = $('#story-selection-hint')
  hint.textContent = selected.length < 3 ? `최소 ${3 - selected.length}개를 더 선택해 주세요. 5~10개를 권장해요.` : selected.length < 5 ? '이야기를 만들 수 있어요. 5~10개를 권장해요.' : '선택한 단어의 예문을 이야기에서 만나요.'
  storyGenerateButton.disabled = selected.length < 3
}

function renderStoryWordList(resetLimit = true) {
  if (resetLimit) storyWordLimit = 80
  const query = ($('#story-word-search') as HTMLInputElement).value.trim().toLocaleLowerCase()
  const category = ($('#story-category-filter') as HTMLSelectElement).value
  const results = storyWordPool().filter((word) => {
    const categoryMatches = category === 'all' || word.source === '알짜 보카' || word.category === category
    const queryMatches = !query || `${word.word} ${word.reading} ${word.meaning} ${word.partOfSpeech}`.toLocaleLowerCase().includes(query)
    return categoryMatches && queryMatches
  })
  storyWordList.replaceChildren(...results.slice(0, storyWordLimit).map((word) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = `story-word-option${selectedStoryWordIds.has(word.id) ? ' is-selected' : ''}`
    button.setAttribute('role', 'option'); button.setAttribute('aria-selected', String(selectedStoryWordIds.has(word.id))); button.disabled = !selectedStoryWordIds.has(word.id) && selectedStoryWordIds.size >= 15
    const term = document.createElement('strong'); term.textContent = `${word.word}　${word.reading}`
    const meaning = document.createElement('span'); meaning.textContent = word.meaning
    const count = document.createElement('small'); count.textContent = `${examplesById.get(word.id)?.length ?? 0}개 예문`
    button.append(term, meaning, count)
    button.addEventListener('click', () => {
      if (selectedStoryWordIds.has(word.id)) selectedStoryWordIds.delete(word.id)
      else if (selectedStoryWordIds.size < 15) selectedStoryWordIds.add(word.id)
      renderSelectedStoryWords(); renderStoryWordList(false)
    })
    return button
  }))
  const more = $('#story-load-more') as HTMLButtonElement
  more.hidden = results.length <= storyWordLimit
  more.textContent = `더 보기 (${results.length - storyWordLimit}개 남음)`
}

function showStoryTab(tab: 'create' | 'list') {
  $('#story-tabs').hidden = false
  storyCreatePanel.hidden = tab !== 'create'
  storyListPanel.hidden = tab !== 'list'
  storyReadingPanel.hidden = true
  const createButton = $('#story-tab-create'); const listButton = $('#story-tab-list')
  createButton.classList.toggle('is-active', tab === 'create'); listButton.classList.toggle('is-active', tab === 'list')
  createButton.setAttribute('aria-selected', String(tab === 'create')); listButton.setAttribute('aria-selected', String(tab === 'list'))
  if (tab === 'create') { populateStoryCategories(); renderStoryWordList() }
  else renderStoryList()
}

function storyRequestFromForm(): StoryGenerationRequest {
  const selected = [...selectedStoryWordIds].map((id) => words.find((word) => word.id === id)).filter((word): word is Word => Boolean(word))
  if (selected.length < 3) throw new Error('이야기를 만들려면 단어를 최소 3개 선택해 주세요.')
  const storyWords: StoryWordInput[] = selected.map((word) => ({
    wordId: word.id, word: word.word, reading: word.reading, meaning: word.meaning,
    examples: (examplesById.get(word.id) ?? []).map((example) => ({ example: example.example, meaning: example.meaning })),
  }))
  return {
    words: storyWords,
    genre: ($('#story-genre') as HTMLSelectElement).value as StoryGenre,
    difficulty: ($('#story-difficulty') as HTMLSelectElement).value as StoryDifficulty,
    length: ($('#story-length') as HTMLSelectElement).value as StoryLength,
  }
}

async function generateStory() {
  storyGenerationStatus.className = 'story-generation-status'
  try {
    const request = storyRequestFromForm()
    storyGenerateButton.disabled = true; storyGenerationStatus.classList.add('is-loading'); storyGenerationStatus.textContent = '단어장 예문을 엮어 이야기를 만들고 있어요…'
    await new Promise<void>((resolve) => window.setTimeout(resolve, 20))
    const generated: GeneratedStory = generateLocalStory(request)
    currentStory = toStoredStory(generated, { genre: request.genre, difficulty: request.difficulty, length: request.length, selectedWordIds: request.words.map((word) => word.wordId) })
    currentStorySaved = false; currentStoryReturn = 'create'; renderStoryReader(currentStory)
    storyGenerationStatus.textContent = ''
  } catch (error) {
    storyGenerationStatus.classList.add('is-error'); storyGenerationStatus.textContent = error instanceof Error ? error.message : '이야기를 만들지 못했어요.'
  } finally { renderSelectedStoryWords() }
}

function openStoryWordDetail(word: Word) {
  currentDetailWord = word
  $('#story-word-detail-title').textContent = `${word.word}　${word.reading}`
  $('#story-word-detail-meaning').textContent = word.meaning
  $('#story-word-detail-category').textContent = `${word.partOfSpeech || '품사 미지정'} · ${word.source}${word.category && word.source !== '알짜 보카' ? ` · ${word.category}` : ''}`
  const examples = examplesById.get(word.id) ?? []
  const container = $('#story-word-detail-examples')
  container.replaceChildren(...(examples.length ? examples.map((example) => {
    const item = document.createElement('div'); item.className = 'story-word-detail-example'
    const jp = document.createElement('p'); jp.textContent = example.example
    const ko = document.createElement('small'); ko.textContent = example.meaning
    item.append(jp, ko); return item
  }) : [Object.assign(document.createElement('p'), { textContent: '등록된 예문이 없어요.' })]))
  storyWordDetail.showModal()
}

function appendHighlightedText(parent: HTMLElement, text: string, story: StoredStory) {
  const ids = new Set(story.selectedWordIds)
  const targetWords = story.usedWords.filter((item) => ids.has(item.wordId)).map((item) => words.find((word) => word.id === item.wordId)).filter((word): word is Word => Boolean(word))
  const unique = [...new Map(targetWords.map((word) => [word.word, word])).values()].sort((a, b) => b.word.length - a.word.length)
  if (!unique.length) { parent.append(document.createTextNode(text)); return }
  const expression = new RegExp(`(${unique.map((word) => word.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g')
  const byText = new Map(unique.map((word) => [word.word, word]))
  for (const part of text.split(expression)) {
    const word = byText.get(part)
    if (!word) parent.append(document.createTextNode(part))
    else {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'story-word-highlight'; button.textContent = part; button.addEventListener('click', () => openStoryWordDetail(word)); parent.append(button)
    }
  }
}

function renderStoryReader(story: StoredStory) {
  $('#story-tabs').hidden = true; storyCreatePanel.hidden = true; storyListPanel.hidden = true; storyReadingPanel.hidden = false
  $('#story-reading-meta').textContent = `${storyGenreLabels[story.genre]} · ${storyDifficultyLabels[story.difficulty]} · ${storyLengthLabels[story.length]} · ${new Date(story.createdAt).toLocaleDateString('ko-KR')}`
  $('#story-reading-title').textContent = story.title
  storyContent.replaceChildren(...story.content.split('\n\n').map((text) => { const paragraph = document.createElement('p'); appendHighlightedText(paragraph, text, story); return paragraph }))
  const usedList = $('#story-used-list')
  usedList.replaceChildren(...story.usedWords.map((item) => {
    const word = words.find((candidate) => candidate.id === item.wordId)
    if (!word) return null
    const button = document.createElement('button'); button.type = 'button'; button.className = 'story-used-word'; button.textContent = `${word.word} · ${word.meaning}`; button.addEventListener('click', () => openStoryWordDetail(word)); return button
  }).filter((item): item is HTMLButtonElement => Boolean(item)))
  const save = $('#story-save') as HTMLButtonElement
  save.hidden = currentStorySaved; $('#story-save-status').textContent = currentStorySaved ? '저장된 이야기예요.' : ''
}

function renderStoryList() {
  const query = ($('#story-list-search') as HTMLInputElement).value.trim().toLocaleLowerCase()
  const results = [...savedStories].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).filter((story) => `${story.title} ${story.usedWords.map((item) => `${item.originalWord} ${words.find((word) => word.id === item.wordId)?.meaning ?? ''}`).join(' ')}`.toLocaleLowerCase().includes(query))
  if (!results.length) {
    const empty = document.createElement('p'); empty.className = 'story-empty'; empty.textContent = savedStories.length ? '검색 결과가 없어요.' : '아직 저장한 이야기가 없어요.'; storyListContainer.replaceChildren(empty); return
  }
  storyListContainer.replaceChildren(...results.map((story) => {
    const card = document.createElement('article'); card.className = 'story-list-item'
    const open = document.createElement('button'); open.className = 'story-list-open'; open.type = 'button'
    const title = document.createElement('strong'); title.textContent = story.title
    const meta = document.createElement('span'); meta.textContent = `${storyGenreLabels[story.genre]} · ${storyDifficultyLabels[story.difficulty]} · ${new Date(story.createdAt).toLocaleDateString('ko-KR')} · ${story.selectedWordIds.length}개 단어`
    open.append(title, meta); open.addEventListener('click', () => { currentStory = story; currentStorySaved = true; currentStoryReturn = 'list'; renderStoryReader(story) })
    const remove = document.createElement('button'); remove.className = 'story-delete'; remove.type = 'button'; remove.textContent = '삭제'
    remove.addEventListener('click', () => {
      if (!window.confirm(`“${story.title}” 이야기를 삭제할까요?`)) return
      savedStories = savedStories.filter((item) => item.id !== story.id)
      try { persistStories(savedStories); renderStoryList() } catch { $('#status').textContent = '이야기를 삭제하지 못했어요.' }
    })
    card.append(open, remove); return card
  }))
}

function saveCurrentStory() {
  if (!currentStory || currentStorySaved) return
  try { savedStories = [currentStory, ...savedStories]; persistStories(savedStories); currentStorySaved = true; renderStoryReader(currentStory) }
  catch { $('#story-save-status').textContent = '이야기를 저장하지 못했어요. 저장 공간을 확인해 주세요.' }
}

function regenerateCurrentStory() {
  if (!currentStory) return
  selectedStoryWordIds = new Set(currentStory.selectedWordIds);
  ($('#story-genre') as HTMLSelectElement).value = currentStory.genre;
  ($('#story-difficulty') as HTMLSelectElement).value = currentStory.difficulty;
  ($('#story-length') as HTMLSelectElement).value = currentStory.length
  currentStory = null; currentStorySaved = false; renderSelectedStoryWords(); showStoryTab('create'); void generateStory()
}

function backFromStoryReader() {
  if (currentStoryReturn === 'list') showStoryTab('list')
  else showStoryTab('create')
}

function renderJpopArtistOptions() {
  const artistSelect = $('#jpop-artist') as HTMLSelectElement
  const artists = [...new Set(jpopSongs.map((song) => song.artist))].sort((a, b) => a.localeCompare(b, 'ja'))
  artistSelect.replaceChildren(new Option('가수를 선택해 주세요', ''), ...artists.map((artist) => new Option(artist, artist)))
  $('#jpop-song-count').textContent = `${artists.length}명 · ${jpopSongs.length}곡`
}

function renderJpopSongOptions() {
  const artist = ($('#jpop-artist') as HTMLSelectElement).value
  const songSelect = $('#jpop-song') as HTMLSelectElement
  const songs = jpopSongs.filter((song) => song.artist === artist)
  songSelect.replaceChildren(new Option(artist ? '노래를 선택해 주세요' : '먼저 가수를 선택해 주세요', ''), ...songs.map((song) => new Option(song.title, song.id)))
  songSelect.disabled = songs.length === 0
  $('#jpop-song-count').textContent = artist ? `${artist} · ${songs.length}곡` : `${new Set(jpopSongs.map((song) => song.artist)).size}명 · ${jpopSongs.length}곡`
  jpopLyricsPanel.hidden = true
}

function renderJpopLyrics() {
  const song = jpopSongs.find((item) => item.id === ($('#jpop-song') as HTMLSelectElement).value)
  if (!song) { jpopLyricsPanel.hidden = true; return }
  $('#jpop-lyrics-artist').textContent = song.artist
  $('#jpop-lyrics-title').textContent = song.title
  $('#jpop-lyrics').textContent = song.lyrics.join('\n')
  jpopLyricsPanel.hidden = false
}

function showJpopPage() {
  home.hidden = true; study.hidden = true; quiz.hidden = true; scopeView.hidden = true; settingsView.hidden = true; storyView.hidden = true; radioView.hidden = true; scriptView.hidden = true; achievementsView.hidden = true; scripts.stop(); jpopView.hidden = false
  $('#jpop-status').textContent = jpopSongs.length ? '' : '표시할 가사가 없어요. 데이터 파일을 확인해 주세요.'
  renderJpopArtistOptions(); renderJpopSongOptions(); setActiveNav('nav-home')
}

function getDailySession(date = new Date()): DailySession {
  return dailySessions[localDateKey(date)] ?? { wordIds: [], completedIds: [] }
}

/** 하루에 학습한 단어 수(문형 제외). */
function learnedCount(session?: DailySession) {
  return session ? new Set(session.completedIds.filter((id) => id < PATTERN_ID_BASE && session.wordIds.includes(id))).size : 0
}

/** 하루에 학습한 문형 수. */
function patternLearnedCount(session?: DailySession) {
  return session ? new Set(session.completedIds.filter((id) => id >= PATTERN_ID_BASE && session.wordIds.includes(id))).size : 0
}

/** 단어를 학습(어려움/좋음/쉬움 표시)할 때마다 오늘 학습한 단어로 기록한다. 같은 단어는 하루에 한 번만 센다. */
function recordLearnedWord(wordId: number) {
  const key = localDateKey()
  const session = dailySessions[key] ?? { wordIds: [], completedIds: [] }
  if (!session.wordIds.includes(wordId)) session.wordIds.push(wordId)
  if (!session.completedIds.includes(wordId)) session.completedIds.push(wordId)
  dailySessions[key] = session
  saveDailySessions()
  if (wordId >= PATTERN_ID_BASE) {
    if (patternLearnedCount(session) >= PATTERN_GOAL) claimDailyMission('patternMissionDays', PATTERN_XP)
  } else if (learnedCount(session) >= WORD_GOAL) claimDailyMission('wordMissionDays', GOAL_XP)
}

function renderDailyProgress() {
  $('#today-tile-copy').textContent = `오늘 ${learnedCount(getDailySession())}개 학습`
  $('#pattern-tile-copy').textContent = `오늘 ${patternLearnedCount(getDailySession())}개 학습`
}

function renderMonthlyCalendar() {
  const today = new Date()
  const year = calendarMonth.getFullYear(); const month = calendarMonth.getMonth()
  $('#calendar-title').textContent = calendarMonth.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long' })
  ;($('#calendar-next') as HTMLButtonElement).disabled = year === today.getFullYear() && month >= today.getMonth()
  const blanks: HTMLElement[] = Array.from({ length: new Date(year, month, 1).getDay() }, () => {
    const blank = document.createElement('span'); blank.className = 'calendar-blank'; blank.setAttribute('aria-hidden', 'true'); return blank
  })
  const days = new Date(year, month + 1, 0).getDate()
  let monthTotal = 0
  const cells = Array.from({ length: days }, (_, index) => {
    const date = new Date(year, month, index + 1)
    const count = learnedCount(dailySessions[localDateKey(date)])
    monthTotal += count
    const isToday = localDateKey(date) === localDateKey(today)
    const cell = document.createElement('div')
    cell.className = `calendar-day${isToday ? ' is-today' : ''}${count >= WORD_GOAL ? ' is-complete' : count > 0 ? ' is-partial' : ''}${date.getDay() === 0 ? ' is-sunday' : date.getDay() === 6 ? ' is-saturday' : ''}`
    cell.setAttribute('aria-label', `${month + 1}월 ${index + 1}일${isToday ? ', 오늘' : ''}: ${count}개 학습`)
    cell.innerHTML = `<span>${index + 1}</span><small>${count || ''}</small>`
    return cell
  })
  $('#month-total').textContent = `총 ${monthTotal}개`
  dailyCalendarGrid.replaceChildren(...blanks, ...cells)
}

function showHomeSubview(view: 'quiz' | 'games' | 'review' | 'listening' | 'exam' | 'stats' | 'puzzle' | 'yacht' | 'mines' | 'ox' | 'rollbust' | 'pokersq') {
  homeMenu.hidden = true
  homeGoal.hidden = true
  jlptDday.hidden = true
  learningDashboard.hidden = view !== 'stats'
  homeSubview.hidden = false
  quizModes.hidden = view !== 'quiz'
  gameModes.hidden = view !== 'games'
  puzzlePanel.hidden = view !== 'puzzle'
  yachtPanel.hidden = view !== 'yacht'
  minesPanel.hidden = view !== 'mines'
  oxPanel.hidden = view !== 'ox'
  rbPanel.hidden = view !== 'rollbust'
  psPanel.hidden = view !== 'pokersq'
  if (view !== 'ox') stopOxTimer()
  $('#subview-back').hidden = view === 'puzzle' || view === 'yacht' || view === 'mines' || view === 'ox' || view === 'rollbust' || view === 'pokersq' // 게임 화면은 자체 '← 게임/퍼즐' 버튼을 쓴다
  reviewModes.hidden = view !== 'review'
  listeningModes.hidden = view !== 'listening'
  examPanel.hidden = view !== 'exam'
  if (view === 'exam') renderExamPanel()
}

function renderCard() {
  const word = deck[cardIndex]
  const hasCards = Boolean(word)
  $('#card-shell').toggleAttribute('hidden', !hasCards)
  document.querySelector('.study-tools')!.toggleAttribute('hidden', !hasCards)
  document.querySelector('.mark-controls')!.toggleAttribute('hidden', !hasCards || !meaningSeen)
  emptyState.toggleAttribute('hidden', hasCards)
  if (!word) {
    $('#empty-title').textContent = deck.length ? '이번 세션을 마쳤어요' : studyMode === 'star' ? '필수 암기할 항목이 없어요' : studyMode === 'pattern' ? '새로 학습할 문형이 없어요' : studyMode === 'today' ? '새로 학습할 단어가 없어요' : '복습할 단어가 없어요'
    $('#empty-message').textContent = deck.length
      ? '좋아요! 다음에 다시 만나요.'
      : studyMode === 'star' ? '카드 아래의 별을 눌러 필수 암기로 표시하거나, 학습 범위 탭에서 외울 별 개수가 선택돼 있는지 확인해 주세요.' : studyMode === 'pattern' ? '학습 범위의 문형을 모두 학습했거나 선택된 문형이 없어요. 학습 범위를 확인해 주세요.' : studyMode === 'today' ? '학습 범위의 단어를 모두 학습했어요. 복습할 단어는 복습 세션에서 만날 수 있어요.' : studyMode === 'review' ? '아직 복습 시간이 된 단어가 없어요.' : '아직 어려움으로 표시한 단어가 없어요.'
    return
  }
  $('#counter').textContent = studyMode === 'pattern' ? `오늘 ${patternLearnedCount(getDailySession())}개 학습` : studyMode === 'today' ? `오늘 ${learnedCount(getDailySession())}개 학습` : `${String(cardIndex + 1).padStart(2, '0')} / ${deck.length}`
  $('#group-label').textContent = studyMode === 'pattern' ? `남은 문형 ${deck.length - cardIndex}개` : studyMode === 'today' ? `남은 단어 ${deck.length - cardIndex}개` : studyMode === 'review' ? '스마트 복습' : studyMode === 'star' ? `필수 암기 · 남은 ${deck.length - cardIndex}개` : '취약 단어'
  $('#word').textContent = word.word
  fitWordToCard()
  $('#reading').textContent = word.reading
  $('#reading').toggleAttribute('hidden', !revealed)
  $('#back-origin').textContent = `${word.source} · ${word.category || '분류 미지정'}`
  $('#back-pos').textContent = word.partOfSpeech
  $('#back-word').textContent = word.word
  $('#back-reading').textContent = word.reading
  $('#meaning').textContent = word.meaning
  $('#part-of-speech').textContent = word.partOfSpeech
  $('#word-origin').textContent = `${word.source} · ${word.category || '분류 미지정'}`
  renderStarRating($('#card-stars'), word)
  $('#card-stars').toggleAttribute('hidden', !meaningSeen || !revealed) // 뜻 면(뒷면)에서만 별점을 보여 준다
  const importanceLabel = word.importance ? `중요도 ${word.importance}` : ''
  const importance = $('#importance')
  importance.textContent = importanceLabel
  const importanceLevel = (word.importance ?? 0) >= 10 ? 'high' : (word.importance ?? 0) >= 5 ? 'medium' : 'low'
  importance.className = `importance${word.importance ? ` importance-${importanceLevel}` : ''}`
  importance.toggleAttribute('hidden', !importanceLabel)
  flashcard.classList.toggle('is-revealed', revealed)
  flashcard.setAttribute('aria-expanded', String(revealed))
  flashcard.setAttribute('aria-label', `${word.word}, ${revealed ? '뜻이 표시됨' : '눌러서 뜻 보기'}`)
  examplesPanel.toggleAttribute('hidden', !examplesVisible)
  const examplesToggle = $('#toggle-examples') as HTMLButtonElement
  examplesToggle.setAttribute('aria-expanded', String(examplesVisible))
  examplesToggle.textContent = examplesVisible ? '☰ 예문 숨기기' : meaningSeen ? '☰ 예문과 해석' : '☰ 예문 보기'
  const examples = examplesById.get(word.id) ?? []
  $('#examples-count').textContent = `${examples.length}개`
  examplesList.replaceChildren(...examples.map((item) => {
    const li = document.createElement('li')
    const jp = document.createElement('p'); jp.className = 'example-jp'
    appendHighlightedExample(jp, item, word)
    upgradeExampleReading(jp, item, word)
    const actions = document.createElement('div'); actions.className = 'example-actions'
    const speak = document.createElement('button'); speak.type = 'button'; speak.className = 'example-action'; speak.textContent = '🔊 읽기'
    speak.addEventListener('click', () => speakJapaneseText(speakableExample(item.example)))
    const translation = document.createElement('p'); translation.className = 'example-ko'; translation.textContent = item.meaning; translation.hidden = !meaningSeen
    const translate = document.createElement('button'); translate.type = 'button'; translate.className = 'example-action'; translate.textContent = meaningSeen ? '번역 숨기기' : '번역 보기'; translate.setAttribute('aria-expanded', String(meaningSeen))
    translate.hidden = !meaningSeen // 카드를 뒤집어 뜻을 보기 전에는 해석(번역)을 볼 수 없다
    translate.addEventListener('click', () => {
      translation.hidden = !translation.hidden
      translate.textContent = translation.hidden ? '번역 보기' : '번역 숨기기'
      translate.setAttribute('aria-expanded', String(!translation.hidden))
    })
    actions.append(speak, translate)
    li.append(jp, actions, translation)
    return li
  }))
}

function fitWordToCard() {
  const word = $('#word') as HTMLElement
  if (!word.textContent) return
  word.style.fontSize = ''
  const style = getComputedStyle(word)
  const baseSize = Number.parseFloat(style.fontSize) || 92
  const maxWidth = Math.max(48, (word.parentElement?.clientWidth ?? word.clientWidth) - 12)
  const context = document.createElement('canvas').getContext('2d')
  if (!context) return
  context.font = `${style.fontWeight} ${baseSize}px ${style.fontFamily}`
  const measuredWidth = context.measureText(word.textContent).width
  if (measuredWidth > maxWidth) word.style.fontSize = `${Math.max(24, baseSize * maxWidth / measuredWidth)}px`
}

function speakJapaneseText(text: string) {
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'ja-JP'
  utterance.rate = 0.9
  window.speechSynthesis.speak(utterance)
}

/** 예문을 읽어 줄 때는 앞의 [일상 생활] 같은 분류 표시와 요미가나 주석을 뺀다. */
function speakableExample(text: string) {
  return hideReadingAnnotations(text).replace(/^\s*\[[^\]]*\]\s*/, '')
}

type ReadingMark = { start: number; end: number; reading: string }

/**
 * 예문의 `표기(요미가나)` 주석을 떼어 낸 본문과, 요미가나를 달 자리(본문 기준 위치)를 돌려준다.
 * 본문은 hideReadingAnnotations 와 같아서 문형의 강조 위치(spans)가 그대로 맞는다.
 */
function splitReadingAnnotations(raw: string, word: Word): { text: string; marks: ReadingMark[] } {
  const marks: ReadingMark[] = []
  let text = ''
  let last = 0
  const separators = /[\s、。！？「」『』（）()[\]]/
  for (const match of raw.matchAll(/[（(]([ぁ-ゖァ-ヺー・]+)[）)]/g)) {
    text += raw.slice(last, match.index)
    last = match.index + match[0].length
    const baseEnd = text.trimEnd().length
    let baseStart = baseEnd
    if (!isPattern(word) && word.word && text.slice(0, baseEnd).endsWith(word.word)) baseStart = baseEnd - word.word.length
    else while (baseStart > 0 && !separators.test(text[baseStart - 1]) && baseEnd - baseStart <= 12) baseStart -= 1
    const base = text.slice(baseStart, baseEnd)
    // 한자가 없거나(あ・ア), 읽기가 표기와 같은 말은 요미가나를 달지 않는다. 너무 길게 잡힌 표기도 건너뛴다.
    if (base && base.length <= 12 && hasKanji(base) && katakanaToHiragana(base) !== match[1]) marks.push({ start: baseStart, end: baseEnd, reading: match[1] })
  }
  return { text: text + raw.slice(last), marks }
}

/** 예문을 그리면서 단어(문형은 계산해 둔 위치)를 강조한다. 설정을 켜면 한자 위에 요미가나(ruby)를 단다. */
function appendHighlightedExample(parent: HTMLElement, item: Example, word: Word, fullMarks?: ReadingMark[]) {
  const { text, marks: dataMarks } = settings.showExampleReading ? splitReadingAnnotations(item.example, word) : { text: hideReadingAnnotations(item.example), marks: [] as ReadingMark[] }
  const ranges: number[][] = []
  if (item.spans?.length) ranges.push(...item.spans)
  else if (!isPattern(word) && word.word) {
    for (let found = text.indexOf(word.word); found >= 0; found = text.indexOf(word.word, found + word.word.length)) ranges.push([found, found + word.word.length])
  }
  const marks = fullMarks ?? dataMarks
  parent.classList.toggle('has-ruby', marks.length > 0)
  const highlighted = (start: number, end: number) => ranges.some(([from, to]) => from < end && to > start)
  const emit = (start: number, end: number, reading?: string) => {
    if (start >= end) return
    const content = text.slice(start, end)
    const strong = highlighted(start, end)
    if (reading) {
      const ruby = document.createElement('ruby')
      ruby.append(document.createTextNode(content))
      const rt = document.createElement('rt'); rt.textContent = reading; ruby.append(rt)
      if (strong) { const wrap = document.createElement('strong'); wrap.className = 'example-word-highlight'; wrap.append(ruby); parent.append(wrap) } else parent.append(ruby)
    } else if (strong) {
      const mark = document.createElement('strong'); mark.className = 'example-word-highlight'; mark.textContent = content; parent.append(mark)
    } else parent.append(document.createTextNode(content))
  }
  // 요미가나가 달리는 말은 쪼개지 않고, 그 밖의 글자는 강조 범위를 경계로 나눠서 그린다.
  const cuts = new Set<number>([0, text.length])
  for (const [from, to] of ranges) { cuts.add(Math.max(0, from)); cuts.add(Math.min(text.length, to)) }
  const sorted = [...cuts].sort((a, b) => a - b)
  let cursor = 0
  const plain = (limit: number) => { for (const cut of sorted) if (cut > cursor && cut <= limit) { emit(cursor, cut); cursor = cut } ; emit(cursor, limit); cursor = Math.max(cursor, limit) }
  for (const mark of marks) {
    if (mark.start < cursor) continue
    plain(mark.start)
    emit(mark.start, mark.end, mark.reading)
    cursor = mark.end
  }
  plain(text.length)
}

const exampleRubyCache = new Map<string, ReadingMark[]>() // 예문 본문 → 요미가나 자리 (본문 기준 위치)

/** 형태소 분석으로 예문 전체의 한자에 요미가나를 단다. 분석기를 못 불러오거나 결과가 어긋나면 null (데이터의 요미가나만 쓴다). */
async function fullExampleMarks(text: string): Promise<ReadingMark[] | null> {
  const prefix = /^\s*\[[^\]]*\]\s*/.exec(text)?.[0] ?? '' // 앞의 [일상 생활] 같은 분류 표시는 분석하지 않는다
  const body = text.slice(prefix.length)
  if (!hasKanji(body)) return []
  let marks = exampleRubyCache.get(body)
  if (!marks) {
    try {
      const segments = parseRuby(await buildRubyMarkupAsync(body, await loadAsyncTokenizer()))
      marks = []
      let position = 0
      for (const segment of segments) { const end = position + segment.text.length; if (segment.ruby) marks.push({ start: position, end, reading: segment.ruby }); position = end }
    } catch { return null }
    if (marks.length === 0) return null // 분석 결과가 문장과 어긋나 표기가 빠진 경우
    exampleRubyCache.set(body, marks)
  }
  return marks.map((mark) => ({ ...mark, start: mark.start + prefix.length, end: mark.end + prefix.length }))
}

/** 설정이 켜져 있으면 먼저 데이터의 요미가나로 그려 두고, 분석이 끝나면 예문 전체에 요미가나를 단 모습으로 바꾼다. */
function upgradeExampleReading(parent: HTMLElement, item: Example, word: Word) {
  if (!settings.showExampleReading) return
  void fullExampleMarks(hideReadingAnnotations(item.example)).then((marks) => {
    if (!marks || !parent.isConnected || !settings.showExampleReading) return
    parent.replaceChildren()
    appendHighlightedExample(parent, item, word, marks)
  })
}

function hideReadingAnnotations(text: string) {
  return text.replace(/[（(][ぁ-ゖァ-ヺー・]+[）)]/g, '')
}

const TILDE_PATTERN = /[～~〜]/
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// 예문 속 `표기(요미가나)`에서 표기 부분. 예문에는 정답 단어만 요미가나가 달려 있다.
const ANNOTATED_TOKEN = /[^\s（()）「」『』、。…]+(?=[（(][ぁ-ゖァ-ヺー・]+[）)])/g

/** 문맥구성 문제: 예문에서 정답 단어를 ＿＿＿＿로 가린다.
 *  - ～가 붙은 단어는 ～를 떼고, ～로 나뉜 각 부분(たとえ～ても → たとえ / ても)을 따로 찾는다.
 *  - 읽기의 (と)·(な) 같은 괄호 표기는 떼고, 'A・B' 꼴의 여러 표기는 각각 찾는다.
 *  - 위 방법으로 못 찾으면(な형용사·활용형·복합동사 등 예문 요미가나가 사전형과 다른 경우), 예문에서 요미가나가 달린 단어가 하나뿐일 때 그 단어를 가린다. */
function blankAnswerInExample(answer: Word, example: string): string {
  const blank = '＿＿＿＿'
  const hasTilde = TILDE_PATTERN.test(answer.word) || TILDE_PATTERN.test(answer.reading)
  const splitParts = (text: string) => text.replace(/[（(][^）)]*[）)]/g, '').split(hasTilde ? /[～~〜・、]/ : /[・、]/).map((part) => part.trim()).filter(Boolean)
  // 1) 예문의 `표기(요미가나)` 꼴에서 요미가나가 정답의 읽기와 같은 표기를 찾아 가린다.
  let redacted = example
  for (const reading of splitParts(answer.reading)) {
    redacted = redacted.replace(new RegExp(`[一-龯々ぁ-ゖァ-ヺー]+(?=\\(${escapeRegExp(reading)}\\))`), blank)
  }
  if (redacted.includes(blank)) return redacted
  // 2) 요미가나가 활용형·접미 형태로 달린 경우: 요미가나가 달린 단어가 하나뿐이면 그것이 정답이다. (～ 단어는 부분만 가려야 하므로 제외)
  if (!hasTilde) {
    const tokens = example.match(ANNOTATED_TOKEN) ?? []
    if (tokens.length === 1) return example.replace(tokens[0], blank)
  }
  // 3) 요미가나 표기가 없는 예문은 단어 표기 자체를 찾아 가린다.
  for (const part of splitParts(answer.word)) redacted = redacted.replace(part, blank)
  return redacted
}

function buildStudyDeck(scopedWords: Word[]): Word[] {
  // 아직 학습하지 않은 단어를 랜덤으로 보여 주고, 복습 시간이 된 단어(어려움 10분·좋음 1일·쉬움 7일 후)를 사이사이에 끼워 넣는다.
  const fresh = shuffled(scopedWords.filter((word) => !marks[word.id]))
  const due = shuffled(scopedWords.filter(isDue))
  const result: Word[] = []
  let next = 0
  fresh.forEach((word, index) => {
    if (index % 2 === 1 && next < due.length) result.push(due[next++])
    result.push(word)
  })
  result.push(...due.slice(next))
  return result
}

/** 학습 중에 복습 시간이 된 단어(예: 10분이 지난 '어려움')를 바로 다음 카드로 끼워 넣는다. */
function injectDueWords() {
  if (studyMode !== 'today' && studyMode !== 'pattern') return
  const queued = new Set(deck.slice(cardIndex).map((word) => word.id))
  const due = shuffled((studyMode === 'pattern' ? getScopedPatterns() : getScopedWords()).filter((word) => isDue(word) && !queued.has(word.id)))
  if (due.length) deck.splice(cardIndex, 0, ...due)
}

function startStudy(mode: StudyMode = 'today') {
  studyMode = mode
  $('#back-home').textContent = mode === 'review' || mode === 'weak' || mode === 'star' ? '← 복습 세션' : '← 메인 메뉴'
  if (mode === 'star') {
    deck = shuffled(starredItems())
  } else {
    const scopedWords = mode === 'pattern' ? getScopedPatterns() : getScopedWords()
    if (mode === 'today' || mode === 'pattern') {
      deck = buildStudyDeck(scopedWords)
    } else {
      const pool = scopedWords.filter(mode === 'review' ? isDue : isWeak)
      deck = shuffled(pool).slice(0, 20)
    }
  }
  cardIndex = 0
  revealed = false; meaningSeen = false; examplesVisible = settings.autoShowExamples
  home.hidden = true; quiz.hidden = true; study.hidden = false
  $('#study-heading').textContent = mode === 'today' ? '단어 학습' : mode === 'pattern' ? '문형 학습' : mode === 'review' ? '스마트 복습' : mode === 'star' ? '필수 암기' : '취약 단어 복습'
  renderCard()
  if (deck[0] && settings.autoPlayWord) speakJapaneseText(wordSpeech(deck[0]))
}

function containsKanji(word: Word) { return /\p{Script=Han}/u.test(word.word) }

/** 퀴즈 모드별로 출제할 수 있는 단어(문형) 목록. 알맞은 문형 찾기는 예문에서 문형 위치를 찾은 문형만 나온다. */
function quizPool(mode: QuizMode): Word[] {
  if (mode === 'order') return [] // 어순 배열은 예문을 직접 뽑는다(orderSentences)
  if (mode === 'pattern1') return getScopedPatterns()
  if (mode === 'pattern2') return getScopedPatterns().filter((pattern) => examplesById.get(pattern.id)?.[0]?.spans?.length)
  const scopedWords = getScopedWords()
  return mode === 'kanjiReading' || mode === 'kanjiWriting' ? scopedWords.filter(containsKanji) : mode === 'context' ? scopedWords.filter((word) => (examplesById.get(word.id) ?? []).length > 0) : scopedWords
}

function isVerb(word: Word) { return VERB_POS.includes(word.partOfSpeech) }

/** 같은 품사인지 비교하기 위한 묶음. 동사와 복합동사는 모두 '동사'로 본다. */
function partOfSpeechGroup(word: Word) { return isVerb(word) ? VERB_POS[0] : word.partOfSpeech }

/** 읽기(없으면 표기)의 마지막 글자. 동사의 어미(る·う·く…)를 비교할 때 쓴다. */
function lastKana(word: Word) { return Array.from((word.reading || word.word).trim()).pop() ?? '' }

/**
 * 오답 보기로 쓸 수 있는지: 모든 퀴즈에서 정답과 같은 품사여야 한다. 동사의 어미 제약(읽기의 마지막 글자까지 같아야 함,
 * 예: 정답이 くる 이면 る로 끝나는 동사만)은 '한자 읽기·표기 공략'에만 적용한다. 문형은 문형끼리만 비교한다.
 */
function fitsAnswerKind(answer: Word, candidate: Word, mode: QuizMode) {
  if (isPattern(answer) || isPattern(candidate)) return isPattern(answer) === isPattern(candidate)
  if (partOfSpeechGroup(candidate) !== partOfSpeechGroup(answer)) return false
  if (mode !== 'kanjiReading' && mode !== 'kanjiWriting') return true
  return !isVerb(answer) || lastKana(candidate) === lastKana(answer)
}

function makeQuestions(mode: QuizMode, questionCount: number): Question[] {
  const poolWords = quizPool(mode)
  const made: Question[] = []
  // 같은 품사(한자 읽기·표기 공략의 동사는 같은 어미)의 보기를 4개 채울 수 없는 단어는 건너뛰고, 다음 후보로 문제 수를 채운다.
  for (const answer of shuffled(poolWords)) {
    if (made.length >= questionCount) break
    const examples = examplesById.get(answer.id) ?? []
    const example = mode === 'context' ? shuffled(examples)[0] : mode === 'pattern2' ? examples[0] : undefined
    if ((mode === 'context' || mode === 'pattern2') && !example) continue
    const answerLabel = quizOptionLabel(answer, mode)
    // 문형은 같은 분류·같은 형태(～로 시작하는지)의 문형을 우선 오답 보기로 써서 너무 쉬운 문제가 되지 않게 한다.
    const core = (word: Word) => word.word.replace(/\([^)]*\)|お\/ご|[～\s]/g, '')
    const overlaps = (word: Word) => isPattern(word) && core(word).length >= 2 && core(answer).length >= 2 && (core(word).includes(core(answer)) || core(answer).includes(core(word)))
    const similarity = (word: Word) => isPattern(word) ? Number(word.category !== answer.category) + 2 * Number(word.word.startsWith('～') !== answer.word.startsWith('～')) : 0
    const candidates = poolWords.filter((word) => word.id !== answer.id && fitsAnswerKind(answer, word, mode) && quizOptionLabel(word, mode) !== answerLabel && (!isPattern(word) || word.word !== answer.word) && !overlaps(word))
    const distractors = shuffled(candidates).sort((a, b) => similarity(a) - similarity(b)).filter((word, index, options) => options.findIndex((candidate) => quizOptionLabel(candidate, mode) === quizOptionLabel(word, mode)) === index).slice(0, 4)
    if (distractors.length === 4) made.push({ answer, options: shuffled([answer, ...distractors]), example })
  }
  return made
}

/** 어순 배열 퀴즈에 쓸 예문(현재 학습 범위의 단어·문형 예문, 8~60자). */
function orderSentences() {
  const seen = new Set<string>()
  const result: Array<{ sentence: string; meaning: string }> = []
  for (const owner of [...getScopedWords(), ...getScopedPatterns()]) {
    for (const item of examplesById.get(owner.id) ?? []) {
      const sentence = cleanSentence(item.example)
      const length = Array.from(sentence).length
      if (length < 8 || length > 60 || seen.has(sentence)) continue
      seen.add(sentence); result.push({ sentence, meaning: item.meaning })
    }
  }
  return result
}

let orderIdSeed = -1
function chunkAsWord(text: string): Word {
  return { id: orderIdSeed--, word: text, reading: '', meaning: '', partOfSpeech: '', source: '', category: '', importance: null }
}

async function makeOrderQuestions(count: number): Promise<Question[]> {
  const tokenizer = await loadAsyncTokenizer()
  const made: Question[] = []
  for (const { sentence, meaning } of shuffled(orderSentences())) {
    if (made.length >= count) break
    let puzzle: OrderPuzzle | null = null
    try { puzzle = makeOrderPuzzle(splitBunsetsu(await tokenizer.tokenize(sentence))) } catch { continue }
    if (!puzzle) continue
    const options = puzzle.chunks.map(chunkAsWord)
    made.push({ answer: options[puzzle.star], options: shuffled(options), order: { puzzle, meaning, sentence }, mode: 'order' })
  }
  return made
}

let orderStarting = false
async function startOrderQuiz() {
  if (orderStarting) return
  if (orderSentences().length < 10) { $('#status').textContent = '어순 배열을 시작하려면 현재 학습 범위에 출제 가능한 예문이 10개 이상 필요해요.'; return }
  orderStarting = true
  $('#status').textContent = '어절 분석기를 준비하는 중이에요. 처음에는 몇 초 걸릴 수 있어요…'
  try {
    const nextQuestions = await makeOrderQuestions(settings.quizCounts.order)
    if (nextQuestions.length < 10) { $('#status').textContent = '현재 학습 범위에서 어순 배열 문제를 10개 이상 만들 수 없어요. 학습 범위를 넓혀 주세요.'; return }
    $('#status').textContent = ''
    examMode = false; examRunning = false
    quizFullScope = isFullScope('order')
    quizMode = 'order'; questions = nextQuestions; answers = Array(questions.length).fill(null); quizChecked = Array(questions.length).fill(false); quizIndex = 0; quizDone = false; quizResultProcessed = false; quizXpChange = 0; quizBaseXp = 0; quizGradeBonus = 0
    home.hidden = true; study.hidden = true; quiz.hidden = false
    renderQuiz(true)
  } catch {
    $('#status').textContent = '어절 분석기를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'
  } finally { orderStarting = false }
}

function startQuiz(mode: QuizMode) {
  const available = quizPool(mode).length
  const subject = mode === 'pattern1' || mode === 'pattern2' ? '문형' : '단어'
  if (available < 10) { $('#status').textContent = `퀴즈를 시작하려면 현재 학습 범위에 출제 가능한 ${subject}이(가) 10개 이상 필요해요.`; return }
  const nextQuestions = makeQuestions(mode, Math.min(settings.quizCounts[mode], available))
  if (nextQuestions.length < 10) { $('#status').textContent = '현재 학습 범위에서 5지선다 문제를 10개 이상 만들 수 없어요. 학습 범위를 넓혀 주세요.'; return }
  examMode = false; examRunning = false
  quizFullScope = isFullScope(mode)
  quizMode = mode; questions = nextQuestions; answers = Array(questions.length).fill(null); quizChecked = Array(questions.length).fill(false); quizIndex = 0; quizDone = false; quizResultProcessed = false; quizXpChange = 0; quizBaseXp = 0; quizGradeBonus = 0
  home.hidden = true; study.hidden = true; quiz.hidden = false
  renderQuiz(true)
}

function speakQuizQuestion() {
  const question = questions[quizIndex]
  if (!question || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(wordSpeech(question.answer))
  utterance.lang = 'ja-JP'
  window.speechSynthesis.speak(utterance)
}

function renderQuiz(announceListening = false) {
  quizPlay.toggleAttribute('hidden', quizDone); quizResult.toggleAttribute('hidden', !quizDone)
  ;($('#quiz-retry') as HTMLButtonElement).hidden = examMode
  if (quizDone) {
    const correct = questions.reduce((sum, q, i) => sum + Number(answers[i] === q.answer.id), 0)
    const score = Math.round(correct / questions.length * 100)
    const grade = score === 100 ? 'S' : score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : 'Fail'
    if (examMode) { renderExamResult(); return }
    if (!quizResultProcessed) {
      const xpBefore = gameState.totalXp
      const multiplier = quizMode === 'context' ? 2 : 1
      quizBaseXp = (correct - (questions.length - correct)) * multiplier
      const bonusRate = grade === 'S' ? 1 : grade === 'A' ? 0.5 : 0
      quizGradeBonus = Math.floor(Math.max(0, quizBaseXp) * bonusRate)
      awardXp(quizBaseXp + quizGradeBonus)
      const today = localDateKey()
      gameState.quizAnswersByDay[today] = (gameState.quizAnswersByDay[today] ?? 0) + questions.length
      saveGameState()
      if (gameState.quizAnswersByDay[today] >= QUIZ_GOAL) claimDailyMission('quizMissionDays', GOAL_XP)
      quizXpChange = gameState.totalXp - xpBefore
      saveQuizResult(); quizResultProcessed = true; renderDashboard()
      checkQuizAchievements(quizMode, questions.length, score, quizFullScope)
    }
    const gradeMessages: Record<string, string> = {
      S: '완벽해요! 모든 문제를 맞혔어요. 지금 실력이 정말 탄탄해요!',
      A: '아주 훌륭해요! 거의 완벽한 결과예요. 이 흐름을 이어가 봐요.',
      B: '잘하고 있어요! 틀린 문제를 복습하면 한 단계 더 올라갈 수 있어요.',
      C: '꾸준히 풀어낸 점이 좋아요. 틀린 단어를 다시 익히고 도전해 봐요.',
      Fail: '이번엔 아쉬웠지만 괜찮아요. 오답을 차근차근 복습하면 다음엔 더 잘할 수 있어요.',
    }
    const scoreLabel = document.createElement('span'); scoreLabel.textContent = `${score}점`
    const correctLabel = document.createElement('small'); correctLabel.textContent = `(${correct}/${questions.length})`
    $('#quiz-score').replaceChildren(scoreLabel, correctLabel)
    $('#quiz-grade').textContent = `${grade} 등급`
    $('#quiz-xp').textContent = quizXpChange > 0 ? `경험치 +${quizXpChange} XP 획득` : quizXpChange < 0 ? `경험치 ${quizXpChange} XP` : '경험치 변동 없음 · 0 XP'
    const baseXpText = quizBaseXp > 0 ? `+${quizBaseXp}` : String(quizBaseXp)
    const bonusXpText = quizGradeBonus > 0 ? `+${quizGradeBonus}` : '0'
    $('#quiz-xp-detail').textContent = `퀴즈 XP ${baseXpText} · 등급 보너스 ${bonusXpText} XP${quizMode === 'context' ? ' · 고난이도 2배 적용' : ''}`
    $('#quiz-message').textContent = gradeMessages[grade]
    const missed = questions.flatMap((q, i) => answers[i] === q.answer.id ? [] : [{ q, selected: q.options.find((w) => w.id === answers[i]) }])
    const review = $('#quiz-review')
  review.replaceChildren(...(missed.length ? missed.map(({ q, selected }) => {
      const item = document.createElement('article'); item.className = 'review-item'
      const title = document.createElement('strong'); title.textContent = q.order ? q.order.sentence : q.answer.reading ? `${q.answer.word} (${q.answer.reading})` : q.answer.word
      const your = document.createElement('p'); your.textContent = `내 답: ${selected ? quizOptionLabel(selected, q.mode ?? quizMode) : '선택하지 않음'}`
      const correctAnswer = document.createElement('p'); correctAnswer.textContent = `정답: ${quizOptionLabel(q.answer, q.mode ?? quizMode)}`
      item.append(title, your, correctAnswer); return item
    }) : [Object.assign(document.createElement('p'), { className: 'perfect-message', textContent: '모두 맞혔어요! 멋져요 ✦' })]))
    return
  }
  const question = questions[quizIndex]
  if (!question) return
  const mode = question.mode ?? quizMode
  const exam = examMode && examRunning
  const title: Record<QuizMode, string> = { meaning: '뜻 고르기', word: '단어 고르기', listening: '듣기 퀴즈', kanjiReading: '한자 읽기', kanjiWriting: '표기 공략', context: '문맥구성', pattern1: '문형 뜻 찾기', pattern2: '알맞은 문형 찾기', order: '어순 배열' }
  $('#quiz-title').textContent = examMode ? '종합 테스트' : title[mode]
  const timer = $('#exam-timer'); timer.hidden = !exam; if (exam) updateExamTimer()
  $('#quiz-difficulty').toggleAttribute('hidden', mode !== 'context')
  $('#quiz-counter').textContent = `${quizIndex + 1} / ${questions.length}`
  $('#quiz-total').textContent = `${questions.length}문제`
  const instruction: Record<QuizMode, string> = { meaning: '일본어 단어의 뜻을 고르세요.', word: '뜻에 맞는 일본어 단어를 고르세요.', listening: '발음을 듣고 해당하는 뜻을 고르세요.', kanjiReading: '한자를 보고 요미가나를 고르세요.', kanjiWriting: '요미가나에 맞는 한자 표기를 고르세요.', context: '빈칸에 들어갈 알맞은 단어를 고르세요.', pattern1: '문형의 뜻을 고르세요.', pattern2: '빈칸에 들어갈 알맞은 문형을 고르세요.', order: '★에 들어갈 알맞은 말을 고르세요.' }
  $('#quiz-instruction').textContent = examMode ? `[${title[mode]}] ${instruction[mode]}` : instruction[mode]
  const prompt = $('#question')
  prompt.classList.toggle('meaning-question', mode === 'meaning' || mode === 'pattern1')
  if (mode === 'order' && question.order) {
    const { puzzle } = question.order
    const sentence = document.createElement('span'); sentence.className = 'pattern-sentence order-sentence'
    const slots = puzzle.chunks.map((_, index) => (index === puzzle.star ? '★' : '＿＿')).join(' ')
    sentence.textContent = `${puzzle.prefix} ${slots} ${puzzle.suffix}`.replace(/\s{2,}/g, ' ').trim()
    prompt.replaceChildren(sentence)
  } else if (mode === 'context' && question.example) {
    prompt.textContent = hideReadingAnnotations(blankAnswerInExample(question.answer, question.example.example))
  } else if (mode === 'pattern2' && question.example) {
    const sentence = document.createElement('span'); sentence.className = 'pattern-sentence'
    let blanked = ''; let cursor = 0
    for (const [start, end] of question.example.spans ?? []) { blanked += question.example.example.slice(cursor, start) + '＿＿＿＿'; cursor = end }
    sentence.textContent = blanked + question.example.example.slice(cursor)
    const hint = document.createElement('small'); hint.className = 'pattern-hint'; hint.textContent = question.example.meaning
    prompt.replaceChildren(sentence, hint)
  } else if (mode === 'meaning' || mode === 'pattern1') {
    prompt.classList.add('meaning-question')
    const kanji = document.createElement('span'); kanji.className = 'meaning-kanji'; kanji.textContent = question.answer.word
    const reading = document.createElement('span'); reading.className = 'meaning-reading'; reading.textContent = question.answer.reading
    prompt.replaceChildren(kanji, reading)
  } else {
    prompt.classList.remove('meaning-question')
    prompt.textContent = mode === 'word' ? question.answer.meaning : mode === 'kanjiReading' ? question.answer.word : mode === 'kanjiWriting' ? question.answer.reading : ''
  }
  const questionCard = document.querySelector('.question-card')!
  questionCard.classList.toggle('listening-prompt', mode === 'listening')
  questionCard.classList.toggle('context-prompt', mode === 'context' || mode === 'pattern2' || mode === 'order')
  const listenAgain = $('#listen-again') as HTMLButtonElement
  listenAgain.hidden = mode !== 'listening'
  if (announceListening && mode === 'listening') speakQuizQuestion()
  const picked = answers[quizIndex]
  const checked = quizChecked[quizIndex]
  $('#options').replaceChildren(...question.options.map((option) => {
    const button = document.createElement('button'); button.className = `quiz-option${picked === option.id ? ' is-selected' : ''}`; button.type = 'button'
    const number = document.createElement('span'); number.className = 'quiz-option-number'; number.textContent = String(question.options.indexOf(option) + 1)
    const label = document.createElement('span'); label.className = 'quiz-option-label'; label.textContent = quizOptionLabel(option, mode)
    button.append(number, label)
    button.disabled = checked
    button.addEventListener('click', () => { if (quizChecked[quizIndex]) return; answers[quizIndex] = option.id; renderQuiz() })
    return button
  }))
  $('#feedback').textContent = exam ? '정답은 시험이 끝난 뒤에 알려 드려요.' : !checked ? '보기는 자유롭게 바꿀 수 있어요. 정답 확인을 눌러 채점하세요.' : picked === question.answer.id ? '🔵 정답이에요!' : `❌ 오답이에요. 정답은 ${quizOptionLabel(question.answer, mode)} 입니다.`
  // 정답을 확인하면 정답/오답과 관계없이 해당 단어의 플래시 카드를 아래에 보여 준다.
  if (exam) renderQuizWordCard(null)
  else if (mode === 'order') renderOrderCard(checked ? question : null)
  else renderQuizWordCard(checked ? question.answer : null)
  $('#quiz-progress').replaceChildren(...answers.map((answer, index) => {
    const isChecked = quizChecked[index]
    const mark = document.createElement('span'); if (exam) { mark.className = `quiz-answer-mark${answer !== null ? ' is-selected' : ''}`; mark.textContent = answer !== null ? '●' : '○'; mark.setAttribute('aria-label', `${index + 1}번 ${answer !== null ? '답함' : '미답'}`); return mark }
    mark.className = `quiz-answer-mark${!isChecked ? '' : answer === questions[index].answer.id ? ' is-correct' : ' is-wrong'}`
    mark.textContent = !isChecked ? '○' : answer === questions[index].answer.id ? '●' : '×'
    mark.setAttribute('aria-label', `${index + 1}번 ${!isChecked ? '미채점' : answer === questions[index].answer.id ? '정답' : '오답'}`)
    return mark
  }))
  const next = $('#quiz-next') as HTMLButtonElement
  next.disabled = exam ? false : picked === null
  next.textContent = exam ? (quizIndex === questions.length - 1 ? '제출' : picked === null ? '건너뛰기' : '다음 문제') : !checked ? '정답 확인' : quizIndex === questions.length - 1 ? '결과 보기' : '다음 문제'
}

/** 어순 배열: 정답을 확인하면 완성된 문장과 해석을 보여 준다. */
function renderOrderCard(question: Question | null) {
  const card = $('#quiz-word-card')
  card.replaceChildren()
  card.toggleAttribute('hidden', !question?.order)
  if (!question?.order) return
  const { puzzle, meaning, sentence } = question.order
  const jp = document.createElement('p'); jp.className = 'qwc-order-sentence'
  jp.append(puzzle.prefix, ...puzzle.chunks.flatMap((chunk, index) => {
    const part = document.createElement(index === puzzle.star ? 'mark' : 'span'); part.textContent = chunk
    return index === puzzle.star ? [part] : [part]
  }), puzzle.suffix)
  const speak = document.createElement('button'); speak.className = 'example-action qwc-read'; speak.type = 'button'; speak.textContent = '🔊 읽기'
  speak.addEventListener('click', () => speakJapaneseText(sentence))
  card.append(jp, speak)
  if (meaning) card.append(Object.assign(document.createElement('p'), { className: 'qwc-ko', textContent: meaning }))
}

/** 퀴즈에서 정답을 확인한 뒤 아래에 보여 주는 플래시 카드 스타일의 단어 카드. */
function renderQuizWordCard(word: Word | null) {
  const card = $('#quiz-word-card')
  card.replaceChildren()
  card.toggleAttribute('hidden', !word)
  if (!word) return
  const head = document.createElement('div'); head.className = 'qwc-head'
  const title = document.createElement('strong'); title.className = 'qwc-word'; title.textContent = word.word
  const speak = document.createElement('button'); speak.className = 'qwc-speak'; speak.type = 'button'; speak.textContent = '🔊'; speak.setAttribute('aria-label', `${word.word} 발음 듣기`)
  speak.addEventListener('click', () => speakJapaneseText(wordSpeech(word)))
  head.append(title, speak)
  const reading = document.createElement('p'); reading.className = 'qwc-reading'; reading.textContent = word.reading
  reading.hidden = !word.reading || word.reading === word.word
  const meaning = document.createElement('p'); meaning.className = 'qwc-meaning'; meaning.textContent = word.meaning
  const examples = document.createElement('ol'); examples.className = 'qwc-examples'
  for (const item of examplesById.get(word.id) ?? []) {
    const li = document.createElement('li')
    const jp = document.createElement('div'); jp.className = 'qwc-jp'
    appendHighlightedExample(jp, item, word)
    const read = document.createElement('button'); read.type = 'button'; read.className = 'example-action qwc-read'; read.textContent = '🔊 읽기'
    read.setAttribute('aria-label', '예문 읽기')
    read.addEventListener('click', () => speakJapaneseText(speakableExample(item.example)))
    li.append(jp, read)
    if (item.meaning) li.append(Object.assign(document.createElement('p'), { className: 'qwc-ko', textContent: item.meaning }))
    examples.append(li)
  }
  examples.hidden = !examples.childElementCount
  const foot = document.createElement('div'); foot.className = 'qwc-foot'
  foot.append(Object.assign(document.createElement('span'), { textContent: word.partOfSpeech }), Object.assign(document.createElement('span'), { textContent: `${word.source} · ${word.category || '분류 미지정'}` }))
  const rating = document.createElement('div'); rating.className = 'card-stars qwc-stars'; renderStarRating(rating, word)
  card.append(head, reading, meaning, examples, foot, rating)
}

function quizOptionLabel(word: Word, mode: QuizMode) {
  if (mode === 'kanjiWriting' || mode === 'context' || mode === 'pattern2' || mode === 'order') return word.word
  if (mode === 'word') return `${word.word} (${word.reading})`
  if (mode === 'kanjiReading') return word.reading
  return word.meaning
}

// ---------- 청해/독해: NHK 실시간 라디오 ----------
let radioStats: RadioStats = { byDay: {}, totalSeconds: 0, xpBlocks: 0 }
let radioState: RadioState = 'idle'
let radioAudio: HTMLAudioElement | null = null
let radioHls: HlsInstance | null = null
let radioMode: 'native' | 'hls' | null = null
let radioForceHls = false // 직접 재생(네이티브 HLS)이 실패하면 hls.js로 다시 시도한다
let radioRetries = 0
let radioAttempt = 0 // 재생 시도 번호: 대체 재생으로 넘어간 뒤 도착하는 이전 시도의 오류는 무시한다
let radioLastWall = 0
let radioLastTime = 0
let radioLastSave = 0
let radioXpNoteTimer = 0
let hlsLoader: Promise<HlsConstructor> | null = null

function emptyRadioStats(): RadioStats { return { byDay: {}, totalSeconds: 0, xpBlocks: 0 } }

function saveRadioStats() {
  radioLastSave = Date.now()
  try { localStorage.setItem(RADIO_STATS_KEY, JSON.stringify(radioStats)) } catch { $('#status').textContent = '청취 기록을 저장하지 못했습니다.' }
}

function loadRadioStats() {
  try {
    const saved = JSON.parse(localStorage.getItem(RADIO_STATS_KEY) ?? 'null') as Partial<RadioStats> | null
    const byDay = Object.fromEntries(Object.entries(saved?.byDay ?? {}).filter(([key, value]) => /^\d{4}-\d{2}-\d{2}$/.test(key) && typeof value === 'number' && Number.isFinite(value) && value > 0))
    const total = typeof saved?.totalSeconds === 'number' && Number.isFinite(saved.totalSeconds) ? Math.max(0, saved.totalSeconds) : 0
    const blocks = typeof saved?.xpBlocks === 'number' && Number.isFinite(saved.xpBlocks) ? Math.max(0, Math.floor(saved.xpBlocks)) : Math.floor(total / RADIO_XP_SECONDS)
    radioStats = { byDay: byDay as Record<string, number>, totalSeconds: total, xpBlocks: Math.min(blocks, Math.floor(total / RADIO_XP_SECONDS)) }
  } catch { radioStats = emptyRadioStats() }
}

function formatDuration(totalSeconds: number) {
  const seconds = Math.floor(totalSeconds)
  const hours = Math.floor(seconds / 3600); const minutes = Math.floor(seconds % 3600 / 60); const rest = seconds % 60
  return hours > 0 ? `${hours}시간 ${minutes}분` : minutes > 0 ? `${minutes}분 ${rest}초` : `${rest}초`
}

function radioWeekSeconds() {
  const today = new Date()
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  let sum = 0
  for (let index = 0; index < 7; index++) { const day = new Date(monday); day.setDate(monday.getDate() + index); sum += radioStats.byDay[localDateKey(day)] ?? 0 }
  return sum
}

function renderRadioStats() {
  const today = radioStats.byDay[localDateKey()] ?? 0
  $('#radio-tile-copy').textContent = `오늘 ${formatDuration(today)} 청취`
  if (radioView.hidden) return
  $('#radio-stat-today').textContent = formatDuration(today)
  $('#radio-stat-week').textContent = formatDuration(radioWeekSeconds())
  $('#radio-stat-total').textContent = formatDuration(radioStats.totalSeconds)
  const remainder = radioStats.totalSeconds % RADIO_XP_SECONDS
  $('#radio-progress-fill').style.width = `${remainder / RADIO_XP_SECONDS * 100}%`
  $('#radio-progress').setAttribute('aria-valuenow', String(Math.floor(remainder)))
  $('#radio-progress-text').textContent = `다음 +${RADIO_XP} XP까지 ${formatDuration(RADIO_XP_SECONDS - remainder)} (${formatDuration(remainder)} / 10분)`
}

/** 실제로 재생된 시간(초)을 오늘 기록과 누적에 더하고, 누적 10분마다 경험치를 준다. 10분 미만 잔여분은 날짜가 바뀌어도 이어서 쌓인다. */
function addRadioSeconds(seconds: number) {
  const key = localDateKey()
  radioStats.byDay[key] = (radioStats.byDay[key] ?? 0) + seconds
  radioStats.totalSeconds += seconds
  const earned = Math.floor(radioStats.totalSeconds / RADIO_XP_SECONDS)
  if (earned > radioStats.xpBlocks) {
    const xp = (earned - radioStats.xpBlocks) * RADIO_XP
    radioStats.xpBlocks = earned
    saveRadioStats(); awardXp(xp)
    const note = $('#radio-xp-note'); note.textContent = `🎧 10분 청취 완료! +${xp} XP`
    window.clearTimeout(radioXpNoteTimer); radioXpNoteTimer = window.setTimeout(() => { note.textContent = '' }, 6000)
  } else if (Date.now() - radioLastSave > 5000) saveRadioStats()
}

/** 1초마다 호출: 오디오의 재생 위치가 실제로 흐른 만큼만 청취 시간으로 센다(일시정지·버퍼링·오류·되감기/건너뛰기는 제외). */
function radioTick() {
  const audio = radioAudio
  const now = performance.now()
  const flowing = Boolean(audio) && (radioState === 'playing' || radioState === 'buffering') && !audio!.paused && !audio!.ended && audio!.readyState >= 3
  if (flowing && radioLastWall > 0) {
    const wall = (now - radioLastWall) / 1000
    const played = audio!.currentTime - radioLastTime
    if (played > 0 && played <= wall + 0.75) addRadioSeconds(Math.min(played, wall))
  }
  // 브라우저가 stalled 등을 잘못 알려도 실제로 재생 위치가 흐르면 '재생 중'으로 바로잡는다.
  if (radioState === 'buffering' && flowing && audio!.currentTime > radioLastTime) setRadioState('playing')
  else if ((radioState === 'playing' || radioState === 'buffering') && audio?.paused) setRadioState('paused') // 이벤트 없이 멈춘 경우(표시와 실제 상태를 맞춘다)
  radioLastWall = now
  radioLastTime = audio?.currentTime ?? 0
  renderRadioStats()
}

function setRadioState(state: RadioState, message = '') {
  radioState = state
  const labels: Record<RadioState, string> = { idle: '정지됨', loading: '연결 중…', playing: '재생 중 · LIVE', buffering: '버퍼링 중…', paused: '일시정지', error: '오류' }
  $('#radio-status').textContent = labels[state]
  $('#radio-dot').className = `radio-dot is-${state}`
  const active = state === 'playing' || state === 'buffering' || state === 'loading'
  const toggle = $('#radio-toggle') as HTMLButtonElement
  toggle.textContent = active ? '⏸ 일시정지' : state === 'error' ? '↻ 다시 시도' : '▶ 재생'
  toggle.setAttribute('aria-pressed', String(active))
  const error = $('#radio-error'); error.textContent = state === 'error' ? message : ''; error.hidden = state !== 'error'
  $('#listening-tile-copy').textContent = state === 'playing' || state === 'buffering' ? '● 라디오 재생 중' : '뉴스 · 라디오 · 스크립트'
  if (state !== 'playing' && state !== 'buffering') radioLastWall = 0
  if (state === 'paused' || state === 'error' || state === 'idle') saveRadioStats()
}

function loadHlsJs(): Promise<HlsConstructor> {
  const existing = (window as unknown as { Hls?: HlsConstructor }).Hls
  if (existing) return Promise.resolve(existing)
  hlsLoader ??= new Promise<HlsConstructor>((resolve, reject) => {
    const script = document.createElement('script'); script.src = HLS_JS_URL; script.async = true
    script.onload = () => { const loaded = (window as unknown as { Hls?: HlsConstructor }).Hls; if (loaded) resolve(loaded); else reject(new Error('HLS_LOAD')) }
    script.onerror = () => { hlsLoader = null; script.remove(); reject(new Error('HLS_LOAD')) }
    document.head.append(script)
  })
  return hlsLoader
}

function teardownRadioStream() {
  radioHls?.destroy(); radioHls = null
  if (radioAudio) { radioAudio.removeAttribute('src'); radioAudio.load() }
  radioMode = null
}

/** 브라우저의 직접 HLS 재생이 연결 단계에서 실패하면 hls.js 대체 재생으로 한 번 다시 시도한다. */
function retryRadioWithHls() {
  if (radioMode !== 'native' || radioForceHls || radioState !== 'loading') return false
  radioForceHls = true; void startRadio()
  return true
}

function failRadio(reason: unknown) {
  const name = reason instanceof Error || reason instanceof DOMException ? reason.name : ''
  const text = reason instanceof Error ? reason.message : String(reason ?? '')
  if (name === 'AbortError') return // 재생을 시작하던 중 일시정지/재시작해서 생긴 정상적인 중단
  if (name !== 'NotAllowedError' && retryRadioWithHls()) return
  const mediaCode = radioAudio?.error?.code
  const message = name === 'NotAllowedError' ? '브라우저가 재생을 막았어요. 재생 버튼을 한 번 더 눌러 주세요.'
    : text === 'HLS_LOAD' ? '이 브라우저는 HLS를 직접 재생하지 못하고, 대체 재생 모듈도 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'
    : text === 'HLS_UNSUPPORTED' ? '이 브라우저에서는 HLS 라디오를 재생할 수 없어요. 최신 Chrome·Edge·Safari·Firefox에서 열어 주세요.'
    : text.startsWith('HLS_FATAL') ? `방송에 연결하지 못했어요. 네트워크 상태를 확인하고 잠시 뒤 다시 시도해 주세요. (${text.replace('HLS_FATAL:', '').trim()})`
    : mediaCode === 2 ? '네트워크 오류로 방송이 끊겼어요. 연결을 확인하고 다시 시도해 주세요.'
    : mediaCode === 3 ? '방송 오디오를 해석하지 못했어요. 다시 시도해 주세요.'
    : mediaCode === 4 ? '이 브라우저에서 방송 형식을 재생할 수 없어요.'
    : '라디오를 재생하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
  teardownRadioStream()
  setRadioState('error', message)
}

function getRadioAudio() {
  if (radioAudio) return radioAudio
  const audio = new Audio(); audio.preload = 'none'
  audio.addEventListener('playing', () => { radioRetries = 0; radioLastWall = performance.now(); radioLastTime = audio.currentTime; setRadioState('playing') })
  audio.addEventListener('waiting', () => { if (radioState === 'playing') setRadioState('buffering') })
  audio.addEventListener('pause', () => { if (radioState === 'playing' || radioState === 'buffering' || radioState === 'loading') setRadioState('paused') })
  audio.addEventListener('ended', () => failRadio(new Error('방송이 끝났어요')))
  audio.addEventListener('error', () => {
    if (!audio.getAttribute('src')) return // 일시정지하며 소스를 비울 때 나는 이벤트
    failRadio(audio.error)
  })
  radioAudio = audio
  return audio
}

async function attachRadioSource(audio: HTMLAudioElement) {
  if (!radioForceHls && audio.canPlayType('application/vnd.apple.mpegurl') !== '') { // Safari·iOS·일부 Android: HLS 직접 재생
    radioMode = 'native'; audio.src = RADIO_URL; return
  }
  const Hls = await loadHlsJs()
  if (!Hls.isSupported()) throw new Error('HLS_UNSUPPORTED')
  radioMode = 'hls'
  const hls = new Hls({ lowLatencyMode: false }); radioHls = hls
  hls.on(Hls.Events.ERROR, (_event, data) => {
    if (!data.fatal || hls !== radioHls) return
    if (radioRetries < 3 && data.type === Hls.ErrorTypes.NETWORK_ERROR) { radioRetries++; setRadioState('buffering'); hls.startLoad(); return }
    if (radioRetries < 3 && data.type === Hls.ErrorTypes.MEDIA_ERROR) { radioRetries++; hls.recoverMediaError(); return }
    failRadio(new Error(`HLS_FATAL:${data.details ?? data.type ?? ''}`))
  })
  hls.loadSource(RADIO_URL); hls.attachMedia(audio)
}

async function startRadio() {
  const audio = getRadioAudio()
  radioRetries = 0
  const attempt = ++radioAttempt
  teardownRadioStream() // 일시정지 후 재생하면 멈춘 지점이 아니라 현재 방송(라이브)에 다시 연결한다
  setRadioState('loading')
  try {
    await attachRadioSource(audio)
    if (attempt !== radioAttempt || radioState !== 'loading') return // 연결 중에 일시정지했거나 다른 시도로 넘어간 경우
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: 'NHK WORLD RADIO JAPAN', artist: '실시간 라디오', album: '이인화의 JLPT' })
        navigator.mediaSession.setActionHandler('play', () => { void startRadio() })
        navigator.mediaSession.setActionHandler('pause', pauseRadio)
      } catch { /* 일부 브라우저는 미디어 세션 일부 기능을 지원하지 않는다 */ }
    }
    await audio.play()
  } catch (error) { if (attempt === radioAttempt) failRadio(error) }
}

function pauseRadio() {
  radioAttempt++
  radioAudio?.pause()
  teardownRadioStream()
  setRadioState('paused')
}

function showRadioPage() {
  home.hidden = true; study.hidden = true; quiz.hidden = true; scopeView.hidden = true; settingsView.hidden = true; storyView.hidden = true; jpopView.hidden = true; scriptView.hidden = true; achievementsView.hidden = true; scripts.stop(); radioView.hidden = false
  setActiveNav('nav-home'); renderRadioStats()
}

function showAchievementsPage() {
  home.hidden = true; study.hidden = true; quiz.hidden = true; scopeView.hidden = true; settingsView.hidden = true; storyView.hidden = true; jpopView.hidden = true; radioView.hidden = true; scriptView.hidden = true; scripts.stop(); achievementsView.hidden = false
  setActiveNav('nav-achievements'); renderAchievements(); window.scrollTo({ top: 0 })
}

function showScriptPage(mode: 'listening' | 'reading' | 'manage') {
  home.hidden = true; study.hidden = true; quiz.hidden = true; scopeView.hidden = true; settingsView.hidden = true; storyView.hidden = true; jpopView.hidden = true; radioView.hidden = true; achievementsView.hidden = true; scriptView.hidden = false
  setActiveNav('nav-home'); void scripts.show(mode)
}

function showListeningMenu() { goHome(); showHomeSubview('listening') }

function goHome() {
  home.hidden = false; study.hidden = true; quiz.hidden = true; scopeView.hidden = true; settingsView.hidden = true; storyView.hidden = true; jpopView.hidden = true; radioView.hidden = true; scriptView.hidden = true; achievementsView.hidden = true; scripts.stop()
  homeMenu.hidden = false; homeSubview.hidden = true; quizModes.hidden = true; gameModes.hidden = true; oxPanel.hidden = true; rbPanel.hidden = true; psPanel.hidden = true; stopOxTimer(); puzzlePanel.hidden = true; yachtPanel.hidden = true; minesPanel.hidden = true; leavePuzzle(); stopMinesTimer(); reviewModes.hidden = true; listeningModes.hidden = true; examPanel.hidden = true
  homeGoal.hidden = false; jlptDday.hidden = false; learningDashboard.hidden = true
  setActiveNav('nav-home')
  const now = new Date(); calendarMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  updateMenuCounts()
}

function setActiveNav(id: string) {
  for (const nav of document.querySelectorAll<HTMLButtonElement>('.nav-item')) {
    const active = nav.id === id
    nav.classList.toggle('is-active', active)
    if (active) nav.setAttribute('aria-current', 'page')
    else nav.removeAttribute('aria-current')
  }
}

function showScopePage() {
  home.hidden = true; study.hidden = true; quiz.hidden = true; settingsView.hidden = true; storyView.hidden = true; jpopView.hidden = true; radioView.hidden = true; scriptView.hidden = true; achievementsView.hidden = true; scripts.stop(); scopeView.hidden = false
  renderScopeOptions(); setActiveNav('nav-scope')
}

function showSettingsPage() {
  home.hidden = true; study.hidden = true; quiz.hidden = true; scopeView.hidden = true; storyView.hidden = true; jpopView.hidden = true; radioView.hidden = true; scriptView.hidden = true; achievementsView.hidden = true; scripts.stop(); settingsView.hidden = false
  setActiveNav('nav-settings')
}

// ---- 네모네모로직 (퀴즈 도전) ----
const puzzleMenu = $('#puzzle-menu')
const puzzleGame = $('#puzzle-game')
const puzzleLevelLabel = $('#puzzle-level-label')
const puzzleModeFill = $('#puzzle-mode-fill') as HTMLButtonElement
const puzzleModeMark = $('#puzzle-mode-mark') as HTMLButtonElement
const puzzleStatus = $('#puzzle-status')
const nonoWrap = $('#puzzle-board')
const nonoGrid = $('#nono-grid')
type PuzzleLevel = 'easy' | 'medium' | 'hard'
type PuzzleCell = 0 | 1 | 2 // 0: 빈칸, 1: 칠함, 2: X 표시
const PUZZLE_LEVELS: Record<PuzzleLevel, { label: string; size: number }> = {
  easy: { label: '쉬움', size: 5 },
  medium: { label: '중간', size: 10 },
  hard: { label: '어려움', size: 15 },
}
const PUZZLE_FILL_RATIO = 0.6
let puzzleRankRecorded = false
let puzzleRankJustRecorded = 0
// 풀이 시간: 첫 칸을 누른 순간부터 완성할 때까지
const PUZZLE_RANK_KEY = 'iinwha-jlpt.puzzle-ranks.v1'
const PUZZLE_RANK_LIMIT = 10
type PuzzleRank = { ms: number; at: string }
let puzzleStartedAt: number | null = null
let puzzleElapsed = 0
let puzzleTimerId = 0
let puzzleRankMessage = ''
let puzzleRankLevel: PuzzleLevel = 'easy'

function formatPuzzleTime(ms: number): string {
  const tenths = Math.floor(ms / 100) % 10
  const totalSeconds = Math.floor(ms / 1000)
  return `${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(totalSeconds % 60).padStart(2, '0')}.${tenths}`
}

function updatePuzzleTimer() {
  if (puzzleStartedAt !== null && !puzzleSolved) puzzleElapsed = Date.now() - puzzleStartedAt
  document.querySelector<HTMLElement>('#puzzle-timer')!.textContent = `⏱ ${formatPuzzleTime(puzzleElapsed)}`
}

function stopPuzzleTimer() {
  window.clearInterval(puzzleTimerId)
  puzzleTimerId = 0
}

function startPuzzleTimer() {
  if (puzzleStartedAt !== null) return
  puzzleStartedAt = Date.now()
  puzzleTimerId = window.setInterval(updatePuzzleTimer, 100)
}

function loadPuzzleRanks(): Record<PuzzleLevel, PuzzleRank[]> {
  const empty = { easy: [], medium: [], hard: [] } as Record<PuzzleLevel, PuzzleRank[]>
  try {
    const saved = JSON.parse(localStorage.getItem(PUZZLE_RANK_KEY) ?? '{}') as Partial<Record<PuzzleLevel, PuzzleRank[]>>
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const list = saved[level]
      if (Array.isArray(list)) empty[level] = list.filter((item) => Number.isFinite(item?.ms) && typeof item?.at === 'string').slice(0, PUZZLE_RANK_LIMIT)
    }
  } catch { /* 저장된 랭킹이 없거나 읽을 수 없으면 빈 랭킹으로 시작한다. */ }
  return empty
}

/** 기록을 랭킹에 넣고 순위(1~10)를 돌려준다. 10위 안에 못 들면 null. */
function recordPuzzleTime(level: PuzzleLevel, ms: number): number | null {
  const ranks = loadPuzzleRanks()
  const entry: PuzzleRank = { ms, at: new Date().toISOString() }
  const list = [...ranks[level], entry].sort((a, b) => a.ms - b.ms || a.at.localeCompare(b.at))
  const position = list.indexOf(entry)
  ranks[level] = list.slice(0, PUZZLE_RANK_LIMIT)
  try { localStorage.setItem(PUZZLE_RANK_KEY, JSON.stringify(ranks)) } catch { /* 이번 기록만 저장하지 못한다. */ }
  return position < PUZZLE_RANK_LIMIT ? position + 1 : null
}

function renderPuzzleRanking() {
  document.querySelectorAll<HTMLButtonElement>('[data-rank-level]').forEach((button) => button.classList.toggle('is-active', button.dataset.rankLevel === puzzleRankLevel))
  const list = loadPuzzleRanks()[puzzleRankLevel]
  document.querySelector<HTMLOListElement>('#puzzle-rank-list')!.replaceChildren(...(list.length ? list.map((item, index) => {
    const row = document.createElement('li')
    const date = new Date(item.at)
    const when = `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
    row.append(
      Object.assign(document.createElement('span'), { className: 'rank-n', textContent: String(index + 1) }),
      Object.assign(document.createElement('strong'), { className: 'rank-time', textContent: formatPuzzleTime(item.ms) }),
      Object.assign(document.createElement('span'), { className: 'rank-date', textContent: when }),
    )
    return row
  }) : [Object.assign(document.createElement('li'), { className: 'rank-empty', textContent: '아직 기록이 없어요. 퍼즐을 완성해 보세요!' })]))
}
let puzzleLevel: PuzzleLevel = 'easy'
let puzzleRowClues: number[][] = []
let puzzleColClues: number[][] = []
let puzzleCells: PuzzleCell[][] = []
let puzzleCellEls: HTMLElement[][] = []
let puzzleRowClueEls: HTMLElement[] = []
let puzzleColClueEls: HTMLElement[] = []
let puzzleTarget = 0
let puzzleSolved = false
let puzzleMode: 1 | 2 = 1
let puzzlePaint: PuzzleCell | null = null

function makePuzzleGrid(size: number): boolean[][] {
  const total = size * size
  const filledCount = Math.round(total * PUZZLE_FILL_RATIO)
  const grid = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  for (const index of shuffled(Array.from({ length: total }, (_, position) => position)).slice(0, filledCount)) {
    grid[Math.floor(index / size)][index % size] = true
  }
  return grid
}

function lineClue(line: boolean[]): number[] {
  const clue: number[] = []
  let run = 0
  for (const filled of line) {
    if (filled) run += 1
    else if (run > 0) { clue.push(run); run = 0 }
  }
  if (run > 0) clue.push(run)
  return clue.length > 0 ? clue : [0]
}

function sameClue(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index])
}

function playerRowClue(r: number): number[] {
  return lineClue(puzzleCells[r].map((cell) => cell === 1))
}

function playerColClue(c: number): number[] {
  return lineClue(puzzleCells.map((row) => row[c] === 1))
}

function refreshPuzzleLines(r: number, c: number) {
  puzzleRowClueEls[r].classList.toggle('is-done', sameClue(playerRowClue(r), puzzleRowClues[r]))
  puzzleColClueEls[c].classList.toggle('is-done', sameClue(playerColClue(c), puzzleColClues[c]))
}

function updatePuzzleStatus() {
  const filled = puzzleCells.flat().filter((cell) => cell === 1).length
  puzzleStatus.textContent = puzzleSolved
    ? `🎉 퍼즐 완성! ⏱ ${formatPuzzleTime(puzzleElapsed)}${puzzleRankJustRecorded ? puzzleRankMessage : puzzleRankRecorded ? ' (이 퍼즐의 랭킹은 이미 기록됐어요)' : ''}`
    : `칠한 칸 ${filled} / ${puzzleTarget}`
  puzzleStatus.classList.toggle('is-solved', puzzleSolved)
}

function setPuzzleMode(mode: 1 | 2) {
  puzzleMode = mode
  puzzleModeFill.classList.toggle('is-active', mode === 1)
  puzzleModeMark.classList.toggle('is-active', mode === 2)
  puzzleModeFill.setAttribute('aria-pressed', String(mode === 1))
  puzzleModeMark.setAttribute('aria-pressed', String(mode === 2))
}

function buildClueElement(className: string, clue: number[]): HTMLElement {
  const element = document.createElement('div')
  element.className = className
  element.append(...clue.map((value) => Object.assign(document.createElement('span'), { textContent: String(value) })))
  return element
}

function renderPuzzle() {
  const size = puzzleRowClues.length
  const items: HTMLElement[] = [Object.assign(document.createElement('div'), { className: 'nono-corner' })]
  puzzleColClueEls = puzzleColClues.map((clue) => buildClueElement('nono-col-clue', clue))
  items.push(...puzzleColClueEls)
  puzzleRowClueEls = []
  puzzleCellEls = []
  for (let r = 0; r < size; r += 1) {
    const rowClue = buildClueElement('nono-row-clue', puzzleRowClues[r])
    puzzleRowClueEls.push(rowClue)
    items.push(rowClue)
    const rowCells: HTMLElement[] = []
    for (let c = 0; c < size; c += 1) {
      const cell = document.createElement('div')
      cell.className = 'nono-cell'
      cell.setAttribute('role', 'gridcell')
      cell.dataset.r = String(r); cell.dataset.c = String(c)
      if (r === 0) cell.classList.add('edge-t')
      if (c === 0) cell.classList.add('edge-l')
      if (r % 5 === 4 && r < size - 1) cell.classList.add('sep-r')
      if (c % 5 === 4 && c < size - 1) cell.classList.add('sep-c')
      rowCells.push(cell)
      items.push(cell)
    }
    puzzleCellEls.push(rowCells)
  }
  nonoGrid.classList.remove('is-solved')
  nonoGrid.replaceChildren(...items)
  for (let r = 0; r < size; r += 1) refreshPuzzleLines(r, r)
}

function layoutPuzzle() {
  const size = puzzleRowClues.length
  if (puzzleGame.hidden || size === 0) return
  const available = Math.max(240, nonoWrap.clientWidth)
  const clueWidth = (font: number) => Math.max(...puzzleRowClues.map((clue) => clue.reduce((sum, value) => sum + String(value).length * font * 0.62, 0) + (clue.length - 1) * 4)) + 10
  let cell = 16
  for (let candidate = 36; candidate >= 16; candidate -= 1) {
    const font = Math.max(9, Math.round(candidate * 0.52))
    if (clueWidth(font) + candidate * size + 2 <= available) { cell = candidate; break }
  }
  const font = Math.max(9, Math.round(cell * 0.52))
  const clueHeight = Math.max(...puzzleColClues.map((clue) => clue.length)) * font * 1.15 + 10
  nonoGrid.style.setProperty('--n', String(size))
  nonoGrid.style.setProperty('--cell', `${cell}px`)
  nonoGrid.style.setProperty('--clue-font', `${font}px`)
  nonoGrid.style.setProperty('--clue-w', `${Math.ceil(clueWidth(font))}px`)
  nonoGrid.style.setProperty('--clue-h', `${Math.ceil(clueHeight)}px`)
}

function resetPuzzleBoard() {
  puzzleCells = puzzleRowClues.map(() => puzzleColClues.map((): PuzzleCell => 0))
  puzzleSolved = false
  puzzleRankJustRecorded = 0
  puzzleRankMessage = ''
  stopPuzzleTimer(); puzzleStartedAt = null; puzzleElapsed = 0; updatePuzzleTimer()
  puzzlePaint = null
  renderPuzzle()
  layoutPuzzle()
  updatePuzzleStatus()
}

function startPuzzle(level: PuzzleLevel) {
  const { label, size } = PUZZLE_LEVELS[level]
  const grid = makePuzzleGrid(size)
  puzzleLevel = level
  puzzleRankRecorded = false
  puzzleRowClues = grid.map(lineClue)
  puzzleColClues = Array.from({ length: size }, (_, c) => lineClue(grid.map((row) => row[c])))
  puzzleTarget = grid.flat().filter(Boolean).length
  puzzleLevelLabel.textContent = `${label} · ${size} × ${size}`
  setPuzzleMode(1)
  puzzleMenu.hidden = true
  puzzleGame.hidden = false
  resetPuzzleBoard()
}

function showPuzzleMenu() {
  puzzlePaint = null
  stopPuzzleTimer()
  puzzleGame.hidden = true
  document.querySelector<HTMLElement>('#puzzle-ranking')!.hidden = true
  puzzleMenu.hidden = false
}

function puzzleCellFromPoint(x: number, y: number): { r: number; c: number } | null {
  const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>('.nono-cell')
  return cell ? { r: Number(cell.dataset.r), c: Number(cell.dataset.c) } : null
}

function paintPuzzleCell(r: number, c: number) {
  if (puzzlePaint === null || puzzleSolved) return
  startPuzzleTimer()
  const current = puzzleCells[r][c]
  // 지우는 중에는 지금 선택한 입력 방식으로 칠해진 칸만 지운다.
  if (puzzlePaint === 0 ? current !== puzzleMode : current === puzzlePaint) return
  puzzleCells[r][c] = puzzlePaint
  const element = puzzleCellEls[r][c]
  element.classList.toggle('is-filled', puzzlePaint === 1)
  element.classList.toggle('is-marked', puzzlePaint === 2)
  refreshPuzzleLines(r, c)
  // 정답과 똑같은 그림이 아니어도 모든 가로·세로 숫자를 만족하면 완성으로 인정한다.
  puzzleSolved = puzzleRowClues.every((clue, row) => sameClue(playerRowClue(row), clue)) && puzzleColClues.every((clue, col) => sameClue(playerColClue(col), clue))
  nonoGrid.classList.toggle('is-solved', puzzleSolved)
  if (puzzleSolved && puzzleStartedAt !== null) { puzzleElapsed = Date.now() - puzzleStartedAt; stopPuzzleTimer(); updatePuzzleTimer() }
  if (puzzleSolved && !puzzleRankRecorded) {
    // '처음부터'로 다시 풀어도 같은 퍼즐의 랭킹은 한 번만 기록한다. (퍼즐은 경험치를 주지 않는다)
    puzzleRankRecorded = true
    puzzleRankJustRecorded = 1
    const rank = recordPuzzleTime(puzzleLevel, puzzleElapsed)
    puzzleRankMessage = rank ? ` · 🏆 ${rank}위!` : ` · 랭킹 ${PUZZLE_RANK_LIMIT}위 안에는 들지 못했어요.`
  }
  updatePuzzleStatus()
}

nonoGrid.addEventListener('pointerdown', (event) => {
  const target = puzzleCellFromPoint(event.clientX, event.clientY)
  if (!target || puzzleSolved) return
  event.preventDefault()
  puzzlePaint = puzzleCells[target.r][target.c] === puzzleMode ? 0 : puzzleMode
  try { nonoGrid.setPointerCapture(event.pointerId) } catch { /* 포인터 캡처를 못 해도 칠하기는 동작한다. */ }
  paintPuzzleCell(target.r, target.c)
})
nonoGrid.addEventListener('pointermove', (event) => {
  if (puzzlePaint === null) return
  const target = puzzleCellFromPoint(event.clientX, event.clientY)
  if (target) paintPuzzleCell(target.r, target.c)
})
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) nonoGrid.addEventListener(type, () => { puzzlePaint = null })
nonoGrid.addEventListener('contextmenu', (event) => event.preventDefault())
puzzleModeFill.addEventListener('click', () => setPuzzleMode(1))
puzzleModeMark.addEventListener('click', () => setPuzzleMode(2))
document.querySelectorAll<HTMLButtonElement>('[data-puzzle-level]').forEach((button) => button.addEventListener('click', () => startPuzzle(button.dataset.puzzleLevel as PuzzleLevel)))
document.querySelector<HTMLButtonElement>('#puzzle-reset')!.addEventListener('click', resetPuzzleBoard)
document.querySelector<HTMLButtonElement>('#puzzle-new')!.addEventListener('click', () => startPuzzle(puzzleLevel))
document.querySelector<HTMLButtonElement>('#puzzle-levels-back')!.addEventListener('click', showPuzzleMenu)
document.querySelector<HTMLButtonElement>('#puzzle-ranking-open')!.addEventListener('click', () => {
  puzzleMenu.hidden = true
  document.querySelector<HTMLElement>('#puzzle-ranking')!.hidden = false
  renderPuzzleRanking()
})
document.querySelector<HTMLButtonElement>('#puzzle-ranking-back')!.addEventListener('click', showPuzzleMenu)
document.querySelectorAll<HTMLButtonElement>('[data-rank-level]').forEach((button) => button.addEventListener('click', () => { puzzleRankLevel = button.dataset.rankLevel as PuzzleLevel; renderPuzzleRanking() }))
window.addEventListener('resize', layoutPuzzle)
const puzzlePanelOpen = () => { showPuzzleMenu(); showHomeSubview('puzzle'); window.scrollTo({ top: 0 }) }
/** 퍼즐 화면을 떠날 때: 진행 중인 타이머와 드래그 상태를 멈춘다. */
function leavePuzzle() { puzzlePaint = null; stopPuzzleTimer() }
$('#quiz-nonogram').addEventListener('click', puzzlePanelOpen)
$('#puzzle-back').addEventListener('click', () => { leavePuzzle(); showHomeSubview('games') })

// ---- 요트 다이스 (퀴즈 도전) ----
const YACHT_GAME_KEY = 'iinwha-jlpt.yacht-game.v1' // 진행 중인 게임: 나갔다 와도 이어서 한다
const YACHT_RECORD_KEY = 'iinwha-jlpt.yacht-scores.v1'
const YACHT_RECORD_LIMIT = 10
type YachtRecordItem = { score: number; at: string }
const PIP_CELLS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
let yachtState: YachtState = newYachtState()
let yachtSelected: YachtCategory | null = null
let yachtRolling = false
let yachtResult = ''

function loadYachtRecords(): YachtRecordItem[] {
  try {
    const saved = JSON.parse(localStorage.getItem(YACHT_RECORD_KEY) ?? '[]') as unknown
    return Array.isArray(saved) ? saved.filter((item): item is YachtRecordItem => Number.isFinite(item?.score) && typeof item?.at === 'string').slice(0, YACHT_RECORD_LIMIT) : []
  } catch { return [] }
}

/** 점수를 최고 기록에 넣고 순위(1~10)를 돌려준다. 10위 안에 못 들면 null. */
function recordYachtScore(score: number): number | null {
  const entry: YachtRecordItem = { score, at: new Date().toISOString() }
  const list = [...loadYachtRecords(), entry].sort((a, b) => b.score - a.score || a.at.localeCompare(b.at))
  const position = list.indexOf(entry)
  try { localStorage.setItem(YACHT_RECORD_KEY, JSON.stringify(list.slice(0, YACHT_RECORD_LIMIT))) } catch { /* 이번 기록만 저장하지 못한다. */ }
  return position < YACHT_RECORD_LIMIT ? position + 1 : null
}

function saveYachtGame() {
  try {
    if (isYachtFinished(yachtState)) localStorage.removeItem(YACHT_GAME_KEY)
    else localStorage.setItem(YACHT_GAME_KEY, JSON.stringify(yachtState))
  } catch { /* 진행 상황만 저장하지 못한다. */ }
}

function loadYachtGame(): YachtState {
  try { return normalizeYachtState(JSON.parse(localStorage.getItem(YACHT_GAME_KEY) ?? 'null')) ?? newYachtState() } catch { return newYachtState() }
}

function renderYachtRecords() {
  const list = loadYachtRecords()
  $('#yacht-record-list').replaceChildren(...(list.length ? list.map((item, index) => {
    const row = document.createElement('li')
    const date = new Date(item.at)
    const when = `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
    row.append(
      Object.assign(document.createElement('span'), { className: 'rank-n', textContent: String(index + 1) }),
      Object.assign(document.createElement('strong'), { className: 'rank-time', textContent: `${item.score}점` }),
      Object.assign(document.createElement('span'), { className: 'rank-date', textContent: when }),
    )
    return row
  }) : [Object.assign(document.createElement('li'), { className: 'rank-empty', textContent: '아직 기록이 없어요. 한 판 해 보세요!' })]))
}

function renderYacht() {
  const finished = isYachtFinished(yachtState)
  const { dice, held, rolled, rollsLeft, scores } = yachtState
  $('#yacht-status').textContent = finished ? `게임 종료 · 최종 ${totalScore(scores)}점` : `라운드 ${yachtState.round} / ${YACHT_CATEGORIES.length} · ${rolled ? `굴리기 ${rollsLeft}번 남음` : '주사위를 굴려 주세요'}`
  const canHold = rolled && rollsLeft > 0 && !finished
  $('#yacht-dice').replaceChildren(...dice.map((value, index) => {
    const die = document.createElement('button')
    die.type = 'button'
    die.className = `yacht-die${rolled ? '' : ' is-blank'}${held[index] && rolled ? ' is-held' : ''}${yachtRolling && !(held[index] && rolled) ? ' is-rolling' : ''}`
    die.disabled = !canHold
    die.dataset.index = String(index)
    die.setAttribute('aria-pressed', String(Boolean(held[index] && rolled)))
    die.setAttribute('aria-label', rolled ? `주사위 ${index + 1}: ${value}${held[index] ? ' (고정됨)' : ''}` : `주사위 ${index + 1}: 굴리기 전`)
    if (rolled) {
      const pips = PIP_CELLS[value]
      for (let cell = 0; cell < 9; cell += 1) die.append(Object.assign(document.createElement('i'), { className: pips.includes(cell) ? 'pip' : '' }))
    }
    return die
  }))
  const roll = $('#yacht-roll') as HTMLButtonElement
  roll.disabled = finished || rollsLeft <= 0 || yachtRolling
  roll.textContent = finished ? '게임이 끝났어요' : rollsLeft <= 0 ? '칸을 골라 기록해 주세요' : rolled ? `🎲 다시 굴리기 (${rollsLeft}번 남음)` : `🎲 굴리기 (${YACHT_ROLLS}번)`

  const row = (category: (typeof YACHT_CATEGORIES)[number]) => {
    const done = scores[category.id] !== undefined
    const button = document.createElement('button')
    button.type = 'button'
    button.className = `yacht-row${done ? ' is-done' : ''}${yachtSelected === category.id ? ' is-selected' : ''}`
    button.dataset.category = category.id
    button.disabled = done || !rolled || finished
    const value = done ? String(scores[category.id]) : rolled && !finished ? String(scoreYacht(category.id, dice)) : '–'
    button.append(
      Object.assign(document.createElement('span'), { className: 'yacht-name', textContent: category.label }),
      Object.assign(document.createElement('small'), { textContent: category.hint }),
      Object.assign(document.createElement('strong'), { className: `yacht-val${done ? '' : ' is-potential'}`, textContent: value }),
    )
    return button
  }
  const summary = (label: string, value: string, className = '') => {
    const item = document.createElement('div')
    item.className = `yacht-summary ${className}`.trim()
    item.append(Object.assign(document.createElement('span'), { textContent: label }), Object.assign(document.createElement('strong'), { textContent: value }))
    return item
  }
  const upper = upperTotal(scores)
  $('#yacht-board').replaceChildren(
    ...YACHT_CATEGORIES.filter((category) => category.upper).map(row),
    summary(`상단 합계 (${YACHT_UPPER_BONUS_AT}점 이상이면 보너스 +${YACHT_UPPER_BONUS})`, `${upper} / ${YACHT_UPPER_BONUS_AT}${upperBonus(scores) ? ` · 보너스 +${YACHT_UPPER_BONUS}` : ''}`),
    ...YACHT_CATEGORIES.filter((category) => !category.upper).map(row),
    summary('총점', `${totalScore(scores)}점`, 'is-total'),
  )

  const record = $('#yacht-record') as HTMLButtonElement
  const selected = YACHT_CATEGORIES.find((category) => category.id === yachtSelected)
  record.disabled = !selected || !rolled || finished
  record.textContent = selected && rolled && !finished ? `「${selected.label}」에 ${scoreYacht(selected.id, dice)}점 기록` : rolled && !finished ? '기록할 칸을 골라 주세요' : finished ? '게임 종료' : '먼저 주사위를 굴려 주세요'
  const result = $('#yacht-result')
  result.hidden = !finished
  result.textContent = finished ? `🎉 최종 ${totalScore(scores)}점${yachtResult}` : ''
}

function startYachtGame(fresh: boolean) {
  yachtState = fresh ? newYachtState() : loadYachtGame()
  yachtSelected = null; yachtRolling = false; yachtResult = ''
  saveYachtGame(); renderYacht(); renderYachtRecords()
}

function openYacht() { startYachtGame(false); showHomeSubview('yacht'); window.scrollTo({ top: 0 }) }

function rollYachtDice() {
  const next = rollYacht(yachtState)
  if (!next || yachtRolling) return
  yachtState = next; yachtSelected = null; yachtRolling = true
  saveYachtGame(); renderYacht()
  window.setTimeout(() => { yachtRolling = false; renderYacht() }, 450)
}

function recordYachtScoreNow() {
  if (!yachtSelected) return
  const next = recordYacht(yachtState, yachtSelected)
  if (!next) return
  yachtState = next; yachtSelected = null
  if (isYachtFinished(yachtState)) {
    const score = totalScore(yachtState.scores)
    const rank = recordYachtScore(score)
    yachtResult = rank ? ` · 🏆 ${rank}위!` : ` · 최고 기록 ${YACHT_RECORD_LIMIT}위 안에는 들지 못했어요.`
    renderYachtRecords()
  }
  saveYachtGame(); renderYacht()
}

$('#quiz-yacht').addEventListener('click', openYacht)
$('#yacht-back').addEventListener('click', () => showHomeSubview('games'))
$('#yacht-roll').addEventListener('click', rollYachtDice)
$('#yacht-record').addEventListener('click', recordYachtScoreNow)
$('#yacht-new').addEventListener('click', () => {
  if (!isYachtFinished(yachtState) && yachtState.round > 1 && !window.confirm('진행 중인 게임을 버리고 새로 시작할까요?')) return
  startYachtGame(true)
})
$('#yacht-dice').addEventListener('click', (event) => {
  const die = (event.target as HTMLElement).closest<HTMLButtonElement>('.yacht-die')
  if (!die || yachtRolling) return
  yachtState = toggleHold(yachtState, Number(die.dataset.index))
  saveYachtGame(); renderYacht()
})
$('#yacht-board').addEventListener('click', (event) => {
  const row = (event.target as HTMLElement).closest<HTMLButtonElement>('.yacht-row')
  if (!row || row.disabled) return
  yachtSelected = row.dataset.category as YachtCategory
  renderYacht()
})

// ---- 지뢰찾기 (퀴즈 도전) ----
const MINES_RANK_KEY = 'iinwha-jlpt.mines-ranks.v1'
const MINES_RANK_LIMIT = 10
type MinesRank = { ms: number; at: string }
const MINES_LEVEL_ORDER: MinesLevel[] = ['easy', 'normal', 'hard']
let minesLevel: MinesLevel = 'easy'
let minesGame: MinesGame = newMinesGame('easy')
let minesMode: 'open' | 'flag' = 'open'
let minesStartedAt: number | null = null
let minesElapsed = 0
let minesTimerId: number | null = null
let minesMessage = ''
let minesLastFlagAt = 0
let minesPress: { timer: number; index: number } | null = null

function loadMinesRanks(): Record<MinesLevel, MinesRank[]> {
  const ranks = { easy: [], normal: [], hard: [] } as Record<MinesLevel, MinesRank[]>
  try {
    const saved = JSON.parse(localStorage.getItem(MINES_RANK_KEY) ?? '{}') as Partial<Record<MinesLevel, MinesRank[]>>
    for (const level of MINES_LEVEL_ORDER) {
      const list = saved[level]
      if (Array.isArray(list)) ranks[level] = list.filter((item) => Number.isFinite(item?.ms) && typeof item?.at === 'string').slice(0, MINES_RANK_LIMIT)
    }
  } catch { /* 저장된 랭킹이 없거나 읽을 수 없으면 빈 랭킹으로 시작한다. */ }
  return ranks
}

/** 기록을 랭킹에 넣고 순위(1~10)를 돌려준다. 10위 안에 못 들면 null. */
function recordMinesTime(level: MinesLevel, ms: number): number | null {
  const ranks = loadMinesRanks()
  const entry: MinesRank = { ms, at: new Date().toISOString() }
  const list = [...ranks[level], entry].sort((a, b) => a.ms - b.ms || a.at.localeCompare(b.at))
  const position = list.indexOf(entry)
  ranks[level] = list.slice(0, MINES_RANK_LIMIT)
  try { localStorage.setItem(MINES_RANK_KEY, JSON.stringify(ranks)) } catch { /* 이번 기록만 저장하지 못한다. */ }
  return position < MINES_RANK_LIMIT ? position + 1 : null
}

function renderMinesRanking() {
  $('#mines-rank-title').textContent = MINES_LEVELS[minesLevel].label
  const list = loadMinesRanks()[minesLevel]
  $('#mines-rank-list').replaceChildren(...(list.length ? list.map((item, index) => {
    const row = document.createElement('li')
    const date = new Date(item.at)
    const when = `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
    row.append(
      Object.assign(document.createElement('span'), { className: 'rank-n', textContent: String(index + 1) }),
      Object.assign(document.createElement('strong'), { className: 'rank-time', textContent: formatPuzzleTime(item.ms) }),
      Object.assign(document.createElement('span'), { className: 'rank-date', textContent: when }),
    )
    return row
  }) : [Object.assign(document.createElement('li'), { className: 'rank-empty', textContent: '아직 기록이 없어요. 지뢰를 모두 피해 보세요!' })]))
}

function updateMinesTimer() {
  if (minesStartedAt !== null && minesGame.status === 'playing') minesElapsed = Date.now() - minesStartedAt
  $('#mines-timer').textContent = `⏱ ${formatPuzzleTime(minesElapsed)}`
}
function stopMinesTimer() {
  if (minesTimerId !== null) window.clearInterval(minesTimerId)
  minesTimerId = null
  if (minesPress) { window.clearTimeout(minesPress.timer); minesPress = null }
}

function renderMines() {
  document.querySelectorAll<HTMLButtonElement>('[data-mines-level]').forEach((button) => button.classList.toggle('is-active', button.dataset.minesLevel === minesLevel))
  document.querySelectorAll<HTMLButtonElement>('[data-mines-mode]').forEach((button) => button.classList.toggle('is-active', button.dataset.minesMode === minesMode))
  $('#mines-flags').textContent = `🚩 ${minesGame.mines - flagsPlaced(minesGame)}`
  $('#mines-new').textContent = minesGame.status === 'won' ? '😎 새 게임' : minesGame.status === 'lost' ? '😵 새 게임' : '🙂 새 게임'
  updateMinesTimer()
  const board = $('#mines-board')
  board.style.setProperty('--mines-cols', String(minesGame.cols))
  board.replaceChildren(...minesGame.cells.map((cell, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.index = String(index)
    const classes = ['mines-cell']
    let text = ''
    let label = '닫힌 칸'
    if (cell.open && cell.mine) { classes.push('is-mine'); text = '💣'; label = '지뢰'; if (minesGame.exploded === index) classes.push('is-exploded') }
    else if (cell.open) { classes.push('is-open'); if (cell.near > 0) { text = String(cell.near); classes.push(`n${cell.near}`) } label = cell.near > 0 ? `숫자 ${cell.near}` : '빈 칸' }
    else if (cell.flag) {
      text = '🚩'; label = '깃발'
      if (minesGame.status === 'lost' && !cell.mine) { classes.push('is-wrong'); text = '❌'; label = '잘못 꽂은 깃발' }
    }
    button.className = classes.join(' ')
    button.textContent = text
    button.setAttribute('aria-label', label)
    return button
  }))
  $('#mines-message').textContent = minesMessage
}

function startMinesGame(level: MinesLevel = minesLevel) {
  stopMinesTimer()
  minesLevel = level
  minesGame = newMinesGame(level)
  minesStartedAt = null; minesElapsed = 0; minesMessage = ''
  renderMines(); renderMinesRanking()
}

function afterMinesAction() {
  if (minesGame.status === 'playing' && minesStartedAt === null) {
    minesStartedAt = Date.now()
    minesTimerId = window.setInterval(() => { updateMinesTimer() }, 100)
  }
  if (minesGame.status === 'won' || minesGame.status === 'lost') {
    updateMinesTimer()
    stopMinesTimer()
    if (minesGame.status === 'won') {
      const rank = recordMinesTime(minesLevel, minesElapsed)
      minesMessage = `🎉 성공! ⏱ ${formatPuzzleTime(minesElapsed)}${rank ? ` · 🏆 ${rank}위!` : ''}`
      renderMinesRanking()
    } else minesMessage = '💥 지뢰를 밟았어요. 새 게임으로 다시 도전해 보세요!'
  }
  renderMines()
}

function minesTapCell(index: number) {
  const cell = minesGame.cells[index]
  if (!cell) return
  if (minesMode === 'flag' && !cell.open) { toggleMinesFlag(minesGame, index) }
  else if (cell.open) chordCell(minesGame, index)
  else openMinesCell(minesGame, index)
  afterMinesAction()
}

/** 깃발 토글. 터치 길게 누르기 직후 브라우저가 contextmenu를 한 번 더 보내므로, 길게 누르기로 꽂은 뒤 잠깐은 contextmenu를 무시한다. 마우스 오른쪽 클릭은 연속으로 눌러도 매번 반영한다. */
function minesFlagCell(index: number, fromLongPress = false) {
  if (!fromLongPress && Date.now() - minesLastFlagAt < 700) return
  if (fromLongPress) minesLastFlagAt = Date.now()
  if (toggleMinesFlag(minesGame, index)) afterMinesAction()
}

// ---- 스피드 O/X 퀴즈 (퀴즈 도전) ----
let oxSession: OxSession | null = null
let oxQuestion: OxQuestion | null = null
let oxQueue: OxWord[] = []
let oxTimerId: number | null = null
let oxFlashId: number | null = null

function loadOxRecords(): OxRecord[] {
  try { return normalizeOxRecords(JSON.parse(localStorage.getItem(OX_RECORD_KEY) ?? '[]')) } catch { return [] }
}
function saveOxRecords(list: OxRecord[]) {
  try { localStorage.setItem(OX_RECORD_KEY, JSON.stringify(list)) } catch { /* 저장 공간이 없으면 기록만 건너뛴다 */ }
}
function oxPool(): Word[] {
  return getScopedWords().filter((word) => word.meaning.trim() !== '')
}
function renderOxRecords() {
  const list = loadOxRecords()
  $('#ox-record-list').replaceChildren(...(list.length ? list.map((item, index) => {
    const li = document.createElement('li')
    const date = new Date(item.at)
    const when = Number.isNaN(date.getTime()) ? '' : `${date.getMonth() + 1}/${date.getDate()}`
    li.innerHTML = `<span class="rank-n">${index + 1}</span><span class="rank-time">${item.score}점 <small>(${item.answered}문제 중)</small></span><span class="rank-date">${when}</span>`
    return li
  }) : [Object.assign(document.createElement('li'), { className: 'rank-empty', textContent: '아직 기록이 없어요.' })]))
}
function stopOxTimer() {
  if (oxTimerId !== null) window.clearInterval(oxTimerId)
  oxTimerId = null
  if (oxFlashId !== null) window.clearTimeout(oxFlashId)
  oxFlashId = null
  oxSession = null
}
function formatOxTime(ms: number): string {
  const total = Math.max(0, ms)
  const seconds = Math.floor(total / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.${Math.floor((total % 1000) / 100)}`
}
function renderOxHud() {
  if (!oxSession) return
  const left = remainingMs(oxSession, Date.now())
  $('#ox-timer').textContent = `⏱ ${formatOxTime(left)}`
  $('#ox-timer').classList.toggle('is-low', left <= 30000)
  $('#ox-bar-fill').style.width = `${Math.min(100, (left / (OX_SECONDS * 1000)) * 100)}%`
  $('#ox-count').textContent = `정답 ${oxSession.correct} · 오답 ${oxSession.wrong}`
}
function nextOxQuestion() {
  const pool = oxPool()
  if (oxQueue.length === 0) oxQueue = shuffleWords(pool)
  const word = oxQueue.pop()!
  oxQuestion = makeOxQuestion(word, pool)
  $('#ox-word').textContent = word.word
  $('#ox-reading').textContent = word.reading && word.reading !== word.word ? word.reading : ''
  $('#ox-meaning').textContent = oxQuestion.shown
}
function openOx() {
  stopOxTimer()
  $('#ox-intro').hidden = false
  $('#ox-play').hidden = true
  $('#ox-result').hidden = true
  renderOxRecords()
  showHomeSubview('ox')
  window.scrollTo({ top: 0 })
}
function startOx() {
  const poolSize = oxPool().length
  if (poolSize < OX_MIN_WORDS) {
    $('#ox-intro').querySelector('.ox-rule')!.textContent = `학습 범위에 맞는 단어가 ${poolSize}개뿐이에요. 단어가 ${OX_MIN_WORDS}개 이상 필요하니 '학습 범위'에서 범위를 넓혀 주세요.`
    return
  }
  stopOxTimer()
  oxQueue = []
  oxSession = newOxSession(Date.now())
  $('#ox-intro').hidden = true
  $('#ox-result').hidden = true
  $('#ox-play').hidden = false
  $('#ox-card').className = 'ox-card'
  nextOxQuestion()
  renderOxHud()
  oxTimerId = window.setInterval(() => {
    if (!oxSession) return
    if (isOxOver(oxSession, Date.now())) finishOx()
    else renderOxHud()
  }, 80)
}
function answerOxChoice(saidMatch: boolean) {
  if (!oxSession || !oxQuestion) return
  const result = answerOx(oxSession, oxQuestion, saidMatch, Date.now())
  if (result === null) { finishOx(); return }
  const card = $('#ox-card')
  card.className = `ox-card ${result ? 'is-right' : 'is-wrong'}`
  if (!result) { const pen = $('#ox-penalty'); pen.classList.remove('is-show'); void pen.offsetWidth; pen.classList.add('is-show') }
  if (oxFlashId !== null) window.clearTimeout(oxFlashId)
  oxFlashId = window.setTimeout(() => { card.className = 'ox-card' }, 160)
  renderOxHud()
  if (isOxOver(oxSession, Date.now())) { finishOx(); return }
  nextOxQuestion()
}
function finishOx() {
  const session = oxSession
  if (!session) return
  if (oxTimerId !== null) window.clearInterval(oxTimerId)
  oxTimerId = null
  oxSession = null
  let rankText = ''
  if (session.correct > 0) {
    const added = addOxRecord(loadOxRecords(), { score: session.correct, answered: session.answered, at: new Date().toISOString() })
    saveOxRecords(added.list)
    if (added.rank !== null) rankText = `🏆 내 기록 ${added.rank}위!`
  }
  const result = $('#ox-result')
  result.replaceChildren()
  const add = (tag: string, className: string, text: string) => { const el = document.createElement(tag); el.className = className; el.textContent = text; result.append(el); return el }
  add('p', 'ox-result-label', '결과')
  add('p', 'ox-result-score', `${session.correct}점`)
  if (rankText) add('p', 'ox-result-rank', rankText)
  add('p', 'ox-result-detail', `${session.answered}문제 · 정확도 ${oxAccuracy(session)}% · 오답 ${session.wrong}개(-${session.wrong * OX_PENALTY_SECONDS}초) · 최고 연속 ${session.bestStreak}개`)
  if (session.misses.length) {
    add('h3', 'yacht-records-title', '틀린 문제 복습')
    const list = document.createElement('ul')
    list.className = 'ox-miss-list'
    for (const miss of session.misses) {
      const li = document.createElement('li')
      const word = document.createElement('b'); word.textContent = miss.reading && miss.reading !== miss.word ? `${miss.word} (${miss.reading})` : miss.word
      const right = document.createElement('span'); right.className = 'is-right'; right.textContent = miss.meaning
      li.append(word, ' ', right)
      if (!miss.isMatch) { const wrong = document.createElement('s'); wrong.textContent = miss.shown; li.append(' ', wrong) }
      list.append(li)
    }
    result.append(list)
  }
  const again = add('button', 'ox-primary', '다시 도전') as HTMLButtonElement
  again.type = 'button'
  again.addEventListener('click', startOx)
  $('#ox-play').hidden = true
  result.hidden = false
  renderOxRecords()
}

$('#quiz-ox').addEventListener('click', openOx)
$('#ox-back').addEventListener('click', () => { stopOxTimer(); showHomeSubview('quiz') })
$('#ox-start').addEventListener('click', startOx)
$('#ox-yes').addEventListener('click', () => answerOxChoice(true))
$('#ox-no').addEventListener('click', () => answerOxChoice(false))
document.addEventListener('keydown', (event) => {
  if (!oxSession || oxPanel.hidden) return
  if (event.key === 'ArrowRight') { event.preventDefault(); answerOxChoice(true) }
  else if (event.key === 'ArrowLeft') { event.preventDefault(); answerOxChoice(false) }
})

// ---- 롤 오어 버스트 vs AI (게임/퍼즐) ----
type RbTurn = 'player' | 'ai' | 'between' // between: 두 쪽 다 이번 라운드를 마쳤고 다음 라운드를 기다리는 중
let rbState: RbState = newRbState() // 내 상태
let rbAi: RbState = newRbState() // AI 상태
let rbTurn: RbTurn = 'player'
let rbAiPlan: AiPlan | null = null
let rbRolling = false
let rbTimer: number | null = null // 주사위 굴림 연출 / AI 진행용 (한 번에 하나만 돈다)
let rbRecorded: { rank: number | null; outcome: 'win' | 'draw' | 'loss' } | null = null

const RB_AI_PAUSE = 1000
const rbRoundEnded = (state: RbState) => state.phase === 'busted' || state.phase === 'banked' || state.phase === 'over'

function loadRbRecords(): RbRecord[] {
  try { return normalizeRbRecords(JSON.parse(localStorage.getItem(RB_RECORD_KEY) ?? '[]')) } catch { return [] }
}
function saveRbRecords(list: RbRecord[]) {
  try { localStorage.setItem(RB_RECORD_KEY, JSON.stringify(list)) } catch { /* 이번 기록만 저장하지 못한다. */ }
}
function loadRbVersus(): RbVersus {
  try { return normalizeRbVersus(JSON.parse(localStorage.getItem(RB_VERSUS_KEY) ?? 'null')) } catch { return normalizeRbVersus(null) }
}
function renderRbRecords() {
  const list = loadRbRecords()
  const versus = loadRbVersus()
  $('#rb-versus').textContent = versus.win + versus.draw + versus.loss > 0 ? `AI 전적 ${versus.win}승 ${versus.draw}무 ${versus.loss}패` : ''
  $('#rb-record-list').replaceChildren(...(list.length ? list.map((item, index) => {
    const li = document.createElement('li')
    const date = new Date(item.at)
    const when = Number.isNaN(date.getTime()) ? '' : `${date.getMonth() + 1}/${date.getDate()}`
    li.innerHTML = `<span class="rank-n">${index + 1}</span><span class="rank-time">${item.score}점</span><span class="rank-date">${when}</span>`
    return li
  }) : [Object.assign(document.createElement('li'), { className: 'rank-empty', textContent: '아직 기록이 없어요.' })]))
}
function drawRbDie(value: number | null): HTMLElement {
  const die = document.createElement('div')
  die.className = `yacht-die rb-die${value === null ? ' is-blank' : ''}${rbRolling ? ' is-rolling' : ''}`
  if (value !== null) {
    const pips = PIP_CELLS[value]
    for (let cell = 0; cell < 9; cell += 1) die.append(Object.assign(document.createElement('i'), { className: pips.includes(cell) ? 'pip' : '' }))
  }
  return die
}
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

function renderRollBust() {
  const mine = rbTurn === 'player'
  // 지금 화면에 보여 줄 쪽: 내 차례(와 AI가 첫 굴림을 하기 전의 잠깐)에는 내 주사위, 그 밖에는 AI의 주사위
  const viewPlayer = mine || (rbTurn === 'ai' && rbAi.phase === 'start')
  const state = viewPlayer ? rbState : rbAi
  const gameOver = rbState.phase === 'over' && rbAi.phase === 'over' && rbTurn === 'between'
  $('#rb-round').textContent = `${rbState.round} / ${RB_ROUNDS}`
  $('#rb-round-score').textContent = String(state.roundScore)
  $('#rb-total').textContent = String(rbState.total)
  $('#rb-ai-total').textContent = String(rbAi.total)
  $('#rb-turn').textContent = gameOver ? '게임 종료' : mine ? '🙋 내 차례' : rbTurn === 'ai' ? '🤖 AI 차례' : '🤖 AI 차례가 끝났어요'
  $('#rb-turn').className = `rb-turn ${mine ? 'is-me' : 'is-ai'}`
  const bust = $('#rb-bust')
  if (state.bustNumber === null) bust.textContent = '첫 굴림의 합이 이번 라운드의 BUST 번호가 돼요.'
  else {
    const ways = sumWays(state.bustNumber)
    bust.innerHTML = `BUST 번호 <b>${state.bustNumber}</b><small>이 합이 나오면 BUST · 확률 ${ways}/36 (${Math.round((ways / 36) * 100)}%)</small>`
  }
  bust.classList.toggle('is-set', state.bustNumber !== null)
  const plan = $('#rb-plan')
  plan.hidden = mine || !rbAiPlan
  if (rbAiPlan) plan.textContent = `🤖 AI 계획: 기본 ${rbAiPlan.base}번 ${signed(rbAiPlan.adjust)}(점수 차 ${signed(rbAiPlan.gap)}) → ${rbAiPlan.rolls}번 굴리고 저장`
  $('#rb-dice').replaceChildren(drawRbDie(state.dice ? state.dice[0] : null), drawRbDie(state.dice ? state.dice[1] : null))
  const sum = state.dice ? state.dice[0] + state.dice[1] : 0
  const last = state.results[state.results.length - 1]
  const who = viewPlayer ? '' : 'AI: '
  let message = viewPlayer ? '주사위를 굴려 BUST 번호를 정하세요.' : 'AI가 주사위를 굴리고 있어요…'
  if (state.phase === 'play' && state.rolls === 0 && state.dice) message = `${who}합 ${sum}! 이 숫자가 BUST 번호예요.`
  else if (state.phase === 'play' && state.dice) message = viewPlayer ? `합 ${sum} → +${sum}점! 더 굴릴까요, 저장할까요?` : `AI: 합 ${sum} → +${sum}점`
  else if (last && last.round === state.round && last.outcome === 'bust') message = viewPlayer ? `💥 BUST! 합 ${sum}이 나와 이번 라운드 점수 ${last.lost}점을 잃었어요.` : `💥 AI가 BUST! 합 ${sum}이 나와 ${last.lost}점을 잃었어요.`
  else if (last && last.round === state.round && last.outcome === 'bank') message = viewPlayer ? `✅ ${last.points}점을 저장했어요.` : `✅ AI가 ${last.points}점을 저장했어요.`
  $('#rb-message').textContent = message
  $('#rb-message').classList.toggle('is-bust', !!last && last.round === state.round && last.outcome === 'bust' && rbRoundEnded(state))
  const roll = $('#rb-roll') as HTMLButtonElement
  const bank = $('#rb-bank') as HTMLButtonElement
  if (mine) {
    roll.textContent = rbState.phase === 'start' ? '🎲 굴려서 BUST 번호 정하기' : '🎲 한 번 더 굴리기'
    roll.disabled = rbRolling || !canRoll(rbState)
  } else if (rbTurn === 'ai') { roll.textContent = '🤖 AI가 굴리는 중…'; roll.disabled = true }
  else { roll.textContent = gameOver ? '게임 끝' : `다음 라운드 (${rbState.round + 1}/${RB_ROUNDS})`; roll.disabled = gameOver }
  bank.hidden = !(mine && rbState.phase === 'play')
  bank.disabled = rbRolling || !canBank(rbState)
  bank.textContent = canBank(rbState) ? `저장하기 (+${rbState.roundScore}점)` : '저장하기'
  const outcomeText = (result: RbState['results'][number] | undefined) => (!result ? '…' : result.outcome === 'bust' ? `💥${result.bustNumber}(-${result.lost})` : `✅+${result.points}`)
  $('#rb-history').replaceChildren(...rbState.results.map((result, index) => {
    const li = document.createElement('li')
    const aiResult = rbAi.results[index]
    li.className = result.outcome === 'bust' ? 'is-bust' : 'is-bank'
    li.textContent = `${result.round}R 나 ${outcomeText(result)} · AI ${outcomeText(aiResult)}`
    return li
  }))
  const resultBox = $('#rb-result')
  if (gameOver && rbRecorded) {
    const title = rbRecorded.outcome === 'win' ? '🎉 승리!' : rbRecorded.outcome === 'loss' ? '😢 패배' : '🤝 무승부'
    resultBox.hidden = false
    resultBox.replaceChildren(Object.assign(document.createElement('strong'), { textContent: `${title} ${rbState.total} : ${rbAi.total}` }), document.createElement('br'), document.createTextNode(rbRecorded.rank ? `🏆 내 점수 ${rbState.total}점, 기록 ${rbRecorded.rank}위!` : `내 점수 ${rbState.total}점`))
  } else resultBox.hidden = true
}
function clearRbTimer() {
  if (rbTimer !== null) window.clearTimeout(rbTimer)
  rbTimer = null
  rbRolling = false
}
function openRollBust() {
  clearRbTimer()
  rbState = newRbState(); rbAi = newRbState(); rbTurn = 'player'; rbAiPlan = null; rbRecorded = null
  renderRbRecords(); renderRollBust()
  showHomeSubview('rollbust')
  window.scrollTo({ top: 0 })
}
function afterRbPlayerMove() {
  if (!rbRoundEnded(rbState)) { renderRollBust(); return }
  rbTurn = 'ai'; rbAiPlan = null
  renderRollBust()
  rbTimer = window.setTimeout(aiStep, RB_AI_PAUSE)
}
/** AI 차례를 한 걸음씩 진행한다: 첫 굴림(계획 세우기) → 계획한 횟수만큼 굴림 → 저장. */
function aiStep() {
  rbTimer = null
  if (rbTurn !== 'ai') return
  if (rbAi.phase === 'start') {
    const rolled = rollRb(rbAi)
    if (!rolled) return
    rbAi = rolled
    rbAiPlan = aiPlan(rolled.bustNumber!, rbState.total - rbAi.total) // 점수 차 = 내 총점 - AI 총점
  } else if (rbAi.phase === 'play' && rbAiPlan) {
    const next = aiShouldBank(rbAi, rbAiPlan) ? bankRb(rbAi) : rollRb(rbAi)
    if (!next) return
    rbAi = next
  }
  if (rbRoundEnded(rbAi)) { rbTurn = 'between'; finishRbIfOver(); renderRollBust(); return }
  renderRollBust()
  rbTimer = window.setTimeout(aiStep, RB_AI_PAUSE)
}
function finishRbIfOver() {
  if (rbState.phase !== 'over' || rbAi.phase !== 'over' || rbRecorded) return
  const outcome = rbOutcome(rbState.total, rbAi.total)
  let rank: number | null = null
  if (rbState.total > 0) {
    const added = addRbRecord(loadRbRecords(), { score: rbState.total, at: new Date().toISOString() })
    saveRbRecords(added.list)
    rank = added.rank
  }
  const versus = loadRbVersus()
  versus[outcome] += 1
  try { localStorage.setItem(RB_VERSUS_KEY, JSON.stringify(versus)) } catch { /* 전적만 저장하지 못한다. */ }
  rbRecorded = { rank, outcome }
  renderRbRecords()
}
function rbRollAction() {
  if (rbRolling) return
  if (rbTurn === 'between') {
    const mineNext = nextRoundRb(rbState); const aiNext = nextRoundRb(rbAi)
    if (!mineNext || !aiNext) return
    rbState = mineNext; rbAi = aiNext; rbTurn = 'player'; rbAiPlan = null
    renderRollBust(); return
  }
  if (rbTurn !== 'player' || !canRoll(rbState)) return
  const next = rollRb(rbState)
  if (!next) return
  rbRolling = true
  renderRollBust() // 굴러가는 동안은 이전 눈을 흔들어 보여 준다
  rbTimer = window.setTimeout(() => {
    rbRolling = false; rbTimer = null
    rbState = next
    afterRbPlayerMove()
  }, 450)
}
$('#quiz-rollbust').addEventListener('click', openRollBust)
$('#rb-back').addEventListener('click', () => { clearRbTimer(); rbTurn = 'between'; showHomeSubview('games') })
$('#rb-roll').addEventListener('click', rbRollAction)
$('#rb-bank').addEventListener('click', () => {
  if (rbRolling || rbTurn !== 'player') return
  const next = bankRb(rbState)
  if (!next) return
  rbState = next
  afterRbPlayerMove()
})
$('#rb-new').addEventListener('click', openRollBust)

// ---- 포커 스퀘어 ----
let psState: PsState = newPsState()
let psLast: number | null = null // 방금 카드를 놓은 칸
let psMessage = ''
let psRecorded: { rank: number | null } | null = null

function loadPsRecords(): PsRecord[] {
  try { return normalizePsRecords(JSON.parse(localStorage.getItem(PS_RECORD_KEY) ?? '[]')) } catch { return [] }
}
function savePsGame() { // 진행 중인 게임은 나갔다 와도 이어서 한다
  try {
    if (isPsOver(psState)) localStorage.removeItem(PS_GAME_KEY)
    else localStorage.setItem(PS_GAME_KEY, JSON.stringify(psState))
  } catch { /* 이어하기만 되지 않는다. */ }
}
function loadPsGame(): PsState {
  try { return normalizePsState(JSON.parse(localStorage.getItem(PS_GAME_KEY) ?? 'null')) ?? newPsState() } catch { return newPsState() }
}
function renderPsRecords() {
  const list = loadPsRecords()
  $('#ps-record-list').replaceChildren(...(list.length ? list.map((item, index) => {
    const li = document.createElement('li')
    const date = new Date(item.at)
    const when = Number.isNaN(date.getTime()) ? '' : `${date.getMonth() + 1}/${date.getDate()}`
    li.innerHTML = `<span class="rank-n">${index + 1}</span><span class="rank-time">${item.score}점</span><span class="rank-date">${when}</span>`
    return li
  }) : [Object.assign(document.createElement('li'), { className: 'rank-empty', textContent: '아직 기록이 없어요.' })]))
}
function psFace(id: number): HTMLElement {
  const card = cardOf(id)
  const face = document.createElement('span')
  face.className = `ps-face${card.suit === 1 || card.suit === 2 ? ' is-red' : ''}`
  face.append(Object.assign(document.createElement('b'), { textContent: PS_RANK_LABELS[card.rank] }), Object.assign(document.createElement('i'), { textContent: PS_SUITS[card.suit] }))
  return face
}
/** 줄의 족보·점수 칸: 5장이 차면 족보와 점수, 덜 찼으면 지금까지 만들어진 같은 숫자 족보를 흐리게 보여 준다. */
function psScoreCell(result: LineResult | null, tag = 'div', prefix = ''): HTMLElement {
  const cell = document.createElement(tag)
  cell.className = 'ps-score'
  if (prefix) cell.append(Object.assign(document.createElement('span'), { className: 'ps-score-name', textContent: prefix }))
  if (!result || !result.hand) { cell.classList.add('is-empty'); if (result) cell.append('–'); return cell }
  const info = handInfo(result.hand)
  cell.append(Object.assign(document.createElement('b'), { textContent: info.label }))
  if (result.complete) {
    cell.classList.add('is-complete')
    if (info.points === 0) cell.classList.add('is-zero')
    if (info.points >= 20) cell.classList.add('is-high')
    cell.append(Object.assign(document.createElement('em'), { textContent: `+${info.points}` }))
  } else cell.classList.add('is-partial')
  return cell
}
function renderPokerSquare() {
  const over = isPsOver(psState)
  const results = lineResults(psState)
  const byId = new Map(results.map((result) => [result.line.id, result]))
  const total = totalPsScore(psState)
  const current = currentCard(psState)
  $('#ps-left').textContent = String(PS_CELLS - psState.placed)
  $('#ps-total').textContent = String(total)
  $('#ps-next').replaceChildren(...(current === null ? [Object.assign(document.createElement('span'), { className: 'ps-end', textContent: '끝' })] : [psFace(current)]))
  $('#ps-next').classList.toggle('is-blank', current === null)

  const nodes: HTMLElement[] = []
  for (let row = 0; row < PS_SIZE; row += 1) {
    for (let col = 0; col < PS_SIZE; col += 1) {
      const cell = row * PS_SIZE + col
      const id = psState.grid[cell]
      const button = document.createElement('button')
      button.type = 'button'
      button.className = `ps-cell${id !== null ? ' has-card' : ''}${psLast === cell ? ' is-last' : ''}`
      button.dataset.psCell = String(cell)
      button.disabled = id !== null || over
      button.setAttribute('aria-label', id !== null ? `${row + 1}행 ${col + 1}열 ${cardLabel(id)}` : `${row + 1}행 ${col + 1}열 빈 칸${current !== null ? `, ${cardLabel(current)} 놓기` : ''}`)
      if (id !== null) button.append(psFace(id))
      nodes.push(button)
    }
    nodes.push(psScoreCell(byId.get(`row${row}`)!))
  }
  for (let col = 0; col < PS_SIZE; col += 1) nodes.push(psScoreCell(byId.get(`col${col}`)!))
  nodes.push(Object.assign(document.createElement('div'), { className: 'ps-corner' }))
  $('#ps-board').replaceChildren(...nodes)
  $('#ps-diags').replaceChildren(psScoreCell(byId.get('diagDown')!, 'div', '↘ 대각선'), psScoreCell(byId.get('diagUp')!, 'div', '↗ 대각선'))

  $('#ps-message').textContent = over ? '모든 칸을 채웠어요!' : psMessage || (psState.placed === 0 ? '빈 칸을 눌러 카드를 놓아 보세요.' : '다음 카드를 놓을 빈 칸을 골라 주세요.')
  const resultBox = $('#ps-result')
  if (over && psRecorded) {
    resultBox.hidden = false
    resultBox.textContent = `🎉 최종 ${total}점 · ${psRecorded.rank ? `🏆 ${psRecorded.rank}위!` : `최고 기록 ${PS_RECORD_LIMIT}위 안에는 들지 못했어요.`}`
  } else resultBox.hidden = true
}
function startPokerSquare(fresh: boolean) {
  psState = fresh ? newPsState() : loadPsGame()
  psLast = null; psMessage = ''; psRecorded = null
  savePsGame(); renderPsRecords(); renderPokerSquare()
}
function openPokerSquare() { startPokerSquare(false); showHomeSubview('pokersq'); window.scrollTo({ top: 0 }) }
function placePsCard(cell: number) {
  const next = placeCard(psState, cell)
  if (!next) return
  const wasComplete = new Set(lineResults(psState).filter((result) => result.complete).map((result) => result.line.id))
  const done = lineResults(next).filter((result) => result.complete && !wasComplete.has(result.line.id))
  psState = next; psLast = cell
  psMessage = done.map((result) => { const info = handInfo(result.hand!); return `${result.line.label} ${info.label}${info.points ? ` +${info.points}` : ''}` }).join(' · ')
  if (isPsOver(psState)) {
    const score = totalPsScore(psState)
    const added = addPsRecord(loadPsRecords(), { score, at: new Date().toISOString() })
    try { localStorage.setItem(PS_RECORD_KEY, JSON.stringify(added.list)) } catch { /* 이번 기록만 저장하지 못한다. */ }
    psRecorded = { rank: added.rank }
    renderPsRecords()
  }
  savePsGame(); renderPokerSquare()
}
$('#ps-hand-table').replaceChildren(...PS_HANDS.map((hand) => {
  const li = document.createElement('li')
  li.append(Object.assign(document.createElement('span'), { textContent: hand.label }), Object.assign(document.createElement('strong'), { textContent: `${hand.points}점` }))
  return li
}))
$('#quiz-pokersq').addEventListener('click', openPokerSquare)
$('#ps-back').addEventListener('click', () => showHomeSubview('games'))
$('#ps-board').addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-ps-cell]')
  if (button && !button.disabled) placePsCard(Number(button.dataset.psCell))
})
$('#ps-new').addEventListener('click', () => {
  if (!isPsOver(psState) && psState.placed > 0 && !window.confirm('진행 중인 게임을 버리고 새로 시작할까요?')) return
  startPokerSquare(true)
})

function openMines() { startMinesGame(minesLevel); showHomeSubview('mines'); window.scrollTo({ top: 0 }) }

$('#quiz-mines').addEventListener('click', openMines)
$('#mines-back').addEventListener('click', () => { stopMinesTimer(); showHomeSubview('games') })
$('#mines-new').addEventListener('click', () => startMinesGame())
$('#mines-levels').addEventListener('click', (event) => {
  const level = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-mines-level]')?.dataset.minesLevel as MinesLevel | undefined
  if (!level || level === minesLevel) return
  if (minesGame.status === 'playing' && !window.confirm('진행 중인 게임을 버리고 난이도를 바꿀까요?')) return
  startMinesGame(level)
})
document.querySelectorAll<HTMLButtonElement>('[data-mines-mode]').forEach((button) => button.addEventListener('click', () => { minesMode = button.dataset.minesMode as 'open' | 'flag'; renderMines() }))
const minesBoard = $('#mines-board')
const minesIndexOf = (event: Event) => {
  const cell = (event.target as HTMLElement).closest<HTMLButtonElement>('.mines-cell')
  return cell ? Number(cell.dataset.index) : null
}
let minesSuppressClick = false
minesBoard.addEventListener('pointerdown', (event) => {
  const index = minesIndexOf(event)
  if (index === null || event.pointerType === 'mouse') return // 마우스는 오른쪽 버튼(contextmenu)으로 깃발을 꽂는다
  minesSuppressClick = false
  if (minesPress) window.clearTimeout(minesPress.timer)
  minesPress = { index, timer: window.setTimeout(() => { minesSuppressClick = true; minesPress = null; minesFlagCell(index, true) }, 380) }
})
const cancelMinesPress = () => { if (minesPress) { window.clearTimeout(minesPress.timer); minesPress = null } }
minesBoard.addEventListener('pointerup', cancelMinesPress)
minesBoard.addEventListener('pointerleave', cancelMinesPress)
minesBoard.addEventListener('pointercancel', cancelMinesPress)
minesBoard.addEventListener('click', (event) => {
  const index = minesIndexOf(event)
  if (index === null) return
  if (minesSuppressClick) { minesSuppressClick = false; return }
  minesTapCell(index)
})
minesBoard.addEventListener('contextmenu', (event) => {
  event.preventDefault()
  const index = minesIndexOf(event)
  if (index !== null) minesFlagCell(index)
})

$('#nav-home').addEventListener('click', goHome)
$('#nav-scope').addEventListener('click', showScopePage)
$('#nav-settings').addEventListener('click', showSettingsPage)
$('#nav-achievements').addEventListener('click', showAchievementsPage)
$('#tile-jpop').addEventListener('click', showJpopPage)
$('#update-banner-reload').addEventListener('click', reloadForUpdate)
$('#tile-listening').addEventListener('click', () => showHomeSubview('listening'))
$('#listening-radio').addEventListener('click', showRadioPage)
$('#listening-script').addEventListener('click', () => showScriptPage('listening'))
$('#reading-script').addEventListener('click', () => showScriptPage('reading'))
$('#script-manage').addEventListener('click', () => showScriptPage('manage'))
$('#radio-back').addEventListener('click', showListeningMenu)
$('#radio-toggle').addEventListener('click', () => { if (radioState === 'playing' || radioState === 'buffering' || radioState === 'loading') pauseRadio(); else void startRadio() })
window.addEventListener('pagehide', saveRadioStats)
document.addEventListener('visibilitychange', () => { if (document.hidden) saveRadioStats() })
$('#jpop-home').addEventListener('click', goHome)
$('#jpop-artist').addEventListener('change', renderJpopSongOptions)
$('#jpop-song').addEventListener('change', renderJpopLyrics)
$('#level-trigger').addEventListener('click', () => ($('#level-dialog') as HTMLDialogElement).showModal())
$('#level-dialog-close').addEventListener('click', () => ($('#level-dialog') as HTMLDialogElement).close())
$('#level-dialog').addEventListener('click', (event) => { if (event.target === $('#level-dialog')) ($('#level-dialog') as HTMLDialogElement).close() })
$('#learned-summary-toggle').addEventListener('click', () => {
  const panel = $('#daily-history'); panel.hidden = !panel.hidden
  $('#learned-summary-toggle').setAttribute('aria-expanded', String(!panel.hidden))
})
$('#quiz-summary-toggle').addEventListener('click', () => {
  const panel = $('#quiz-history'); panel.hidden = !panel.hidden
  $('#quiz-summary-toggle').setAttribute('aria-expanded', String(!panel.hidden))
})
function renderBackupInfo() {
  let last = ''
  try { last = localStorage.getItem(LAST_BACKUP_KEY) ?? '' } catch { /* ignore */ }
  $('#backup-last').textContent = last ? `마지막 백업: ${formatExamDate(last)}` : '아직 백업한 적이 없어요.'
}
$('#backup-export').addEventListener('click', async () => {
  const status = $('#backup-status')
  try {
    const blob = new Blob([await createFullBackup()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a'); const now = new Date(); const pad = (n: number) => String(n).padStart(2, '0')
    link.href = url; link.download = `iinwha-jlpt-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`
    document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 10000)
    try { localStorage.setItem(LAST_BACKUP_KEY, now.toISOString()) } catch { /* ignore */ }
    status.textContent = '백업 파일을 저장했어요. 파일 앱이나 클라우드에 잘 보관해 주세요.'; renderBackupInfo()
  } catch { status.textContent = '백업 파일을 만들지 못했어요. 다시 시도해 주세요.' }
})
$('#backup-import').addEventListener('click', () => ($('#backup-file') as HTMLInputElement).click())
$('#backup-file').addEventListener('change', async (event) => {
  const input = event.currentTarget as HTMLInputElement
  const file = input.files?.[0]; input.value = ''
  if (!file) return
  const status = $('#backup-status')
  try {
    const parsed = parseFullBackup(await file.text())
    const when = parsed.exportedAt ? formatExamDate(parsed.exportedAt) : '날짜 알 수 없음'
    if (!window.confirm(`백업(${when})으로 복원할까요?\n\n지금 기기의 학습 기록과 스크립트가 모두 이 백업 내용으로 바뀌어요.${parsed.skipped ? `\n(읽을 수 없는 스크립트 ${parsed.skipped}개는 제외돼요)` : ''}`)) return
    status.textContent = '복원하는 중이에요…'
    await restoreFullBackup(parsed)
    status.textContent = '복원했어요. 앱을 다시 불러옵니다.'
    window.setTimeout(() => window.location.reload(), 600)
  } catch (error) { status.textContent = error instanceof Error && error.message ? error.message : '백업 파일을 읽지 못했어요.' }
})
renderBackupInfo()

document.querySelectorAll<HTMLButtonElement>('[data-reset]').forEach((button) => button.addEventListener('click', () => resetLearningData(button.dataset.reset as 'marks' | 'daily' | 'quiz' | 'all')))
$('#tile-today').addEventListener('click', () => startStudy('today'))
$('#tile-pattern').addEventListener('click', () => startStudy('pattern'))
$('#calendar-prev').addEventListener('click', () => { calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1); renderMonthlyCalendar() })
$('#calendar-next').addEventListener('click', () => { calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1); renderMonthlyCalendar() })
$('#tile-quiz').addEventListener('click', () => showHomeSubview('quiz'))
$('#tile-exam').addEventListener('click', () => showHomeSubview('exam'))
$('#tile-stats').addEventListener('click', () => showHomeSubview('stats'))
$('#tile-games').addEventListener('click', () => showHomeSubview('games'))
$('#exam-start').addEventListener('click', () => { void startExam() })
$('#tile-review').addEventListener('click', () => showHomeSubview('review'))
$('#subview-back').addEventListener('click', goHome)
$('#story-home').addEventListener('click', goHome)
$('#story-tab-create').addEventListener('click', () => showStoryTab('create'))
$('#story-tab-list').addEventListener('click', () => showStoryTab('list'))
$('#story-word-search').addEventListener('input', () => renderStoryWordList())
$('#story-category-filter').addEventListener('change', () => renderStoryWordList())
$('#story-load-more').addEventListener('click', () => { storyWordLimit += 80; renderStoryWordList(false) })
$('#story-generate').addEventListener('click', () => { void generateStory() })
$('#story-list-search').addEventListener('input', renderStoryList)
$('#story-save').addEventListener('click', saveCurrentStory)
$('#story-regenerate').addEventListener('click', regenerateCurrentStory)
$('#story-reading-back').addEventListener('click', backFromStoryReader)
$('#story-word-detail-close').addEventListener('click', () => storyWordDetail.close())
storyWordDetail.addEventListener('click', (event) => { if (event.target === storyWordDetail) storyWordDetail.close() })
$('#story-word-detail-speak').addEventListener('click', () => { if (currentDetailWord) speakJapaneseText(currentDetailWord.reading || currentDetailWord.word) })
$('#quiz-meaning').addEventListener('click', () => startQuiz('meaning'))
$('#quiz-word').addEventListener('click', () => startQuiz('word'))
$('#quiz-listening').addEventListener('click', () => startQuiz('listening'))
$('#quiz-kanji-reading').addEventListener('click', () => startQuiz('kanjiReading'))
$('#quiz-kanji-writing').addEventListener('click', () => startQuiz('kanjiWriting'))
$('#quiz-context').addEventListener('click', () => startQuiz('context'))
$('#quiz-pattern1').addEventListener('click', () => startQuiz('pattern1'))
$('#quiz-pattern2').addEventListener('click', () => startQuiz('pattern2'))
$('#quiz-order').addEventListener('click', () => { void startOrderQuiz() })
$('#review-due').addEventListener('click', () => startStudy('review'))
$('#review-weak').addEventListener('click', () => startStudy('weak'))
$('#review-star').addEventListener('click', () => startStudy('star'))
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-star-scope-action]')) {
  button.addEventListener('click', () => { starScope = button.dataset.starScopeAction === 'all' ? [...STAR_LEVELS] : []; saveStarScope(); renderStarScopeOptions(); updateMenuCounts() })
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-scope-action]')) {
  button.addEventListener('click', () => {
    const key = button.dataset.scopeAction as ScopeKey
    if (key !== 'partsOfSpeech') return
    const container = $<HTMLDivElement>(`#scope-${key}`)
    scopeSelection[key] = button.dataset.action === 'all'
      ? [...container.querySelectorAll<HTMLInputElement>('input')].map((input) => input.value)
      : []
    saveScope(); renderScopeOptions(); updateMenuCounts()
  })
}
$('#setting-auto-play').addEventListener('change', (event) => { settings.autoPlayWord = (event.currentTarget as HTMLInputElement).checked; saveSettings() })
$('#setting-example-reading').addEventListener('change', (event) => { settings.showExampleReading = (event.currentTarget as HTMLInputElement).checked; saveSettings(); if (settings.showExampleReading) void loadAsyncTokenizer().catch(() => {}); if (!study.hidden) renderCard() })
$('#setting-auto-examples').addEventListener('change', (event) => { settings.autoShowExamples = (event.currentTarget as HTMLInputElement).checked; saveSettings() })
$('#setting-jpop-font-size').addEventListener('input', (event) => { settings.jpopFontSize = clampJpopFontSize(Number((event.currentTarget as HTMLInputElement).value)); saveSettings(); applyJpopFontSize() })
for (const kind of Object.keys(TEXT_SIZES) as TextSizeKind[]) {
  $(`#setting-text-size-${kind}`).addEventListener('input', (event) => {
    settings[TEXT_SIZES[kind].key] = clampTextSize(kind, Number((event.currentTarget as HTMLInputElement).value))
    saveSettings(); applyTextSizes()
  })
}
$('#setting-dark-mode').addEventListener('change', (event) => { settings.darkMode = (event.currentTarget as HTMLInputElement).checked; saveSettings(); applyTheme() })
for (const select of document.querySelectorAll<HTMLSelectElement>('[data-quiz-count]')) {
  select.addEventListener('change', () => {
    settings.quizCounts[select.dataset.quizCount as QuizMode] = Number(select.value)
    saveSettings()
  })
}
function leaveStudy() {
  goHome()
  if (studyMode === 'review' || studyMode === 'weak' || studyMode === 'star') showHomeSubview('review')
}
$('#back-home').addEventListener('click', leaveStudy)
$('#empty-home').addEventListener('click', leaveStudy)
flashcard.addEventListener('click', () => { if (deck[cardIndex]) { revealed = !revealed; if (revealed) meaningSeen = true; renderCard() } })
$('#toggle-examples').addEventListener('click', () => { examplesVisible = !examplesVisible; renderCard() })
$('#speak').addEventListener('click', () => {
  const word = deck[cardIndex]
  if (word) speakJapaneseText(wordSpeech(word))
})
document.querySelectorAll<HTMLButtonElement>('[data-mark]').forEach((button) => button.addEventListener('click', () => {
  const word = deck[cardIndex]; if (!word) return
  marks[word.id] = { mark: button.dataset.mark as Mark, at: Date.now() }; saveMarks()
  if (studyMode === 'today' || studyMode === 'pattern') recordLearnedWord(word.id)
  updateMenuCounts()
  cardIndex += 1; injectDueWords(); revealed = false; meaningSeen = false; examplesVisible = settings.autoShowExamples; renderCard()
  const nextWord = deck[cardIndex]
  if (nextWord && settings.autoPlayWord) speakJapaneseText(wordSpeech(nextWord))
}))
$('#listen-again').addEventListener('click', speakQuizQuestion)

// ---------- 종합 테스트 ----------
// 퀴즈 메뉴 타일과 같은 순서로 출제한다
const EXAM_ALL_MODES: QuizMode[] = ['meaning', 'word', 'listening', 'kanjiReading', 'kanjiWriting', 'context', 'pattern1', 'pattern2', 'order']

function examAttemptsLeft() { return Math.max(0, EXAM_DAILY_LIMIT - (examStore.attempts[localDateKey()] ?? 0)) }

function renderExamPanel() {
  const left = examAttemptsLeft()
  $('#exam-attempts').textContent = examRunning ? '시험이 진행 중이에요.' : `오늘 남은 응시 횟수 ${left} / ${EXAM_DAILY_LIMIT}`
  ;($('#exam-start') as HTMLButtonElement).disabled = left <= 0 || examRunning
  $('#exam-tile-copy').textContent = left > 0 ? `오늘 ${left}회 남음` : '오늘 응시를 모두 마쳤어요'
  const chart = buildExamChart(examStore.records)
  $('#exam-chart').replaceChildren(...(chart ? [chart] : [Object.assign(document.createElement('p'), { className: 'exam-empty', textContent: '시험을 2번 이상 보면 점수 향상 그래프가 나타나요.' })]))
  const rows = examStore.records.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30)
  $('#exam-records').replaceChildren(...(rows.length ? rows.map((record) => {
    const row = document.createElement('div'); row.className = 'exam-record-row'
    const date = document.createElement('span'); date.className = 'exam-record-date'; date.textContent = formatExamDate(record.at)
    const note = document.createElement('small'); note.textContent = record.reason === 'timeout' ? '시간 종료' : record.reason === 'exit' ? '중도 종료' : record.reason === 'aborted' ? '비정상 종료' : ''
    const score = document.createElement('strong'); score.textContent = `${record.score}점`
    const detail = document.createElement('small'); detail.textContent = `${record.correct}/${record.total}`
    row.append(date, note, detail, score); return row
  }) : [Object.assign(document.createElement('p'), { className: 'exam-empty', textContent: '아직 시험 기록이 없어요.' })]))
}

function formatClock(totalSeconds: number) {
  const seconds = Math.max(0, totalSeconds)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function updateExamTimer() {
  const remaining = Math.ceil((examDeadline - Date.now()) / 1000)
  const timer = $('#exam-timer')
  timer.textContent = `남은 시간 ${formatClock(remaining)}`
  timer.classList.toggle('is-urgent', remaining <= 300)
  if (remaining <= 0 && examRunning) finishExam('timeout')
}

/** 유형별 출제 수: 기본 3문제, 듣기·문맥 구성·어순 배열은 1문제씩 더(총 30문제). */
const EXAM_QUOTA: Record<QuizMode, number> = { meaning: 3, word: 3, listening: 4, kanjiReading: 3, kanjiWriting: 3, context: 4, pattern1: 3, pattern2: 3, order: 4 }

/** 유형별 정해진 수만큼 뽑아 섞는다. 어떤 유형을 만들 수 없으면 만들 수 있는 유형에서 모자란 만큼 더 뽑는다. */
async function makeExamQuestions(): Promise<Question[]> {
  const eligible = EXAM_ALL_MODES.filter((mode) => (mode === 'order' ? orderSentences().length >= 10 : quizPool(mode).length >= 10))
  const made: Question[] = []
  const build = async (mode: QuizMode, count: number) => {
    let list: Question[] = []
    try { list = mode === 'order' ? await makeOrderQuestions(count) : makeQuestions(mode, count) } catch { list = [] }
    for (const question of list) made.push({ ...question, mode })
    return list.length
  }
  const working: QuizMode[] = []
  for (const mode of eligible) { if ((await build(mode, EXAM_QUOTA[mode])) > 0) working.push(mode) }
  for (let round = 0; round < 6 && made.length < EXAM_QUESTIONS && working.length; round++) {
    await build(working[round % working.length], EXAM_QUESTIONS - made.length)
  }
  // 유형 순서대로 묶어서 내고, 같은 유형 안에서만 무작위
  const order = new Map(EXAM_ALL_MODES.map((mode, index) => [mode, index]))
  return made.sort((a, b) => (order.get(a.mode!) ?? 0) - (order.get(b.mode!) ?? 0)).slice(0, EXAM_QUESTIONS)
}

let examStarting = false
async function startExam() {
  if (examStarting || examRunning) return
  if (examAttemptsLeft() <= 0) { $('#exam-attempts').textContent = `오늘은 ${EXAM_DAILY_LIMIT}번 모두 응시했어요. 내일 다시 도전해 주세요.`; return }
  if (!window.confirm(`종합 테스트를 시작할까요?\n\n· ${EXAM_QUESTIONS}문제 (유형별 3문제, 듣기·문맥 구성·어순 배열은 4문제), 제한 시간 ${EXAM_MINUTES}분\n· 80점 이상이면 점수 × 3 경험치\n· 시작하면 나갈 수 없고, 나가면 바로 종료돼요\n· 오늘 응시 횟수 1회가 사용돼요 (남은 횟수 ${examAttemptsLeft()}회)`)) return
  examStarting = true
  const button = $('#exam-start') as HTMLButtonElement
  button.disabled = true; $('#exam-attempts').textContent = '문제를 준비하는 중이에요…'
  try {
    const nextQuestions = await makeExamQuestions()
    if (nextQuestions.length < EXAM_QUESTIONS) { $('#exam-attempts').textContent = `현재 학습 범위에서 ${EXAM_QUESTIONS}문제를 만들 수 없어요. 학습 범위를 넓혀 주세요.`; button.disabled = false; return }
    const day = localDateKey()
    examStore.attempts[day] = (examStore.attempts[day] ?? 0) + 1
    examStore.inProgress = { day, startedAt: new Date().toISOString() }
    saveExamStore(examStore)
    examMode = true; examRunning = true; quizFullScope = false
    quizMode = 'meaning'; questions = nextQuestions; answers = Array(questions.length).fill(null); quizChecked = Array(questions.length).fill(false); quizIndex = 0; quizDone = false; quizResultProcessed = true; quizXpChange = 0; quizBaseXp = 0; quizGradeBonus = 0
    examDeadline = Date.now() + EXAM_MINUTES * 60 * 1000
    window.clearInterval(examTimerId); examTimerId = window.setInterval(updateExamTimer, 500)
    home.hidden = true; study.hidden = true; quiz.hidden = false
    window.scrollTo({ top: 0 })
    renderQuiz(true)
  } catch {
    $('#exam-attempts').textContent = '시험을 시작하지 못했어요. 다시 시도해 주세요.'; button.disabled = false
  } finally { examStarting = false }
}

/** 시험을 끝내고 점수를 점수판에 기록한다. 풀지 못한 문제는 오답으로 센다. */
function finishExam(reason?: 'timeout' | 'exit') {
  if (!examRunning) return
  examRunning = false
  window.clearInterval(examTimerId)
  const correct = questions.reduce((sum, q, i) => sum + Number(answers[i] === q.answer.id), 0)
  const total = questions.length
  const now = new Date()
  examStore.records.push({ id: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`, at: now.toISOString(), day: localDateKey(now), score: Math.round(correct / total * 100), correct, total, ...(reason ? { reason } : {}) })
  examStore.records = examStore.records.slice(-200)
  examStore.inProgress = null
  saveExamStore(examStore)
  const score = Math.round(correct / total * 100)
  examXp = score >= EXAM_XP_MIN_SCORE ? score * EXAM_XP_PER_POINT : 0
  if (examXp > 0) awardXp(examXp)
  checkExamAchievements(score, now)
  quizChecked = quizChecked.map(() => true)
  quizDone = true
  if (reason !== 'exit') renderQuiz()
}

function renderExamResult() {
  const correct = questions.reduce((sum, q, i) => sum + Number(answers[i] === q.answer.id), 0)
  const score = Math.round(correct / questions.length * 100)
  const last = examStore.records[examStore.records.length - 1]
  const scoreLabel = document.createElement('span'); scoreLabel.textContent = `${score}점`
  const correctLabel = document.createElement('small'); correctLabel.textContent = `(${correct}/${questions.length})`
  $('#quiz-score').replaceChildren(scoreLabel, correctLabel)
  $('#quiz-grade').textContent = last?.reason === 'timeout' ? '시간 종료' : '종합 테스트'
  $('#quiz-xp').textContent = examXp > 0 ? `경험치 +${examXp} XP 획득` : `${EXAM_XP_MIN_SCORE}점 이상이면 경험치를 받아요`
  $('#quiz-xp-detail').textContent = `점수판에 기록했어요 · 남은 응시 횟수 ${examAttemptsLeft()} / ${EXAM_DAILY_LIMIT}`
  $('#quiz-message').textContent = ''
  ;($('#quiz-retry') as HTMLButtonElement).hidden = true
  $('#exam-timer').hidden = true
  const missed = questions.flatMap((q, i) => (answers[i] === q.answer.id ? [] : [{ q, selected: q.options.find((w) => w.id === answers[i]) }]))
  $('#quiz-review').replaceChildren(...(missed.length ? missed.map(({ q, selected }) => {
    const m = q.mode ?? quizMode
    const item = document.createElement('article'); item.className = 'review-item'
    const tag = document.createElement('small'); tag.textContent = quizModeLabel(m)
    const title = document.createElement('strong'); title.textContent = q.order ? q.order.sentence : q.answer.reading ? `${q.answer.word} (${q.answer.reading})` : q.answer.word
    const your = document.createElement('p'); your.textContent = `내 답: ${selected ? quizOptionLabel(selected, m) : '선택하지 않음'}`
    const correctAnswer = document.createElement('p'); correctAnswer.textContent = `정답: ${quizOptionLabel(q.answer, m)}`
    item.append(tag, title, your, correctAnswer); return item
  }) : [Object.assign(document.createElement('p'), { className: 'perfect-message', textContent: '모두 맞혔어요! 멋져요 ✦' })]))
}

// 시험 중 다른 화면으로 나가려 하면 경고하고, 확인하면 그 자리에서 시험을 종료한다.
document.addEventListener('click', (event) => {
  if (!examRunning) return
  const target = event.target as HTMLElement | null
  if (!target?.closest('.bottom-nav .nav-item, #quiz-home, .brand, #level-trigger')) return
  if (target.closest('#level-trigger')) return
  if (!window.confirm('정말 나가시겠어요?\n\n시험을 나가면 바로 종료되고, 풀지 못한 문제는 오답으로 처리돼 점수가 기록돼요.')) { event.preventDefault(); event.stopPropagation(); return }
  finishExam('exit')
}, true)
window.addEventListener('beforeunload', (event) => { if (examRunning) { event.preventDefault(); event.returnValue = '' } })

function leaveQuiz() { goHome(); if (examMode) showHomeSubview('exam'); else showHomeSubview('quiz') }
$('#quiz-home').addEventListener('click', leaveQuiz)
$('#quiz-result-home').addEventListener('click', leaveQuiz)
$('#quiz-retry').addEventListener('click', () => startQuiz(quizMode))
$('#quiz-next').addEventListener('click', () => {
  if (examMode && examRunning) {
    quizChecked[quizIndex] = true
    if (quizIndex === questions.length - 1) finishExam()
    else { quizIndex++; renderQuiz(true) }
    return
  }
  if (answers[quizIndex] === null) return
  if (!quizChecked[quizIndex]) { quizChecked[quizIndex] = true; renderQuiz(); return }
  if (quizIndex === questions.length - 1) quizDone = true
  else quizIndex++
  renderQuiz(true)
})

async function initialize() {
  window.addEventListener('resize', fitWordToCard)
  const [wordResponse, exampleResponse, jpopResponse] = await Promise.all([fetch(`${import.meta.env.BASE_URL}assets/4f8c2a91.bin`), fetch(`${import.meta.env.BASE_URL}assets/b731e0d4.bin`), fetch(`${import.meta.env.BASE_URL}jpop.json`, { cache: 'no-cache' })])
  if (!wordResponse.ok || !exampleResponse.ok) throw new Error('단어 데이터를 불러오지 못했습니다. DAT 파일을 public 폴더에 확인해 주세요.')
  const [wordData, exampleData] = await Promise.all([decodeData<Word>(wordResponse), decodeData<Example>(exampleResponse)])
  if (!Array.isArray(wordData.items) || wordData.items.length === 0) throw new Error('단어 데이터가 비어 있습니다.')
  words = wordData.items
  if (jpopResponse.ok) {
    const jpopData = (await jpopResponse.json()) as JpopData
    jpopSongs = Array.isArray(jpopData.songs) ? jpopData.songs.filter((song) => song && typeof song.id === 'string' && typeof song.artist === 'string' && typeof song.title === 'string' && Array.isArray(song.lyrics)).map((song) => ({ ...song, lyrics: song.lyrics.map((line) => String(line ?? '')) })) : []
  } else $('#jpop-status').textContent = 'JPOP 가사 데이터를 불러오지 못했습니다.'
  examStore = loadExamStore()
  if (examStore.inProgress) { // 시험 도중 앱이 닫힌 경우: 종료된 것으로 보고 0점으로 기록한다
    const startedAt = examStore.inProgress.startedAt
    examStore.records.push({ id: `${startedAt}-aborted`, at: startedAt, day: examStore.inProgress.day, score: 0, correct: 0, total: EXAM_QUESTIONS, reason: 'aborted' })
    examStore.inProgress = null; saveExamStore(examStore)
  }
  examplesById = new Map<number, Example[]>()
  for (const example of exampleData.items ?? []) examplesById.set(example.id, [...(examplesById.get(example.id) ?? []), example])
  patterns = []
  try {
    const patternResponse = await fetch(`${import.meta.env.BASE_URL}patterns.json`, { cache: 'no-cache' })
    const patternData = patternResponse.ok ? ((await patternResponse.json()) as PatternData) : { patterns: [] }
    patterns = (patternData.patterns ?? []).map((item, index): Word => ({
      id: PATTERN_ID_BASE + index + 1, word: item.pattern, reading: '', meaning: item.meaning, partOfSpeech: '', source: '문형', category: item.category, importance: null,
    }))
    patternData.patterns?.forEach((item, index) => {
      if (item.example) examplesById.set(PATTERN_ID_BASE + index + 1, [{ id: PATTERN_ID_BASE + index + 1, word: item.pattern, example: item.example, meaning: item.exampleKo, spans: item.spans ?? undefined }])
    })
  } catch { patterns = [] }
  try {
    const stored = JSON.parse(localStorage.getItem(MARKS_KEY) ?? '{}') as Record<number, { mark: Mark | 'again' | 'perfect'; at: number }>
    marks = Object.fromEntries(Object.entries(stored).flatMap(([id, record]) => {
      const raw = record?.mark === 'again' ? 'hard' : (record?.mark as string | undefined) === 'perfect' ? 'easy' : record?.mark // 예전 '완벽'은 '쉬움'으로 옮긴다
      return raw === 'hard' || raw === 'good' || raw === 'easy' ? [[Number(id), { mark: raw as Mark, at: record.at }]] : []
    }))
  } catch { marks = {} }
  try {
    const stored = JSON.parse(localStorage.getItem(STARS_KEY) ?? '{}') as Record<string, unknown>
    stars = Object.fromEntries(Object.entries(stored).flatMap(([id, level]) => Number.isInteger(Number(id)) && STAR_LEVELS.includes(level as number) ? [[Number(id), level as number]] : []))
  } catch { stars = {} }
  try {
    const stored = JSON.parse(localStorage.getItem(STAR_SCOPE_KEY) ?? 'null') as unknown
    starScope = Array.isArray(stored) ? STAR_LEVELS.filter((level) => stored.includes(level)) : [...STAR_LEVELS]
  } catch { starScope = [...STAR_LEVELS] }
  try {
    const stored = JSON.parse(localStorage.getItem(DAILY_SESSIONS_KEY) ?? '{}') as Record<string, Partial<DailySession>>
    dailySessions = Object.fromEntries(Object.entries(stored).flatMap(([key, session]) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Array.isArray(session?.wordIds) || !Array.isArray(session?.completedIds)) return []
      const wordIds = [...new Set(session.wordIds.filter((id): id is number => Number.isInteger(id)))]
      const completedIds = [...new Set(session.completedIds.filter((id): id is number => Number.isInteger(id) && wordIds.includes(id)))]
      return [[key, { wordIds, completedIds }]]
    }))
  } catch { dailySessions = {} }
  loadGameState()
  loadQuizHistory()
  loadRadioStats()
  void scripts.preload()
  loadUserSettings()
  updateMenuCounts()
  renderGameProfile()
  renderJlptDday()
  renderAppVersion()
  void checkForUpdate()
  window.setInterval(() => { void checkForUpdate() }, UPDATE_CHECK_MS)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void checkForUpdate() })
  renderRadioStats()
  window.setInterval(radioTick, 1000)
  claimDailyMission('attendanceDays', 5)
  syncAchievements(); achievementToastsOn = true
  renderDailyMissions(learnedCount(getDailySession()))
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
