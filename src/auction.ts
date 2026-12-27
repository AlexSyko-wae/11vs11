import { catalog, compatiblePositions, legendsCatalog, nationalCatalog, searchKey } from './catalog'
import clues from './data/auction-clues.json'
import careers from './data/blind-careers.json'
import traps from './data/blind-traps.json'
import footballers from './data/futbolistas_posiciones.json'
import currentSeason from './data/auction-current-2026-27.json'
import retroEditions from './data/auction-retro.json'
import recentRetroEditions from './data/auction-retro-recent.json'
import auctionLegends from './data/auction-legends.json'
import legendPositions from './data/legend-positions.json'
import { newGame, nextPosition, positions, setWinner, shuffle, startDebate, type Game, type Player, type Position } from './game'

export const AUCTION_MIN_PLAYERS = 2
export const currentAuctionSeason = '2026/27'
export const auctionModes = {
  current: 'Jugadores actuales',
  mixed: 'Actuales + retro',
  legends: 'Leyendas activas y retiradas',
} as const
export type AuctionMode = keyof typeof auctionModes
const currentProfiles = currentSeason.map(([name, team, position, ...secondaryPositions]) => {
  const playerId = searchKey(name).replaceAll(' ', '-')
  return { id: playerId + '-activo', playerId, name, displayName: name, type: 'activo', position, season: currentAuctionSeason, team, secondaryPositions }
})
function retroProfile([name, team, season, position, ...secondaryPositions]: string[]) {
  const playerId = searchKey(name).replaceAll(' ', '-')
  const id = [playerId, season.replace('/', '-'), searchKey(team).replaceAll(' ', '-')].join('-')
  return { id, playerId, name, displayName: `${name} (${team} ${season})`, type: 'retro', position, season, team, secondaryPositions }
}
const retroProfiles = retroEditions.map(retroProfile)
const recentRetroProfiles = recentRetroEditions.map(retroProfile)
export const profiles = [...footballers, ...currentProfiles, ...retroProfiles, ...recentRetroProfiles]
type AuctionProfile = typeof footballers[number] & { legendOnly?: boolean; selection?: string; historicClub?: string }
const activeLegends = new Set([
  ...legendPositions.flatMap(group => group.players),
  'Alisson', 'Donnarumma', 'Oblak', 'Rodri', 'Bernardo Silva', 'Bruno Fernandes', 'Joshua Kimmich',
  'Rúben Dias', 'João Cancelo', 'Vinícius Júnior', 'Erling Haaland',
].map(searchKey))

function legendProfiles(entries: string[][], type: 'activo' | 'retirado' | 'leyenda'): AuctionProfile[] {
  return entries.map(([name, selection, historicClub, position, ...secondaryPositions]) => {
    const playerId = searchKey(name).replaceAll(' ', '-')
    return {
      id: playerId + '-leyenda', playerId, name, displayName: name, type, position, secondaryPositions,
      team: null, season: null, legendOnly: true, selection, historicClub,
    }
  })
}

const newLegends = [
  ...legendProfiles(auctionLegends.active, 'activo'),
  ...legendProfiles(auctionLegends.retired, 'retirado'),
  ...legendProfiles(auctionLegends.historical, 'leyenda'),
]
const auctionProfiles: AuctionProfile[] = [...profiles, ...newLegends].map(profile =>
  profile.id === 'angel-di-maria-retirado' ? { ...profile, type: 'activo', legendOnly: true } : profile)
const profilesByName = new Map(auctionProfiles.map(profile => [searchKey(profile.displayName), profile]))
export const money = (amount: number) => new Intl.NumberFormat('es-MX').format(amount) + ' M€'
export const DEFAULT_BID_LIMIT = 50
export const DEFAULT_SKIPS = 5
export type AuctionSettings = {
  budget: number; opening: number; increment: number; seconds: number; timed: boolean; blind?: boolean; bidLimit?: number
  personalSkips?: number; groupSkips?: number
}
export type Lot = { id: string; name: string; unsold?: boolean; profile?: AuctionProfile }
export type Bid = { playerId: string; amount: number }
export type Sale = {
  lotId: string; phase: 'open' | 'closed' | 'placing'
  deadline: number | null; paused: number | null; bids: Bid[]; withdrawn?: string[]
  openingRound?: true
  skipped?: string[]
  groupSkipped?: true
  matchPositions?: true
  clueCount?: number
  clueVariant?: number
  // Compatibilidad con las subastas guardadas antes de ampliar el límite.
  secondClue?: true
}
export type Purchase = Bid & { lotId: string; position: Position | null }
export type Auction = {
  stage: 'setup' | 'market' | 'ready' | 'debate' | 'final'
  settings: AuctionSettings
  players: Player[]
  nextStarter?: number
  catalogSeeded?: boolean
  currentCatalogSeeded?: boolean
  retroCatalogSeeded?: boolean
  recentRetroCatalogSeeded?: boolean
  legendsCatalogSeeded?: boolean
  uploadedPhotos?: Record<string, string>
  excludedLots?: string[]
  pendingExclusions?: string[]
  skipsUsed?: { personal: Record<string, number>; group: number }
  mode?: AuctionMode
  lots: Lot[]
  sale: Sale | null
  purchases: Purchase[]
  debate: Game | null
}

