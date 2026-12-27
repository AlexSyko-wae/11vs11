import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  appendOptions, available, confirmPick, correctPick, count, debatePlayers, debateWinners, defaultSettings, finalRanking, newGame, nextPosition, nextTurn,
  positions, ranking, round, setWinner, setupNext, startDebate, startSpin, active, type Game, type Settings,
} from '../src/game'
import { load, save } from '../src/storage'

function draft(settings: Settings = { options: [
    { id: '1', name: 'Brasil', kind: 'selection', enabled: true },
    { id: '2', name: 'Argentina', kind: 'selection', enabled: true },
  ] }) {
  const game = newGame(settings)
  game.players = ['Luciano', 'Carlos', 'Pedro', 'Miguel'].map((name, id) => ({ name, id: String(id), lineup: {} }))
  return setupNext(setupNext(setupNext(game, () => 0.99)))
}

function store() {
  const data = new Map<string, string>()
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, raw: string) => { data.set(key, raw) } }
}

test('las alineaciones y votos previos mantienen su lugar al migrar a MCD y MCO', () => {
  const storage = store()
  const key = 'once-contra-once:v1'
  const game = draft()
  const left = { name: 'Pivote', source: 'Brasil', round: 1 }
  const right = { name: 'Enganche', source: 'Argentina', round: 2 }
  const players = game.players.map((player, i) => i === 0
    ? { ...player, lineup: { 'MC-I': left, 'MC-D': right } } : player)
  storage.setItem(key, JSON.stringify({ settings: game.settings, game: { ...game, players, selected: 'MC-D' } }))
  let restored = load(storage).game!
  assert.deepEqual(restored.players[0].lineup, { MCD: left, MCO: right })
  assert.equal(restored.selected, 'MCO')
  assert.equal(count(restored.players[0]), 2)

  const winners = { 'MC-I': '0', 'MC-D': '1' }
  const tiebreaks = [{ place: 1, playerIds: ['0', '1'], winners }]
  storage.setItem(key, JSON.stringify({
    settings: game.settings,
    game: { ...game, players, stage: 'debate', comparison: 7, winners, tiebreaks },
  }))
  restored = load(storage).game!
  assert.equal(positions[restored.comparison][0], 'MCO')
  assert.deepEqual(restored.winners, { MCD: '0', MCO: '1' })
  assert.deepEqual(debateWinners(restored, 1), restored.winners)
})

test('sortear crea un nuevo orden y confirmar conserva el resultado', () => {
  const initial = { ...draft(), stage: 'players' } satisfies Game
  const draw = setupNext(initial, () => 0)
  assert.deepEqual(initial.players.map(p => p.id), ['0', '1', '2', '3'])
  assert.deepEqual(draw.players.map(p => p.id), ['1', '2', '3', '0'])
  assert.deepEqual(setupNext(draw, () => 0).players, draw.players)
  const storage = store()
  save(storage, { game: draw, settings: draw.settings })
  assert.deepEqual(load(storage).game?.players, draw.players)
})

