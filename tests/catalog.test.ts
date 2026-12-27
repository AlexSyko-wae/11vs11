import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalog, catalogPlayerCount, compatiblePositions, findClub, findSelection, findSquad, legendCareer, legendPlayerCount, legendSettings, legendsCatalog, nationalCatalog, nationalPlayerCount, retiredLegendClubs, searchKey } from '../src/catalog'
import { confirmPick, correctPick, defaultSettings, newGame, startSpin, type Game, type Settings } from '../src/game'
import { load } from '../src/storage'

test('el catálogo local cubre veinte plantillas con registros completos', () => {
  assert.deepEqual(catalog.clubs.filter(club => club.rank <= 20).map(club => club.rank), Array.from({ length: 20 }, (_, i) => i + 1))
  assert.equal(catalogPlayerCount, 625)
  for (const club of catalog.clubs) {
    assert.ok(club.players.length >= 20)
    assert.equal(new Set(club.players.map(player => player.name)).size, club.players.length)
    assert.ok(club.players.every(player => player.name && player.positions.length > 0))
    assert.ok(club.source.startsWith('https://'))
  }
})

test('las plantillas del Milan y del United coinciden con los nombres de la ruleta', () => {
  const milan = findClub('AC Milan')
  const united = findClub('United')
  assert.equal(milan?.players.length, 33)
  assert.equal(united?.name, 'Manchester United')
  assert.equal(united?.players.length, 30)
  assert.deepEqual(milan?.players.find(player => player.name === 'Mike Maignan')?.positions, ['POR'])
  assert.ok(united?.players.find(player => player.name === 'Bruno Fernandes')?.positions.includes('MCO'))
})

test('Como 1907 se encuentra por su alias', () => {
  const como = findClub('Como')
  assert.equal(como?.name, 'Como 1907')
  assert.equal(como?.players.length, 27)
  assert.equal(como?.players.find(player => player.name === 'Nico Paz')?.positions[0], 'MCO')
})

test('los alias reconocen clubes del catálogo', () => {
  assert.equal(findClub('  Bayern Munich  ')?.name, 'Bayern Múnich')
  assert.equal(findClub('Barça')?.name, 'Barcelona')
  assert.equal(searchKey('Julián Álvarez'), 'julian alvarez')
  assert.equal(findClub('Portugal'), undefined)
})

test('leyendas tiene su propio catálogo, su ruleta y sus alias', () => {
  assert.equal(legendsCatalog.clubs.length, 32)
  assert.equal(legendsCatalog.clubs.filter(club => club.rank === null).length, 12)
  assert.equal(legendPlayerCount, 824)
  assert.ok(legendsCatalog.clubs.every(club => club.players.length >= 22))
  assert.equal(new Set(legendSettings.options.map(option => option.id)).size, 32)
  assert.ok(findClub('Boca', 'legends')?.players.some(player => player.name === 'Juan Román Riquelme'))
  assert.equal(findClub('Boca'), undefined)
  assert.ok(findClub('Barça', 'legends')?.players.some(player => player.name === 'Johan Cruyff'))
  assert.ok(!findClub('Barça')?.players.some(player => player.name === 'Johan Cruyff'))
  assert.ok(findClub('Arsenal', 'legends')?.players.find(player => player.name === 'Thierry Henry')?.positions.includes('DC'))
})

test('solo retiradas omite figuras activas y permisos manuales requieren confirmación', () => {
  assert.equal(legendCareer('CR7'), 'active')
  assert.equal(legendCareer('Iker Casillas'), 'retired')
  assert.equal(legendCareer('Cavani'), 'unconfirmed')
  assert.ok(retiredLegendClubs.every(club => club.players.every(player => legendCareer(player.name) === 'retired')))
  assert.ok(!findClub('Real Madrid', 'retired-legends')?.players.some(player => player.name === 'Cristiano Ronaldo'))
  assert.ok(findClub('Real Madrid', 'legends')?.players.some(player => player.name === 'Cristiano Ronaldo'))
  const real = legendSettings.options.find(option => option.name === 'Real Madrid')!
  const game = startSpin({
    ...newGame({ options: [real] }, 'retired-legends'), stage: 'draft',
    players: ['Ana', 'Luis'].map(id => ({ id, name: id, lineup: {} })),
  }, () => 0, 0, 0)
  assert.equal(confirmPick(game, 'DC', 'Cristiano Ronaldo', 0, true), game)
  assert.equal(confirmPick(game, 'DC', 'Cavani', 0, true), game)
  assert.equal(confirmPick(game, 'DC', 'Jugador fuera del catálogo', 0), game)
  assert.equal(confirmPick(game, 'DC', 'Jugador fuera del catálogo', 0, true).selected, 'DC')
  const accepted = confirmPick(game, 'POR', 'Iker Casillas', 0)
  assert.equal(accepted.selected, 'POR')
  assert.equal(correctPick(accepted, 'Ana', 'POR', 'POR', 'Cristiano Ronaldo', true), accepted)
})

