import data from './data/club-squads.json'
import legends from './data/club-legends.json'
import legendCareers from './data/legend-careers.json'
import nationalSquads from './data/national-squads.json'
import type { GameMode, Option, Position, Settings } from './game'

export const catalog = data
export const catalogPlayerCount = catalog.clubs.reduce((total, club) => total + club.players.length, 0)
export const legendsCatalog = legends
export const legendPlayerCount = legendsCatalog.clubs.reduce((total, club) => total + club.players.length, 0)
export const nationalCatalog = nationalSquads
export const nationalPlayerCount = nationalCatalog.teams.reduce((total, team) => total + team.players.length, 0)
export const legendSettings: Settings = {
  catalogSeeded: true,
  options: legendsCatalog.clubs.map(club => ({ id: 'legend-' + club.id, name: club.name, kind: 'club', enabled: true })),
}

export function searchKey(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

const activeLegends = new Set(legendCareers.active.map(searchKey))
const uncertainLegends = new Set(legendCareers.unconfirmed.map(searchKey))
const legendNames = new Set(legendsCatalog.clubs.flatMap(club => club.players.map(player => searchKey(player.name))))
const legendAliases = new Map(Object.entries(legendCareers.aliases).map(([alias, name]) => [searchKey(alias), searchKey(name)]))
export const legendCareerReviewDate = legendCareers.reviewedOn

export function legendCareer(name: string) {
  const key = searchKey(name)
  const canonical = legendAliases.get(key) ?? key
  if (activeLegends.has(canonical)) return 'active'
  if (uncertainLegends.has(canonical)) return 'unconfirmed'
  if (legendNames.has(canonical)) return 'retired'
}

export const retiredLegendClubs = legendsCatalog.clubs.map(club => ({
  ...club, players: club.players.filter(player => legendCareer(player.name) === 'retired'),
}))
export const retiredLegendCount = retiredLegendClubs.reduce((total, club) => total + club.players.length, 0)

const clubsByName = {
  current: new Map(catalog.clubs.flatMap(club =>
    [club.name, ...club.aliases].map(name => [searchKey(name), club] as const))),
  legends: new Map(legendsCatalog.clubs.flatMap(club =>
    [club.name, ...club.aliases].map(name => [searchKey(name), club] as const))),
  'retired-legends': new Map(retiredLegendClubs.flatMap(club =>
    [club.name, ...club.aliases].map(name => [searchKey(name), club] as const))),
}

const nationalByName = new Map(nationalCatalog.teams.flatMap(team =>
  [team.name, ...team.aliases].map(name => [searchKey(name), team] as const)))

export function findClub(name: string, mode: GameMode = 'current') {
  return clubsByName[mode].get(searchKey(name))
}

export function findSelection(name: string) {
  return nationalByName.get(searchKey(name))
}

export function findSquad(option: Option | undefined, mode: GameMode) {
  if (option?.kind === 'club') return findClub(option.name, mode)
  if (option?.kind === 'selection' && mode === 'current') return findSelection(option.name)
}

export function findSquadPlayer<T extends { name: string }>(players: readonly T[] | undefined, name: string) {
  const key = searchKey(name)
  return players?.find(player => searchKey(player.name) === key)
}

const lineupPositions: Record<string, Position[]> = {
  POR: ['POR'], LI: ['LI'], DFC: ['DFC-I', 'DFC-D'], LD: ['LD'],
  MCD: ['MCD'], MC: ['MC'], MCO: ['MCO'], EI: ['EI'], DC: ['DC'], ED: ['ED'],
  CAI: ['LI'], CAD: ['LD'], MI: ['EI'], MD: ['ED'],
  DEF: ['LI', 'DFC-I', 'DFC-D', 'LD'], MED: ['MCD', 'MC', 'MCO'], DEL: ['EI', 'DC', 'ED'],
}

export function compatiblePositions(player: { positions: string[] }) {
  return new Set(player.positions.flatMap(position => lineupPositions[position] ?? []))
}

