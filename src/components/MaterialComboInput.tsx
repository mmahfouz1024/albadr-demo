import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

interface MaterialComboInputProps {
  value: string
  onChange: (next: string) => void
  options: string[]
  placeholder?: string
  className?: string
  inputClassName?: string
  dataGridRow?: number
  dataGridCol?: number
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>
  required?: boolean
  disabled?: boolean
  readOnly?: boolean
}

interface MenuCoords {
  top?: number
  bottom?: number
  left: number
  width: number
  maxHeight: number
}

export function MaterialComboInput({
  value,
  onChange,
  options,
  placeholder = 'اختر أو اكتب النوع...',
  className = '',
  inputClassName = '',
  dataGridRow,
  dataGridCol,
  onKeyDown,
  required,
  disabled,
  readOnly,
}: MaterialComboInputProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const [open, setOpen] = useState(false)
  const [hasTyped, setHasTyped] = useState(false)
  const [coords, setCoords] = useState<MenuCoords | null>(null)

  const uniqueOptions = useMemo(() => {
    const seen = new Set<string>()
    const out: string[] = []
    for (const raw of options) {
      const name = raw.trim()
      if (!name || seen.has(name)) continue
      seen.add(name)
      out.push(name)
    }
    return out
  }, [options])

  const filteredOptions = useMemo(() => {
    if (!hasTyped) return uniqueOptions
    const q = value.trim().replace(/\s+/g, ' ').toLowerCase()
    if (!q) return uniqueOptions
    return uniqueOptions.filter((opt) => opt.toLowerCase().includes(q))
  }, [uniqueOptions, value, hasTyped])

  const updateCoords = useCallback(() => {
    const el = wrapperRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const viewportW = window.innerWidth
    const viewportH = window.innerHeight
    const pad = 8
    const width = Math.min(Math.max(rect.width, 195), viewportW - pad * 2)
    // Right-align with input in RTL when possible, clamped inside viewport
    let left = rect.right - width
    if (left < pad) left = pad
    if (left + width > viewportW - pad) left = Math.max(pad, viewportW - pad - width)

    const spaceBelow = viewportH - rect.bottom - pad
    const spaceAbove = rect.top - pad
    const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow

    if (openAbove) {
      setCoords({
        bottom: viewportH - rect.top + 4,
        left,
        width,
        maxHeight: Math.min(256, Math.max(120, spaceAbove - 8)),
      })
    } else {
      setCoords({
        top: rect.bottom + 4,
        left,
        width,
        maxHeight: Math.min(256, Math.max(120, spaceBelow - 8)),
      })
    }
  }, [])

  useEffect(() => {
    if (!open) return
    updateCoords()
    const handleReposition = () => updateCoords()
    const handleOutside = (ev: MouseEvent) => {
      const target = ev.target as Node | null
      if (!target) return
      if (wrapperRef.current?.contains(target)) return
      if (menuRef.current?.contains(target)) return
      setOpen(false)
      setHasTyped(false)
    }
    window.addEventListener('scroll', handleReposition, true)
    window.addEventListener('resize', handleReposition)
    document.addEventListener('mousedown', handleOutside)
    return () => {
      window.removeEventListener('scroll', handleReposition, true)
      window.removeEventListener('resize', handleReposition)
      document.removeEventListener('mousedown', handleOutside)
    }
  }, [open, updateCoords])

  const openFullList = () => {
    if (disabled || readOnly) return
    setHasTyped(false)
    setOpen(true)
    updateCoords()
  }

  const handleToggleChevron = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (disabled || readOnly) return
    if (open && !hasTyped) {
      setOpen(false)
    } else {
      openFullList()
      inputRef.current?.focus()
    }
  }

  const handleSelectOption = (opt: string, e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.stopPropagation()
    onChange(opt)
    setOpen(false)
    setHasTyped(false)
    inputRef.current?.focus()
  }

  const handleInputKeyDown: React.KeyboardEventHandler<HTMLInputElement> = (e) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      setHasTyped(false)
      return
    }
    if (e.altKey && e.key === 'ArrowDown') {
      e.preventDefault()
      e.stopPropagation()
      openFullList()
      return
    }
    if (
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.altKey)
    ) {
      if (open) {
        setOpen(false)
        setHasTyped(false)
      }
    }
    if (e.key === 'Enter' && open) {
      setOpen(false)
      setHasTyped(false)
    }
    onKeyDown?.(e)
  }

  const trimmedValue = value.trim()

  return (
    <div ref={wrapperRef} className={`relative w-full ${className}`}>
      <input
        ref={inputRef}
        type="text"
        value={value}
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        placeholder={placeholder}
        autoComplete="off"
        data-grid-row={dataGridRow}
        data-grid-col={dataGridCol}
        onClick={() => {
          if (!open) openFullList()
        }}
        onChange={(e) => {
          onChange(e.target.value)
          setHasTyped(true)
          if (!open) {
            setOpen(true)
            updateCoords()
          }
        }}
        onBlur={() => {
          // Close slightly after click/mousedown handlers run
          window.setTimeout(() => {
            if (!wrapperRef.current?.contains(document.activeElement)) {
              setOpen(false)
              setHasTyped(false)
            }
          }, 80)
        }}
        onKeyDown={handleInputKeyDown}
        className={`w-full pr-2 pl-6 ${inputClassName}`}
      />
      {!disabled && !readOnly && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="عرض جميع الأنواع"
          onMouseDown={handleToggleChevron}
          className="absolute left-0.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-brand-900 hover:bg-slate-100 transition-colors"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      )}

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            dir="rtl"
            style={{
              position: 'fixed',
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
              maxHeight: coords.maxHeight,
              zIndex: 60,
            }}
            className="no-print flex flex-col rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
          >
            <div className="shrink-0 bg-slate-50 border-b border-slate-200 px-2.5 py-1.5 text-[10px] font-bold text-slate-600 flex items-center justify-between gap-2">
              <span>
                {hasTyped && trimmedValue
                  ? `نتائج البحث (${filteredOptions.length})`
                  : `جميع الأنواع (${filteredOptions.length})`}
              </span>
              <span className="text-slate-400 font-semibold">أو اكتب نوعاً جديداً</span>
            </div>

            <div className="overflow-y-auto divide-y divide-slate-50">
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-3 text-center text-xs text-slate-500">
                  نوع جديد: <strong className="text-brand-900">{trimmedValue}</strong>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    سيتم إضافته وحفظه تلقائياً عند الحفظ
                  </div>
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = trimmedValue === opt
                  return (
                    <button
                      key={opt}
                      type="button"
                      tabIndex={-1}
                      onMouseDown={(e) => handleSelectOption(opt, e)}
                      className={`w-full px-3 py-2 text-right text-xs flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-blue-50 text-brand-900 font-extrabold'
                          : 'text-slate-800 hover:bg-blue-50/60 font-semibold'
                      }`}
                    >
                      <span className="truncate">{opt}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-brand-900 shrink-0" />}
                    </button>
                  )
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
