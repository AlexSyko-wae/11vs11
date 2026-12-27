import { useLayoutEffect, useState } from 'react'
import { ArrowRight, Check, ClipboardList, LayoutGrid, Plus, SkipForward, Trophy, Undo2 } from 'lucide-react'
import { searchKey } from './catalog'
import { EditableList, Modal, Pitch, Ranking } from './components'
import { count, fieldSlots, finalRanking, startDebate, type FieldPosition, type Player } from './game'
import {
  addFootballer, capacityError, decide, footballer, keepModes, newKeepGame, openTurn, selectedId,
  restoreKeep, startKeep, turnAt, undoKeep, validDraw, versionLabel, type Footballer, type KeepGame, type KeepMode,
} from './keep'
import { bundledPortrait, LineupPortrait, PlayerPortrait } from './portraits'
import { Debate, History, type Update } from './screens'
import { auctionKey } from './storage'
import './keep.css'

const key = 'once-contra-once:keep:v1'
const title = '¿Te lo quedas o pasas?'
type Change = (game: KeepGame) => void
type Props = { game: KeepGame; change: Change }
type Photos = Record<string, string>

function load() {
  try {
    const saved = localStorage.getItem(key)
    const game = saved ? restoreKeep(JSON.parse(saved)) : newKeepGame()
    const photos: Photos = JSON.parse(localStorage.getItem(auctionKey) ?? '{}').uploadedPhotos ?? {}
    return { game, photos, error: '' }
  } catch {
    return { game: newKeepGame(), photos: {}, error: 'No se pudo leer el guardado local.' }
  }
}

function portrait(profile: Footballer, photos: Photos) {
  const src = photos['player:' + profile.playerId]
  return src ? { src } : bundledPortrait(profile.playerId)
}

function Rules({ game, change }: Props) {
  return <div className="stack keep-rules">
    <label className="auction-check"><input type="checkbox" checked={game.repeats}
      onChange={e => change({ ...game, repeats: e.target.checked })} /> Permitir el mismo futbolista entre participantes</label>
    {game.mode === 'legends' ? <small>Se compara la carrera completa de cada leyenda en las posiciones donde más destacó.</small> : <>
      <label className="auction-check"><input type="checkbox" checked={game.versions}
        onChange={e => change({ ...game, versions: e.target.checked })} /> Permitir distintas versiones del mismo futbolista</label>
      <small>Cada participante solo puede fichar una versión de cada futbolista.</small>
    </>}
  </div>
}

