import { debateWinners, defaultSettings, nextPosition, positions, round, type Game, type GameMode, type Option, type Position, type Settings, type Spin } from './game'
import { findSelection, findSquad, legendSettings, searchKey } from './catalog'

export type Saved = { game: Game | null; settings: Settings; legendPresets?: Partial<Record<Exclude<GameMode, 'current'>, Settings>> }
const key = 'once-contra-once:v1'
export const auctionKey = 'once-contra-once:auction:v1'

function migrateOption(option: Option): Option {
  return { ...option, enabled: option.enabled ?? true, kind: option.kind ?? (findSelection(option.name) ? 'selection' : 'club') }
}

function migrateSettings(settings: Settings, seedCatalog?: GameMode): Settings {
  const options = settings.options.map(migrateOption)
  if (settings.catalogSeeded) return { options, catalogSeeded: true }
  if (!seedCatalog) return { options }
  const defaults = seedCatalog === 'current' ? defaultSettings : legendSettings
  const names = new Set(options.map(option => searchKey(option.name)))
  const squadIds = new Set(options.map(option => findSquad(option, seedCatalog)?.id))
  const missing = defaults.options.filter(option =>
    !names.has(searchKey(option.name)) && !squadIds.has(findSquad(option, seedCatalog)?.id))
  return { options: [...options, ...missing], catalogSeeded: true }
}

function migrateSpin(spin: Spin, legacyRound: number): Spin {
  return { ...spin, round: spin.round ?? legacyRound, option: migrateOption(spin.option), options: spin.options.map(migrateOption) }
}

type SavedPosition = Position | 'MC-I' | 'MC-D'

function migratePosition(position: SavedPosition | null): Position | null {
  if (position === 'MC-I') return 'MCD'
  if (position === 'MC-D') return 'MCO'
  return position
}

function migrateMidfield<T>(slots: Partial<Record<SavedPosition, T>>): Partial<Record<Position, T>> {
  const { 'MC-I': left, 'MC-D': right, ...updated } = slots
  if (left !== undefined) updated.MCD ??= left
  if (right !== undefined) updated.MCO ??= right
  return updated
}

function migrateGame(game: Game): Game {
  const playerCount = game.players.length
  const spins = game.spins.map((spin, i) => migrateSpin(spin, Math.floor(i / playerCount) + 1))
  let spin = game.spin && migrateSpin(game.spin, round(game))
  // An older save can be between two turns in the same round and have no active spin.
  const previous = game.spins.at(-1)
  if (!spin && game.stage === 'draft' && game.turn % playerCount !== 0 && previous && previous.round === undefined) {
    spin = spins.at(-1) ?? null
  }
  let rotationStartRound = game.rotationStartRound ?? 1
  if (game.rotationStartRound === undefined && game.turn > 0) {
    const betweenRounds = game.stage === 'draft' && game.turn % playerCount === 0 && !spin
    rotationStartRound = betweenRounds ? round(game) - 1 : round(game)
  }
  const tiebreaks = (game.tiebreaks ?? []).map(entry => ({ ...entry, place: entry.place ?? 1, winners: migrateMidfield(entry.winners) }))
  const mode = game.mode ?? 'current'
  const configuring = game.stage === 'players' || game.stage === 'order' || game.stage === 'wheel'
  const restored = {
    ...game, mode, tiebreaks, rotationStartRound, settings: migrateSettings(game.settings, configuring ? mode : undefined), spin, spins,
    players: game.players.map(player => ({ ...player, lineup: migrateMidfield(player.lineup) })),
    selected: migratePosition(game.selected),
    winners: migrateMidfield(game.winners),
  }
  const current = tiebreaks.at(-1)
  if (game.stage === 'debate' && current && (current.place !== 1 || current.playerIds.length !== 2) && !Object.keys(current.winners).length) {
    return nextPosition({ ...restored, tiebreaks: tiebreaks.slice(0, -1), comparison: positions.length - 1 })
  }
  const lastWinners = debateWinners(restored, tiebreaks.length)
  if (game.stage === 'final' && Object.keys(lastWinners).length === positions.length) {
    return nextPosition({ ...restored, stage: 'debate', comparison: positions.length - 1 })
  }
  return restored
}

export function load(storage: Pick<Storage, 'getItem'>): Saved {
  const raw = storage.getItem(key)
  if (!raw) return { game: null, settings: defaultSettings }
  const saved = JSON.parse(raw) as Saved
  if (!Array.isArray(saved.settings?.options) || (saved.game && !Array.isArray(saved.game.players))) {
    throw new Error('Formato de guardado desconocido')
  }
  return {
    settings: migrateSettings(saved.settings, 'current'),
    ...(saved.legendPresets && { legendPresets: {
      ...(Array.isArray(saved.legendPresets.legends?.options) && { legends: migrateSettings(saved.legendPresets.legends, 'legends') }),
      ...(Array.isArray(saved.legendPresets['retired-legends']?.options) && { 'retired-legends': migrateSettings(saved.legendPresets['retired-legends'], 'retired-legends') }),
    } }),
    game: saved.game && migrateGame(saved.game),
  }
}

export function save(storage: Pick<Storage, 'setItem'>, data: Saved) {
  storage.setItem(key, JSON.stringify(data))
}

