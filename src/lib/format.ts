export function makeId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

export function formatMoney(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function formatNumber(value: number, maxDecimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  })
}

export function formatDate(iso: string): string {
  if (!iso) return ''
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

export function monthRange(ym: string): { from: string; to: string } {
  const [yStr, mStr] = ym.split('-')
  const y = Number(yStr)
  const m = Number(mStr)
  if (!y || !m) {
    return { from: '2026-12-01', to: '2026-12-31' }
  }
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return {
    from: `${yStr}-${mStr.padStart(2, '0')}-01`,
    to: `${yStr}-${mStr.padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  }
}

export function formatMonthLabel(ym: string): string {
  const months = [
    'يناير',
    'فبراير',
    'مارس',
    'أبريل',
    'مايو',
    'يونيو',
    'يوليو',
    'أغسطس',
    'سبتمبر',
    'أكتوبر',
    'نوفمبر',
    'ديسمبر',
  ]
  const [yStr, mStr] = ym.split('-')
  const idx = Number(mStr) - 1
  if (idx < 0 || idx > 11) return ym
  return `${months[idx]} ${yStr}`
}

export function getLatestMonth(dates: string[]): string {
  const valid = dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()
  if (valid.length === 0) {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  }
  return valid[valid.length - 1].slice(0, 7)
}
