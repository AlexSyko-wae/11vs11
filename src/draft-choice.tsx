import { useId, useState } from 'react'
import { compatiblePositions, findSquadPlayer, legendCareer, searchKey } from './catalog'
import { Pitch } from './components'
import { isPosition, positions, type GameMode, type Player, type Position } from './game'

type Suggestion = { name: string; positions: string[] }

export function RetirementNotice({ career, checked, onChange }: {
  career: ReturnType<typeof legendCareer>; checked: boolean; onChange: (checked: boolean) => void
}) {
  if (career === 'retired') return null
  if (career === 'active') return <small className="error pick-hint" role="alert">Este futbolista sigue en activo.</small>
  if (career === 'unconfirmed') return <small className="error pick-hint" role="alert">El retiro de este futbolista está por confirmar.</small>
  return <label className="pick-hint retirement-check">
    <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
    Confirmo que este futbolista ya se retiró.
  </label>
}

export function DraftChoice({ player, suggestions, picked, onConfirm, mode }: {
  player: Player
  suggestions?: Suggestion[]
  picked: ReadonlyMap<string, string>
  onConfirm: (position: Position, name: string, retirementConfirmed: boolean) => void
  mode: GameMode
}) {
  const id = useId()
  const [name, setName] = useState('')
  const [position, setPosition] = useState<Position | ''>('')
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(-1)
  const [error, setError] = useState('')
  const [retirementConfirmed, setRetirementConfirmed] = useState(false)
  const query = searchKey(name)
  const pickedBy = picked.get(query)
  const checkRetirement = mode === 'retired-legends' && Boolean(name.trim())
  const career = checkRetirement ? legendCareer(name) : undefined
  const retirementAllowed = !checkRetirement || career === 'retired' || (career === undefined && retirementConfirmed)
  const free = positions.filter(([slot]) => !player.lineup[slot])
  const recognized = findSquadPlayer(suggestions, name)
  const compatible = recognized && compatiblePositions(recognized)
  const choices = free.filter(([slot]) => !compatible || compatible.has(slot))
  const allowed = new Set(choices.map(([slot]) => slot))
  const matches = suggestions?.filter(candidate => {
    const key = searchKey(candidate.name)
    if (picked.has(key) || !key.includes(query)) return false
    const playable = compatiblePositions(candidate)
    return position ? playable.has(position) : free.some(([slot]) => playable.has(slot))
  }) ?? []
  const visible = open && matches.length > 0

  function close() {
    setOpen(false)
    setHighlight(-1)
  }

  function changeName(value: string) {
    setName(value)
    setError('')
    setRetirementConfirmed(false)
    const known = findSquadPlayer(suggestions, value)
    if (!known) return
    const playable = compatiblePositions(known)
    const vacant = free.filter(([slot]) => playable.has(slot))
    setPosition(current => current && playable.has(current) ? current : vacant.length === 1 ? vacant[0][0] : '')
  }

  function selectPosition(slot: Position | '') {
    setPosition(slot)
    setOpen(true)
    setHighlight(-1)
    setError('')
  }

  function choose(player: Suggestion) {
    changeName(player.name)
    close()
  }

  return <>
    <Pitch player={player} selected={position} allowedPositions={allowed} onPosition={slot => { if (isPosition(slot)) selectPosition(slot) }} />
    <form className="pick-form" onSubmit={event => {
      event.preventDefault()
      if (pickedBy !== undefined || !retirementAllowed) return
      if (!position || !allowed.has(position) || !name.trim()) {
        setError('Escribe un nombre y selecciona una posición disponible.')
        return
      }
      onConfirm(position, name, retirementConfirmed)
    }}>
      <label>Futbolista<input
        placeholder="Nombre del futbolista"
        value={name}
        required
        autoComplete="off"
        role={suggestions ? 'combobox' : undefined}
        aria-autocomplete={suggestions ? 'list' : undefined}
        aria-expanded={suggestions ? visible : undefined}
        aria-controls={visible ? id : undefined}
        aria-activedescendant={visible && highlight >= 0 ? id + '-' + highlight : undefined}
        onFocus={() => setOpen(true)}
        onBlur={close}
        onClick={() => setOpen(true)}
        onChange={event => {
          changeName(event.target.value)
          setOpen(true)
          setHighlight(-1)
        }}
        onKeyDown={event => {
          if (event.key === 'Escape' && open) {
            event.preventDefault()
            close()
          }
          if (matches.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault()
            setOpen(true)
            const next = event.key === 'ArrowDown' ? (highlight + 1) % matches.length
              : (highlight < 1 ? matches.length - 1 : highlight - 1)
            setHighlight(next)
            document.getElementById(id + '-' + next)?.scrollIntoView({ block: 'nearest' })
          }
          if (event.key === 'Enter' && visible && matches[highlight]) {
            event.preventDefault()
            choose(matches[highlight])
          }
        }}
      /></label>
      <label>Posición<select aria-label="Posición" value={position} onChange={event => selectPosition(event.target.value as Position | '')} required>
        <option value="">Selecciona una posición</option>
        {choices.map(([slot, label]) =>
          <option key={slot} value={slot}>{slot} · {label}</option>)}
      </select></label>
      <button className="button primary" disabled={pickedBy !== undefined || !retirementAllowed}>Confirmar elección</button>
      {checkRetirement && pickedBy === undefined && <RetirementNotice career={career} checked={retirementConfirmed}
        onChange={setRetirementConfirmed} />}
      {visible && <ul className="player-suggestions" id={id} role="listbox" aria-label="Futbolistas sugeridos">
        {matches.map((player, index) => <li key={player.name} role="presentation">
          <button type="button" role="option" id={id + '-' + index} tabIndex={-1} aria-selected={highlight === index}
            onPointerDown={event => event.preventDefault()} onClick={() => choose(player)}>
            <strong>{player.name}</strong><small>{player.positions.join(' · ')}</small>
          </button>
        </li>)}
      </ul>}
      {pickedBy !== undefined
        ? <small className="error pick-hint" role="alert">{pickedBy} ya eligió a este futbolista.</small>
        : recognized && !choices.length
        ? <small className="pick-hint">Todas las posiciones de este futbolista ya están ocupadas.</small>
        : open && suggestions && matches.length === 0
        ? <small className="pick-hint">{query ? 'Sin coincidencias. Puedes registrar el nombre que escribiste.' : 'No hay sugerencias para esta posición. Puedes escribir un nombre manualmente.'}</small>
          : mode === 'legends' && <small className="pick-hint">Puedes escribir una leyenda aunque no aparezca entre las sugerencias.</small>}
      {error && <small className="error pick-hint" role="alert">{error}</small>}
    </form>
  </>
}