export function newAuction(uploadedPhotos?: Auction['uploadedPhotos'], excludedLots?: string[]): Auction {
  return seedAuctionCatalog({
    stage: 'setup', mode: 'current',
    settings: { budget: 500, opening: 1, increment: 1, seconds: 30, timed: true, bidLimit: DEFAULT_BID_LIMIT,
      personalSkips: DEFAULT_SKIPS, groupSkips: DEFAULT_SKIPS },
    players: [], lots: [], sale: null, purchases: [], debate: null, uploadedPhotos, excludedLots,
  })
}

export function seedAuctionCatalog(game: Auction): Auction {
  if (game.stage !== 'setup' && game.stage !== 'market') return game
  if (game.settings.bidLimit === undefined) {
    const sale = game.sale
    game = { ...game, settings: { ...game.settings, bidLimit: DEFAULT_BID_LIMIT } }
    if (sale?.phase === 'open' && !sale.bids.length && !closed(sale, Date.now())) {
      game.sale = { ...sale, openingRound: true, withdrawn: [], deadline: null, paused: null }
    }
  }
  const mode = game.mode ?? (game.stage === 'setup' ? 'current' : undefined)
  const additions = game.catalogSeeded ? [
    ...(game.currentCatalogSeeded ? [] : currentProfiles), ...(game.retroCatalogSeeded ? [] : retroProfiles),
    ...(game.recentRetroCatalogSeeded ? [] : recentRetroProfiles),
    ...(game.legendsCatalogSeeded ? [] : newLegends),
  ] : auctionProfiles
  if (!additions.length) return mode === game.mode ? game : { ...game, mode }
  const lotsByName = new Map(game.lots.map(lot => {
    const updated = lot.profile?.id === 'angel-di-maria-retirado' ? profilesByName.get(searchKey(lot.profile.name)) : undefined
    return [searchKey(lot.name), updated ? { ...lot, profile: updated } : lot] as const
  }))
  for (const profile of additions) {
    const key = searchKey(profile.displayName)
    const existing = lotsByName.get(key)
    lotsByName.set(key, existing ? { ...existing, profile } : {
      id: 'catalog-' + profile.id, name: profile.displayName, profile,
    })
  }
  return { ...game, mode, catalogSeeded: true, currentCatalogSeeded: true, retroCatalogSeeded: true,
    recentRetroCatalogSeeded: true, legendsCatalogSeeded: true, lots: [...lotsByName.values()] }
}

export function inAuctionMode(game: Auction, lot: Lot) {
  const profile = lot.profile
  if (!game.mode || !profile) return true
  if (profile.legendOnly) return game.mode === 'legends'
  if (game.mode === 'legends') return profile.type === 'retirado' ||
    (profile.type === 'activo' && activeLegends.has(searchKey(profile.name)))
  return profile.type === 'activo' || (game.mode === 'mixed' && profile.type === 'retro')
}

export function parseLots(text: string, json: boolean): string[] {
  if (!json) return text.replace(/^\uFEFF/, '').split(/[\n,]+/)
  const parsed: unknown = JSON.parse(text.replace(/^\uFEFF/, ''))
  if (!Array.isArray(parsed) || !parsed.every(value => typeof value === 'string')) {
    throw new Error('El JSON debe contener una lista de nombres.')
  }
  return parsed
}

export function addLots(game: Auction, entries: string[], id: () => string = () => crypto.randomUUID()): Auction {
  if (game.stage !== 'setup' && game.stage !== 'market') return game
  const keys = new Set(game.lots.map(lot => searchKey(lot.name)))
  const lots = [...game.lots]
  for (const entry of entries) {
    const name = entry.trim()
    const key = searchKey(name)
    if (!key || keys.has(key)) continue
    keys.add(key)
    const profile = profilesByName.get(key)
    lots.push({ id: id(), name, ...(profile && { profile }) })
  }
  return lots.length === game.lots.length ? game : { ...game, lots }
}

