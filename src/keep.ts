import { currentAuctionSeason, profiles } from './auction'
import { compatiblePositions, legendCareer, searchKey } from './catalog'
import legendPositions from './data/legend-positions.json'
import { fieldSlots, isPosition, MIN_PARTICIPANTS, newGame, shuffle, type FieldPosition, type Game } from './game'

export const keepModes = { current: 'Actuales', mixed: 'Actuales + retro', legends: 'Leyendas' } as const
export type KeepMode = keyof typeof keepModes
type Profile = typeof profiles[number]
export type Footballer = Omit<Profile, 'type'> & { type: Profile['type'] | 'career'; isLegend: boolean }
export type Draw = { first: string; second: string; passed?: boolean; kept?: boolean }
export type KeepGame = {
  match: Game
  mode: KeepMode
  randomOrder: boolean
  repeats: boolean
  versions: boolean
  positionOrders?: FieldPosition[][]
  draws: Draw[]
  extra: Footballer[]
}

// Las figuras de selecciones complementan las leyendas de los clubes del catálogo.
const historicalFigures = new Set([
  'Lev Yashin', 'Fabien Barthez', 'Claudio Taffarel', 'Jorge Campos', 'José Luis Chilavert',
  'Gordon Banks', 'Carlos Alberto', 'Lilian Thuram', 'Bobby Moore', 'Toni Kroos', 'Didi',
  'Gheorghe Hagi', 'Garrincha', 'Jairzinho', 'Miroslav Klose', 'Alan Shearer', 'Gary Lineker',
  'Davor Šuker', 'Paolo Rossi', 'Just Fontaine', 'Robert Lewandowski', 'Karim Benzema', 'Neymar',
  'Kevin De Bruyne', 'Luis Suárez', 'Sergio Ramos', 'Dani Carvajal', 'Casemiro', 'Thomas Müller',
  'Gianluigi Donnarumma', 'Thibaut Courtois', 'Courtois', 'Antoine Griezmann', 'Gareth Bale',
  'David de Gea', 'N\'Golo Kanté', 'Paul Pogba', 'Riyad Mahrez', 'Jamie Vardy', 'Keylor Navas',
].map(searchKey))

export const keepCatalog: Footballer[] = profiles.map(profile => ({
  ...profile,
  isLegend: historicalFigures.has(searchKey(profile.name)) || ['active', 'retired'].includes(legendCareer(profile.name) ?? ''),
}))
const byId = new Map(keepCatalog.map(profile => [profile.id, profile]))

function careerCatalog() {
  const roles = new Map(legendPositions.flatMap(group =>
    group.players.map(name => [searchKey(name), group.positions] as const)))
  const careers = new Map<string, Footballer>()
  for (const profile of keepCatalog) {
    const { playerId, name } = profile
    if (!profile.isLegend || careers.has(playerId)) continue
    const [position, ...secondaryPositions] = roles.get(searchKey(name))!
    careers.set(playerId, {
      id: 'career-' + playerId, playerId, name, displayName: name, type: 'career',
      season: null, team: null, position, secondaryPositions, isLegend: true,
    })
  }
  return careers
}

const careers = careerCatalog()
export const legendCatalog = [...careers.values()]

export function newKeepGame(): KeepGame {
  return {
    match: newGame({ options: [] }), mode: 'mixed', randomOrder: true,
    repeats: false, versions: false, draws: [], extra: [],
  }
}

export function footballer(game: KeepGame, id: string) {
  if (game.mode === 'legends' && id.startsWith('career-')) return careers.get(id.slice('career-'.length))!
  return byId.get(id) ?? game.extra.find(profile => profile.id === id)!
}

export function versionLabel(profile: Footballer) {
  if (profile.type === 'career') return 'Carrera completa'
  const season = profile.type === 'activo' ? profile.season ?? currentAuctionSeason : profile.season
  return [profile.team, season].filter(Boolean).join(' · ') || 'Retirado'
}

export function restoreKeep(game: KeepGame): KeepGame {
  if (game.mode !== 'legends') return game
  const careerId = (id: string) => {
    const profile = byId.get(id)
    return profile ? careers.get(profile.playerId)!.id : id
  }
  const draws = game.draws.map(draw => ({ ...draw, first: careerId(draw.first), second: careerId(draw.second) }))
  const extra = game.extra.map(profile => ({ ...profile, type: 'career' as const }))
  const players = game.match.players.map(player => ({ ...player, lineup: { ...player.lineup } }))
  const restored = { ...game, versions: false, draws, extra, match: { ...game.match, players } }
  for (let i = 0; i < draws.length; i++) {
    const { player, slot } = turnAt(restored, i)
    const pick = player.lineup[slot[0]]
    if (!pick) continue
    const profile = footballer(restored, selectedId(draws[i]))
    player.lineup[slot[0]] = { ...pick, name: profile.name, source: versionLabel(profile) }
  }
  const pending = draws[game.match.turn]
  if (pending && !pending.kept && !pending.passed && !validDraw(restored)) {
    // Conserva las opciones compatibles al actualizar una partida anterior.
    const eligible = candidates(restored)
    if (eligible.length < 2) return { ...restored, draws: draws.slice(0, game.match.turn) }
    const chosen = new Set(eligible.filter(profile => profile.id === pending.first || profile.id === pending.second).map(p => p.id))
    const replace = () => {
      const id = drawOption(restored, eligible.filter(profile => !chosen.has(profile.id)), Math.random).id
      chosen.add(id)
      return id
    }
    if (!chosen.has(pending.first)) pending.first = replace()
    if (!chosen.has(pending.second) || pending.second === pending.first) pending.second = replace()
  }
  return restored
}

