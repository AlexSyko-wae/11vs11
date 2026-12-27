import { useEffect, useLayoutEffect, useState, type ComponentProps } from 'react'
import { Check, ClipboardList, Gavel, LayoutGrid, Plus, SkipForward, Trophy, Undo2, UserRound } from 'lucide-react'
import { EditableList, Modal, Pitch, Ranking } from './components'
import { Debate } from './screens'
import { auctionKey } from './storage'
import { finalRanking, isPosition, positions, type Player, type Position } from './game'
import { searchKey } from './catalog'
import { bundledPortrait, LineupPortrait, PlayerPortrait } from './portraits'
import {
  account, addLots, adjudicate, applySelection, AUCTION_MIN_PLAYERS, auctionModes, availableLots, bid, canBid, canSkipTurn, closed, controlSale, currentAuctionSeason, currentBidder, drawableLots, inAuctionMode,
  bidMaximum, blindClue, DEFAULT_BID_LIMIT, highestBid, leader, lotPositions, money, moveDestinations, movePurchase, newAuction, nextBid, openSale, parseLots, placePurchase,
  DEFAULT_SKIPS, MAX_BLIND_CLUES, remainingSkips, revealNextClue, salePositions, seedAuctionCatalog, skipAuction, skipTurn, startAuctionDebate, startMarket, toggleWithdrawal, undoPurchase, updateAuctionDebate, validMoney, visibleClueCount,
  type Auction, type AuctionSettings, type Lot, type Sale,
} from './auction'

type UpdateAuction = (change: (game: Auction) => Auction) => void

function photoKey(lot: Lot) {
  return lot.profile ? 'player:' + lot.profile.playerId : 'lot:' + lot.id
}

function lotPhoto(game: Auction, lot?: Lot) {
  if (!lot) return
  const uploaded = game.uploadedPhotos?.[photoKey(lot)]
  if (uploaded) return { src: uploaded }
  return lot.profile && bundledPortrait(lot.profile.playerId)
}

function UploadPortrait({ lot, update }: { lot: Lot; update: UpdateAuction }) {
  const [error, setError] = useState('')
  return <div className="auction-photo-upload">
    <label className="button secondary">Agregar foto<input type="file" accept="image/jpeg,image/png,image/webp"
      aria-label={'Agregar foto de ' + lot.name} onChange={async event => {
        const input = event.currentTarget
        const file = input.files?.[0]
        input.value = ''
        if (!file) return
        setError('')
        const url = URL.createObjectURL(file)
        try {
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error()
          const image = new Image()
          image.src = url
          await image.decode()
          const scale = Math.min(1, 224 / Math.max(image.naturalWidth, image.naturalHeight))
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
          const context = canvas.getContext('2d')
          if (!context) throw new Error()
          context.fillStyle = '#dfe8dc'
          context.fillRect(0, 0, canvas.width, canvas.height)
          context.drawImage(image, 0, 0, canvas.width, canvas.height)
          const src = canvas.toDataURL('image/jpeg', .86)
          update(current => ({ ...current, uploadedPhotos: { ...current.uploadedPhotos, [photoKey(lot)]: src } }))
        } catch { setError('Elige una imagen JPG, PNG o WebP que se pueda abrir.') }
        finally { URL.revokeObjectURL(url) }
      }} /></label>
    {error && <small role="alert">{error}</small>}
  </div>
}

function AuctionPitch({ game, player, ...props }: Omit<ComponentProps<typeof Pitch>, 'renderPick'> & { game: Auction }) {
  const lotsByPosition = new Map(game.purchases.filter(purchase => purchase.playerId === player.id)
    .map(purchase => [purchase.position, game.lots.find(lot => lot.id === purchase.lotId)]))
  return <Pitch {...props} player={player} renderPick={(position, pick) => {
    const lot = isPosition(position) ? lotsByPosition.get(position) : undefined
    const profile = lot?.profile
    const season = game.mode === 'legends' ? null : profile?.type === 'activo' ? profile.season ?? currentAuctionSeason : profile?.type === 'retro' ? profile.season : null
    const src = lotPhoto(game, lot)?.src
    return <LineupPortrait key={src ?? lot?.id ?? pick.name} name={profile?.name ?? pick.name} src={src} season={season} />
  }} />
}

function lotDetails(profile: NonNullable<Lot['profile']>) {
  const category = profile.type === 'retro' ? 'Retro' : profile.type === 'retirado' ? 'Retirado' : profile.type === 'activo' ? 'Activo' : 'Leyenda'
  return category + ' · ' + [profile.position, ...profile.secondaryPositions].join(', ')
}

