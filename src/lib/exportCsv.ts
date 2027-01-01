import { invoke } from '@tauri-apps/api/core'
import { isDesktopApp } from './updater'

function escapeCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function sanitizeFilename(name: string): string {
  const cleaned = name.replace(/[<>:"/\\|?*\x00-\x1F]/g, '-').trim()
  return cleaned || 'export'
}

export interface SaveTextFileOptions {
  filename: string
  content: string
  mimeType: string
  filterName: string
  extensions: string[]
  openAfterSave?: boolean
}

export async function saveTextFile(options: SaveTextFileOptions): Promise<string | null> {
  const safeName = sanitizeFilename(options.filename)

  if (isDesktopApp()) {
    return await invoke<string | null>('save_text_file', {
      defaultName: safeName,
      content: options.content,
      filterName: options.filterName,
      extensions: options.extensions,
      openAfterSave: Boolean(options.openAfterSave),
    })
  }

  const blob = new Blob([options.content], { type: options.mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = safeName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return safeName
}

export interface SaveBinaryFileOptions {
  filename: string
  bytes: Uint8Array
  mimeType: string
  filterName: string
  extensions: string[]
  openAfterSave?: boolean
}

export async function saveBinaryFile(options: SaveBinaryFileOptions): Promise<string | null> {
  const safeName = sanitizeFilename(options.filename)

  if (isDesktopApp()) {
    try {
      return await invoke<string | null>('save_binary_file', {
        defaultName: safeName,
        bytes: Array.from(options.bytes),
        filterName: options.filterName,
        extensions: options.extensions,
        openAfterSave: Boolean(options.openAfterSave),
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err ?? '')
      if (!/not found|unknown command|command .* does not exist/i.test(msg)) {
        throw err
      }
      // Fall back to browser Blob download for older desktop binaries without save_binary_file
    }
  }

  const blob = new Blob([options.bytes.slice().buffer], { type: options.mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = safeName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1500)
  return safeName
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isDesktopApp()) {
    try {
      await invoke('open_external_url', { url })
      return
    } catch {
      // Fallback to browser open below
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

export async function exportCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): Promise<string | null> {
  const lines = [headers.map(escapeCell).join(',')]
  for (const row of rows) {
    lines.push(row.map(escapeCell).join(','))
  }
  const content = '\uFEFF' + lines.join('\r\n')
  const finalName = filename.endsWith('.csv') ? filename : `${filename}.csv`
  try {
    return await saveTextFile({
      filename: finalName,
      content,
      mimeType: 'text/csv;charset=utf-8;',
      filterName: 'Excel CSV',
      extensions: ['csv'],
      openAfterSave: true,
    })
  } catch (err) {
    console.error('Failed to export CSV:', err)
    return null
  }
}
