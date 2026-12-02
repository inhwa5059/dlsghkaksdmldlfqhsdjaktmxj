import type { GeneratedStory, StoryDifficulty, StoryGenre, StoryLength, StoryUsedWord } from './story-generation'

export type StoredStory = GeneratedStory & {
  id: string
  genre: StoryGenre
  difficulty: StoryDifficulty
  length: StoryLength
  selectedWordIds: number[]
  createdAt: string
  updatedAt: string
}

const STORAGE_KEY = 'iinwha-jlpt.stories.v1'
const genres: StoryGenre[] = ['fantasy', 'adventure', 'mystery', 'daily', 'scifi']
const difficulties: StoryDifficulty[] = ['easy', 'normal', 'hard']
const lengths: StoryLength[] = ['short', 'normal', 'long']

function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value && typeof value === 'object' && !Array.isArray(value)) }

function parseUsedWords(value: unknown): StoryUsedWord[] | null {
  if (!Array.isArray(value)) return null
  const valid = value.every((item) => isRecord(item) && Number.isInteger(item.wordId) && typeof item.originalWord === 'string' && typeof item.usedForm === 'string' && typeof item.included === 'boolean')
  return valid ? value as StoryUsedWord[] : null
}

export function loadStories(): StoredStory[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.flatMap((item): StoredStory[] => {
      if (!isRecord(item) || typeof item.id !== 'string' || typeof item.title !== 'string' || typeof item.content !== 'string' || !genres.includes(item.genre as StoryGenre) || !difficulties.includes(item.difficulty as StoryDifficulty) || !lengths.includes(item.length as StoryLength) || !Array.isArray(item.selectedWordIds) || !item.selectedWordIds.every(Number.isInteger) || typeof item.createdAt !== 'string' || typeof item.updatedAt !== 'string') return []
      const usedWords = parseUsedWords(item.usedWords)
      if (!usedWords) return []
      return [{ id: item.id, title: item.title, content: item.content, usedWords, genre: item.genre as StoryGenre, difficulty: item.difficulty as StoryDifficulty, length: item.length as StoryLength, selectedWordIds: item.selectedWordIds as number[], createdAt: item.createdAt, updatedAt: item.updatedAt }]
    })
  } catch { return [] }
}

export function persistStories(stories: StoredStory[]) { localStorage.setItem(STORAGE_KEY, JSON.stringify(stories)) }

export function toStoredStory(story: GeneratedStory, options: { genre: StoryGenre; difficulty: StoryDifficulty; length: StoryLength; selectedWordIds: number[] }, now = new Date().toISOString()): StoredStory {
  return { ...story, id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`, ...options, selectedWordIds: [...options.selectedWordIds], usedWords: story.usedWords.map((item) => ({ ...item })), createdAt: now, updatedAt: now }
}
