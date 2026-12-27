import { lazy, Suspense, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, Check, CirclePlay, Gavel, House, LayoutGrid, Pencil, Plus, Settings2, Shield, Shirt, TriangleAlert, Trophy } from 'lucide-react'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource-variable/dm-sans'
import { active, correctPick, count, defaultSettings, isPosition, newGame, pickedPlayers, positions, type Game, type GameMode, type Player, type Position } from './game'
import { Modal, OptionsEditor, Pitch } from './components'
import { CatalogScreen } from './catalog-screen'
import { legendCareer, legendSettings, searchKey } from './catalog'
import { RetirementNotice } from './draft-choice'
import { Debate, Draft, History, Home, Ready, Results, Setup, type Update } from './screens'
import { load, save, type Saved } from './storage'
import './styles.css'
import './auction.css'

const AuctionScreen = lazy(() => import('./auction-screen'))
const KeepScreen = lazy(() => import('./keep-screen'))

function Lineups({ game, update }: { game: Game; update: Update }) {
  const [id, setId] = useState(active(game).id)
  const [position, setPosition] = useState<Position | ''>('')
  const player = game.players.find(p => p.id === id) ?? game.players[0]
  return <>
    <label className="stack">Participante<select value={id} onChange={e => { setId(e.target.value); setPosition('') }}>
      {game.players.map(p => <option key={p.id} value={p.id}>{p.name} · {count(p)}/11</option>)}
    </select></label>
    <Pitch player={player} selected={position} onPosition={slot => { if (isPosition(slot) && player.lineup[slot]) setPosition(slot) }} />
    {position && <CorrectPick key={player.id + position} player={player} position={position} picked={pickedPlayers(game.players)}
      retiredOnly={game.mode === 'retired-legends'} onSave={(to, name, retirementConfirmed) => {
      update(current => correctPick(current, player.id, position, to, name, retirementConfirmed))
      setPosition('')
    }} />}
    {!position && count(player) > 0 && <div className="history-list lineup-history">
      {positions.map(([slot]) => {
        const pick = player.lineup[slot]
        return pick && <div key={slot}><span className="tag">{slot}</span><div><strong>{pick.name}</strong><small>{pick.source} · Ronda {pick.round}</small></div><button className="icon" aria-label={'Corregir ' + pick.name} onClick={() => setPosition(slot)}><Pencil size={16} /></button></div>
      })}
    </div>}
  </>
}

function CorrectPick({ player, position, picked, retiredOnly, onSave }: {
  player: Player; position: Position; picked: ReadonlyMap<string, string>; retiredOnly: boolean
  onSave: (to: Position, name: string, retirementConfirmed: boolean) => void
}) {
  const originalName = player.lineup[position]?.name ?? ''
  const [name, setName] = useState(originalName)
  const [to, setTo] = useState(position)
  const [retirementConfirmed, setRetirementConfirmed] = useState(false)
  const key = searchKey(name)
  const isNewName = key !== searchKey(originalName)
  const checkRetirement = retiredOnly && isNewName && Boolean(name.trim())
  const career = checkRetirement ? legendCareer(name) : undefined
  const pickedBy = isNewName ? picked.get(key) : undefined
  const canSave = Boolean(name.trim()) && pickedBy === undefined &&
    (!checkRetirement || career === 'retired' || (career === undefined && retirementConfirmed))
  return <form className="pick-form" onSubmit={e => { e.preventDefault(); if (canSave) onSave(to, name, retirementConfirmed) }}>
    <label>Futbolista<input value={name} onChange={e => { setName(e.target.value); setRetirementConfirmed(false) }} required /></label>
    <label>Posición<select aria-label="Posición" value={to} onChange={e => setTo(e.target.value as Position)}>
      {positions.map(([id, label]) => <option key={id} value={id}>{label}{id !== position && player.lineup[id] ? ' · ' + player.lineup[id]?.name : ''}</option>)}
    </select></label>
    <button className="button primary" disabled={!canSave}>{to !== position && player.lineup[to] ? 'Intercambiar posiciones' : 'Guardar corrección'}</button>
    {checkRetirement && pickedBy === undefined && <RetirementNotice career={career} checked={retirementConfirmed} onChange={setRetirementConfirmed} />}
    {pickedBy !== undefined && <small className="error pick-hint" role="alert">{pickedBy} ya eligió a este futbolista.</small>}
  </form>
}

