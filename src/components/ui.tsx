import { useLayoutEffect, useRef, type ReactNode } from 'react'

export function cx(...names: Array<string | false | null | undefined>): string {
  return names.filter(Boolean).join(' ')
}

export function Modal(props: {
  open: boolean
  title?: ReactNode
  subtitle?: ReactNode
  onClose?: () => void
  onBack?: () => void
  backLabel?: string
  native?: boolean
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  locked?: boolean
  className?: string
}) {
  const { open, title, subtitle, onClose, children, footer, wide, locked, className } = props
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const node=dialog.current
    if(!node || !open || !props.native)return
    node.showModal()
    return ()=>node.close()
  },[open,props.native])
  if (!open) return null
  const content = (
      <div className={cx('modal', wide && 'modal-wide', className)}
        role={props.native?undefined:'dialog'} aria-modal={props.native?undefined:true}>
        <div className="modal-ornament" aria-hidden />
        {(title || onClose) && (
          <header className="modal-head">
            <div>
              {title && <h2 className="modal-title">{title}</h2>}
              {subtitle && <p className="modal-subtitle">{subtitle}</p>}
            </div>
            {props.onBack && <button type="button" className="hub-btn menu-back" onClick={props.onBack}>{props.backLabel ?? '返回'}</button>}
            {onClose && !locked && !props.onBack && (
              <button className="icon-btn" onClick={onClose} aria-label="关闭">
                ✕
              </button>
            )}
          </header>
        )}
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
  )
  const dismiss = (event: React.MouseEvent) => {
    if (event.target === event.currentTarget && !locked) onClose?.()
  }
  if (props.native) return <dialog ref={dialog} className="modal-backdrop"
    aria-label={typeof title==='string'?title:undefined} onMouseDown={dismiss}
    onCancel={event=>{event.preventDefault(); if(!locked)onClose?.()}}>
    {content}
  </dialog>
  return <div className="modal-backdrop" onMouseDown={dismiss}>{content}</div>
}

export function Bar(props: {
  value: number
  max?: number
  tone?: 'gold' | 'cinnabar' | 'jade' | 'ink'
  height?: number
}) {
  const { value, max = 100, tone = 'gold', height } = props
  const percent = Math.max(0, Math.min(100, (value / (max || 1)) * 100))
  return (
    <span className={cx('bar', `bar-${tone}`)} style={height ? { height } : undefined}>
      <span className="bar-fill" style={{ width: `${percent}%` }} />
    </span>
  )
}

export function Seal({ char, tone = 'cinnabar', small }: { char: string; tone?: 'cinnabar' | 'gold' | 'jade'; small?: boolean }) {
  return (
    <span className={cx('seal', `seal-${tone}`, small && 'seal-small')} aria-hidden>
      {char}
    </span>
  )
}

export function Chip({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'good' | 'bad' | 'gold' }) {
  return <span className={cx('chip', `chip-${tone}`)}>{children}</span>
}

export function SectionTitle({ children, extra }: { children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="section-title">
      <span>{children}</span>
      {extra && <span className="section-extra">{extra}</span>}
    </div>
  )
}

export function StatLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="stat-line">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{children}</span>
    </div>
  )
}

export function Divider() {
  return <div className="divider" aria-hidden />
}