test('once rondas con inicio rotativo, debate completo, empate y corrección', () => {
  const empty = newGame({ options: [] })
  assert.equal(setupNext(empty), empty)
  let game = draft(defaultSettings)
  assert.equal(setupNext({ ...game, stage: 'wheel', settings: empty.settings }).stage, 'wheel')
  const ordered = [...game.players].reverse()
  game = { ...game, players: ordered }
  const drawn = new Set<string>()
  for (let r = 0; r < positions.length; r++) {
    const [position] = positions[r]
    assert.equal(game.spin, null)
    game = startSpin(game, () => 0.75, 100, 100)
    const spin = game.spin!
    assert.equal(spin.round, r + 1)
    assert.ok(!drawn.has(spin.option.name))
    drawn.add(spin.option.name)
    assert.ok(!available(game).includes(spin.option))
    for (let turn = 0; turn < ordered.length; turn++) {
      const player = ordered[(r + turn) % ordered.length]
      assert.equal(active(game).id, player.id)
      assert.equal(round(game), r + 1)
      assert.equal(nextTurn(game), game)
      assert.equal(startDebate(game), game)
      assert.equal(game.spin, spin)
      assert.equal(startSpin(game), game)
      assert.equal(confirmPick(game, position, 'Jugador', 199), game)
      assert.equal(confirmPick(game, position, '   ', 200), game)
      if (r) assert.equal(confirmPick(game, 'POR', 'Duplicado', 200), game)
      game = confirmPick(game, position, player.name + ' ' + position, 200)
      assert.equal(active(game).lineup[position]?.source, spin.option.name)
      assert.equal(count(active(game)), r + 1)
      assert.equal(confirmPick(game, position, 'Duplicado', 200), game)
      game = nextTurn(game)
    }
  }
  assert.equal(game.stage, 'ready')
  assert.equal(game.spins.length, 11)
  game = startDebate(game)
  assert.equal(game.comparison, 0)
  for (let i = 0; i < positions.length; i++) {
    const [position] = positions[i]
    assert.equal(game.comparison, i)
    assert.equal(nextPosition(game), game)
    game = setWinner(game, position, ordered[i % 4].id)
    assert.equal(setWinner(game, position, ordered[i % 4].id), game)
    assert.equal(ranking(game).reduce((sum, row) => sum + row.points, 0), i + 1)
    game = nextPosition(game)
  }
  assert.equal(game.stage, 'debate')
  assert.equal(game.comparison, 0)
  assert.deepEqual(ranking(game).map(row => row.place), [1, 1, 1, 4])
  assert.deepEqual(debatePlayers(game, 1).map(p => p.id), ordered.slice(0, 2).map(p => p.id))
  assert.equal(setWinner(game, 'POR', ordered[2].id), game)
  assert.equal(setWinner(game, 'POR', ordered[3].id), game)
  const initialWinners = game.winners
  const draws = game.spins
  const lineups = game.players
  assert.deepEqual(ranking(game, 1).map(row => row.points), [0, 0])
  const storage = store()
  save(storage, { game, settings: game.settings })
  game = load(storage).game!
  assert.deepEqual(debateWinners(game, 1), {})
  for (let i = 0; i < positions.length; i++) {
    game = nextPosition(setWinner(game, positions[i][0], ordered[i % 2].id))
  }
  assert.equal(game.stage, 'final')
  assert.deepEqual(game.winners, initialWinners)
  assert.deepEqual(game.players, lineups)
  assert.deepEqual(game.spins, draws)
  assert.deepEqual(finalRanking(game).map(row => row.place), [1, 2, 3, 4])
  assert.equal(game.tiebreaks.length, 1)
  game = setWinner(game, 'POR', ordered[1].id, 1)
  assert.equal(finalRanking(game)[0].player.id, ordered[1].id)
  game = setWinner(game, 'POR', ordered[1].id, 0)
  assert.deepEqual(ranking(game).map(row => row.points), [4, 3, 2, 2])
  assert.equal(game.tiebreaks.length, 0)
  assert.equal(game.stage, 'final')
})

test('un empate por el tercer puesto termina la partida sin desempate', () => {
  const game = draft()
  const winners = Object.fromEntries(positions.map(([id], i) => [id, game.players[i < 5 ? 0 : i < 9 ? 1 : i - 7].id]))
  const completed = nextPosition({ ...game, stage: 'debate', comparison: 10, winners })
  assert.equal(completed.stage, 'final')
  assert.deepEqual(finalRanking(completed).map(row => row.place), [1, 2, 3, 3])
})

