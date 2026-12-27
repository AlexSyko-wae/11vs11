import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, CirclePlay, ClipboardList, Crosshair, Dices, LayoutGrid, Plus, RotateCw, Save, Settings2, Shirt, Trophy, Undo2, Users, Volume2 } from 'lucide-react'
import { active, available, confirmPick, count, debatePlayers, debateWinners, fieldSlots, finalRanking, MIN_PARTICIPANTS, nextPosition, nextTurn, pickedPlayers, positions, round, setWinner, setupNext, startDebate, startSpin, undoPick, WHEEL_SPIN_MS, type Game, type Player, type FieldPosition, type Settings } from './game'
import { EditableList, MatchPortrait, Modal, OptionsEditor, Pitch, Ranking, Wheel } from './components'
import { findSquad } from './catalog'
import { DraftChoice } from './draft-choice'

export type Update = (transform: (game: Game) => Game) => void

export function Home({ saved, onNew, onContinue, onSettings }: { saved: boolean; onNew: () => void; onContinue: () => void; onSettings: () => void }) {
  return <>
    <section className="hero">
      <div className="hero-content">
        <span className="eyebrow hero-kicker"><i /> EL DRAFT DE FÚTBOL ENTRE AMIGOS</span>
        <h1>ONCE CONTRA <em>ONCE</em></h1>
        <p>Gira la ruleta, arma tu mejor 4-3-3 y defiende a tus futbolistas en el debate.</p>
        <div className="hero-actions">
          <button className="button gold" onClick={onNew}><CirclePlay size={21} /> Nueva partida <ArrowRight size={18} /></button>
          <button className="button glass" disabled={!saved} onClick={onContinue}>Continuar partida</button>
        </div>
      </div>
    </section>
    <section className="how">
      <h2>Cómo se juega</h2>
      <div className="how-grid">
        <article><span className="feature-icon"><Dices /></span><h3>Gira la ruleta</h3><p>Sortea un club o una selección por ronda. Cada equipo sale una sola vez.</p></article>
        <article><span className="feature-icon"><Shirt /></span><h3>Arma tu once</h3><p>Por turnos, todos eligen un futbolista del equipo sorteado y lo colocan en su 4-3-3.</p></article>
        <article><span className="feature-icon"><Trophy /></span><h3>Gana el debate</h3><p>Comparen los onces en Discord. Cada posición vale un punto.</p></article>
      </div>
    </section>
    <section className="home-settings">
      <div className="feature-icon"><Settings2 /></div><div><h3>Configuración de la ruleta</h3><p>Personaliza los clubes y las selecciones disponibles.</p></div>
      <button className="button secondary" onClick={onSettings}>Configuración <ArrowRight size={16} /></button>
    </section>
  </>
}

export function Setup({ game, update, onSaveTeams, saveFailed }: { game: Game; update: Update; onSaveTeams: () => void; saveFailed: boolean }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [savedTeams, setSavedTeams] = useState<Settings | null>(null)
  const steps = ['Participantes', 'Orden de turnos', 'Ruleta']
  const index = ['players', 'order', 'wheel'].indexOf(game.stage)
  const titles = ['Registra a los participantes', 'Orden sorteado', 'Configura la ruleta']
  const guidance = [`Agrega al menos ${MIN_PARTICIPANTS} participantes para sortear el orden.`, 'La primera persona gira la ruleta y elige primero. En cada ronda, le toca abrir a la siguiente persona de la lista.', 'Añade los clubes y selecciones que podrán salir durante la partida.']
  return <>
    <ol className="steps" aria-label="Creación de partida">{steps.map((step, i) => <li key={step} aria-current={i === index ? 'step' : undefined}><span>{i + 1}</span>{step}</li>)}</ol>
    <div className="page-head"><h1>{titles[index]}</h1><p>{guidance[index]}</p></div>
    <section className="panel setup-panel">
      {game.stage === 'players' && <>
        <form className="stack" onSubmit={e => {
          e.preventDefault()
          const clean = name.trim()
          if (!clean) { setError('Escribe el nombre del participante.'); return }
          const id = crypto.randomUUID()
          update(current => ({ ...current, players: [...current.players, { id, name: clean, lineup: {} }] }))
          setName(''); setError('')
        }}><label htmlFor="participant">Nombre del participante</label><div className="inline-form"><input id="participant" value={name} onChange={e => setName(e.target.value)} placeholder="Ej. Luciano" required /><button className="button primary"><Plus size={18} /> Agregar</button></div>
          {error && <p className="error" role="alert">{error}</p>}
        </form>
        <h3 className="with-icon"><Users size={20} /> Participantes <span className="tag">{game.players.length}</span></h3>
        <EditableList items={game.players} onRename={(id, value) => {
          if (!value.trim()) return false
          update(current => ({ ...current, players: current.players.map(p => p.id === id ? { ...p, name: value.trim() } : p) }))
          return true
        }} onRemove={id => update(current => ({ ...current, players: current.players.filter(p => p.id !== id) }))} />
      </>}
      {game.stage === 'order' && <EditableList items={game.players} label="Orden sorteado" />}
      {game.stage === 'wheel' && <>
        {available(game).length < positions.length && <p>La partida tiene {positions.length} rondas. Si faltan equipos, podrás agregarlos durante la partida.</p>}
        <OptionsEditor settings={game.settings} update={settings => update(current => ({ ...current, settings }))} />
        <div className="row between panel-actions">
          <p aria-live="polite">{savedTeams === game.settings
            ? saveFailed ? 'No se pudieron guardar los equipos.' : 'Equipos guardados.'
            : 'Guarda esta selección para las próximas partidas de este modo.'}</p>
          <button type="button" className="button secondary" onClick={() => { onSaveTeams(); setSavedTeams(game.settings) }}>
            <Save size={17} /> Guardar equipos
          </button>
        </div>
      </>}
      <div className="row between panel-actions">
        {index > 0 ? <button className="button secondary" onClick={() => update(current => ({ ...current, stage: index === 2 ? 'order' : 'players' }))}><ArrowLeft size={17} /> Atrás</button> : <span />}
        <button className="button primary" disabled={game.players.length < MIN_PARTICIPANTS || (index === 2 && !available(game).length)} onClick={() => update(setupNext)}>
          {['Sortear orden', 'Confirmar orden', 'Iniciar partida'][index]} <ArrowRight size={18} />
        </button>
      </div>
    </section>
  </>
}