function Pool({ game, update }: { game: Auction; update: UpdateAuction }) {
  const [names, setNames] = useState('')
  const [message, setMessage] = useState('')
  const [query, setQuery] = useState('')
  const [applied, setApplied] = useState(false)
  const sold = new Set(game.purchases.map(purchase => purchase.lotId))
  const setup = game.stage === 'setup'
  const blindMarket = !setup && game.settings.blind
  const visible = game.lots.filter(lot => inAuctionMode(game, lot) && !sold.has(lot.id) && lot.id !== game.sale?.lotId)
  const unsold = visible.filter(lot => lot.unsold)
  const excluded = new Set(game.pendingExclusions ?? game.excludedLots)
  const includedCount = visible.filter(lot => !excluded.has(lot.id)).length
  const normalizedQuery = searchKey(query)
  const matches = normalizedQuery ? visible.filter(lot => searchKey(lot.name).includes(normalizedQuery)) : visible
  function toggleLot(id: string, include: boolean) {
    setApplied(false)
    update(current => {
      const next = new Set(current.pendingExclusions ?? current.excludedLots)
      if (include) next.delete(id)
      else next.add(id)
      const saved = new Set(current.excludedLots)
      const changed = next.size !== saved.size || [...next].some(key => !saved.has(key))
      return { ...current, pendingExclusions: changed ? [...next] : undefined }
    })
  }
  function add(entries: string[]) {
    const ids = entries.map(() => crypto.randomUUID())
    update(current => {
      let index = 0
      return addLots(current, entries, () => ids[index++])
    })
    setNames('')
    setMessage('')
  }
  return <section className="stack">
    <form className="stack" onSubmit={event => { event.preventDefault(); add(parseLots(names, false)) }}>
      <label htmlFor="auction-names">Nombres de futbolistas</label>
      <textarea id="auction-names" value={names} onChange={event => setNames(event.target.value)} placeholder="Un nombre por línea o separado por coma" required />
      <div className="row between">
        <label className="auction-import">Importar TXT o JSON<input type="file" accept=".txt,.json,text/plain,application/json" onChange={async event => {
          const input = event.currentTarget
          const file = input.files?.[0]
          input.value = ''
          if (!file) return
          try { add(parseLots(await file.text(), /\.json$/i.test(file.name))) }
          catch { setMessage('No se pudo importar. El JSON debe ser una lista de nombres y el TXT debe contener texto.') }
        }} /></label>
        <button className="button secondary"><Plus size={16} /> Agregar futbolistas</button>
      </div>
      {message && <p className="error" role="alert">{message}</p>}
    </form>
    {!setup && unsold.length > 0 && <div className="row">
      <button className="button secondary" onClick={() => update(current => ({
        ...current, lots: current.lots.map(lot => lot.unsold && inAuctionMode(current, lot) ? { ...lot, unsold: false } : lot),
      }))}>Volver a incluir sin comprador ({unsold.length})</button>
    </div>}
    {blindMarket && game.sale && <p>Podrás cambiar la selección entre rondas.</p>}
    {!!visible.length && !(blindMarket && game.sale) && <details className="auction-catalog">
      <summary>Ver futbolistas ({visible.length})</summary>
      <label>Buscar futbolista<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <div className="row between auction-selection">
        <span role="status">{includedCount} de {visible.length} seleccionados
          {game.pendingExclusions ? ' · Cambios pendientes' : applied ? ' · Selección aplicada' : ''}
        </span>
        <button className="button primary" disabled={!game.pendingExclusions} onClick={() => {
          update(applySelection)
          setApplied(true)
        }}><Check size={16} /> Aplicar selección</button>
      </div>
      {!matches.length ? <p>No se encontraron futbolistas.</p> : <EditableList items={matches} label="Futbolistas de la subasta"
        onRename={setup ? (id, value) => {
          const name = value.trim()
          const key = searchKey(name)
          if (!key || game.lots.some(lot => lot.id !== id && searchKey(lot.name) === key)) return false
          update(current => ({ ...current, lots: current.lots.map(lot => lot.id === id ? { ...lot, name } : lot) }))
          return true
        } : undefined}
        onRemove={setup ? id => update(current => ({ ...current, lots: current.lots.filter(lot => lot.id !== id) })) : undefined}
        showStatus={id => {
          const lot = game.lots.find(entry => entry.id === id)
          if (!lot) return null
          const photo = lotPhoto(game, lot)
          return <>
            {photo ? <PlayerPortrait key={photo.src} photo={photo} compact /> : setup && <UploadPortrait lot={lot} update={update} />}
            {lot.profile && <small className="auction-catalog-position">{lotDetails(lot.profile)}</small>}
            {lot.unsold && !blindMarket && <button className="button secondary" onClick={() =>
              update(current => ({ ...current, lots: current.lots.map(entry => entry.id === id ? { ...entry, unsold: false } : entry) }))}>
              Volver a incluir
            </button>}
            <label className="auction-check auction-include">
              <input type="checkbox" aria-label={'Incluir ' + lot.name + ' en el sorteo'} checked={!excluded.has(id)}
                onChange={event => toggleLot(id, event.target.checked)} /> En sorteo
            </label>
          </>
        }} />}
    </details>}
  </section>
}