export const validMoney = (value: number) => Number.isSafeInteger(value) && value > 0

export function applySelection(game: Auction): Auction {
  if (!game.pendingExclusions) return game
  return { ...game, excludedLots: game.pendingExclusions, pendingExclusions: undefined }
}

export function availableLots(game: Auction) {
  const sold = new Set(game.purchases.map(purchase => purchase.lotId))
  const excluded = new Set(game.excludedLots)
  return game.lots.filter(lot => !lot.unsold && !sold.has(lot.id) && !excluded.has(lot.id) && inAuctionMode(game, lot))
}

export function lotPositions(lot?: Lot) {
  const profile = lot?.profile
  return profile && compatiblePositions({ positions: [profile.position, ...profile.secondaryPositions] })
}

function clueTeams(teams: { name: string; players: { name: string }[] }[], extra: Record<string, string[]>) {
  const result = new Map<string, string>()
  for (const team of teams) {
    for (const player of team.players) result.set(searchKey(player.name), team.name)
  }
  for (const [team, names] of Object.entries(extra)) {
    for (const name of names) result.set(searchKey(name), team)
  }
  return result
}

const selections = clueTeams(nationalCatalog.teams, clues.selections)
const clubs = clueTeams([...legendsCatalog.clubs, ...catalog.clubs], clues.clubs)
const previousClubs = clueTeams([], careers.previousClubs)
const sharedHints = clueTeams([], careers.sharedHints)
const careerFacts = Object.entries(traps.careers).map(([hint, names]) => ({ hint, names: new Set(names) }))
const clubFacts = Object.entries(traps.clubs).map(([hint, teams]) => ({ hint, teams: new Set(teams) }))
const seasonFacts = Object.entries(traps.seasons).map(([hint, seasons]) => ({ hint, seasons: new Set(seasons) }))
const regions = clueTeams([], {
  'Su selección pertenece a la CONMEBOL.': ['Argentina', 'Brasil', 'Chile', 'Colombia', 'Ecuador', 'Paraguay', 'Uruguay'],
  'Su selección pertenece a la CONCACAF.': ['Canadá', 'Costa Rica', 'Estados Unidos', 'México'],
  'Representó a una selección africana.': ['Argelia', 'Camerún', 'Costa de Marfil', 'Egipto', 'Gabón', 'Ghana', 'Liberia', 'Marruecos', 'Nigeria', 'Senegal'],
  'Representó a una selección asiática.': ['Corea del Sur', 'Japón', 'Uzbekistán'],
  'Su selección forma parte de la UEFA.': ['Alemania', 'Austria', 'Bélgica', 'Bulgaria', 'Croacia', 'Dinamarca', 'Escocia', 'Eslovenia', 'España', 'Francia', 'Gales', 'Georgia', 'Hungría', 'Inglaterra', 'Irlanda', 'Irlanda del Norte', 'Italia', 'Noruega', 'Países Bajos', 'Polonia', 'Portugal', 'República Checa', 'Rumanía', 'Rusia', 'Serbia', 'Suecia', 'Suiza', 'Turquía', 'Ucrania', 'Unión Soviética'],
})
const retroMoments: Record<string, string> = careers.retroMoments
const internationalMoments: Record<string, string> = careers.internationalMoments
const leagues: Record<string, string> = {
  'Real Madrid': 'LaLiga', Barcelona: 'LaLiga', 'Atlético de Madrid': 'LaLiga',
  'Manchester United': 'la Premier League', 'Manchester City': 'la Premier League',
  Arsenal: 'la Premier League', Liverpool: 'la Premier League', Chelsea: 'la Premier League',
  Tottenham: 'la Premier League', 'Leicester City': 'la Premier League', 'Newcastle United': 'la Premier League',
  Juventus: 'la Serie A', Inter: 'la Serie A', 'AC Milan': 'la Serie A', Napoli: 'la Serie A', Roma: 'la Serie A', Fiorentina: 'la Serie A',
  'Bayern Múnich': 'la Bundesliga', 'Borussia Dortmund': 'la Bundesliga', 'Bayer Leverkusen': 'la Bundesliga',
  'Paris Saint-Germain': 'la Ligue 1', PSG: 'la Ligue 1',
}