test('si el primero tiene más puntos, un empate por el segundo no abre desempate', () => {
  const game = draft()
  const winners = Object.fromEntries(positions.map(([id], i) => [id, game.players[i < 5 ? 0 : 1 + (i - 5) % 3].id]))
  const completed = nextPosition({ ...game, stage: 'debate', comparison: 10, winners })
  assert.equal(completed.stage, 'final')
  assert.deepEqual(finalRanking(completed).map(row => row.place), [1, 2, 2, 2])
  const storage = store()
  save(storage, { game: completed, settings: game.settings })
  assert.deepEqual(load(storage).game, completed)
})

test('un guardado antiguo con empate final pasa al desempate', () => {
  const storage = store()
  const { tiebreaks: _, ...game } = draft()
  const winners = Object.fromEntries(positions.map(([id], i) => [id, game.players[i % 4].id]))
  storage.setItem('once-contra-once:v1', JSON.stringify({ settings: game.settings, game: { ...game, stage: 'final', comparison: 10, winners } }))
  const restored = load(storage).game!
  assert.equal(restored.stage, 'debate')
  assert.equal(restored.comparison, 0)
  assert.deepEqual(ranking(restored, 1).map(row => row.player.name), ['Luciano', 'Carlos'])
})

test('al actualizar, se ajusta un desempate antiguo sin votos y se conservan los votos existentes', () => {
  const game = draft()
  const winners = Object.fromEntries(positions.map(([id], i) => [id, game.players[i % 4].id]))
  const legacy: Game = { ...game, stage: 'debate', winners, tiebreaks: [{ place: 1, playerIds: ['0', '1', '2'], winners: {} }] }
  const storage = store()
  save(storage, { game: legacy, settings: game.settings })
  assert.deepEqual(load(storage).game?.tiebreaks[0].playerIds, ['0', '1'])
  legacy.tiebreaks[0].winners.POR = '2'
  save(storage, { game: legacy, settings: game.settings })
  assert.deepEqual(load(storage).game?.tiebreaks, legacy.tiebreaks)
})

test('sin repetición, agotamiento y ampliación de opciones con nombres nuevos', () => {
  let game = draft()
  for (let i = 0; i < 2; i++) {
    game = startSpin(game, () => 0, 0, 0)
    for (const player of game.players) {
      game = nextTurn(confirmPick(game, i === 0 ? 'POR' : 'LI', player.name + ' ' + i, 0))
    }
  }
  assert.equal(available(game).length, 0)
  assert.equal(startSpin(game), game)
  game = { ...game, settings: appendOptions(game.settings, 'brasil, México\nMÉXICO, España', 'selection') }
  assert.deepEqual(available(game).map(option => option.name), ['México', 'España'])
  assert.equal(startSpin(game, () => 0.99).spin?.option.name, 'España')
})

test('un futbolista queda reservado en todos los turnos y las correcciones liberan el nombre anterior', () => {
  const initial = startSpin(draft(), () => 0, 0, 0)
  const firstId = active(initial).id
  let game = nextTurn(confirmPick(initial, 'POR', 'Ángel Díaz', 0))
  const secondId = active(game).id
  assert.equal(confirmPick(game, 'DC', ' ANGEL  DIAZ ', 0), game)
  game = confirmPick(game, 'POR', 'Nombre distinto', 0)
  assert.equal(correctPick(game, secondId, 'POR', 'POR', 'angel diaz'), game)
  game = correctPick(game, firstId, 'POR', 'POR', 'Otro nombre')
  game = nextTurn(game)
  assert.equal(confirmPick(game, 'POR', 'Ángel Díaz', 0).selected, 'POR')
})

test('la ruleta excluye opciones ocultas y respeta el historial al editar', () => {
  let game = draft()
  const [brasil, argentina] = game.settings.options
  game.settings.options = [{ ...brasil, enabled: false }, argentina]
  game = startSpin(game, () => 0, 0, 0)
  assert.equal(game.spin?.option.name, 'Argentina')
  game = nextTurn(confirmPick(game, 'POR', 'Futbolista', 0))
  game.settings.options = [brasil, { ...argentina, name: 'Argentina editada' }]
  assert.deepEqual(available(game), [brasil])
  game.settings.options = game.settings.options.map(option => ({ ...option, enabled: false }))
  const setup: Game = { ...game, stage: 'wheel' }
  assert.equal(setupNext(setup), setup)
})

