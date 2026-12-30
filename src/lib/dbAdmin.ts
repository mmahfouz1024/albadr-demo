import { supabase } from './supabase'
import type { DbBackupPayload, DbCleanupScope, DbStats } from '../types'

async function invokeManageDatabase<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('manage-database', { body })
  if (error) {
    let message = 'تعذر تنفيذ العملية على قاعدة البيانات.'
    const ctx = (error as { context?: { json?: () => Promise<unknown> } }).context
    if (ctx && typeof ctx.json === 'function') {
      try {
        const errBody = (await ctx.json()) as { error?: unknown }
        if (typeof errBody?.error === 'string' && errBody.error.trim()) {
          message = errBody.error
        }
      } catch {
        // keep fallback message
      }
    } else if (error.message) {
      message = error.message
    }
    throw new Error(message)
  }
  if (
    data &&
    typeof data === 'object' &&
    'error' in data &&
    typeof (data as { error?: unknown }).error === 'string'
  ) {
    throw new Error((data as { error: string }).error)
  }
  return data as T
}

export async function fetchDbStats(): Promise<{ stats: DbStats; latencyMs: number }> {
  const start = performance.now()
  const res = await invokeManageDatabase<{ stats: DbStats }>({ action: 'stats' })
  const latencyMs = Math.max(1, Math.round(performance.now() - start))
  return { stats: res.stats, latencyMs }
}

export async function exportDbBackup(): Promise<DbBackupPayload> {
  const res = await invokeManageDatabase<{ backup: DbBackupPayload }>({
    action: 'export_backup',
  })
  return res.backup
}

export async function restoreDbBackup(
  backup: DbBackupPayload,
  confirmText: string,
): Promise<Record<string, number>> {
  const res = await invokeManageDatabase<{ restored: Record<string, number> }>({
    action: 'restore_backup',
    backup,
    confirmText,
  })
  return res.restored
}

export async function cleanupDbData(
  scope: DbCleanupScope,
  confirmText: string,
  resetOpeningBalances = false,
): Promise<{
  scope: DbCleanupScope
  deleted: Record<string, number>
  openingBalancesReset: number
}> {
  const res = await invokeManageDatabase<{
    result: {
      scope: DbCleanupScope
      deleted: Record<string, number>
      openingBalancesReset: number
    }
  }>({
    action: 'cleanup',
    scope,
    confirmText,
    resetOpeningBalances,
  })
  return res.result
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 ك.ب'
  if (bytes < 1024) return `${bytes} بايت`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(1)} ك.ب`
  const mb = kb / 1024
  return `${mb.toFixed(2)} م.ب`
}
