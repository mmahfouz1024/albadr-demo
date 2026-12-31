import { getVersion } from '@tauri-apps/api/app'
import { isTauri } from '@tauri-apps/api/core'
import { relaunch } from '@tauri-apps/plugin-process'
import { check, type Update } from '@tauri-apps/plugin-updater'

export type DesktopUpdateHandle = Update

export function isDesktopApp(): boolean {
  try {
    return isTauri()
  } catch {
    return false
  }
}

export async function getAppVersion(): Promise<string> {
  if (!isDesktopApp()) {
    return __APP_VERSION__
  }
  try {
    return await getVersion()
  } catch {
    return __APP_VERSION__
  }
}

export async function checkForDesktopUpdate(): Promise<DesktopUpdateHandle | null> {
  if (!isDesktopApp()) return null
  return await check()
}

export async function installDesktopUpdate(
  update: DesktopUpdateHandle,
  onProgress?: (percent: number | null) => void,
): Promise<void> {
  let totalBytes = 0
  let downloadedBytes = 0

  await update.downloadAndInstall((event) => {
    if (event.event === 'Started') {
      totalBytes = event.data.contentLength ?? 0
      downloadedBytes = 0
      onProgress?.(totalBytes > 0 ? 0 : null)
    } else if (event.event === 'Progress') {
      downloadedBytes += event.data.chunkLength
      if (totalBytes > 0) {
        const pct = Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
        onProgress?.(pct)
      } else {
        onProgress?.(null)
      }
    } else if (event.event === 'Finished') {
      onProgress?.(100)
    }
  })

  await relaunch()
}