test('las opciones de partidas antiguas se conservan activas y se pueden clasificar', () => {
  const storage = store()
  const settings = { repeat: true, options: [{ id: '1', name: 'Brasil' }, { id: '2', name: 'Equipo manual' }] }
  const game = { ...draft(), settings }
  storage.setItem('once-contra-once:v1', JSON.stringify({ game, settings }))
  const restored = load(storage)
  assert.deepEqual(restored.settings.options.slice(0, 2).map(option => [option.kind, option.enabled]), [
    ['selection', true], ['club', true],
  ])
  assert.equal(available(restored.game!).length, 2)
})

test('un guardado antiguo entre turnos retoma el equipo de la ronda', () => {
  const storage = store()
  const first = startSpin(draft(), () => 0, 0, 0)
  const { round: oldRound, ...legacySpin } = first.spin!
  const betweenTurns = nextTurn(confirmPick(first, 'POR', 'Futbolista', 0))
  const settings = { options: defaultSettings.options.slice(0, -1), repeat: true }
  storage.setItem('once-contra-once:v1', JSON.stringify({
    settings,
    game: { ...betweenTurns, spin: null, spins: [legacySpin] },
  }))
  const restored = load(storage)
  assert.equal(restored.settings.options.length, 43)
  assert.equal(restored.game?.spin?.round, oldRound)
  assert.equal(restored.game?.spin?.option.name, 'Brasil')
  const custom: Settings = { options: settings.options, catalogSeeded: true }
  save(storage, { game: null, settings: custom })
  assert.deepEqual(load(storage).settings, custom)
})

test('una partida antigua conserva al participante actual y rota a partir de la siguiente ronda', () => {
  const storage = store()
  const game = { ...draft(), turn: 9 }
  const { rotationStartRound: _, ...oldGame } = game
  storage.setItem('once-contra-once:v1', JSON.stringify({ settings: game.settings, game: oldGame }))
  let restored = load(storage).game!
  assert.equal(round(restored), 3)
  assert.equal(active(restored).name, 'Carlos')
  restored = startSpin(restored, () => 0, 0, 0)
  for (const name of ['Carlos', 'Pedro', 'Miguel']) {
    assert.equal(active(restored).name, name)
    restored = nextTurn(confirmPick(restored, 'DC', name, 0))
  }
  assert.equal(round(restored), 4)
  assert.equal(active(restored).name, 'Carlos')
  assert.equal(restored.spin, null)
})

test('recuperación del giro, elección confirmada, corrección y debate', () => {
  const storage = store()
  function recover(game: Game) {
    save(storage, { game, settings: game.settings })
    const restored = load(storage).game!
    assert.deepEqual(restored, game)
    return restored
  }
  let game = recover(startSpin(draft(), () => 0, 100))
  assert.equal(confirmPick(game, 'POR', 'Casillas', 3299), game)
  game = recover(confirmPick(game, 'POR', 'Casillas', 3300))
  const id = active(game).id
  game = recover(correctPick(game, id, 'POR', 'DC', 'Iker Casillas'))
  assert.equal(game.selected, 'DC')
  assert.equal(active(game).lineup.DC?.source, 'Brasil')
  const next = recover(nextTurn(game))
  assert.equal(active(next).id, '1')
  assert.equal(next.spin?.option.name, 'Brasil')
  const full = Object.fromEntries(positions.map(([position]) => [position, { name: 'Futbolista', source: 'Brasil', round: 1 }]))
  const ready: Game = { ...game, stage: 'ready', players: game.players.map(p => ({ ...p, lineup: full })) }
  const debate = recover(nextPosition(setWinner(startDebate(ready), 'POR', id)))
  assert.equal(debate.comparison, 1)
  assert.equal(ranking(debate)[0].points, 1)
})