export const MAX_BLIND_CLUES = 4

export function visibleClueCount(sale: Sale) {
  return sale.clueCount ?? (sale.secondClue ? 2 : 1)
}

const generalHints = new Set([
  ...regions.values(),
  'También ha jugado en otra posición.',
  'Su nombre en la ficha tiene más de una palabra.',
  'Esta etapa fue antes del año 2000.',
  'Esta etapa fue después del año 2000.',
  'Esta versión es de un torneo de selecciones.',
])

function sharedFacts(profile: AuctionProfile) {
  const { name, team, season, type } = profile
  const key = searchKey(name)
  const selection = profile.selection ?? selections.get(key)
  const region = selection && regions.get(searchKey(selection))
  const facts = careerFacts.filter(group => group.names.has(name)).map(group => group.hint)
  const route = sharedHints.get(key)
  if (route) facts.push(route)
  const club = team ?? profile.historicClub ?? clubs.get(key)
  const previous = type === 'activo' ? previousClubs.get(key) : undefined
  for (const group of clubFacts) {
    if ((club && group.teams.has(club)) || (previous && group.teams.has(previous))) facts.push(group.hint)
  }
  if (type === 'retro' && team && season) {
    const year = Number(season.slice(0, 4))
    if (season.includes('/')) {
      facts.push(...seasonFacts.filter(group => group.seasons.has(team + ' ' + season)).map(group => group.hint))
      const league = leagues[team]
      if (league) facts.push('En esa etapa jugaba en ' + league + '.')
      facts.push(year < 2000 ? 'Esta etapa fue antes del año 2000.' : 'Esta etapa fue después del año 2000.')
    } else {
      facts.push('Esta versión es de un torneo de selecciones.')
      if (season !== '2012') facts.push('Esta ficha corresponde a un Mundial.')
    }
  } else {
    const league = club && leagues[club]
    if (league) facts.push('Ha jugado en ' + league + '.')
  }
  if (region) facts.push(region)
  if (profile.secondaryPositions.length) facts.push('También ha jugado en otra posición.')
  if (name.includes(' ')) facts.push('Su nombre en la ficha tiene más de una palabra.')
  return [...new Set(facts)]
}

// La primera pista debe poder describir a varios futbolistas del mismo puesto y tipo.
const factsByProfile = new Map(auctionProfiles.map(profile => [profile.id, sharedFacts(profile)]))
function openingHints(profile: AuctionProfile, variant: number) {
  const facts = factsByProfile.get(profile.id) ?? sharedFacts(profile)
  const rivals = auctionProfiles.filter(other => other.type === profile.type &&
    other.position === profile.position && other.playerId !== profile.playerId)
  const matches = (hint: string, candidates: AuctionProfile[]) =>
    candidates.filter(other => factsByProfile.get(other.id)?.includes(hint))
  const common = facts.filter(hint => new Set(matches(hint, rivals).map(other => other.playerId)).size >= 2)
  const specific = common.filter(hint => !generalHints.has(hint))
  const general = common.filter(hint => generalHints.has(hint))
  const mix = general.length > 0 && specific.length > 0
  const useGeneral = general.length > 0 && (!specific.length || variant % 5 === 4)
  const firstChoices = useGeneral ? general : specific.length ? specific : facts
  const index = mix ? variant - Math.floor(variant / 5) : variant
  const first = firstChoices[(useGeneral && mix ? Math.floor(variant / 5) : index) % firstChoices.length]
  const remaining = matches(first, rivals)
  const otherFacts = facts.filter(hint => hint !== first)
  const footballFacts = otherFacts.filter(hint => !generalHints.has(hint))
  const candidates = footballFacts.length ? footballFacts : otherFacts
  const secondChoices = candidates.filter(hint => matches(hint, remaining).length > 0)
  const alternatives = secondChoices.length ? secondChoices : candidates
  const second = alternatives[Math.floor(index / firstChoices.length) % alternatives.length]
  return [first, second]
}

function retroHints(profile: AuctionProfile, selection: string | undefined) {
  const { team, season, name } = profile
  if (!team || !season) return []
  if (!season.includes('/')) {
    const tournament = season === '2012' ? 'Eurocopa' : 'Copa del Mundo'
    return [
      'Fue en la ' + tournament + ' de ' + season + '.',
      'Representó a ' + team + '. ' + internationalMoments[name + ' ' + season],
    ]
  }
  const context = retroMoments[team + ' ' + season] ?? 'La temporada fue la ' + season + '.'
  const teammates = profiles.some(other => other.type === 'retro' && other.name !== name &&
    other.position === profile.position && other.team === team && other.season === season &&
    selections.get(searchKey(other.name)) === selection)
  const country = selection && 'Representó a ' + selection + '.'
  return [
    'En esa temporada jugaba en ' + team + '.',
    [country, context, teammates && 'Su nombre empieza por ' + name[0] + '.'].filter(Boolean).join(' '),
  ]
}