export function Draft({ game, update, onLineups }: { game: Game; update: Update; onLineups: () => void }) {
  const player = active(game)
  const squad = findSquad(game.spin?.option, game.mode)
  const lastTurn = game.turn % game.players.length === game.players.length - 1
  const options = available(game)
  const [now, setNow] = useState(Date.now)
  const [showOptions, setShowOptions] = useState(false)
  const [manageOptions, setManageOptions] = useState(false)
  const spinAudio = useRef<HTMLAudioElement>(null)
  const resultAudio = useRef<HTMLAudioElement>(null)
  const [audioError, setAudioError] = useState(false)
  const spinning = Boolean(game.spin && game.spin.eligibleAt > now)
  const revealed = game.spin && !spinning
  useEffect(() => {
    const spin = spinAudio.current
    const result = resultAudio.current
    return () => { spin?.pause(); result?.pause() }
  }, [])
  useEffect(() => {
    if (!game.spin) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, game.spin.eligibleAt - Date.now()) + 5)
    return () => clearTimeout(timer)
  }, [game.spin])

  function playSound(fullSpin: boolean) {
    const audio = fullSpin ? spinAudio.current : resultAudio.current
    spinAudio.current?.pause()
    resultAudio.current?.pause()
    if (!audio) return
    setAudioError(false)
    audio.currentTime = 0
    void audio.play().catch(error => {
      if (error.name !== 'AbortError') setAudioError(true)
    })
  }
  return <>
    <div className="page-head split-head">
      <div><p className="eyebrow">Ronda {round(game)} de 11 · Turno {game.turn % game.players.length + 1} de {game.players.length}</p><h1>Turno de {player.name}</h1><p>{count(player)} de 11 futbolistas confirmados</p></div>
      <button className="button secondary" onClick={onLineups}><LayoutGrid size={18} /> Ver onces</button>
    </div>
    <div className={'draft-grid' + (revealed ? '' : ' before-spin')}>
      <section className="panel wheel-panel">
        <audio ref={spinAudio} src={import.meta.env.BASE_URL + 'ruleta-giro.wav'} preload="auto" />
        <audio ref={resultAudio} src={import.meta.env.BASE_URL + 'ruleta-resultado.wav'} preload="auto" />
        <h2>Ruleta</h2>
        {!game.spin && <p>{player.name} gira y elige primero en esta ronda.</p>}
        <Wheel options={options} spin={game.spin} now={now} />
        {revealed ? <div className="reveal" role="status"><span>Equipo de la ronda</span><strong>{game.spin?.option.name}</strong></div> :
          <button className="button primary" disabled={spinning || !options.length} onClick={() => {
            const now = Date.now()
            const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : WHEEL_SPIN_MS
            playSound(duration > 0)
            update(current => startSpin(current, Math.random, now, duration))
            setNow(now)
          }}><RotateCw size={18} /> {spinning ? 'Girando…' : 'Girar ruleta'}</button>}
        <button className="text-button" aria-expanded={showOptions} onClick={() => setShowOptions(!showOptions)}>{showOptions ? 'Ocultar' : 'Ver'} opciones disponibles ({options.length})</button>
        {showOptions && (['club', 'selection'] as const).map(kind => {
          const entries = options.filter(option => option.kind === kind)
          return entries.length > 0 && <div className="wheel-options" key={kind}>
            <h3>{kind === 'club' ? 'Clubes' : 'Selecciones'}</h3>
            <ul className="option-chips">{entries.map(option => <li key={option.id}>{option.name}</li>)}</ul>
          </div>
        })}
        {!game.spin && !options.length && <p>No hay opciones disponibles. Activa o agrega equipos para continuar.</p>}
        <div className="row centered">
          <button className="button secondary" disabled={spinning} onClick={() => setManageOptions(true)}><Settings2 size={18} /> Editar ruleta</button>
          <button className="button secondary" disabled={spinning} onClick={() => playSound(false)}><Volume2 size={18} /> Probar sonido</button>
        </div>
        {audioError && <p className="error" role="alert">El navegador no pudo reproducir el sonido. Puedes volver a probarlo.</p>}
        {manageOptions && <Modal title="Editar ruleta" onClose={() => setManageOptions(false)}>
          <p>Los cambios se aplican a los próximos giros. Los equipos que ya salieron quedan fuera de la ruleta.</p>
          <OptionsEditor settings={game.settings} update={settings => update(current => ({ ...current, settings }))} />
        </Modal>}
      </section>
      {revealed && <section className="panel draft-pitch">
        {game.selected ? <>
          <Pitch player={player} selected={game.selected} />
          <div className="row between panel-actions">
            <strong>Elección guardada</strong>
            <div className="row">
              <button className="button secondary" onClick={() => update(undoPick)}><Undo2 size={18} /> Deshacer elección</button>
              <button className="button primary" onClick={() => update(nextTurn)}>{lastTurn ? 'Siguiente ronda' : 'Siguiente turno'} <ArrowRight size={18} /></button>
            </div>
          </div>
        </> :
          <DraftChoice player={player} suggestions={squad?.players} picked={pickedPlayers(game.players)}
            onConfirm={(slot, name, retirementConfirmed) => update(current => confirmPick(current, slot, name, Date.now(), retirementConfirmed))}
            mode={game.mode} />}
      </section>}
    </div>
  </>
}