function AuctionSetup({ game, update }: { game: Auction; update: UpdateAuction }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  function setting<K extends keyof AuctionSettings>(key: K, value: AuctionSettings[K]) {
    update(current => ({ ...current, settings: { ...current.settings, [key]: value } }))
  }
  return <>
    <div className="page-head"><h1>Subasta Futbolera</h1><p>Configura el mercado y registra al menos dos participantes.</p></div>
    <section className="panel stack auction-mode-panel">
      <h2 id="auction-mode-heading">Modo de juego</h2>
      <div className="auction-modes" role="radiogroup" aria-labelledby="auction-mode-heading">
        {(['current', 'mixed', 'legends'] as const).map(mode => <label key={mode} className="auction-mode-card">
          <input type="radio" name="auction-mode" checked={game.mode === mode} onChange={() => update(current => ({ ...current, mode }))} />
          <span>{auctionModes[mode]}</span>
        </label>)}
      </div>
      {game.mode === 'legends' && <p>Figuras activas y retiradas. Cada futbolista aparece una sola vez, sin versiones por temporada.</p>}
      <label className="auction-check"><input type="checkbox" checked={Boolean(game.settings.blind)}
        onChange={event => setting('blind', event.target.checked)} /> Subasta a ciegas</label>
      {game.settings.blind && <p>Al empezar verán la posición y el tipo de ficha. Podrán pedir hasta {MAX_BLIND_CLUES} pistas por futbolista. El nombre y la foto se revelan al confirmar el fichaje o al finalizar sin comprador.</p>}
    </section>
    <div className="auction-grid">
      <section className="panel stack">
        <h2>Participantes</h2>
        <form className="inline-form" onSubmit={event => {
          event.preventDefault()
          if (!name.trim()) return
          const player = { id: crypto.randomUUID(), name: name.trim(), lineup: {} }
          update(current => ({ ...current, players: [...current.players, player] }))
          setName('')
        }}>
          <input aria-label="Nombre del participante" placeholder="Nombre del participante" required value={name} onChange={event => setName(event.target.value)} />
          <button className="button primary"><Plus size={18} /> Agregar</button>
        </form>
        <EditableList items={game.players} onRename={(id, name) => {
          if (!name.trim()) return false
          update(current => ({ ...current, players: current.players.map(player => player.id === id ? { ...player, name: name.trim() } : player) }))
          return true
        }} onRemove={id => update(current => ({ ...current, players: current.players.filter(player => player.id !== id) }))} />
      </section>
      <section className="panel stack">
        <h2>Reglas del mercado</h2>
        <div className="auction-fields">
          {([
            ['budget', 'Presupuesto inicial (M€)'], ['opening', 'Reserva por posición (M€)'],
            ['increment', 'Incremento mínimo (M€)'], ['seconds', 'Duración (segundos)'],
          ] as const).map(([key, label]) => <label key={key}>{label}<input type="number" min={1} step={1}
            disabled={key === 'seconds' && !game.settings.timed} value={game.settings[key] || ''}
            onChange={event => setting(key, Number(event.target.value))} /></label>)}
        </div>
        <label>Límite de la primera vuelta (M€)<select value={game.settings.bidLimit ?? DEFAULT_BID_LIMIT}
          onChange={event => setting('bidLimit', Number(event.target.value))}>
          <option value={50}>50 M€</option><option value={40}>40 M€</option>
        </select></label>
        <div className="auction-fields">
          {([['personalSkips', 'Pases por participante'], ['groupSkips', 'Pases grupales']] as const).map(([key, label]) =>
            <label key={key}>{label}<input type="number" min={0} step={1} value={game.settings[key] ?? DEFAULT_SKIPS}
              onChange={event => setting(key, Number(event.target.value))} /></label>)}
        </div>
        <small>En la primera vuelta, cada participante puede ofertar o usar un pase personal para quedar fuera de esa subasta. Si nadie quiere al futbolista, usen un pase grupal antes de la primera oferta.</small>
        <label className="auction-check"><input type="checkbox" checked={game.settings.timed} onChange={event => setting('timed', event.target.checked)} /> Activar cronómetro</label>
      </section>
    </div>
    <section className="panel stack auction-section"><h2>Lista de futbolistas</h2><Pool game={game} update={update} /></section>
    <div className="row end panel-actions">
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary" onClick={() => {
        const started = startMarket(game)
        if (started === game) {
          setError(game.players.length < AUCTION_MIN_PLAYERS ? 'Agrega al menos dos participantes.' :
            !availableLots(applySelection(game)).length ? 'Selecciona al menos un futbolista para el sorteo.' : 'Revisa los importes y la duración. El presupuesto debe cubrir la reserva de las once posiciones.')
          return
        }
        update(current => current === game ? started : current)
      }}><Gavel size={18} /> Sortear orden y abrir mercado</button>
    </div>
  </>
}

