import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

/* ---------------------------------------------------------------- sheet --- */

interface SheetProps {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** Extra control rendered at the top-right, left of the close button. */
  action?: ReactNode
}

export function Sheet({ title, onClose, children, footer, action }: SheetProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grabber" />
        <div className="sheet-head">
          <h2>{title}</h2>
          <div className="row">
            {action}
            <button className="icon-btn" onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
        </div>
        <div className="sheet-body">{children}</div>
        {footer ? <div className="sheet-foot">{footer}</div> : null}
      </div>
    </>
  )
}

/* ----------------------------------------------------------------- chip --- */

export function Chip({
  active,
  onClick,
  children,
  tone,
  title,
}: {
  active?: boolean
  onClick?: () => void
  children: ReactNode
  tone?: 'sage'
  title?: string
}) {
  return (
    <button
      type="button"
      className={`chip${tone ? ` tone-${tone}` : ''}`}
      aria-pressed={active ? 'true' : 'false'}
      onClick={onClick}
      title={title}
    >
      {children}
    </button>
  )
}

/* --------------------------------------------------------------- toggle --- */

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
    />
  )
}

/* ---------------------------------------------------------------- empty --- */

export function Empty({
  art,
  title,
  body,
  action,
}: {
  art: string
  title: string
  body: string
  action?: ReactNode
}) {
  return (
    <div className="empty">
      <div className="art">{art}</div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  )
}

/* --------------------------------------------------------------- toasts --- */

interface Toast {
  id: number
  text: string
  error?: boolean
}

const ToastContext = createContext<{
  toast: (text: string, opts?: { error?: boolean }) => void
} | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const toast = useCallback((text: string, opts?: { error?: boolean }) => {
    const id = nextId.current++
    setToasts((prev) => [...prev, { id, text, error: opts?.error }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), opts?.error ? 5200 : 2800)
  }, [])

  const value = useMemo(() => ({ toast }), [toast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.error ? ' error' : ''}`}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx.toast
}

/* -------------------------------------------------------------- confirm --- */

export function ConfirmSheet({
  title,
  body,
  confirmLabel,
  danger,
  onConfirm,
  onCancel,
}: {
  title: string
  body: string
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Sheet
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button className={`btn ${danger ? 'danger' : 'primary'}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="muted" style={{ margin: 0 }}>
        {body}
      </p>
    </Sheet>
  )
}

/* ----------------------------------------------------------- file picker --- */

/**
 * Hidden <input type=file> plus a trigger. `capture` is deliberately not set so
 * phones offer both the camera and the photo library.
 */
export function FilePicker({
  onFiles,
  multiple,
  children,
  className = 'btn primary',
}: {
  onFiles: (files: File[]) => void
  multiple?: boolean
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple={multiple}
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = '' // allow re-picking the same file
          if (files.length) onFiles(files)
        }}
      />
      <button type="button" className={className} onClick={() => ref.current?.click()}>
        {children}
      </button>
    </>
  )
}
