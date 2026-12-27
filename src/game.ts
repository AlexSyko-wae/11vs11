import { catalog, compatiblePositions, findSquad, findSquadPlayer, legendCareer, nationalCatalog, searchKey } from './catalog'

export const MIN_PARTICIPANTS = 2
export const WHEEL_SPIN_MS = 3200

export const positions = [
  ['POR', 'Portero', 'Porteros', 50, 88],
  ['LI', 'Lateral izquierdo', 'Laterales izquierdos', 14, 67],
  ['DFC-I', 'Defensa central izquierdo', 'Centrales izquierdos', 38, 72],
  ['DFC-D', 'Defensa central derecho', 'Centrales derechos', 62, 72],
  ['LD', 'Lateral derecho', 'Laterales derechos', 86, 67],
  ['MCD', 'Mediocampista defensivo (cinco)', 'Mediocampistas defensivos (cincos)', 50, 57],
  ['MC', 'Mediocampista central', 'Mediocampistas centrales', 36, 45],
  ['MCO', 'Mediocampista ofensivo', 'Mediocampistas ofensivos', 58, 33],
  ['EI', 'Extremo izquierdo', 'Extremos izquierdos', 20, 21],
  ['DC', 'Delantero centro', 'Delanteros centros', 50, 14],
  ['ED', 'Extremo derecho', 'Extremos derechos', 80, 21],
] as const

export type Position = typeof positions[number][0]
export const fivePositions = [
  ['POR', 'Portero', 'Porteros', 50, 86],
  ['DEF', 'Defensa', 'Defensas', 50, 63],
  ['MC', 'Mediocampista', 'Mediocampistas', 50, 40],
  ['ATA-I', 'Atacante izquierdo', 'Atacantes izquierdos', 26, 16],
  ['ATA-D', 'Atacante derecho', 'Atacantes derechos', 74, 16],
] as const
export type FieldPosition = Position | typeof fivePositions[number][0]
export const fieldSlots = (fiveAside = false) => fiveAside ? fivePositions : positions
export const isPosition = (id: FieldPosition): id is Position => positions.some(([position]) => position === id)
export type GameMode = 'current' | 'legends' | 'retired-legends'
export type OptionKind = 'club' | 'selection'
export type Option = { id: string; name: string; kind: OptionKind; enabled: boolean }
export type Settings = { options: Option[]; catalogSeeded?: true }
export type Pick = { name: string; source: string; round: number; price?: number }
export type Player = { id: string; name: string; lineup: Partial<Record<FieldPosition, Pick>> }
export type Spin = {
  option: Option; options: Option[]; round: number; eligibleAt: number; index: number
}
type Winners = Partial<Record<FieldPosition, string>>
type Tiebreak = { place: 1 | 2; playerIds: string[]; winners: Winners }
export type Game = {
  fiveAside?: boolean
  stage: 'players' | 'order' | 'wheel' | 'draft' | 'ready' | 'debate' | 'final'
  mode: GameMode
  players: Player[]
  settings: Settings
  turn: number
  rotationStartRound: number
  spin: Spin | null
  selected: Position | null
  spins: Spin[]
  comparison: number
  winners: Winners
  tiebreaks: Tiebreak[]
}
export const defaultSettings: Settings = {
  catalogSeeded: true,
  options: [
    ...catalog.clubs.map(club => ({ id: 'club-' + club.id, name: club.name, kind: 'club' as const, enabled: true })),
    ...nationalCatalog.teams.map(team => ({ id: 'selection-' + team.id, name: team.name, kind: 'selection' as const, enabled: true })),
  ],
}
export const newGame = (settings: Settings, mode: GameMode = 'current'): Game => ({
  stage: 'players', mode, players: [], settings, turn: 0, rotationStartRound: 1, spin: null, selected: null,
  spins: [], comparison: 0, winners: {}, tiebreaks: [],
})
export const count = (player: Player) => Object.keys(player.lineup).length
export const round = (game: Game) => Math.floor(game.turn / game.players.length) + 1
export function active(game: Game) {
  const rotation = round(game) - game.rotationStartRound
  return game.players[(game.turn + rotation) % game.players.length]
}
const complete = (game: Game) => game.players.length >= MIN_PARTICIPANTS &&
  game.players.every(p => fieldSlots(game.fiveAside).every(([id]) => p.lineup[id]))