function Budgets({ game, update, now }: { game: Auction; update?: UpdateAuction; now?: number }) {
  const sale = game.sale
  const active = sale && sale.phase === 'open' && now !== undefined && !closed(sale, now)
  const turn = active ? currentBidder(game, sale) : undefined
  const highest = sale && highestBid(sale)
  const relevant = sale ? [...(lotPositions(game.lots.find(lot => lot.id === sale.lotId)) ?? positions.map(([position]) => position))] : []
  return <section className="panel stack">
    <h2>{game.stage === 'market' ? 'Orden de puja' : 'Presupuestos'}</h2>
    <div className="auction-balances">
      {game.players.map((player, index) => {
        const stats = account(game, player.id)
        const withdrawn = sale?.withdrawn?.includes(player.id)
        const skipped = sale?.skipped?.includes(player.id)
        const passes = remainingSkips(game, player.id)
        const leading = highest?.playerId === player.id
        const fits = active && salePositions(game, sale, player).length > 0
        return <article className="auction-balance" key={player.id}>
          <div className="row between"><strong>{game.stage === 'market' && <span className="tag">{index + 1}</span>} {player.name}</strong><strong>{money(stats.remaining)}</strong></div>
          <p>{stats.count}/11 fichados · {stats.slots} pendientes</p>
          <small>Inicial {money(game.settings.budget)} · Gastado {money(stats.spent)} · Media {money(Math.round(stats.average * 100) / 100)}</small>
          <small>{stats.slots ? 'Puja máxima ' + money(bidMaximum(game, player.id)) : 'Once completo'}
            {game.stage === 'market' && <> · Pases personales {passes}</>}
          </small>
          {(active || relevant.length > 0) && <div className="row between auction-participation">
            <div className="auction-bid-status">
              {active && stats.slots > 0 && <small>{leading ? (sale.openingRound ? 'Líder provisional' : 'Puja líder') : !fits ? 'Sin posición compatible' : skipped ? 'Usó un pase' : withdrawn ? 'Fuera de esta puja' : turn?.id === player.id ? 'Turno actual' :
                sale.openingRound && sale.bids.some(offer => offer.playerId === player.id) ? 'Oferta registrada' :
                canBid(game, sale, player.id) ? 'En espera' : bidMaximum(game, player.id) < nextBid(game, sale) ? 'No puede superar la puja' : 'Sin saldo para pujar'}</small>}
              {relevant.length > 0 && <div className="auction-bid-positions">
                <small><b>Ocupadas</b> {relevant.filter(position => player.lineup[position]).join(', ') || 'Ninguna'}</small>
                <small><b>Disponibles</b> {relevant.filter(position => !player.lineup[position]).join(', ') || 'Ninguna'}</small>
              </div>}
            </div>
            {active && canSkipTurn(game, player.id) && update &&
              <button className="button secondary" disabled={!passes} aria-label={'Saltar puja de ' + player.name + ' (' + passes + ')'}
                onClick={() => update(current => skipTurn(current, player.id, Date.now()))}>
                <SkipForward size={16} /> Saltar puja ({passes})
              </button>}
            {active && !sale.openingRound && stats.slots > 0 && fits && !leading && !skipped && update && <button className="button secondary" aria-label={(withdrawn ? 'Reintegrar a ' : 'Retirar a ') + player.name}
              onClick={() => update(current => toggleWithdrawal(current, player.id, Date.now()))}>{withdrawn ? 'Reintegrar' : 'Marcar fuera'}</button>}
          </div>}
        </article>
      })}
    </div>
  </section>
}

function OfferForm({ game, sale, turn, update }: { game: Auction; sale: Sale; turn: Player; update: UpdateAuction }) {
  const [custom, setCustom] = useState<string | null>(null)
  const [error, setError] = useState('')
  const minimum = nextBid(game, sale)
  const limit = bidMaximum(game, turn.id)
  const leading = leader(sale)
  const value = custom ?? (leading ? String(minimum) : '')
  const amount = Number(value)
  const eligible = (offer: number) => validMoney(offer) && offer >= minimum && offer <= limit
  function submit(amount: number) {
    const time = Date.now()
    if (bid(game, turn.id, amount, time) === game) { setError('La oferta ya no está disponible. Revisa el turno y el importe.'); return }
    update(current => bid(current, turn.id, amount, time))
  }
  return <form className="stack" onSubmit={event => { event.preventDefault(); if (eligible(amount)) submit(amount) }}>
    <div className="auction-quick-offers" role="group" aria-label="Importes rápidos">
      {[1, 5, 10, 20, 30, 40, 50, 75, 100].filter(increment => increment <= limit - (leading?.amount ?? 0)).map(increment => {
        const offer = (leading?.amount ?? 0) + increment
        return <button key={increment} type="button" className="button secondary" disabled={!eligible(offer)}
          onClick={() => { setCustom(String(offer)); setError('') }}>{leading ? '+' : ''}{money(increment)}</button>
      })}
    </div>
    <div className="auction-offer-entry"><label>Importe (M€)<input type="number" step={1} min={minimum} max={limit}
      placeholder={leading ? undefined : 'Primera oferta'} aria-describedby="auction-offer-range"
      value={value} onFocus={event => event.currentTarget.select()} onChange={event => setCustom(event.target.value)} /></label>
      <button className="button primary" disabled={!eligible(amount)}>Registrar oferta</button>
    </div>
    <small id="auction-offer-range">{leading && <>Mínimo {money(minimum)} · </>}Máximo {money(limit)}</small>
    {error && <p className="error" role="alert">{error}</p>}
  </form>
}