function Setup({ game, change }: Props) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const { players, fiveAside } = game.match
  const updatePlayers = (next: Player[]) => change({ ...game, match: { ...game.match, players: next } })
  const validName = (value: string, id?: string) => searchKey(value) &&
    !players.some(p => p.id !== id && searchKey(p.name) === searchKey(value))
  const capacity = players.length >= 2 ? capacityError(game) : ''
  return <>
    <div className="page-head"><h1>{title}</h1>
      <p>Cada participante recibe sus posiciones en un orden al azar. Elige al primer futbolista o arriesga tu turno por un segundo fichaje obligatorio.</p>
    </div>
    <div className="keep-grid">
      <section className="panel stack">
        <h2>Participantes <span className="tag">{players.length}</span></h2>
        <form className="stack" onSubmit={event => {
          event.preventDefault()
          if (!validName(name)) { setError('Escribe un nombre distinto para cada participante.'); return }
          updatePlayers([...players, { name: name.trim(), id: crypto.randomUUID(), lineup: {} }])
          setName('')
          setError('')
        }}>
          <label htmlFor="keep-name">Nombre del participante</label>
          <div className="inline-form">
            <input id="keep-name" value={name} placeholder="Ej. Luciano" required onChange={e => setName(e.target.value)} />
            <button className="button primary"><Plus size={18} /> Agregar</button>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </form>
        <EditableList items={players} label="Participantes" onRemove={id => updatePlayers(players.filter(p => p.id !== id))}
          onRename={(id, value) => {
            if (!validName(value, id)) return false
            updatePlayers(players.map(p => p.id === id ? { ...p, name: value.trim() } : p))
            return true
          }} />
        <label>Orden de participación<select value={game.randomOrder ? 'random' : 'list'}
          onChange={e => change({ ...game, randomOrder: e.target.value === 'random' })}>
          <option value="random">Sortear al empezar</option><option value="list">Orden de la lista</option>
        </select></label>
      </section>
      <section className="panel stack">
        <h2>Configuración</h2>
        <label>Formación<select value={fiveAside ? '5' : '11'} onChange={e =>
          change({ ...game, match: { ...game.match, fiveAside: e.target.value === '5' } })}>
          <option value="11">Fútbol 11 · 4–3–3</option><option value="5">Fútbol 5 · 1–1–2</option>
        </select></label>
        <label>Modo de juego<select value={game.mode} onChange={e => change({ ...game, mode: e.target.value as KeepMode })}>
          {Object.entries(keepModes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <Rules game={game} change={change} />
        {capacity && <p className="error" role="alert">{capacity} Permite repeticiones o cambia el modo.</p>}
        {players.length < 2 && <p>Agrega al menos dos participantes.</p>}
        <button className="button primary" disabled={players.length < 2 || Boolean(capacity)}
          onClick={() => change(startKeep(game))}>Empezar partida <ArrowRight size={18} /></button>
      </section>
    </div>
  </>
}

function chartProfile(game: KeepGame, player: Player, position: FieldPosition) {
  const round = player.lineup[position]!.round - 1
  const index = round * game.match.players.length + game.match.players.indexOf(player)
  return footballer(game, selectedId(game.draws[index]))
}

const elevenCoordinates = {
  EI: [20, 15], ED: [80, 15], DC: [50, 11],
  MC: [32, 34], MCO: [68, 34], MCD: [50, 51],
  'DFC-I': [38, 70], 'DFC-D': [62, 70], POR: [50, 89],
} as const

function Team({ game, player, photos }: { game: KeepGame; player: Player; photos: Photos }) {
  const [selected, setSelected] = useState<FieldPosition>()
  const slot = fieldSlots(game.match.fiveAside).find(([id]) => id === selected)
  const pick = selected && player.lineup[selected]
  return <div className={game.match.fiveAside ? 'keep-team' : 'keep-team keep-eleven'}>
    <Pitch player={player} fiveAside={game.match.fiveAside} selected={selected} onPosition={setSelected}
      coordinates={game.match.fiveAside ? undefined : elevenCoordinates}
      renderPick={position => {
        const profile = chartProfile(game, player, position)
        return <LineupPortrait key={profile.id} name={profile.name} src={portrait(profile, photos)?.src}
          season={profile.type === 'retro' ? profile.season : null} />
      }} />
    {slot && <p className="keep-slot-detail">{slot[1]} · {pick?.name ?? 'Pendiente'}</p>}
  </div>
}

function Lineups({ game, photos }: { game: KeepGame; photos: Photos }) {
  const [index, setIndex] = useState(game.match.turn % game.match.players.length)
  const players = game.match.players
  return <>
    <label>Participante<select value={index} onChange={e => setIndex(Number(e.target.value))}>
      {players.map((p, i) => <option value={i} key={p.id}>{p.name} · {count(p)}/{fieldSlots(game.match.fiveAside).length}</option>)}
    </select></label>
    <Team key={index} game={game} player={players[index]} photos={photos} />
  </>
}

function Decisions({ game }: { game: KeepGame }) {
  const complete = game.match.stage !== 'draft'
  const pending = game.draws[game.match.turn]
  const decided = game.match.turn + (pending?.passed || pending?.kept ? 1 : 0)
  return <div className="history-list keep-history">
    {game.draws.slice(0, decided).map((draw, i) => {
      const { player, slot, round } = turnAt(game, i)
      const first = footballer(game, draw.first)
      const second = draw.passed || draw.kept || complete ? footballer(game, draw.second) : null
      return <div key={i}>
        <span className="tag">{slot[0]}</span>
        <div><strong>Ronda {round} · {player.name} · {slot[1]}</strong>
          <p>{draw.passed ? 'Pasó' : 'Se lo quedó'} · {first.displayName}</p>
          {second && <small>{draw.passed ? 'Fichaje obligatorio' : 'Opción descartada'} · {second.displayName}</small>}
        </div>
      </div>
    })}
    {!decided && <p>Todavía no hay decisiones.</p>}
  </div>
}

function Shortage({ game, change }: Props) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const { slot } = turnAt(game)
  const role = ({ 'DFC-I': 'DFC', 'DFC-D': 'DFC', DEF: 'DFC', 'ATA-I': 'EI', 'ATA-D': 'ED' } as Record<string, string>)[slot[0]] ?? slot[0]
  return <section className="panel stack">
    <h2>Faltan opciones para {slot[1].toLowerCase()}</h2>
    <p>{game.draws[game.match.turn] ? 'El turno guardado entra en conflicto con la corrección anterior. Ajusta las reglas de repetición para conservar las opciones originales.' :
      'Agrega un futbolista compatible o ajusta las reglas de repetición para continuar.'}</p>
    <Rules game={game} change={next => change(openTurn(next))} />
    {!game.draws[game.match.turn] && <form className="stack" onSubmit={e => {
      e.preventDefault()
      const next = addFootballer(game, name, role, game.mode === 'legends')
      if (next === game) { setError('Escribe un nombre nuevo.'); return }
      setError('')
      setName('')
      change(next)
    }}>
      <label>Nombre del futbolista<input required value={name} onChange={e => setName(e.target.value)} /></label>
      <button className="button primary">Agregar {game.mode === 'legends' ? 'leyenda' : 'futbolista'} · {role}</button>
      {error && <p role="alert" className="error">{error}</p>}
    </form>}
  </section>
}