export function Ready({ game, update, onLineups }: { game: Game; update: Update; onLineups: () => void }) {
  return <section className="panel milestone">
    <span className="feature-icon"><Shirt /></span>
    <h1>Alineaciones completadas</h1>
    <p>Todos tienen su once. El debate empieza con los porteros.</p>
    <ul className="option-chips">{game.players.map(p => <li key={p.id}>{p.name} · {count(p)}/11</li>)}</ul>
    <div className="row centered">
      {game.selected && game.spin && <button className="button secondary" onClick={() => update(undoPick)}><Undo2 size={18} /> Deshacer última elección</button>}
      <button className="button secondary" onClick={onLineups}><LayoutGrid size={18} /> Ver onces</button>
      <button className="button primary" onClick={() => update(startDebate)}>Iniciar debate <ArrowRight size={18} /></button>
    </div>
  </section>
}

export function History({ game, update, allowTiebreak = true }: { game: Game; update: Update; allowTiebreak?: boolean }) {
  const [selectedSession, setSession] = useState(game.tiebreaks.length)
  const session = Math.min(selectedSession, game.tiebreaks.length)
  const candidates = debatePlayers(game, session)
  const winners = debateWinners(game, session)
  return <>
    {game.tiebreaks.length > 0 && <label className="stack">Ronda del debate<select aria-label="Ronda del debate" value={session} onChange={e => setSession(Number(e.target.value))}>
      <option value={0}>Debate inicial</option>
      {game.tiebreaks.map((entry, i) => <option key={i} value={i + 1}>Desempate {i + 1} · {entry.place}.º puesto</option>)}
    </select></label>}
    <div className="history-list">{fieldSlots(game.fiveAside).map(([position, name]) => {
    const winner = winners[position]
    const player = game.players.find(p => p.id === winner)
    return <div key={position}>
      <span className="tag">{position}</span>
      <div><strong>{name}</strong><small>{player ? player.lineup[position]?.name + ' · ' + player.name : 'Pendiente'}</small></div>
      {player && <select aria-label={'Corregir ganador de ' + name} value={winner} onChange={e => {
        const id = e.target.value
        const corrected = setWinner(game, position, id, session, allowTiebreak)
        const losesResults = game.tiebreaks.some((entry, i) => i + 1 > session &&
          entry !== corrected.tiebreaks[i] && Object.keys(entry.winners).length > 0)
        if (losesResults && !window.confirm('Esta corrección cambia quién pasa al desempate. ¿Quieres descartar los resultados de los desempates afectados?')) return
        update(current => setWinner(current, position, id, session, allowTiebreak))
      }}>
        {candidates.map(p => <option key={p.id} value={p.id}>{p.name} · {p.lineup[position]?.name}</option>)}
      </select>}
    </div>
  })}</div></>
}