function Offers({ game, sale, now, update }: { game: Auction; sale: Sale; now: number; update: UpdateAuction }) {
  const turn = currentBidder(game, sale)
  const remaining = sale.openingRound ? game.players.filter(player => canBid(game, sale, player.id)).length : 0
  return <>
    {sale.openingRound && <p>Primera vuelta obligatoria · {remaining} {remaining === 1 ? 'turno pendiente' : 'turnos pendientes'}. {sale.bids.length
      ? 'Oferta o usa un pase personal en tu turno.'
      : 'Antes de la primera oferta, cualquiera puede usar su pase en el orden de puja.'}</p>}
    <div className="auction-turn" role="status">{turn ? <>Turno de puja <strong>{turn.name}</strong></> : 'Ningún participante puede pujar en este momento.'}</div>
    {turn && <OfferForm key={sale.bids.length + ':' + turn.id} game={game} sale={sale} turn={turn} update={update} />}
    <div className="row auction-controls">
      {sale.deadline !== null && <button className="button secondary" onClick={() => update(current => controlSale(current, 'pause', Date.now()))}>Pausar</button>}
      {sale.paused !== null && <button className="button secondary" onClick={() => update(current => controlSale(current, 'resume', Date.now()))}>Reanudar</button>}
      <button className="button secondary" disabled={sale.openingRound} onClick={() => update(current => controlSale(current, 'finish', now))}>Finalizar subasta</button>
    </div>
    {!sale.openingRound && <details className="auction-options">
      <summary>Más opciones</summary>
      <div className="row">
        {(sale.deadline !== null || sale.paused !== null) && <button className="button secondary" onClick={() => update(current => controlSale(current, 'extend', Date.now()))}>Añadir 10 s</button>}
        <button className="text-button" onClick={() => {
          if (!sale.bids.length || window.confirm('¿Cancelar esta subasta y descartar sus pujas?')) update(current => controlSale(current, 'cancel', Date.now()))
        }}>Cancelar subasta</button>
      </div>
    </details>}
  </>
}

