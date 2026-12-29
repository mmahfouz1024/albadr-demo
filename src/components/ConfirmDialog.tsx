import { Modal } from './Modal'

interface ConfirmDialogProps {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'تأكيد',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidthClass="max-w-md">
      <p className="text-sm text-slate-700 leading-relaxed">{message}</p>
      <div className="mt-5 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
        >
          إلغاء
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm()
            onCancel()
          }}
          className={`px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors ${
            danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-brand-900 hover:bg-brand-800'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