function ChoiceCard({ profile, photos, label }: { profile: Footballer; photos: Photos; label: string }) {
  return <article className="keep-card">
    <PlayerPortrait photo={portrait(profile, photos)} />
    <h2>{profile.name}</h2>
    <p>{versionLabel(profile)}</p>
    <span>{[profile.position, ...profile.secondaryPositions].join(' · ')}</span>
    <strong>{label}</strong>
  </article>
}

function Draft({ game, change, photos }: Props & { photos: Photos }) {
  const [conflict, setConflict] = useState(false)
  const { players, turn, fiveAside } = game.match
  const { player, round, slot } = turnAt(game)
  const draw = game.draws[turn]
  const current = draw && (draw.kept || draw.passed || validDraw(game)) ? footballer(game, selectedId(draw)) : null
  const total = fieldSlots(fiveAside).length
  const done = turn + (draw?.passed || draw?.kept ? 1 : 0)
  return <>
    <div className="keep-grid">
      <section className="keep-game">
        <h1>{title}</h1>
        <div className="row between keep-meta">
          <span>{keepModes[game.mode]} · {fiveAside ? '1–1–2' : '4–3–3'}</span><span>Ronda {round} / {total}</span>
        </div>
        <div className="keep-turn"><strong>Turno de {player.name}</strong><h2>{slot[1]}</h2></div>
        {current ? <>
          <div className={draw.kept ? 'keep-comparison' : ''} aria-live="polite">
            <ChoiceCard key={current.id} profile={current} photos={photos}
              label={draw.kept ? 'Tu fichaje' : draw.passed ? 'Opción 2 de 2' : 'Opción 1 de 2'} />
            {draw.kept && <ChoiceCard profile={footballer(game, draw.second)} photos={photos} label="Opción descartada" />}
          </div>
          {draw.passed && <p className="keep-last">Última opción: este futbolista será tu fichaje</p>}
          <div className="keep-actions" key={turn + ':' + Boolean(draw.passed || draw.kept)}>
            {draw.passed || draw.kept ? <button className="button keep-accept" onClick={() => change(decide(game, 'confirm'))}>
              <Check size={22} /> {draw.passed ? 'Confirmar fichaje' : 'Continuar'}
            </button> : <>
              <button className="button keep-accept" onClick={() => change(decide(game, 'keep'))}><Check size={22} /> Me lo quedo</button>
              <button className="button keep-pass" onClick={() => {
                const next = decide(game, 'pass')
                setConflict(next === game)
                change(next)
              }}><SkipForward size={22} /> Paso al siguiente</button>
            </>}
          </div>
          {conflict && <div className="panel stack">
            <p role="alert">El cambio entra en conflicto con las opciones de un turno ya sorteado. Puedes conservar tu elección o ajustar las reglas de repetición.</p>
            <Rules game={game} change={change} />
          </div>}
        </> : <Shortage game={game} change={change} />}
      </section>
      <div className="stack keep-side">
        <Team key={player.id} player={player} game={game} photos={photos} />
        <section className="panel">
          <div className="row between"><h3>Orden de turnos</h3><span>{done} / {players.length * total} fichajes</span></div>
          <progress aria-label="Progreso general" value={done} max={players.length * total} />
          <ol className="keep-order">{players.map((p, index) => {
            const { slot: target } = turnAt(game, (round - 1) * players.length + index)
            return <li key={p.id} aria-current={p === player ? 'step' : undefined}>
              <strong>{p.name}</strong>
              <span className="tag" title={target[1]}>{target[0]}</span>
              <span>{p.lineup[target[0]]?.name ?? (p === player ? 'En turno' : 'Pendiente')}</span>
              <small>{count(p)}/{total}</small>
            </li>
          })}</ol>
        </section>
      </div>
    </div>
  </>
}