function MarketLot({ game, update, now }: { game: Auction; update: UpdateAuction; now: number }) {
  const sale = game.sale
  if (!sale) {
    const lots = drawableLots(game)
    return <section className="panel stack auction-next">
      <Gavel size={32} /><h2>Próxima subasta</h2>
      {lots.length ? <p>{lots.length} futbolistas para las posiciones pendientes</p> :
        <p>No quedan futbolistas compatibles con las posiciones pendientes. Agrega nombres o recupera un futbolista sin comprador desde la lista.</p>}
      <div className="row"><button className="button primary" disabled={!lots.length} onClick={() => {
        const id = lots[Math.floor(Math.random() * lots.length)].id
        const now = Date.now()
        update(current => openSale(current, id, now))
      }}><Gavel size={18} /> Sortear y abrir subasta</button></div>
    </section>
  }
  const lot = game.lots.find(entry => entry.id === sale.lotId)!
  const leading = highestBid(sale)
  const ended = closed(sale, now)
  const concealed = game.settings.blind && sale.phase !== 'placing' && (!ended || Boolean(leading))
  const clue = concealed ? blindClue(lot, sale.clueVariant) : undefined
  const clueCount = visibleClueCount(sale)
  const photo = clue ? undefined : lotPhoto(game, lot)
  const owner = game.players.find(player => player.id === leading?.playerId)
  const placement = owner && sale.phase === 'placing' ? new Set(salePositions(game, sale, owner)) : undefined
  const duration = sale.deadline === null ? sale.paused : Math.max(0, sale.deadline - now)
  return <section className="panel stack">
    <div className="auction-lot">
      <div className="row between"><span className="eyebrow">{sale.phase === 'placing' ? 'Vendido' : ended ? leading ? 'Adjudicación pendiente' : 'Sin comprador' : 'En subasta'}</span>
        {ended || sale.phase === 'placing' ? <Gavel key={sale.phase} className="gavel-strike" size={27} /> : duration !== null &&
          <span className="auction-clock" role="timer">{sale.paused !== null && 'En pausa · '}{Math.ceil(duration / 1000)} s</span>}</div>
      {clue ? <div className="auction-lot-identity">
        <div className="auction-portrait-placeholder" aria-hidden="true"><UserRound size={48} /></div>
        <div>
          <h2>{clue.position}</h2>
          {lot.profile && <span className="tag">{lot.profile.type === 'retro' ? 'Retro' : lot.profile.type === 'activo' ? 'Actual' : lot.profile.type === 'retirado' ? 'Retirado' : 'Leyenda'}</span>}
          <div className="auction-clues" aria-live="polite">
            {clue.hints.slice(0, clueCount).map((hint, index) =>
              <p key={hint}><strong>Pista {index + 1}</strong> {hint}</p>)}
          </div>
          {!ended && clueCount < clue.hints.length && <button className="button secondary" onClick={() =>
            update(current => revealNextClue(current, Date.now()))}>{clueCount === 0 ? 'Ver pista' : 'Otra pista'}</button>}
        </div>
      </div> : <div className="auction-lot-identity">
        <PlayerPortrait key={photo?.src ?? lot.id} photo={photo} />
        <div><h2>{lot.name}</h2>
          {lot.profile && <p className="auction-lot-profile">{lotDetails(lot.profile)}{lot.profile.type === 'activo' && lot.profile.team && ' · ' + lot.profile.team}</p>}
          {!photo && <UploadPortrait key={lot.id} lot={lot} update={update} />}
        </div>
      </div>}
      {leading && <div key={sale.bids.length} className="auction-price auction-bid-flash" role="status">
        <span>{sale.phase === 'placing' ? 'Precio de compra' : sale.openingRound ? 'Líder provisional' : 'Puja actual'}</span>
        <strong>{money(leading.amount)}</strong>
        {owner && <span>{owner.name}</span>}
      </div>}
    </div>
    {placement && owner ? <>
      <h3>Coloca a {lot.name} en el once de {owner.name}</h3>
      <h4 id="auction-placement-label">Posiciones disponibles</h4>
      <div className="row" role="group" aria-labelledby="auction-placement-label">
        {positions.filter(([id]) => placement.has(id)).map(([id, name]) =>
          <button type="button" key={id} value={id} className="button secondary"
            onClick={() => update(current => placePurchase(current, id))}>{name}</button>)}
      </div>
      <AuctionPitch game={game} player={owner} allowedPositions={placement}
        onPosition={position => { if (isPosition(position)) update(current => placePurchase(current, position)) }} />
    </> : ended ? <div className="stack">
      {sale.groupSkipped && <p>El grupo usó un pase. Quedan {remainingSkips(game)} pases grupales.</p>}
      {owner && leading && <p>{owner.name} quedará con {money(account(game, owner.id).remaining - leading.amount)} al confirmar.</p>}
      <div className="row">
        <button className="button primary" onClick={() => update(current => adjudicate(current, Date.now()))}><Check size={18} /> {leading ? 'Confirmar adjudicación' : 'Continuar sin venta'}</button>
        {!leading && <button className="button secondary" onClick={() => update(current => controlSale(current, 'cancel', Date.now()))}>Volver a incluir</button>}
        {leading && <button className="text-button" onClick={() => {
          if (window.confirm('¿Cancelar la adjudicación y descartar las pujas?')) update(current => controlSale(current, 'cancel', Date.now()))
        }}>Cancelar subasta</button>}
      </div>
    </div> : <Offers key={sale.lotId} game={game} sale={sale} now={now} update={update} />}
    {!sale.openingRound && !!sale.bids.length && <details><summary>Historial de pujas ({sale.bids.length})</summary>
      <ol className="ranking">{[...sale.bids].reverse().map((entry, index) =>
        <li key={index}><div>{game.players.find(player => player.id === entry.playerId)?.name}</div><strong>{money(entry.amount)}</strong></li>)}</ol>
    </details>}
  </section>
}