function careerHints(profile: AuctionProfile, key: string, selection: string | undefined) {
  const country = selection && 'Representó a ' + selection + '.'
  const club = profile.historicClub ?? clubs.get(key)
  if (profile.type === 'retirado' || profile.type === 'leyenda') return [club && 'Jugó en ' + club + '.', country]
  const previous = previousClubs.get(key)
  const current = profile.team
  const past = previous && previous !== current ? (current ? 'Antes jugó en ' : 'Jugó en ') + previous + '.' : undefined
  const team = current ? 'Juega en ' + current + ' en la temporada ' + currentAuctionSeason + '.' :
    club && club !== previous ? 'Ha jugado en ' + club + '.' : undefined
  return [past ?? team, [past && team, country].filter(Boolean).join(' ')]
}

const careerGroups = new Map<string, number>()
function careerKey(profile: AuctionProfile, hints: (string | undefined)[]) {
  return [profile.type, profile.position, ...hints].join('|')
}
for (const profile of auctionProfiles) {
  if (profile.type === 'retro') continue
  const key = searchKey(profile.name)
  const details = careerHints(profile, key, profile.selection ?? selections.get(key))
  const group = careerKey(profile, details)
  careerGroups.set(group, (careerGroups.get(group) ?? 0) + 1)
}

export function blindClue(lot: Lot, variant = 0) {
  const profile = lot.profile
  const name = profile?.name ?? lot.name
  const key = searchKey(name)
  const position = !profile ? 'Cualquier posición' : profile.position === 'DFC' ? 'Defensa central' :
    positions.find(([id]) => id === profile.position)?.[1] ?? 'Mediocampista derecho'
  const selection = profile?.selection ?? selections.get(key)
  const details = !profile ? [] : profile.type === 'retro' ? retroHints(profile, selection) : careerHints(profile, key, selection)
  if (profile && (careerGroups.get(careerKey(profile, details)) ?? 0) > 1) {
    details[1] += ' Su nombre empieza por ' + name[0] + '.'
  }
  const hints = profile ? [...openingHints(profile, variant), ...details] : []
  const letters = name.match(/\p{L}/gu) ?? []
  const initial = letters.length > 1 ? 'Su nombre empieza por ' + letters[0]!.toUpperCase() : 'Futbolista de la lista personalizada'
  const length = 'Su nombre tiene ' + letters.length + (letters.length === 1 ? ' letra' : ' letras')
  const last = letters.at(-1)
  const ending = last && letters.length > 1 ? 'Su nombre termina en ' + last.toUpperCase() : undefined
  const words = name.trim().split(/\s+/).length
  const wordCount = words === 1 ? 'Su nombre es una sola palabra' : 'Su nombre tiene ' + words + ' palabras'
  const available = [...hints, initial, length, ending, wordCount].filter((hint): hint is string => Boolean(hint))
  return { position, hints: available.slice(0, MAX_BLIND_CLUES) }
}

export function revealNextClue(game: Auction, now: number): Auction {
  const sale = game.sale
  if (!game.settings.blind || !sale || sale.phase !== 'open' || closed(sale, now)) return game
  const count = visibleClueCount(sale)
  const lot = game.lots.find(entry => entry.id === sale.lotId)
  if (!lot || count >= blindClue(lot).hints.length) return game
  return { ...game, sale: { ...sale, clueCount: count + 1 } }
}

function openPositions(player: Player, compatible?: ReadonlySet<Position>) {
  return positions.flatMap(([position]) => !player.lineup[position] && (!compatible || compatible.has(position)) ? [position] : [])
}

export function drawableLots(game: Auction) {
  const needed = new Set(game.players.filter(player => account(game, player.id).maximum > 0).flatMap(player => openPositions(player)))
  if (!needed.size) return []
  return availableLots(game).filter(lot => {
    const compatible = lotPositions(lot)
    return !compatible || [...compatible].some(position => needed.has(position))
  })
}

