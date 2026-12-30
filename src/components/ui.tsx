import { useEffect, useRef, type ReactNode } from 'react'
import { CalendarDays, ChevronDown, CloudOff, X, type LucideIcon } from 'lucide-react'

export const btn =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-rule bg-surface px-3.5 text-sm font-bold text-ink transition hover:bg-soft disabled:opacity-50'
export const primary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-orange px-4 text-sm font-extrabold text-navy transition hover:bg-[#f5a34f] disabled:opacity-50'
export const field =
  'min-h-11 w-full rounded-lg border border-rule bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted'
export const card = 'rounded-xl border border-rule bg-surface shadow-[0_1px_3px_#10284d08]'
export const stroke = 'size-[18px] shrink-0'
export const pill =
  'inline-flex items-center gap-1.5 rounded-full border border-rule bg-soft px-2.5 py-1 text-xs font-bold text-muted'
export const buttonIcon =
  'grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-soft hover:text-ink'
export const fmt = (n: number) => n.toLocaleString()

export function Mark() {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange text-navy">
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M3 16.5 8.5 6h3L6 16.5H3Zm6 0L14.5 6h3L12 16.5H9Zm6 0 3-5.5h3l-3 5.5h-3Z"
          fill="currentColor"
        />
        <path d="M3 20h15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </span>
  )
}

export function Status({
  children = 'Not connected',
  tone = 'warn',
}: {
  children?: ReactNode
  tone?: 'ok' | 'warn' | 'err'
}) {
  const dot = tone === 'ok' ? 'bg-emerald-500' : tone === 'err' ? 'bg-red-500' : 'bg-orange'
  return (
    <span className={pill}>
      <span className={`size-1.5 rounded-full ${dot}`} />
      {children}
    </span>
  )
}

export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    d?.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={title}
      className={`m-auto max-h-[88dvh] w-[calc(100%-2rem)] ${wide ? 'max-w-3xl' : 'max-w-xl'} rounded-2xl border border-rule bg-surface p-0 text-ink shadow-2xl backdrop:bg-navy/65`}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-rule bg-surface px-5 py-2">
        <h2 className="text-lg font-extrabold">{title}</h2>
        <button className={buttonIcon} onClick={close} aria-label="Close dialog">
          <X size={19} />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  )
}

export function Heading({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[30px] font-extrabold leading-tight tracking-[-.035em] md:text-[34px]">
          {title}
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-muted">{description}</p>
      </div>
      {action}
    </div>
  )
}

export function Empty({
  icon: Icon,
  title,
  text,
  children,
}: {
  icon: LucideIcon
  title: string
  text: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
      <span className="mb-3 grid size-11 place-items-center rounded-xl bg-soft text-muted">
        <Icon size={21} />
      </span>
      <h3 className="text-sm font-extrabold">{title}</h3>
      <p className="mt-1 max-w-[340px] text-sm leading-relaxed text-muted">{text}</p>
      {children && <div className="mt-4">{children}</div>}
    </div>
  )
}

export function Label({ name, children }: { name: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-bold">
      <span className="mb-1.5 block">{name}</span>
      {children}
    </label>
  )
}

export function Banner({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rule bg-soft px-4 py-3 text-sm leading-relaxed text-muted">
      <CloudOff size={18} className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  )
}

export function DateFilter({
  value,
  onChange,
  from,
  to,
  onFrom,
  onTo,
}: {
  value: string
  onChange: (v: string) => void
  from?: string
  to?: string
  onFrom?: (v: string) => void
  onTo?: (v: string) => void
}) {
  const today = new Date().toLocaleDateString('en-CA')
  return (
    <div className="flex flex-wrap items-center gap-2">
      {value === 'Custom range' && (
        <>
          <input
            type="date"
            aria-label="From date"
            value={from ?? today}
            onChange={(e) => onFrom?.(e.target.value)}
            className={`${field} w-auto`}
          />
          <input
            type="date"
            aria-label="To date"
            value={to ?? today}
            onChange={(e) => onTo?.(e.target.value)}
            className={`${field} w-auto`}
          />
        </>
      )}
      <div className="relative">
        <CalendarDays className="pointer-events-none absolute left-3 top-[13px] size-[17px] text-muted" />
        <select
          aria-label="Date range"
          className={`${field} w-auto appearance-none pl-9 pr-8 font-bold`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {['Today', 'Yesterday', 'Last 7 days', 'Last 30 days', 'Custom range'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-[15px] size-4 text-muted" />
      </div>
    </div>
  )
}