function init() {
  try {
    return { data: load(localStorage), error: '' }
  } catch {
    return { data: { game: null, settings: defaultSettings }, error: 'No se pudo leer el guardado local.' }
  }
}

const stageLabels = { players: 'Participantes', order: 'Orden de turnos', wheel: 'Ruleta', draft: 'Selección', ready: 'Onces completos', debate: 'Debate', final: 'Resultados' } as const

function NewMatch({ saved, onBegin, onClose }: { saved: boolean; onBegin: (mode: GameMode) => void; onClose: () => void }) {
  const [mode, setMode] = useState<GameMode>('current')
  return <Modal title="Nueva partida" className="new-match-dialog" onClose={onClose}>
    <fieldset className="match-modes">
      <legend>Modo de juego</legend>
      <label><input type="radio" name="match-mode" checked={mode === 'current'} onChange={() => setMode('current')} />
        <span><strong>Plantillas actuales</strong><small>Arma tu once con las plantillas de los clubes actuales.</small></span>
      </label>
      <label><input type="radio" name="match-mode" checked={mode === 'legends'} onChange={() => setMode('legends')} />
        <span><strong>Todas las leyendas</strong><small>Elige figuras activas y retiradas de {legendSettings.options.length} clubes.</small></span>
      </label>
      <label><input type="radio" name="match-mode" checked={mode === 'retired-legends'} onChange={() => setMode('retired-legends')} />
        <span><strong>Solo retiradas</strong><small>Arma tu once con jugadores que terminaron su carrera.</small></span>
      </label>
    </fieldset>
    {saved && <p className="match-warning"><TriangleAlert size={17} aria-hidden="true" /> Al empezar, se perderá el progreso de la partida guardada.</p>}
    <div className="row end match-actions">
      <button className="button secondary" autoFocus onClick={onClose}>Cancelar</button>
      <button className="button primary" onClick={() => onBegin(mode)}><Check size={18} /> {saved ? 'Reemplazar partida' : 'Empezar partida'}</button>
    </div>
  </Modal>
}