export function validDraw(game: KeepGame, index = game.match.turn) {
  const draw = game.draws[index]
  if (!draw) return false
  const eligible = new Set(candidates(game, index).map(profile => profile.id))
  return eligible.has(draw.first) && eligible.has(draw.second) && draw.first !== draw.second
}

function roleMatches(role: string, slot: FieldPosition, fiveAside = false) {
  if (!fiveAside) return isPosition(slot) && compatiblePositions({ positions: [role] }).has(slot)
  if (slot === 'POR') return role === 'POR'
  if (slot === 'DEF') return ['DFC', 'LI', 'LD', 'CAI', 'CAD'].includes(role)
  if (slot === 'MC') return ['MCD', 'MC', 'MCO', 'MI', 'MD'].includes(role)
  return (slot === 'ATA-I' || slot === 'ATA-D') && ['EI', 'ED', 'DC', 'SD'].includes(role)
}

export function compatible(profile: Footballer, slot: FieldPosition, fiveAside = false) {
  return roleMatches(profile.position, slot, fiveAside) ||
    profile.secondaryPositions.some(role => roleMatches(role, slot, fiveAside))
}

function pool(game: KeepGame) {
  if (game.mode === 'legends') return [...legendCatalog, ...game.extra.filter(profile => profile.isLegend)]
  return [...keepCatalog, ...game.extra].filter(profile =>
    game.mode === 'mixed' || profile.type === 'activo')
}

export function turnAt(game: KeepGame, index = game.match.turn) {
  const { players, fiveAside } = game.match
  const round = Math.floor(index / players.length)
  const participant = index % players.length
  const slots = fieldSlots(fiveAside)
  const position = game.positionOrders?.[participant]?.[round]
  // Los guardados anteriores seguían el orden de la formación.
  const slot = position ? slots.find(([id]) => id === position)! : slots[round]
  return { player: players[participant], slot, round: round + 1 }
}

export function selectedId(draw: Draw) {
  return draw.passed ? draw.second : draw.first
}

export function candidates(game: KeepGame, index = game.match.turn) {
  const { slot, player } = turnAt(game, index)
  if (!slot || !player) return []
  const own = new Set<string>()
  const used = new Set<string>()
  const versions = new Map<string, string>()
  for (let i = 0; i < index; i++) {
    const chosen = footballer(game, selectedId(game.draws[i]))
    if (turnAt(game, i).player.id === player.id) own.add(chosen.playerId)
    used.add(chosen.id)
    versions.set(chosen.playerId, chosen.id)
  }
  return pool(game).filter(profile => compatible(profile, slot[0], game.match.fiveAside) &&
    !own.has(profile.playerId) && (game.repeats || !used.has(profile.id)) &&
    (game.versions || !versions.has(profile.playerId) || versions.get(profile.playerId) === profile.id))
}

// Comprueba que cada puesto pueda cubrirse sin contar dos veces a un polivalente.
export function capacityError(game: KeepGame) {
  const { players, fiveAside } = game.match
  if (players.length < MIN_PARTICIPANTS) return 'Agrega al menos dos participantes.'
  const available = pool(game)
  const assigned = new Map<string, FieldPosition>()
  const options = new Map<FieldPosition, string[]>()
  for (const [slot, label] of fieldSlots(fiveAside)) {
    const eligible = available.filter(profile => compatible(profile, slot, fiveAside))
    const ids = new Set(eligible.map(profile => game.versions && !game.repeats ? profile.id : profile.playerId))
    if (ids.size < (game.repeats ? 2 : players.length + 1)) return 'Faltan opciones para ' + label.toLowerCase() + '.'
    options.set(slot, [...ids])
  }
  function assign(slot: FieldPosition, seen: Set<string>): boolean {
    for (const id of options.get(slot)!) {
      if (seen.has(id)) continue
      seen.add(id)
      const previous = assigned.get(id)
      if (previous && !assign(previous, seen)) continue
      assigned.set(id, slot)
      return true
    }
    return false
  }
  for (const [slot, label] of fieldSlots(fiveAside)) {
    for (let i = 0; i < (game.repeats ? 1 : players.length); i++) {
      if (!assign(slot, new Set())) return 'Faltan futbolistas compatibles para ' + label.toLowerCase() + '.'
    }
  }
  return ''
}

