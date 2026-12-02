export type StoryGenre = 'fantasy' | 'adventure' | 'mystery' | 'daily' | 'scifi'
export type StoryDifficulty = 'easy' | 'normal' | 'hard'
export type StoryLength = 'short' | 'normal' | 'long'
export type StoryWordInput = { wordId: number; word: string; reading: string; meaning: string; examples: Array<{ example: string; meaning: string }> }
export type StoryUsedWord = { wordId: number; originalWord: string; usedForm: string; included: boolean }
export type GeneratedStory = { title: string; content: string; usedWords: StoryUsedWord[] }
export type StoryGenerationRequest = { words: StoryWordInput[]; genre: StoryGenre; difficulty: StoryDifficulty; length: StoryLength }
export type StoredStory = GeneratedStory & { id: string; genre: StoryGenre; difficulty: StoryDifficulty; length: StoryLength; selectedWordIds: number[]; createdAt: string; updatedAt: string }

const scenes: Record<StoryGenre, { titles: string[]; openings: string[]; conflict: string[]; endings: string[]; object: string }> = {
  fantasy: { titles: ['별빛 도서관의 주문', '달의 문을 여는 단어', '마법사의 잃어버린 문장'], openings: ['달빛이 유난히 밝은 밤, 작은 마을의 오래된 도서관에서 빛나는 책 한 권이 발견됐어요.', '숲 가장자리의 탑에서 오래 잠들어 있던 마법 지도가 깨어났어요.', '비가 내리던 저녁, 주인공은 책상 위에서 스스로 펼쳐지는 마법 책을 발견했어요.'], conflict: ['하지만 마지막 문은 단어의 뜻을 제대로 이해해야만 열렸어요. 서두르면 글자가 사라졌고, 주인공은 차분히 단서를 살펴야 했어요.', '갑자기 마법의 빛이 약해지며 길이 흐려졌어요. 남은 단어들을 모두 해독하지 못하면 집으로 돌아갈 수 없었어요.'], endings: ['모든 글자가 제자리를 찾자 문이 조용히 열렸어요. 주인공은 단어를 마음에 새기고 새벽빛을 따라 무사히 집으로 돌아왔어요.', '책은 마지막 페이지에 작은 별을 남겼어요. 마법은 끝났지만, 새로 익힌 단어들은 오래도록 기억에 남았어요.'], object: '마법 책' },
  adventure: { titles: ['안개섬의 보물 지도', '산 너머 작은 우체국', '바람 계곡을 건너서'], openings: ['아침 일찍, 친구들은 오래된 지도 한 장을 들고 안개섬으로 향했어요.', '기차가 낯선 산골 역에 멈추자 두 친구는 지도에 없는 길을 발견했어요.', '마을 우체국에 도착한 탐험대에게 이름 없는 편지가 한 통 도착했어요.'], conflict: ['지도는 강 앞에서 끊겨 있었고 해가 지기 전에 건너편 표식을 찾아야 했어요. 친구들은 주변을 살피며 안전한 길을 찾았어요.', '갑작스러운 비바람에 지도 한쪽이 젖어 버렸어요. 일행은 기억과 단서를 모아 다음 장소를 찾아야 했어요.'], endings: ['마침내 지도에 표시된 곳에 도착했어요. 보물은 금은보화가 아니라 다음 여행자를 위한 편지와 새 지도였어요.', '모두 힘을 합쳐 길을 찾았고 무사히 마을로 돌아왔어요. 그날의 모험은 다음 여행의 첫 페이지가 되었어요.'], object: '낡은 지도' },
  mystery: { titles: ['시계탑의 사라진 열쇠', '도서관 마지막 쪽지', '비 오는 날의 발자국'], openings: ['학교가 조용해진 저녁, 도서관에서 중요한 열쇠가 사라졌어요.', '박물관의 오래된 그림 아래에서 아무도 본 적 없는 쪽지가 발견됐어요.', '마을 시계가 자정에 멈춘 날, 문 앞에는 작은 발자국이 남아 있었어요.'], conflict: ['단서는 서로 맞지 않는 것처럼 보였어요. 주인공은 성급히 결론을 내리지 않고 하나씩 사실을 확인했어요.', '새로운 단서가 나타날 때마다 처음 세운 추측은 흔들렸어요. 메모를 다시 살펴보니 작은 표현 하나가 열쇠였어요.'], endings: ['모든 단서를 연결하자 열쇠는 책장 뒤에서 발견됐어요. 사건은 작은 착오였지만, 꼼꼼히 살펴본 덕분에 모두 안심할 수 있었어요.', '쪽지의 주인은 그림을 지키려던 관리인이었어요. 오해가 풀린 뒤 모두 함께 웃으며 기록을 남겼어요.'], object: '수사 노트' },
  daily: { titles: ['주말의 작은 약속', '할머니의 레시피 노트', '비 오는 날의 찻집'], openings: ['토요일 아침, 가족은 오래된 서랍에서 할머니의 레시피 노트를 발견했어요.', '방과 후 친구들은 동네 작은 찻집에서 특별한 안내문을 읽었어요.', '비가 내리는 오후, 이웃들은 마을 정원에 모여 작은 행사를 준비했어요.'], conflict: ['준비는 생각처럼 순조롭지 않았어요. 필요한 물건 하나가 보이지 않았지만, 모두가 기억을 보태며 해결 방법을 찾았어요.', '갑자기 계획이 바뀌었지만 누구도 포기하지 않았어요. 서로 할 수 있는 일을 나누자 작은 걱정이 금세 줄어들었어요.'], endings: ['해 질 무렵 모든 준비가 끝났어요. 완벽하지 않아도 함께한 시간이 가장 좋은 선물이 되었어요.', '행사가 끝난 뒤 모두는 다음에도 이 약속을 이어가기로 했어요. 노트에는 오늘의 새로운 단어와 추억이 함께 적혔어요.'], object: '메모장' },
  scifi: { titles: ['달 기지에서 온 신호', '로봇의 마지막 메시지', '별 사이의 작은 약속'], openings: ['먼 미래의 어느 날, 달 기지에서 지구로 정체를 알 수 없는 신호가 도착했어요.', '우주 정거장의 안내 로봇이 멈춘 뒤, 화면에 낯선 단어들이 나타났어요.', '탐사선은 별빛 사이에서 오래된 기록 장치를 발견했어요.'], conflict: ['남은 전력이 많지 않아 모든 단서를 빠르게 해석해야 했어요. 승무원들은 각자 찾은 단어를 연결해 신호의 의미를 추측했어요.', '항로가 갑자기 바뀌면서 통신이 끊겼어요. 팀은 화면에 남은 단어들을 하나씩 읽으며 안전한 길을 찾아야 했어요.'], endings: ['신호는 위험 경고가 아니라 길을 알려 주는 안내였어요. 탐사선은 새로운 별을 향해 천천히 항로를 바꾸었어요.', '마지막 메시지가 해독되자 로봇은 다시 움직였어요. 작은 단어 하나가 모두를 집으로 이끌었어요.'], object: '우주 기록 장치' },
}

