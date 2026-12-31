import { useEffect, useState } from 'react'
import { AlertCircle, Download, Loader2, RefreshCw, Sparkles, X } from 'lucide-react'
import {
  checkForDesktopUpdate,
  installDesktopUpdate,
  isDesktopApp,
  type DesktopUpdateHandle,
} from '../lib/updater'

export function UpdateBanner() {
  const [update, setUpdate] = useState<DesktopUpdateHandle | null>(null)
  const [dismissed, setDismissed] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isDesktopApp()) return

    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const found = await checkForDesktopUpdate()
        if (active && found) {
          setUpdate(found)
        }
      } catch {
        // Silent during background startup check (e.g., offline or no release yet)
      }
    }, 3000)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [])

  if (!update || dismissed) return null

  const handleInstall = async () => {
    setInstalling(true)
    setError(null)
    setProgress(0)
    try {
      await installDesktopUpdate(update, (pct) => setProgress(pct))
    } catch (err) {
      setInstalling(false)
      setProgress(null)
      setError(
        err instanceof Error
          ? `تعذر تثبيت التحديث: ${err.message}`
          : 'تعذر تحميل أو تثبيت التحديث الآن. تأكد من الاتصال بالإنترنت وحاول مرة أخرى.',
      )
    }
  }

  return (
    <div
      dir="rtl"
      className="no-print fixed bottom-4 left-4 right-4 sm:right-auto sm:w-[400px] z-[90] animate-page-enter"
    >
      <div className="bg-white rounded-2xl border-2 border-brand-900 shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-l from-brand-950 via-brand-900 to-blue-800 text-white px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white/15 ring-1 ring-white/25 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold leading-tight">يتوفر تحديث جديد للبرنامج</div>
              <div className="text-[11px] text-blue-100 tabular-nums" dir="ltr">
                v{update.version}
              </div>
            </div>
          </div>
          {!installing && (
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="إغلاق إشعار التحديث"
              className="p-1 rounded-lg text-blue-100 hover:text-white hover:bg-white/15 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-4 space-y-3">
          {update.body ? (
            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-2.5 leading-relaxed max-h-28 overflow-y-auto whitespace-pre-wrap">
              {update.body}
            </div>
          ) : (
            <p className="text-xs text-slate-600 leading-relaxed">
              يتوفر إصدار أحدث من نظام شركة البدر للتوريدات (v{update.version}). يمكنك التحديث
              الآن وسيُعاد تشغيل البرنامج تلقائيًا بعد التثبيت.
            </p>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {installing ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-brand-900">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  جاري تحميل وتثبيت التحديث...
                </span>
                {progress !== null && <span className="tabular-nums">{progress}%</span>}
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden border border-slate-200">
                <div
                  className={`h-full bg-gradient-to-l from-brand-900 to-blue-500 transition-all duration-200 ${
                    progress === null ? 'w-1/2 animate-pulse' : ''
                  }`}
                  style={progress !== null ? { width: `${progress}%` } : undefined}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleInstall()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-brand-900 hover:bg-brand-800 text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors"
              >
                {error ? <RefreshCw className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                <span>{error ? 'إعادة المحاولة' : 'تحديث الآن'}</span>
              </button>
              <button
                type="button"
                onClick={() => setDismissed(true)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold transition-colors"
              >
                لاحقًا
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