export function salePositions(game: Auction, sale: Sale, player: Player) {
  const lot = sale.matchPositions ? game.lots.find(entry => entry.id === sale.lotId) : undefined
  return openPositions(player, lotPositions(lot))
}

export function startMarket(game: Auction, random = Math.random): Auction {
  const { budget, opening, increment, seconds, timed } = game.settings
  const selected = applySelection(game)
  if (game.stage !== 'setup' || game.players.length < AUCTION_MIN_PLAYERS || !availableLots(selected).length ||
    ![budget, opening, increment].every(validMoney) || budget / positions.length < opening ||
    ![40, 50].includes(game.settings.bidLimit ?? DEFAULT_BID_LIMIT) ||
    ![game.settings.personalSkips, game.settings.groupSkips].every(value =>
      value === undefined || (Number.isSafeInteger(value) && value >= 0)) ||
    (timed && (!validMoney(seconds) || seconds > 86400))) return game
  return { ...selected, players: shuffle(game.players, random), nextStarter: 0, stage: 'market' }
}

export function account(game: Auction, playerId: string) {
  const purchases = game.purchases.filter(purchase => purchase.playerId === playerId)
  const spent = purchases.reduce((total, purchase) => total + purchase.amount, 0)
  const remaining = game.settings.budget - spent
  const slots = positions.length - purchases.length
  return { spent, remaining, slots, count: purchases.length, average: purchases.length ? spent / purchases.length : 0,
    maximum: slots > 0 ? Math.max(0, remaining - (slots - 1) * game.settings.opening) : 0 }
}

export function bidMaximum(game: Auction, playerId: string, sale = game.sale) {
  const available = account(game, playerId).maximum
  if (sale && !sale.openingRound) return available
  return Math.min(available, game.settings.bidLimit ?? DEFAULT_BID_LIMIT)
}

export function highestBid(sale: Sale) {
  return sale.bids.reduce<Bid | undefined>((best, offer) => !best || offer.amount > best.amount ? offer : best, undefined)
}

export function leader(sale: Sale) {
  return sale.openingRound ? undefined : highestBid(sale)
}
export function closed(sale: Sale, now: number) {
  return sale.phase === 'closed' || (sale.phase === 'open' && sale.deadline !== null && now >= sale.deadline)
}

export function openSale(game: Auction, lotId: string, _now: number): Auction {
  if (game.stage !== 'market' || game.sale || !drawableLots(game).some(lot => lot.id === lotId)) return game
  return {
    ...game,
    sale: {
      lotId, matchPositions: true, phase: 'open', bids: [], paused: null, openingRound: true,
      deadline: null,
      ...(game.settings.blind && { clueCount: 0, clueVariant: Math.floor(Math.random() * 1000) }),
    },
  }
}

export function nextBid(game: Auction, sale: Sale) {
  const leading = leader(sale)
  return leading ? leading.amount + game.settings.increment : 1
}

export function canBid(game: Auction, sale: Sale, playerId: string) {
  const player = game.players.find(entry => entry.id === playerId)
  if (sale.skipped?.includes(playerId)) return false
  if (!player || !salePositions(game, sale, player).length || bidMaximum(game, playerId, sale) < nextBid(game, sale)) return false
  if (sale.openingRound) return !sale.bids.some(offer => offer.playerId === playerId)
  return leader(sale)?.playerId !== playerId && !sale.withdrawn?.includes(playerId)
}

export function currentBidder(game: Auction, sale: Sale) {
  const leading = leader(sale)
  const start = leading ? game.players.findIndex(player => player.id === leading.playerId) + 1 : game.nextStarter ?? 0
  for (let offset = 0; offset < game.players.length; offset++) {
    const player = game.players[(start + offset) % game.players.length]
    if (canBid(game, sale, player.id)) return player
  }
}

function followingStarter(game: Auction) {
  return ((game.nextStarter ?? 0) + 1) % game.players.length
}

function updateOffers(game: Auction, sale: Sale, now: number): Auction {
  if (sale.openingRound) {
    if (currentBidder(game, sale)) return { ...game, sale }
    sale = { ...sale, openingRound: undefined, deadline: game.settings.timed ? now + game.settings.seconds * 1000 : null }
  }
  const updated = { ...game, sale }
  return currentBidder(game, sale) ? updated : controlSale(updated, 'finish', now)
}

export function remainingSkips(game: Auction, playerId?: string) {
  const limit = playerId === undefined ? game.settings.groupSkips : game.settings.personalSkips
  const used = playerId === undefined ? game.skipsUsed?.group : game.skipsUsed?.personal[playerId]
  return Math.max(0, (limit ?? DEFAULT_SKIPS) - (used ?? 0))
}