const transitions: Record<StoryDifficulty, string[]> = {
  easy: ['주인공은 단어를 천천히 읽고 뜻을 확인했어요.', '그 뜻을 떠올리자 다음에 해야 할 일이 분명해졌어요.'],
  normal: ['주인공은 단어의 읽기와 뜻을 함께 살펴보고 단서에 연결했어요.', '문장의 앞뒤를 비교하자 숨겨진 의미가 조금씩 드러났어요.'],
  hard: ['낯선 문맥에서 단어의 뉘앙스를 짚어내자 흩어진 단서가 하나의 방향을 가리켰어요.', '주인공은 문장에 담긴 미묘한 뜻을 고민한 끝에 새로운 가능성을 찾아냈어요.'],
}

function choose<T>(items: T[], random: () => number): T { return items[Math.floor(random() * items.length)] }
function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]] }
  return result
}

export function generateLocalStory(request: StoryGenerationRequest, random: () => number = Math.random): GeneratedStory {
  if (request.words.length < 3) throw new Error('이야기를 만들려면 단어를 최소 3개 골라 주세요.')
  if (request.words.length > 15) throw new Error('단어는 최대 15개까지 선택할 수 있어요.')
  const scene = scenes[request.genre]
  const ordered = shuffle(request.words, random)
  const entries = ordered.map((word, index) => {
    const availableExamples = word.examples.filter((item) => item.example.trim())
    const example = availableExamples.length ? choose(availableExamples, random) : undefined
    const lesson = `「${word.word}」(${word.reading || '읽기 없음'}, ${word.meaning || '뜻 없음'})`
    const sample = example
      ? `예문에는 이렇게 적혀 있었어요. 「${example.example}」${example.meaning ? ` (${example.meaning})` : ''}`
      : `주인공은 「${word.word}」라는 단어를 소리 내어 읽고, ${word.meaning || '그 뜻'}을 떠올렸어요.`
    return {
      text: `${index + 1}번째 단서는 ${scene.object}의 ${lesson}였어요. ${choose(transitions[request.difficulty], random)} ${sample}`,
      usedWord: { wordId: word.wordId, originalWord: word.word, usedForm: word.word, included: true },
    }
  })
  const paragraphs = [choose(scene.openings, random)]
  if (request.length === 'short') {
    paragraphs.push(...entries.map((entry) => entry.text), choose(scene.endings, random))
  } else {
    const split = Math.max(1, Math.ceil(entries.length / 2))
    paragraphs.push(...entries.slice(0, split).map((entry) => entry.text))
    paragraphs.push(choose(scene.conflict, random))
    paragraphs.push(...entries.slice(split).map((entry) => entry.text))
    if (request.length === 'long') paragraphs.push(`${scene.object}를 정리하던 주인공은 오늘 만난 단어들을 다시 떠올렸어요. 단어마다 다른 장면과 예문이 연결되자, 처음에는 어렵게 느껴졌던 뜻도 한결 선명해졌어요. 함께한 친구들은 다음 모험에서도 새로운 표현을 찾아보기로 약속했어요.`)
    paragraphs.push(choose(scene.endings, random))
  }
  return { title: choose(scene.titles, random), content: paragraphs.join('\n\n'), usedWords: entries.map((entry) => entry.usedWord) }
}
