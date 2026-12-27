import { lazy, Suspense, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Check, CirclePlus, Pencil, Plus, Shirt, Trash2, Trophy, X } from 'lucide-react'
import { appendOptions, count, finalRanking, fieldSlots, ranking, WHEEL_SPIN_MS, type FieldPosition, type Game, type Option, type OptionKind, type Player, type Settings, type Spin } from './game'

const CatalogPortrait = lazy(() => import('./portraits'))

export function MatchPortrait({ name, onPitch = false }: { name: string; onPitch?: boolean }) {
  return <Suspense fallback={onPitch ? <strong>{name}</strong> : <span className="feature-icon"><Shirt size={21} /></span>}>
    <CatalogPortrait name={name} onPitch={onPitch} />
  </Suspense>
}

export function Modal({ title, onClose, children, className }: {
  title: string; onClose: () => void; children: ReactNode; className?: string
}) {
  const element = useRef<HTMLDialogElement>(null)
  useEffect(() => { element.current?.showModal() }, [])
  return <dialog ref={element} className={className} onCancel={event => { event.preventDefault(); onClose() }} aria-label={title}>
    <header className="modal-head"><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="Cerrar"><X /></button></header>
    {children}
  </dialog>
}

export function EditableList({ items, onRename, onRemove, label, kind, showStatus }: {
  items: Pick<Option, 'id' | 'name'>[]
  onRename?: (id: string, name: string, kind?: OptionKind) => boolean
  onRemove?: (id: string) => void
  label?: string
  kind?: OptionKind
  showStatus?: (id: string) => ReactNode
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [nextKind, setNextKind] = useState(kind)
  return <ol className="editable-list" aria-label={label}>{items.map((item, i) => <li key={item.id}>
    <span className="list-index">{String(i + 1).padStart(2, '0')}</span>
    {editing === item.id ? <form className="inline-form" onSubmit={event => {
      event.preventDefault()
      if (onRename?.(item.id, name, nextKind)) setEditing(null)
      else setError('Escribe un nombre válido que no esté en la lista.')
    }}>
      <input aria-label="Nuevo nombre" autoFocus value={name} onChange={e => setName(e.target.value)} required />
      {kind && <select className="option-kind" aria-label="Tipo de equipo" value={nextKind} onChange={e => setNextKind(e.target.value as OptionKind)}>
        <option value="club">Club</option><option value="selection">Selección</option>
      </select>}
      <button className="icon" aria-label="Guardar nombre"><Check size={18} /></button>
      <button className="icon" type="button" aria-label="Cancelar edición" onClick={() => setEditing(null)}><X size={18} /></button>
      {error && <small role="alert">{error}</small>}
    </form> : <><strong>{item.name}</strong>{showStatus?.(item.id)}</>}
    {onRename && editing !== item.id && <button className="icon" aria-label={'Editar ' + item.name} title="Editar" onClick={() => { setName(item.name); setNextKind(kind); setError(''); setEditing(item.id) }}><Pencil size={16} /></button>}
    {onRemove && <button className="icon danger" aria-label={'Eliminar ' + item.name} title="Eliminar" onClick={() => onRemove(item.id)}><Trash2 size={17} /></button>}
  </li>)}</ol>
}

export function OptionsEditor({ settings, update }: {
  settings: Settings; update: (settings: Settings) => void
}) {
  return <>
    <OptionsGroup kind="club" settings={settings} update={update} />
    <OptionsGroup kind="selection" settings={settings} update={update} />
    {!settings.options.some(option => option.enabled) && <p className="muted">Activa o agrega al menos una opción para habilitar la ruleta.</p>}
  </>
}

function OptionsGroup({ kind, settings, update }: {
  kind: OptionKind; settings: Settings; update: (settings: Settings) => void
}) {
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const field = useId()
  const entries = settings.options.filter(option => option.kind === kind)
  const clubs = kind === 'club'
  const title = clubs ? 'Clubes' : 'Selecciones'
  return <section className="options-group" aria-label={title}>
    <h3>{title} <span className="tag">{entries.filter(option => option.enabled).length} activas</span></h3>
    <form className="stack" onSubmit={event => {
      event.preventDefault()
      const next = appendOptions(settings, input, kind)
      if (next.options.length === settings.options.length) {
        setError('Escribe al menos un nombre que aún no esté en la lista.')
        return
      }
      update(next); setInput(''); setError('')
    }}>
      <label htmlFor={field}>{clubs ? 'Nombres de clubes' : 'Nombres de selecciones'}</label>
      <textarea id={field} rows={2} placeholder={clubs ? 'Ej. Liverpool, Inter de Milán' : 'Ej. México, Uruguay'} value={input} onChange={e => setInput(e.target.value)} required />
      <div className="row between"><small>Separa varios nombres con comas o saltos de línea.</small><button className="button secondary"><Plus size={17} /> {clubs ? 'Agregar clubes' : 'Agregar selecciones'}</button></div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
      <EditableList items={entries} kind={kind} onRename={(id, value, nextKind) => {
        const name = value.trim()
        if (!name || settings.options.some(o => o.id !== id && o.name.normalize('NFC').toLocaleLowerCase('es') === name.normalize('NFC').toLocaleLowerCase('es'))) return false
        update({ ...settings, options: settings.options.map(o => o.id === id ? { ...o, name, kind: nextKind ?? kind } : o) })
        return true
      }} onRemove={id => update({ ...settings, options: settings.options.filter(o => o.id !== id) })}
      showStatus={id => {
        const option = entries.find(item => item.id === id)!
        return <label className="option-toggle"><input type="checkbox" aria-label={'Incluir ' + option.name + ' en la ruleta'}
          checked={option.enabled} onChange={event => {
            const enabled = event.target.checked
            update({ ...settings, options: settings.options.map(item => item.id === id ? { ...item, enabled } : item) })
          }} /> En ruleta</label>
      }} />
  </section>
}

export function Pitch({ player, selected, onPosition, allowedPositions, renderPick, fiveAside, coordinates }: {
  player: Player; selected?: FieldPosition | ''; onPosition?: (id: FieldPosition) => void
  allowedPositions?: ReadonlySet<FieldPosition>
  renderPick?: (position: FieldPosition, pick: NonNullable<Player['lineup'][FieldPosition]>) => ReactNode
  fiveAside?: boolean
  coordinates?: Partial<Record<FieldPosition, readonly [number, number]>>
}) {
  const slots = fieldSlots(fiveAside)
  return <section aria-label={'Alineación de ' + player.name} className="pitch-wrap">
    <div className="pitch-head"><strong>{player.name}</strong><span>{fiveAside ? '1–1–2' : '4–3–3'}</span><span>{count(player)} / {slots.length}</span></div>
    <div className="pitch pitch-with-portraits">
      <div className="pitch-lines" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      {slots.map(([id, label, , x, y]) => {
        const pick = player.lineup[id]
        const allowed = !allowedPositions || allowedPositions.has(id)
        const [left, top] = coordinates?.[id] ?? [x, y]
        const props = {
          className: 'slot' + (pick ? ' occupied' : '') + (selected === id ? ' selected' : ''),
          style: { left: left + '%', top: top + '%' },
          title: pick ? pick.name + ' · ' + pick.source : label,
        }
        const content = <><span className="slot-position">{pick ? <Shirt size={14} /> : <CirclePlus size={14} />}{id}</span>
          {pick && (renderPick ? renderPick(id, pick) : <MatchPortrait name={pick.name} onPitch />)}
        </>
        return onPosition ? <button key={id} type="button" {...props}
          disabled={!allowed} aria-pressed={selected === id}
          aria-label={label + (pick ? ', ' + pick.name : allowed ? ', disponible' : ', no compatible')}
          onClick={() => onPosition(id)}>{content}</button>
          : <div key={id} {...props}>{content}</div>
      })}
    </div>
  </section>
}

export function Wheel({ options, spin, now }: { options: Option[]; spin: Spin | null; now: number }) {
  const entries = spin?.options ?? options
  const step = 360 / (entries.length || 1)
  const palette = ['#174b39', '#d5ac55', '#26634a', '#173728']
  const wedges = entries.map((_, index) => palette[index % palette.length] + ' ' + index * step + 'deg ' + (index + 1) * step + 'deg')
  const angle = spin ? 1440 - (spin.index + 0.5) * step : 0
  const remaining = spin ? spin.eligibleAt - now : 0
  const color = entries.length > 1 ? 'conic-gradient(' + wedges.join(', ') + ')' : palette[0]
  return <div className="wheel" aria-hidden="true">
    <div className="wheel-pointer" />
    <div className={'wheel-disc' + (remaining > 0 ? ' spinning' : '')}
      style={{
        '--wheel-angle': angle + 'deg',
        '--wheel-duration': WHEEL_SPIN_MS + 'ms',
        '--wheel-delay': Math.min(0, remaining - WHEEL_SPIN_MS) + 'ms',
        background: color,
      } as CSSProperties}>
      {entries.length <= 24 && entries.map((entry, index) => {
        const mid = (index + 0.5) * step
        return <span key={entry.id} style={{ transform: 'rotate(' + (mid - 90) + 'deg) translateX(25%)' }}
          className={palette[index % palette.length] === palette[1] ? 'dark-label' : ''}>{entry.name}</span>
      })}
    </div>
    <div className="wheel-hub"><span>11</span></div>
  </div>
}

export function Ranking({ game, session = 0, final = false }: { game: Game; session?: number; final?: boolean }) {
  const rows = final ? finalRanking(game) : ranking(game, session)
  return <section className="panel">
    <h2 className="with-icon"><Trophy size={22} /> {session ? 'Clasificación del desempate' : 'Clasificación general'}</h2>
    <ol className="ranking">{rows.map(row => <li key={row.player.id}>
      <span className="rank-place">{row.place}.º</span>
      <div><strong>{row.player.name}</strong>{final && <>
        <small>{row.won.map(([id]) => id).join(' · ') || 'Sin posiciones ganadas'}</small>
        {row.tiebreakPoints.map((points, i) => points !== null && <small key={i}>Desempate {i + 1} · {points} pts</small>)}
      </>}</div>
      <b>{row.points} <small>pts</small></b>
    </li>)}</ol>
  </section>
}