test('las partidas guardadas antes de Leyendas se abren con plantillas actuales', () => {
  const { mode: _, ...game } = newGame(defaultSettings)
  const saved = load({ getItem: () => JSON.stringify({ settings: defaultSettings, game }) })
  assert.equal(saved.game?.mode, 'current')
})

test('las veinte selecciones tienen jugadores con posiciones y se reconocen por sus alias', () => {
  assert.deepEqual(nationalCatalog.teams.map(team => team.rank), Array.from({ length: 20 }, (_, i) => i + 1))
  assert.equal(nationalPlayerCount, 581)
  assert.ok(nationalCatalog.teams.every(team =>
    team.source.startsWith('https://www.fotmob.com/') &&
    team.players.length >= 24 && team.players.every(player => player.name && player.positions.every(Boolean) && player.positions.length > 0)))
  assert.equal(findSelection('El Tri')?.name, 'México')
  assert.equal(findSelection('Holanda')?.name, 'Países Bajos')
  assert.deepEqual(findSelection('Mexico')?.players.find(player => player.name === 'Raúl Rangel')?.positions, ['POR'])
})

test('la ruleta nueva trae todos los equipos con plantilla', () => {
  assert.equal(defaultSettings.options.filter(option => option.kind === 'club').length, 23)
  assert.equal(defaultSettings.options.filter(option => option.kind === 'selection').length, 20)
  assert.ok(defaultSettings.options.every(option => option.enabled && findSquad(option, 'current')?.players.length))
})

test('una configuración vieja recibe el catálogo una sola vez y conserva aliases y equipos desactivados', () => {
  const settings: Settings = { options: [
    { id: 'club-antiguo', name: 'PSG', kind: 'club', enabled: false },
    { id: 'seleccion-antigua', name: 'Holanda', kind: 'selection', enabled: false },
  ] }
  const read = (settings: Settings, game: Game) => load({ getItem: () => JSON.stringify({ settings, game }) })
  const configuring: Game = { ...newGame(settings), stage: 'wheel' }
  const seeded = read(settings, configuring)
  assert.equal(seeded.settings.options.length, 43)
  assert.deepEqual(seeded.settings.options.slice(0, 2), settings.options)
  assert.deepEqual(seeded.game?.settings, seeded.settings)
  assert.ok(!seeded.settings.options.some(option => ['Paris Saint-Germain', 'Países Bajos'].includes(option.name)))
  const edited = { ...seeded.settings, options: seeded.settings.options.filter(option => option.name !== 'Como 1907') }
  assert.deepEqual(read(edited, { ...configuring, settings: edited }).settings, edited)
  assert.deepEqual(read(settings, { ...configuring, stage: 'draft' }).game?.settings, settings)
})

test('una ruleta de Leyendas anterior se amplía antes de comenzar', () => {
  const settings: Settings = { options: legendSettings.options.slice(0, 20) }
  const game: Game = { ...newGame(settings, 'legends'), stage: 'wheel' }
  const read = (game: Game) => load({ getItem: () => JSON.stringify({ settings: defaultSettings, game }) })
  assert.equal(read(game).game?.settings.options.length, 32)
  assert.deepEqual(read({ ...game, stage: 'draft' }).game?.settings, settings)
})

test('la elección respeta las posiciones del catálogo y permite nombres manuales', () => {
  assert.deepEqual([...compatiblePositions({ positions: ['DFC', 'CAD'] })], ['DFC-I', 'DFC-D', 'LD'])
  const portugal = defaultSettings.options.find(option => option.name === 'Portugal')!
  const setup: Game = {
    ...newGame({ options: [portugal] }), stage: 'draft',
    players: ['Ana', 'Luis'].map(id => ({ id, name: id, lineup: {} })),
  }
  const game = startSpin(setup, () => 0, 0, 0)
  assert.equal(confirmPick(game, 'DC', 'Diogo Costa', 0), game)
  assert.equal(confirmPick(game, 'POR', 'Diogo Costa', 0).selected, 'POR')
  assert.equal(confirmPick(game, 'MCO', 'Futbolista fuera del catálogo', 0).selected, 'MCO')
})