const normalize = (name: string) => name.normalize('NFC').trim().toLocaleLowerCase('es')
export function available(game: Game) {
  const usedNames = new Set(game.spins.map(spin => normalize(spin.option.name)))
  const usedIds = new Set(game.spins.map(spin => spin.option.id))
  return game.settings.options.filter(option => option.enabled &&
    !usedIds.has(option.id) && !usedNames.has(normalize(option.name)))
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const shuffled = [...items]
  for (let last = shuffled.length - 1; last > 0; last--) {
    const drawn = Math.floor(random() * (last + 1))
    const item = shuffled[last]
    shuffled[last] = shuffled[drawn]
    shuffled[drawn] = item
  }
  return shuffled
}

export function setupNext(game: Game, random = Math.random): Game {
  if (game.players.length < MIN_PARTICIPANTS) return game
  if (game.stage === 'players') return { ...game, players: shuffle(game.players, random), stage: 'order' }
  if (game.stage === 'order') return { ...game, stage: 'wheel' }
  if (game.stage === 'wheel' && available(game).length) return { ...game, stage: 'draft' }
  return game
}

export function startSpin(game: Game, random = Math.random, now = Date.now(), duration = WHEEL_SPIN_MS): Game {
  if (game.stage !== 'draft' || game.spin || game.selected) return game
  const options = available(game)
  if (!options.length) return game
  const index = Math.floor(random() * options.length)
  const spin: Spin = { option: options[index], options, index, round: round(game), eligibleAt: now + duration }
  return { ...game, spin, spins: [...game.spins, spin] }
}

function updateLineup(game: Game, id: string, lineup: Player['lineup']): Game {
  return { ...game, players: game.players.map(p => p.id === id ? { ...p, lineup } : p) }
}

export function pickedPlayers(players: Player[]) {
  const picked = new Map<string, string>()
  for (const player of players) {
    for (const pick of Object.values(player.lineup)) {
      const key = searchKey(pick.name)
      if (!picked.has(key)) picked.set(key, player.name)
    }
  }
  return picked
}

export function confirmPick(game: Game, position: Position, name: string, now = Date.now(), retirementConfirmed = false): Game {
  if (game.stage !== 'draft' || !game.spin || game.spin.eligibleAt > now || game.selected || !name.trim()) return game
  if (game.mode === 'retired-legends' && !canPickRetired(name, retirementConfirmed)) return game
  const player = active(game)
  if (player.lineup[position] || pickedPlayers(game.players).has(searchKey(name))) return game
  const known = findSquadPlayer(findSquad(game.spin.option, game.mode)?.players, name)
  if (known && !compatiblePositions(known).has(position)) return game
  const lineup = { ...player.lineup, [position]: { name: name.trim(), source: game.spin.option.name, round: round(game) } }
  const updated = updateLineup(game, player.id, lineup)
  return { ...updated, selected: position, stage: complete(updated) ? 'ready' : 'draft' }
}

export function undoPick(game: Game): Game {
  if ((game.stage !== 'draft' && game.stage !== 'ready') || !game.selected || !game.spin) return game
  const player = active(game)
  const lineup = { ...player.lineup }
  delete lineup[game.selected]
  return { ...updateLineup(game, player.id, lineup), stage: 'draft', selected: null }
}

function canPickRetired(name: string, retirementConfirmed: boolean) {
  const career = legendCareer(name)
  return career === 'retired' || (career === undefined && retirementConfirmed)
}

export function correctPick(game: Game, id: string, from: Position, to: Position, name: string, retirementConfirmed = false): Game {
  const player = game.players.find(p => p.id === id)
  const pick = player?.lineup[from]
  if (!player || !pick || !name.trim()) return game
  const key = searchKey(name)
  if (key !== searchKey(pick.name)) {
    if (pickedPlayers(game.players).has(key)) return game
    if (game.mode === 'retired-legends' && !canPickRetired(name, retirementConfirmed)) return game
  }
  const lineup = { ...player.lineup }
  const displaced = from !== to ? lineup[to] : undefined
  if (displaced) lineup[from] = displaced
  else delete lineup[from]
  lineup[to] = { ...pick, name: name.trim() }
  const updated = updateLineup(game, id, lineup)
  if (id !== active(game).id) return updated
  if (game.selected === from) return { ...updated, selected: to }
  if (game.selected === to) return { ...updated, selected: from }
  return updated
}

export function nextTurn(game: Game): Game {
  if (game.stage !== 'draft' || !game.selected) return game
  const turn = game.turn + 1
  const spin = turn % game.players.length === 0 ? null : game.spin
  return { ...game, turn, spin, selected: null }
}

export function startDebate(game: Game): Game {
  return game.stage === 'ready' && complete(game) ? { ...game, stage: 'debate', spin: null, selected: null } : game
}