function AuctionLineups({ game, update }: { game: Auction; update: UpdateAuction }) {
  const [id, setId] = useState(game.players[0]?.id)
  const [from, setFrom] = useState<Position | ''>('')
  const player = game.players.find(entry => entry.id === id)
  const editable = game.stage === 'ready' || (game.stage === 'market' && !game.sale?.openingRound)
  if (!player) return null
  const playerId = player.id
  const destinations = from ? moveDestinations(game, player, from) : []
  const allowed = new Set<Position>(from ? [from, ...destinations] : positions.flatMap(([position]) => player.lineup[position] ? [position] : []))
  function choosePosition(position: Position) {
    if (!from) setFrom(position)
    else {
      if (from !== position) update(current => movePurchase(current, playerId, from, position))
      setFrom('')
    }
  }
  return <div className="stack">
    <label>Participante<select aria-label="Ver once de participante" value={id} onChange={event => { setId(event.target.value); setFrom('') }}>
      {game.players.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
    </select></label>
    <AuctionPitch game={game} player={player} selected={from} onPosition={editable ? slot => { if (isPosition(slot)) choosePosition(slot) } : undefined} allowedPositions={allowed} />
    {editable && (from ? <>
      <h3 id="auction-move-positions">Posiciones compatibles para {player.lineup[from]?.name}</h3>
      {destinations.length ? <div className="row" role="group" aria-labelledby="auction-move-positions">
        {positions.filter(([position]) => destinations.includes(position)).map(([position, name]) =>
          <button type="button" key={position} className="button secondary" onClick={() => choosePosition(position)}>{name}</button>)}
      </div> : <p>No hay otra posición compatible disponible.</p>}
      <div><button type="button" className="text-button" onClick={() => setFrom('')}>Cancelar movimiento</button></div>
    </> : <p>Selecciona un fichaje en la cancha para cambiar su posición.</p>)}
  </div>
}

function PurchaseHistory({ game, update }: { game: Auction; update: UpdateAuction }) {
  const latest = game.purchases.at(-1)
  return <>
    {!latest && <p>Aún no hay fichajes.</p>}
    <ol className="ranking">{game.purchases.map((purchase, index) => <li key={purchase.lotId}>
      <span className="rank-place">{index + 1}</span>
      <div><strong>{game.lots.find(lot => lot.id === purchase.lotId)?.name}</strong>
        <small>{game.players.find(player => player.id === purchase.playerId)?.name} · {purchase.position ?? 'Posición pendiente'}</small></div>
      <strong>{money(purchase.amount)}</strong>
    </li>)}</ol>
    {latest && (game.stage === 'market' || game.stage === 'ready') && (!game.sale || game.sale.phase === 'placing') &&
      <button className="button secondary panel-actions" onClick={() => {
        if (window.confirm('¿Deshacer la última adjudicación y devolver su importe?')) update(undoPurchase)
      }}><Undo2 size={17} /> Deshacer última adjudicación</button>}
  </>
}

function AuctionFinal({ game }: { game: Auction }) {
  const debate = game.debate!
  const ranking = finalRanking(debate)
  const winners = ranking.filter(row => row.place === 1)
  const accounts = game.players.map(player => ({ player, ...account(game, player.id) }))
  const maximum = Math.max(...accounts.map(entry => entry.spent))
  const minimum = Math.min(...accounts.map(entry => entry.spent))
  const price = Math.max(...game.purchases.map(entry => entry.amount))
  const mean = game.purchases.reduce((total, entry) => total + entry.amount, 0) / game.purchases.length
  return <>
    <section className="final-banner"><Trophy size={40} /><p className="eyebrow">{winners.length === 1 ? 'Campeón de la subasta' : 'Empate en el primer puesto'}</p>
      <h1>{winners.map(row => row.player.name).join(' · ')}</h1><p>{winners[0].points} puntos</p></section>
    <div className="auction-grid">
      <Ranking game={debate} final />
      <section className="panel stack">
        <h2>Balance del mercado</h2>
        <p><strong>Fichaje más caro</strong> · {money(price)} · {game.purchases.filter(entry => entry.amount === price)
          .map(entry => game.lots.find(lot => lot.id === entry.lotId)?.name).join(', ')}</p>
        <p><strong>Mayor gasto</strong> · {money(maximum)} · {accounts.filter(entry => entry.spent === maximum).map(entry => entry.player.name).join(', ')}</p>
        <p><strong>Menor gasto</strong> · {money(minimum)} · {accounts.filter(entry => entry.spent === minimum).map(entry => entry.player.name).join(', ')}</p>
        <p><strong>Precio promedio</strong> · {money(Math.round(mean * 100) / 100)}</p>
      </section>
    </div>
    <div className="auction-section"><Budgets game={game} /></div>
  </>
}

function loadAuction() {
  try {
    const raw = localStorage.getItem(auctionKey)
    if (!raw) return { game: newAuction(), error: '' }
    const game = JSON.parse(raw) as Auction
    if (!game.settings || !Array.isArray(game.players) || !Array.isArray(game.lots) || !Array.isArray(game.purchases)) throw new Error()
    return { game: seedAuctionCatalog(game), error: '' }
  } catch {
    return { game: newAuction(), error: 'No se pudo leer el guardado de la subasta.' }
  }
}

export default function AuctionScreen() {
  const [initial] = useState(loadAuction)
  const [game, setGame] = useState(initial.game)
  const [error, setError] = useState(initial.error)
  const [dialog, setDialog] = useState<'pool' | 'purchases' | 'lineups' | 'debate' | 'new' | null>(null)
  const [tick, setTick] = useState(Date.now)
  const now = Math.max(tick, Date.now())
  const update: UpdateAuction = setGame
  useLayoutEffect(() => {
    if (initial.error && game === initial.game) return
    try { localStorage.setItem(auctionKey, JSON.stringify(game)); setError('') }
    catch { setError('No se pudo guardar la subasta en este navegador.') }
  }, [game, initial])
  const deadline = game.sale?.phase === 'open' ? game.sale.deadline : null
  useEffect(() => {
    if (deadline == null || deadline <= Date.now()) return
    const timer = window.setInterval(() => {
      const time = Date.now()
      setTick(time)
      if (time >= deadline) window.clearInterval(timer)
    }, 150)
    return () => clearInterval(timer)
  }, [deadline])
  const close = () => setDialog(null)
  return <>
    <div className="row end auction-toolbar">
      {game.stage === 'market' && <button className="button secondary"
        disabled={!game.sale?.openingRound || game.sale.bids.length > 0 || !remainingSkips(game)}
        title="Si nadie quiere al futbolista, usa un pase grupal antes de la primera oferta."
        onClick={() => update(skipAuction)}>
        <SkipForward size={18} /> Saltar subasta ({remainingSkips(game)})
      </button>}
      {game.stage === 'market' && <button className="button secondary" onClick={() => setDialog('pool')}><Plus size={18} /> Gestionar futbolistas</button>}
      {game.stage !== 'setup' && <>
        <button className="button secondary" onClick={() => setDialog('lineups')}><LayoutGrid size={18} /> Ver onces</button>
        <button className="button secondary" onClick={() => setDialog('purchases')}><ClipboardList size={18} /> Historial de fichajes</button>
      </>}
      <button className="text-button" onClick={() => setDialog('new')}>Nueva subasta</button>
    </div>
    {error && <p className="error banner" role="alert">{error}</p>}
    {game.stage === 'setup' && <AuctionSetup game={game} update={update} />}
    {game.stage === 'market' && <>
      <div className="page-head"><h1>{game.settings.blind ? 'Subasta a ciegas' : 'Mercado de fichajes'}</h1>{game.mode && <p>{auctionModes[game.mode]}</p>}</div>
      <div className="auction-grid auction-market"><MarketLot game={game} update={update} now={now} /><Budgets game={game} update={update} now={now} /></div>
    </>}
    {game.stage === 'ready' && <>
      <section className="panel milestone"><Trophy size={34} /><h1>Alineaciones completadas</h1><p>Todos tienen su once para el debate.</p>
        <button className="button primary panel-actions" onClick={() => update(startAuctionDebate)}>Iniciar debate</button>
      </section>
      <div className="auction-section"><Budgets game={game} /></div>
    </>}
    {game.stage === 'debate' && game.debate && <Debate game={game.debate} allowTiebreak={false}
      renderPortrait={(player, position) => {
        const purchase = game.purchases.find(entry => entry.playerId === player.id && entry.position === position)
        const lot = game.lots.find(entry => entry.id === purchase?.lotId)
        const photo = lotPhoto(game, lot)
        return <div className="auction-debate-portrait"><PlayerPortrait key={photo?.src ?? lot?.id ?? position} photo={photo} /></div>
      }}
      update={change => update(current => updateAuctionDebate(current, change))} onHistory={() => setDialog('debate')} />}
    {game.stage === 'final' && <><AuctionFinal game={game} /><button className="button secondary panel-actions" onClick={() => setDialog('debate')}>Historial del debate</button></>}
    {dialog === 'pool' && <Modal title="Gestionar futbolistas" onClose={close}>
      <p>{game.settings.blind ? 'La identidad se revela al confirmar el fichaje o al finalizar sin comprador.' : 'Los futbolistas disponibles se revelan al sortearlos.'}</p>
      <Pool game={game} update={update} />
    </Modal>}
    {dialog === 'lineups' && <Modal title="Onces de la subasta" onClose={close}><AuctionLineups game={game} update={update} /></Modal>}
    {dialog === 'purchases' && <Modal title="Historial de fichajes" onClose={close}><PurchaseHistory game={game} update={update} /></Modal>}
    {dialog === 'debate' && game.debate && <Modal title="Historial del debate" onClose={close}>
      <div className="history-list">{positions.map(([id, label]) => {
        const winner = game.players.find(player => player.id === game.debate?.winners[id])
        return <div key={id}><span className="tag">{id}</span><div><strong>{label}</strong><small>{winner ? winner.name + ' · ' + winner.lineup[id]?.name : 'Pendiente'}</small></div></div>
      })}</div>
    </Modal>}
    {dialog === 'new' && <Modal title="¿Empezar una nueva subasta?" onClose={close}>
      <p>Se reemplazará el progreso de la subasta actual.</p>
      <div className="row end panel-actions"><button className="button secondary" onClick={close}>Cancelar</button>
      <button className="button primary" onClick={() => { setGame(current => newAuction(current.uploadedPhotos, current.excludedLots)); close() }}>Empezar nueva subasta</button></div>
    </Modal>}
  </>
}