export function canSkipTurn(game: Auction, playerId: string) {
  const sale = game.sale
  return game.stage === 'market' && !!sale?.openingRound && sale.phase === 'open' &&
    canBid(game, sale, playerId) && (!sale.bids.length || currentBidder(game, sale)?.id === playerId)
}

export function skipTurn(game: Auction, playerId: string, now: number): Auction {
  const sale = game.sale
  if (!sale || !canSkipTurn(game, playerId) || !remainingSkips(game, playerId)) return game
  const used = game.skipsUsed ?? { personal: {}, group: 0 }
  const personal = { ...used.personal, [playerId]: (used.personal[playerId] ?? 0) + 1 }
  const next = { ...game, skipsUsed: { ...used, personal } }
  return updateOffers(next, { ...sale, skipped: [...(sale.skipped ?? []), playerId] }, now)
}

export function skipAuction(game: Auction): Auction {
  const sale = game.sale
  if (game.stage !== 'market' || !sale?.openingRound || sale.phase !== 'open' ||
    sale.bids.length || !remainingSkips(game)) return game
  const used = game.skipsUsed ?? { personal: {}, group: 0 }
  // El pase grupal sustituye los pases personales de este futbolista.
  const personal = { ...used.personal }
  for (const id of sale.skipped ?? []) personal[id]--
  return {
    ...game, skipsUsed: { personal, group: used.group + 1 },
    sale: { ...sale, phase: 'closed', openingRound: undefined, skipped: [], groupSkipped: true, deadline: null, paused: null },
  }
}

export function toggleWithdrawal(game: Auction, playerId: string, now: number): Auction {
  const sale = game.sale
  if (game.stage !== 'market' || !sale || sale.openingRound || sale.phase !== 'open' || closed(sale, now) ||
    sale.skipped?.includes(playerId) || leader(sale)?.playerId === playerId || !game.players.some(player => player.id === playerId) ||
    !account(game, playerId).slots) return game
  const withdrawn = sale.withdrawn ?? []
  return updateOffers(game, { ...sale, withdrawn: withdrawn.includes(playerId)
    ? withdrawn.filter(id => id !== playerId) : [...withdrawn, playerId] }, now)
}

export function bid(game: Auction, playerId: string, amount: number, now: number): Auction {
  const sale = game.sale
  if (game.stage !== 'market' || !sale || sale.phase !== 'open' || closed(sale, now) ||
    !validMoney(amount) || currentBidder(game, sale)?.id !== playerId ||
    amount < nextBid(game, sale) || amount > bidMaximum(game, playerId)) return game
  const deadline = sale.deadline === null ? null : Math.max(sale.deadline, now + 5000)
  const paused = sale.paused === null ? null : Math.max(sale.paused, 5000)
  return updateOffers(game, { ...sale, deadline, paused, bids: [...sale.bids, { playerId, amount }] }, now)
}

export function controlSale(game: Auction, action: 'pause' | 'resume' | 'extend' | 'finish' | 'cancel', now: number): Auction {
  const sale = game.sale
  if (!sale || sale.phase === 'placing') return game
  if (sale.openingRound) return game
  if (action === 'cancel') return { ...game, sale: null }
  if (action === 'finish' && sale.phase === 'open') return { ...game, sale: { ...sale, phase: 'closed', deadline: null, paused: null } }
  if (sale.phase !== 'open' || closed(sale, now)) return game
  if (action === 'pause' && sale.deadline !== null) return { ...game, sale: { ...sale, deadline: null, paused: sale.deadline - now } }
  if (action === 'resume' && sale.paused !== null) return { ...game, sale: { ...sale, deadline: now + sale.paused, paused: null } }
  if (action === 'extend' && sale.deadline !== null) return { ...game, sale: { ...sale, deadline: sale.deadline + 10000 } }
  if (action === 'extend' && sale.paused !== null) return { ...game, sale: { ...sale, paused: sale.paused + 10000 } }
  return game
}

export function adjudicate(game: Auction, now: number): Auction {
  const sale = game.sale
  if (!sale || !closed(sale, now)) return game
  const leading = leader(sale)
  if (!leading) return { ...game, sale: null, nextStarter: followingStarter(game), lots: game.lots.map(lot => lot.id === sale.lotId ? { ...lot, unsold: true } : lot) }
  if (leading.amount > account(game, leading.playerId).maximum) return game
  return {
    ...game, sale: { ...sale, phase: 'placing', deadline: null, paused: null },
    purchases: [...game.purchases, { ...leading, lotId: sale.lotId, position: null }],
  }
}