export function debatePlayers(game: Game, session: number) {
  if (session === 0) return game.players
  const ids = game.tiebreaks[session - 1]?.playerIds
  return game.players.filter(player => ids?.includes(player.id))
}

export function debateWinners(game: Game, session: number): Winners {
  return session === 0 ? game.winners : (game.tiebreaks[session - 1]?.winners ?? {})
}

export function setWinner(game: Game, position: FieldPosition, playerId: string, session = game.tiebreaks.length, allowTiebreak = true): Game {
  if (game.stage !== 'debate' && game.stage !== 'final') return game
  const winners = debateWinners(game, session)
  const current = session === game.tiebreaks.length && position === fieldSlots(game.fiveAside)[game.comparison][0]
  if (!winners[position] && !current) return game
  if (winners[position] === playerId || !debatePlayers(game, session).some(p => p.id === playerId && p.lineup[position])) return game
  const corrected = { ...winners, [position]: playerId }
  const updated = session === 0 ? { ...game, winners: corrected } : {
    ...game,
    tiebreaks: game.tiebreaks.map((entry, index) => index === session - 1 ? { ...entry, winners: corrected } : entry),
  }
  return game.fiveAside || !allowTiebreak ? updated : resolveDebate(updated, session, game.stage === 'final')
}

export function nextPosition(game: Game, allowTiebreak = true): Game {
  const session = game.tiebreaks.length
  const slots = fieldSlots(game.fiveAside)
  if (game.stage !== 'debate' || !debateWinners(game, session)[slots[game.comparison][0]]) return game
  if (game.comparison === slots.length - 1) {
    return allowTiebreak && !game.fiveAside ? resolveDebate(game, session, true) : { ...game, stage: 'final' }
  }
  return { ...game, comparison: game.comparison + 1 }
}

function resolveDebate(game: Game, from: number, resolveActive: boolean): Game {
  const stop = game.tiebreaks.length + (resolveActive ? 1 : 0)
  for (let session = from; session < stop; session++) {
    const resolved = game.tiebreaks.slice(0, session)
    const standings = rankPlayers(game.players, game.winners, resolved)
    const tied = standings.slice(0, 2).filter(row => row.place === 1).map(row => row.player.id)
    if (tied.length < 2) return { ...game, stage: 'final', comparison: positions.length - 1, tiebreaks: resolved }
    const next = game.tiebreaks[session]
    if (!next || next.place !== 1 || next.playerIds.length !== tied.length || next.playerIds.some(id => !tied.includes(id))) {
      return { ...game, stage: 'debate', comparison: 0, tiebreaks: [...resolved, { place: 1, playerIds: tied, winners: {} }] }
    }
  }
  return game
}

export function ranking(game: Game, session = 0) {
  const winners = debateWinners(game, session)
  return rankPlayers(debatePlayers(game, session), winners, [], game.fiveAside)
}

function rankPlayers(players: Player[], winners: Winners, tiebreaks: Tiebreak[] = [], fiveAside = false) {
  const rows = players.map(player => {
    const won = fieldSlots(fiveAside).filter(([id]) => winners[id] === player.id)
    const tiebreakPoints = tiebreaks.map(entry => entry.playerIds.includes(player.id)
      ? Object.values(entry.winners).filter(id => id === player.id).length : null)
    return { player, won, points: won.length, tiebreakPoints }
  })
  const compare = (a: typeof rows[number], b: typeof rows[number]) => {
    if (a.points !== b.points) return b.points - a.points
    for (let i = 0; i < tiebreaks.length; i++) {
      const difference = (b.tiebreakPoints[i] ?? -1) - (a.tiebreakPoints[i] ?? -1)
      if (difference) return difference
    }
    return 0
  }
  // Stable sorting keeps the original draw order when the scores are identical.
  rows.sort(compare)
  return rows.map(row => ({ ...row, place: rows.findIndex(other => compare(other, row) === 0) + 1 }))
}

export function finalRanking(game: Game) {
  return rankPlayers(game.players, game.winners, game.tiebreaks, game.fiveAside)
}

export function appendOptions(settings: Settings, input: string, kind: OptionKind): Settings {
  const names = new Set(settings.options.map(option => normalize(option.name)))
  const options = [...settings.options]
  for (const entry of input.split(/[\n,]+/)) {
    const name = entry.trim()
    if (name && !names.has(normalize(name))) {
      options.push({ id: crypto.randomUUID(), name, kind, enabled: true })
      names.add(normalize(name))
    }
  }
  return { ...settings, options }
}