function App() {
  const [initial] = useState(init)
  const [data, setData] = useState<Saved>(initial.data)
  const [error, setError] = useState(initial.error)
  const [view, setView] = useState<'home' | 'game' | 'settings' | 'catalog' | 'auction' | 'keep'>('home')
  const [modal, setModal] = useState<'new' | 'lineups' | 'history' | null>(null)
  const game = data.game
  useLayoutEffect(() => {
    if (initial.error && data === initial.data) return
    try { save(localStorage, data); setError('') }
    catch { setError('No se pudo guardar el progreso en este navegador.') }
  }, [data, initial])
  const update: Update = transform => setData(current => {
    if (!current.game) return current
    const next = transform(current.game)
    return next === current.game ? current : { ...current, game: next }
  })
  function begin(mode: GameMode) {
    setData(current => ({ ...current, game: newGame(mode === 'current' ? current.settings : current.legendPresets?.[mode] ?? legendSettings, mode) }))
    setModal(null)
    setView('game')
  }
  const newMatch = () => setModal('new')
  const go = (next: typeof view) => { setView(next); window.scrollTo(0, 0) }
  const lineups = () => setModal('lineups')
  const history = () => setModal('history')
  function saveTeams() {
    setData(current => {
      const configured = current.game
      if (configured?.stage !== 'wheel') return current
      return configured.mode === 'current' ? { ...current, settings: configured.settings }
        : { ...current, legendPresets: { ...current.legendPresets, [configured.mode]: configured.settings } }
    })
  }
  const gameModeLabel = game?.mode === 'retired-legends' ? 'Solo retiradas · ' : game?.mode === 'legends' ? 'Leyendas · ' : ''
  const gameSection = game ? gameModeLabel + stageLabels[game.stage] : 'Partida'
  const section = view === 'home' ? 'Inicio' : view === 'settings' ? 'Configuración' : view === 'catalog' ? 'Plantillas' : view === 'auction' ? 'Subasta Futbolera' : view === 'keep' ? '¿Te lo quedas o pasas?' : gameSection
  return <div className="app">
    <aside className="sidebar">
      <button className="brand" onClick={() => go('home')} aria-label="Once contra Once, inicio">
        <span className="brand-shield"><Shield size={43} strokeWidth={1.3} /><b>11</b></span>
        <span>ONCE CONTRA<br /><em>ONCE.</em></span>
      </button>
      <nav aria-label="Menú principal">
        <button aria-current={view === 'home' ? 'page' : undefined} onClick={() => go('home')}><House size={19} /> Inicio</button>
        <button onClick={newMatch}><Plus size={20} /> Nueva partida</button>
        <button aria-current={view === 'game' ? 'page' : undefined} disabled={!game} onClick={() => go('game')}><CirclePlay size={19} /> Continuar partida</button>
        <button aria-current={view === 'auction' ? 'page' : undefined} onClick={() => go('auction')}><Gavel size={19} /> Subasta Futbolera</button>
        <button aria-current={view === 'keep' ? 'page' : undefined} onClick={() => go('keep')}><Shirt size={19} /> ¿Te lo quedas o pasas?</button>
        <button aria-current={view === 'catalog' ? 'page' : undefined} onClick={() => go('catalog')}><Shirt size={19} /> Plantillas</button>
        <button aria-current={view === 'settings' ? 'page' : undefined} onClick={() => go('settings')}><Settings2 size={19} /> Configuración</button>
      </nav>
      <div className="sidebar-footer"><span /><div><strong>Modo local</strong><small>Guardado en este navegador</small></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><span>{section}</span>{view !== 'keep' && <span className="topbar-format"><LayoutGrid size={16} /> Formación 4–3–3</span>}</header>
      <main className="content">
        {error && <p className="error banner" role="alert">{error}</p>}
        {view === 'home' && <Home saved={Boolean(game)} onNew={newMatch} onContinue={() => go('game')} onSettings={() => go('settings')} />}
        {view === 'catalog' && <CatalogScreen />}
        {view === 'keep' && <Suspense fallback={<p role="status">Cargando partida…</p>}><KeepScreen onHome={() => go('home')} /></Suspense>}
        {view === 'auction' && <Suspense fallback={<p role="status">Cargando Subasta Futbolera…</p>}><AuctionScreen /></Suspense>}
        {view === 'settings' && <>
          <div className="page-head"><h1>Configuración</h1><p>Define la ruleta predeterminada de tus próximas partidas.</p></div>
          <section className="panel setup-panel"><OptionsEditor settings={data.settings} update={settings => setData(current => ({ ...current, settings }))} /></section>
        </>}
        {view === 'game' && game && <>
          {['players', 'order', 'wheel'].includes(game.stage) && <Setup game={game} update={update} onSaveTeams={saveTeams} saveFailed={Boolean(error)} />}
          {game.stage === 'draft' && <Draft key={game.turn} game={game} update={update} onLineups={lineups} />}
          {game.stage === 'ready' && <Ready game={game} update={update} onLineups={lineups} />}
          {game.stage === 'debate' && <Debate game={game} update={update} onHistory={history} />}
          {game.stage === 'final' && <Results game={game} onHistory={history} onLineups={lineups} onNew={newMatch} onHome={() => go('home')} />}
        </>}
      </main>
    </div>
    {modal === 'new' && <NewMatch saved={Boolean(game)} onBegin={begin} onClose={() => setModal(null)} />}
    {modal === 'lineups' && game && <Modal title="Ver onces" onClose={() => setModal(null)}>
      <Lineups game={game} update={update} />
      <div className="row end panel-actions"><button className="button secondary" onClick={() => setModal(null)}><ArrowLeft size={17} /> {game.stage === 'draft' ? 'Volver al turno' : 'Volver a la partida'}</button></div>
    </Modal>}
    {modal === 'history' && game && <Modal title="Historial del debate" onClose={() => setModal(null)}>
      <p><Trophy size={16} /> Cambia el ganador de una posición para corregir su punto.</p>
      <History game={game} update={update} />
    </Modal>}
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)

