import type React from 'react'

type GridField = HTMLInputElement | HTMLSelectElement

const LTR_ONLY_RE = /^[0-9A-Za-z\s./_-]+$/

function isVisibleAndEditable(el: HTMLElement): boolean {
  if ((el as HTMLInputElement | HTMLSelectElement).disabled) return false
  if (el instanceof HTMLInputElement && el.readOnly) return false
  if (el.offsetParent === null) return false
  return true
}

function focusGridCell(el: GridField): void {
  el.focus()
  if (el instanceof HTMLInputElement && (el.type === 'text' || el.type === 'number')) {
    try {
      el.select()
    } catch {
      // ignore inputs that disallow programmatic selection
    }
  }
}

function shouldNavigateHorizontalFromText(
  el: HTMLInputElement,
  key: 'ArrowLeft' | 'ArrowRight',
): boolean {
  const value = el.value
  if (value.length === 0) return true

  const start = el.selectionStart
  const end = el.selectionEnd
  if (start === null || end === null) return true

  // Entire value is selected — glide immediately like Excel
  if (start === 0 && end === value.length) return true

  // Active partial selection — let browser handle it
  if (start !== end) return false

  const isLtrValue = LTR_ONLY_RE.test(value)
  if (isLtrValue) {
    return key === 'ArrowLeft' ? start === 0 : start === value.length
  }
  return key === 'ArrowLeft' ? start === value.length : start === 0
}

/**
 * Excel-style arrow-key navigation (← → ↑ ↓) for manual fast-entry grids.
 * Attach `data-grid-nav onKeyDown={handleGridKeyDown}` to the container (`<tbody>`, `<tr>`, etc.)
 * and `data-grid-row={rowIndex} data-grid-col={colIndex}` to each editable input/select.
 */
export function handleGridKeyDown(e: React.KeyboardEvent<HTMLElement>): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
  if (
    e.key !== 'ArrowLeft' &&
    e.key !== 'ArrowRight' &&
    e.key !== 'ArrowUp' &&
    e.key !== 'ArrowDown'
  ) {
    return
  }

  const target = e.target as HTMLElement | null
  if (!target || !(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) {
    return
  }

  const rawRow = target.dataset.gridRow
  const rawCol = target.dataset.gridCol
  if (rawRow === undefined || rawCol === undefined) return

  const row = Number(rawRow)
  const col = Number(rawCol)
  if (!Number.isFinite(row) || !Number.isFinite(col)) return

  const container = target.closest('[data-grid-nav]') as HTMLElement | null
  if (!container) return

  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    if (target instanceof HTMLInputElement && target.type === 'text') {
      if (!shouldNavigateHorizontalFromText(target, e.key)) return
    }

    const isRtl = window.getComputedStyle(container).direction === 'rtl'
    const colDelta = isRtl
      ? e.key === 'ArrowLeft'
        ? 1
        : -1
      : e.key === 'ArrowRight'
        ? 1
        : -1

    const rowCells = Array.from(
      container.querySelectorAll<GridField>(`[data-grid-row="${row}"][data-grid-col]`),
    )
      .filter(isVisibleAndEditable)
      .sort((a, b) => Number(a.dataset.gridCol) - Number(b.dataset.gridCol))

    const curIdx = rowCells.indexOf(target)
    if (curIdx === -1) return

    const nextCell = rowCells[curIdx + colDelta]
    if (!nextCell) return

    e.preventDefault()
    focusGridCell(nextCell)
    return
  }

  // Vertical navigation (ArrowUp / ArrowDown)
  if (target instanceof HTMLSelectElement) {
    // Preserve native dropdown option switching on selects
    return
  }

  const rowDelta = e.key === 'ArrowDown' ? 1 : -1
  const allCells = Array.from(
    container.querySelectorAll<GridField>('[data-grid-row][data-grid-col]'),
  ).filter(isVisibleAndEditable)

  const rowSet = new Set<number>()
  for (const el of allCells) {
    const r = Number(el.dataset.gridRow)
    if (Number.isFinite(r)) rowSet.add(r)
  }
  const rows = Array.from(rowSet).sort((a, b) => a - b)
  const curRowIdx = rows.indexOf(row)
  const targetRow = curRowIdx !== -1 ? rows[curRowIdx + rowDelta] : undefined

  if (targetRow === undefined) {
    // Prevent accidental numeric increment/decrement at top/bottom boundary
    if (target.type === 'number') {
      e.preventDefault()
    }
    return
  }

  const targetRowCells = allCells
    .filter((el) => Number(el.dataset.gridRow) === targetRow)
    .sort((a, b) => Number(a.dataset.gridCol) - Number(b.dataset.gridCol))

  if (targetRowCells.length === 0) return

  let nextCell = targetRowCells.find((el) => Number(el.dataset.gridCol) === col)
  if (!nextCell) {
    nextCell = targetRowCells.reduce((best, cur) =>
      Math.abs(Number(cur.dataset.gridCol) - col) < Math.abs(Number(best.dataset.gridCol) - col)
        ? cur
        : best,
    )
  }

  e.preventDefault()
  focusGridCell(nextCell)
}
