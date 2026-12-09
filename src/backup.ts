// 전체 백업/복원: localStorage의 모든 학습 기록(iinwha-jlpt.*)과 IndexedDB의 스크립트를 한 JSON 파일로 묶는다.
import { deleteScript, loadAllScripts, putScripts, sanitizeScript } from './scripts/script-store'
import type { ScriptRecord } from './scripts/script-store'

const PREFIX = 'iinwha-jlpt.'
export const LAST_BACKUP_KEY = 'iinwha-jlpt.last-backup-at'

export type FullBackup = { app: 'iinwha-jlpt'; type: 'full-backup'; version: 1; exportedAt: string; storage: Record<string, string>; scripts: ScriptRecord[] }

export async function createFullBackup(): Promise<string> {
  const storage: Record<string, string> = {}
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index)
    if (!key || !key.startsWith(PREFIX) || key === LAST_BACKUP_KEY) continue
    const value = localStorage.getItem(key)
    if (value !== null) storage[key] = value
  }
  const backup: FullBackup = { app: 'iinwha-jlpt', type: 'full-backup', version: 1, exportedAt: new Date().toISOString(), storage, scripts: await loadAllScripts() }
  return JSON.stringify(backup)
}

export function parseFullBackup(json: string): { storage: Record<string, string>; scripts: ScriptRecord[]; skipped: number; exportedAt: string } {
  const data = JSON.parse(json) as Partial<FullBackup> | null
  if (!data || typeof data !== 'object' || data.type !== 'full-backup' || !data.storage || typeof data.storage !== 'object') throw new Error('전체 백업 파일이 아니에요. (스크립트만 담긴 백업은 스크립트 관리에서 불러와 주세요.)')
  const storage: Record<string, string> = {}
  for (const [key, value] of Object.entries(data.storage)) if (key.startsWith(PREFIX) && typeof value === 'string') storage[key] = value
  const list = Array.isArray(data.scripts) ? data.scripts : []
  const scripts = list.map(sanitizeScript).filter((item): item is ScriptRecord => item !== null)
  return { storage, scripts, skipped: list.length - scripts.length, exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '' }
}

/** 현재 기록을 모두 지우고 백업 내용으로 바꾼다. */
export async function restoreFullBackup(backup: { storage: Record<string, string>; scripts: ScriptRecord[] }) {
  const existing = await loadAllScripts()
  const incomingIds = new Set(backup.scripts.map((script) => script.id))
  for (const script of existing) if (!incomingIds.has(script.id)) await deleteScript(script.id)
  if (backup.scripts.length) await putScripts(backup.scripts)
  const stale: string[] = []
  for (let index = 0; index < localStorage.length; index++) { const key = localStorage.key(index); if (key?.startsWith(PREFIX) && key !== LAST_BACKUP_KEY) stale.push(key) }
  for (const key of stale) localStorage.removeItem(key)
  for (const [key, value] of Object.entries(backup.storage)) localStorage.setItem(key, value)
}