function Summary({ game, photos }: { game: KeepGame; photos: Photos }) {
  const { match } = game
  const winners = finalRanking(match).filter(row => row.place === 1)
  return <>
    <section className="final-banner">
      <Trophy size={42} /><p className="eyebrow">{winners.length === 1 ? 'Campeón' : 'Campeones'}</p>
      <h1>{winners.map(row => row.player.name).join(' · ')}</h1><p>{winners[0].points} puntos</p>
    </section>
    <Ranking game={match} final />
    <div className="keep-grid panel-actions">{finalRanking(match).map(({ player }) => {
      const passed = game.draws.filter((draw, i) => draw.passed && turnAt(game, i).player === player).length
      return <section className="panel stack" key={player.id}>
        <Team game={game} player={player} photos={photos} />
        <p>{count(player) - passed} primeras opciones aceptadas · {passed} descartadas</p>
      </section>
    })}</div>
    <section className="panel panel-actions"><h2>Historial de decisiones y alternativas</h2><Decisions game={game} /></section>
  </>
}

export default function KeepScreen({ onHome }: { onHome: () => void }) {
  const [initial] = useState(load)
  const [game, change] = useState(initial.game)
  const [error, setError] = useState(initial.error)
  const [dialog, setDialog] = useState<'teams' | 'decisions' | 'debate' | 'reset' | 'undo' | null>(null)
  const { match } = game
  const { photos } = initial
  const close = () => setDialog(null)
  const update: Update = action => change(current => ({ ...current, match: action(current.match) }))
  useLayoutEffect(() => {
    if (initial.error && game === initial.game) return
    try { localStorage.setItem(key, JSON.stringify(game)); setError('') }
    catch { setError('No se pudo guardar la partida en este navegador.') }
  }, [game, initial])
  return <>
    <div className="row end keep-toolbar">
      {match.stage !== 'players' && <>
        <button className="button secondary" onClick={() => setDialog('teams')}><LayoutGrid size={17} /> Ver alineaciones</button>
        <button className="button secondary" onClick={() => setDialog('decisions')}><ClipboardList size={17} /> Historial de decisiones</button>
        {match.turn > 0 && (match.stage === 'ready' || match.stage === 'draft' && !game.draws[match.turn]?.passed && !game.draws[match.turn]?.kept) &&
          <button className="button secondary" onClick={() => setDialog('undo')}><Undo2 size={17} /> Deshacer decisión</button>}
        {match.stage === 'final' && <button className="button secondary" onClick={() => setDialog('debate')}>Historial del debate</button>}
      </>}
      {(match.stage !== 'players' || match.players.length > 0) && <button className="text-button" onClick={() => setDialog('reset')}>Reiniciar partida</button>}
      <button className="text-button" onClick={onHome}>Volver al menú</button>
    </div>
    {error && <p role="alert" className="error banner">{error}</p>}
    {match.stage === 'players' && <Setup game={game} change={change} />}
    {match.stage === 'draft' && <Draft key={match.turn} game={game} change={change} photos={photos} />}
    {match.stage === 'ready' && <>
      <div className="page-head split-head"><h1>Alineaciones completas</h1>
        <button className="button primary" onClick={() => update(startDebate)}>Iniciar debate <ArrowRight size={18} /></button>
      </div>
      <div className="keep-grid">{match.players.map(player => <Team key={player.id} player={player} game={game} photos={photos} />)}</div>
    </>}
    {match.stage === 'debate' && <Debate game={match} update={update} onHistory={() => setDialog('debate')} allowTiebreak={false}
      renderPortrait={(player, slot) => {
        const profile = chartProfile(game, player, slot)
        return <div className="auction-debate-portrait"><PlayerPortrait key={profile.id} photo={portrait(profile, photos)} /></div>
      }} />}
    {match.stage === 'final' && <Summary game={game} photos={photos} />}
    {dialog === 'teams' && <Modal title="Alineaciones" onClose={close}><Lineups game={game} photos={photos} /></Modal>}
    {dialog === 'decisions' && <Modal title="Historial de decisiones" onClose={close}><Decisions game={game} /></Modal>}
    {dialog === 'debate' && <Modal title="Historial del debate" onClose={close}><History game={match} update={update} allowTiebreak={false} /></Modal>}
    {(dialog === 'reset' || dialog === 'undo') && <Modal title={dialog === 'reset' ? '¿Reiniciar partida?' : '¿Deshacer la última decisión?'} onClose={close}>
      <p>{dialog === 'reset' ? 'Se borrarán las alineaciones y las decisiones de esta partida.' :
        'Se recuperará el turno anterior con las mismas opciones. Si ya se reveló la segunda, se mantiene el fichaje elegido.'}</p>
      <div className="row end panel-actions">
        <button className="button secondary" onClick={close}>Cancelar</button>
        <button className="button primary" onClick={() => {
          change(dialog === 'reset' ? newKeepGame() : undoKeep(game))
          close()
        }}>{dialog === 'reset' ? 'Reiniciar' : 'Confirmar y volver al turno'}</button>
      </div>
    </Modal>}
  </>
}