export function Debate({ game, update, onHistory, allowTiebreak = true, renderPortrait }: {
  game: Game; update: Update; onHistory: () => void; allowTiebreak?: boolean
  renderPortrait?: (player: Player, position: FieldPosition) => ReactNode
}) {
  const slots = fieldSlots(game.fiveAside)
  const [id, , group] = slots[game.comparison]
  const session = game.tiebreaks.length
  const place = game.tiebreaks.at(-1)?.place
  const winners = debateWinners(game, session)
  const winner = winners[id]
  const last = game.comparison === slots.length - 1
  const continues = allowTiebreak && last && winner && nextPosition(game).stage === 'debate'
  return <>
    <div className="page-head split-head">
      <div><p className="eyebrow">{session > 0 && `Desempate ${session} · `}Comparación {game.comparison + 1} de {slots.length}</p><h1>{group}</h1>
        <p>{place ? `Desempate por el ${place === 1 ? 'primer' : 'segundo'} puesto con los onces existentes.` : 'Elige al futbolista ganador después del debate en Discord.'}</p>
        {!session && continues && <p>Pasan los dos primeros de la clasificación. Si hay más empatados, cuenta el orden sorteado.</p>}
      </div>
      <button className="button secondary" onClick={onHistory}><ClipboardList size={18} /> Historial del debate</button>
    </div>
    <progress aria-label="Posiciones decididas" value={Object.keys(winners).length} max={slots.length} />
    <div className="debate-grid">
      <div>
        <div className="candidate-grid">{debatePlayers(game, session).map(p => <article key={p.id} className={'panel candidate' + (winner === p.id ? ' winning' : '')}>
          <div className="row between">{renderPortrait ? renderPortrait(p, id) : <MatchPortrait name={p.lineup[id]?.name ?? ''} />}<span className="tag">{id}</span></div>
          <h2>{p.lineup[id]?.name}</h2><p>{p.name} · {p.lineup[id]?.source}</p>
          {winner === p.id ? <div role="status" className="winner-label"><Trophy size={18} /> Ganador de la posición</div>
            : <button className="button secondary" disabled={Boolean(winner)} onClick={() => update(current => setWinner(current, id, p.id))}>Elegir ganador</button>}
        </article>)}</div>
        <div className="panel-actions row end"><button className="button primary" disabled={!winner} onClick={() => update(current => nextPosition(current, allowTiebreak))}>
          {last ? (continues ? (session ? 'Siguiente desempate' : 'Iniciar desempate') : 'Ver resultados finales') : 'Siguiente posición'} <ArrowRight size={18} />
        </button></div>
      </div>
      <div className="stack">
        <Ranking game={game} session={session} />
        {session > 0 && <Ranking game={game} />}
      </div>
    </div>
  </>
}

export function Results({ game, onHistory, onLineups, onNew, onHome }: {
  game: Game; onHistory: () => void; onLineups: () => void; onNew: () => void; onHome: () => void
}) {
  const winner = finalRanking(game)[0]
  const decisiveScore = winner.tiebreakPoints.filter(points => points !== null).at(-1)
  return <>
    <section className="final-banner">
      <Trophy size={45} /><p className="eyebrow">Ganador de la partida</p>
      <h1>{winner.player.name}</h1><p>{winner.points} puntos{decisiveScore != null && ` en el debate inicial · ${decisiveScore} en su último desempate`}</p>
    </section>
    <div className="debate-grid final-grid">
      <Pitch player={winner.player} />
      <Ranking game={game} final />
    </div>
    <div className="row panel-actions result-actions">
      <button className="button primary" onClick={onHistory}><Crosshair size={17} /> Revisar resultados</button>
      <button className="button secondary" onClick={onLineups}><LayoutGrid size={17} /> Consultar alineaciones</button>
      <button className="button secondary" onClick={onNew}>Nueva partida</button>
      <button className="text-button" onClick={onHome}>Regresar al menú principal</button>
    </div>
  </>
}