export function placePurchase(game: Auction, position: Position): Auction {
  const purchase = game.purchases.at(-1)
  if (game.sale?.phase !== 'placing' || !purchase || purchase.position) return game
  const owner = game.players.find(player => player.id === purchase.playerId)
  const lot = game.lots.find(entry => entry.id === purchase.lotId)
  if (!owner || !lot || !salePositions(game, game.sale, owner).includes(position)) return game
  const players = game.players.map(player => player === owner ? {
    ...player, lineup: { ...player.lineup, [position]: { name: lot.name, source: money(purchase.amount), price: purchase.amount, round: game.purchases.length } },
  } : player)
  const purchases = [...game.purchases.slice(0, -1), { ...purchase, position }]
  const ready = players.every(player => Object.keys(player.lineup).length === positions.length)
  return { ...game, stage: ready ? 'ready' : 'market', sale: null, nextStarter: followingStarter(game), players, purchases }
}

function rearrangedLineup(owner: Player, from: Position, to: Position) {
  const lineup = { ...owner.lineup }
  lineup[to] = owner.lineup[from]
  if (owner.lineup[to]) lineup[from] = owner.lineup[to]
  else delete lineup[from]
  return lineup
}

export function moveDestinations(game: Auction, owner: Player, from: Position): Position[] {
  if ((game.stage !== 'market' && game.stage !== 'ready') || !owner.lineup[from] || game.sale?.openingRound) return []
  const ownedLots = new Map(game.purchases.filter(purchase => purchase.playerId === owner.id)
    .map(purchase => [purchase.position, game.lots.find(lot => lot.id === purchase.lotId)]))
  const compatible = lotPositions(ownedLots.get(from))
  const sale = game.sale
  const pending = sale?.matchPositions && leader(sale)?.playerId === owner.id ? sale : undefined
  return positions.map(([position]) => position).filter(to => {
    if (to === from || (compatible && !compatible.has(to))) return false
    const displaced = owner.lineup[to] && lotPositions(ownedLots.get(to))
    if (displaced && !displaced.has(from)) return false
    return !pending || salePositions(game, pending, { ...owner, lineup: rearrangedLineup(owner, from, to) }).length > 0
  })
}

export function movePurchase(game: Auction, playerId: string, from: Position, to: Position): Auction {
  const owner = game.players.find(player => player.id === playerId)
  if (!owner || !moveDestinations(game, owner, from).includes(to)) return game
  const moved = { ...owner, lineup: rearrangedLineup(owner, from, to) }
  const players = game.players.map(player => player === owner ? moved : player)
  const purchases = game.purchases.map(purchase => {
    if (purchase.playerId !== playerId) return purchase
    if (purchase.position === from) return { ...purchase, position: to }
    if (purchase.position === to) return { ...purchase, position: from }
    return purchase
  })
  return { ...game, players, purchases }
}

export function undoPurchase(game: Auction): Auction {
  const latest = game.purchases.at(-1)
  if (!latest || (game.stage !== 'market' && game.stage !== 'ready') || (game.sale && game.sale.phase !== 'placing')) return game
  const players = game.players.map(player => {
    if (player.id !== latest.playerId || !latest.position) return player
    const lineup = { ...player.lineup }
    delete lineup[latest.position]
    return { ...player, lineup }
  })
  return { ...game, players, stage: 'market', sale: null, purchases: game.purchases.slice(0, -1) }
}

export function startAuctionDebate(game: Auction): Auction {
  if (game.stage !== 'ready') return game
  const debate = startDebate({ ...newGame({ options: [] }), stage: 'ready', players: game.players })
  return debate.stage === 'debate' ? { ...game, stage: 'debate', debate } : game
}

export function updateAuctionDebate(game: Auction, action: (debate: Game) => Game): Auction {
  if (game.stage !== 'debate' || !game.debate) return game
  const debate = action(game.debate)
  return { ...game, debate, stage: debate.stage === 'final' ? 'final' : 'debate' }
}

export const voteAuction = (game: Auction, position: Position, playerId: string) =>
  updateAuctionDebate(game, debate => setWinner(debate, position, playerId))
export const advanceAuctionDebate = (game: Auction) => updateAuctionDebate(game, debate => nextPosition(debate, false))