function drawOption(game: KeepGame, available: Footballer[], random: () => number) {
  const slot = turnAt(game).slot[0]
  const primary = available.filter(profile => roleMatches(profile.position, slot, game.match.fiveAside))
  const exact = game.match.fiveAside ? primary : primary.filter(profile => profile.position === slot)
  const options = exact.length ? exact : primary.length ? primary : available
  return options[Math.floor(random() * options.length)]
}

export function openTurn(game: KeepGame, random = Math.random): KeepGame {
  const { turn, stage } = game.match
  if (stage !== 'draft' || game.draws[turn]) return game
  const available = candidates(game)
  if (available.length < 2) return game
  const first = drawOption(game, available, random)
  const alternatives = available.filter(p => p.id !== first.id && (game.versions || p.playerId !== first.playerId))
  if (!alternatives.length) return game
  const second = drawOption(game, alternatives, random)
  return { ...game, draws: [...game.draws, { first: first.id, second: second.id }] }
}

export function startKeep(game: KeepGame, random = Math.random): KeepGame {
  if (game.match.stage !== 'players' || capacityError(game)) return game
  const players = game.randomOrder ? shuffle(game.match.players, random) : game.match.players
  const positions = fieldSlots(game.match.fiveAside).map(([id]) => id)
  let starters: FieldPosition[] = []
  const positionOrders = players.map(() => {
    if (!starters.length) starters = shuffle(positions, random)
    const first = starters.pop()!
    return [first, ...shuffle(positions.filter(id => id !== first), random)]
  })
  return openTurn({ ...game, positionOrders, versions: game.mode !== 'legends' && game.versions,
    match: { ...game.match, players, stage: 'draft' } }, random)
}

export function decide(game: KeepGame, decision: 'keep' | 'pass' | 'confirm', random = Math.random): KeepGame {
  const { match } = game
  const draw = game.draws[match.turn]
  if (match.stage !== 'draft' || !draw || Boolean(draw.passed || draw.kept) !== (decision === 'confirm')) return game
  const { player, slot, round } = turnAt(game)
  const id = slot[0]
  if (decision !== 'confirm') {
    if (!validDraw(game) || player.lineup[id]) return game
    const profile = footballer(game, decision === 'keep' ? draw.first : draw.second)
    const pick = { name: profile.displayName, source: versionLabel(profile), round }
    const players = match.players.map(p => p === player ? { ...p, lineup: { ...p.lineup, [id]: pick } } : p)
    const draws = [...game.draws]
    draws[match.turn] = decision === 'keep' ? { ...draw, kept: true } : { ...draw, passed: true }
    const next = { ...game, draws, match: { ...match, players } }
    // Una corrección no puede cambiar las opciones ya sorteadas para otros turnos.
    for (let i = match.turn + 1; i < draws.length; i++) {
      if (!validDraw(next, i)) return game
    }
    return next
  }
  if (!player.lineup[id]) return game
  const turn = match.turn + 1
  const ready = turn === fieldSlots(match.fiveAside).length * match.players.length
  const next: KeepGame = { ...game, match: { ...match, turn, stage: ready ? 'ready' : 'draft' } }
  return openTurn(next, random)
}

export function undoKeep(game: KeepGame): KeepGame {
  const { match } = game
  const current = game.draws[match.turn]
  if (!['draft', 'ready'].includes(match.stage) || !match.turn || current?.passed || current?.kept) return game
  const turn = match.turn - 1
  if (game.draws[turn].kept || game.draws[turn].passed) {
    return { ...game, match: { ...match, stage: 'draft', turn } }
  }
  const { player, slot } = turnAt(game, turn)
  const lineup = { ...player.lineup }
  // Partidas guardadas antes de revelar la segunda opción al aceptar la primera.
  delete lineup[slot[0]]
  const players = match.players.map(p => p === player ? { ...p, lineup } : p)
  return { ...game, match: { ...match, stage: 'draft', turn, players } }
}

export function addFootballer(game: KeepGame, name: string, position: string, isLegend: boolean): KeepGame {
  if (game.match.stage !== 'draft' || game.draws[game.match.turn]) return game
  const playerId = searchKey(name).replaceAll(' ', '-')
  if (!playerId || [...keepCatalog, ...game.extra].some(profile => profile.playerId === playerId)) return game
  const profile: Footballer = {
    id: 'extra-' + playerId, playerId, name: name.trim(), displayName: name.trim(),
    position, secondaryPositions: [], type: game.mode === 'legends' ? 'career' : 'activo', season: null, team: null, isLegend,
  }
  return openTurn({ ...game, extra: [...game.extra, profile] })
}
