import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fieldSlots, finalRanking, nextPosition, setWinner, startDebate } from '../src/game'
import legendPositions from '../src/data/legend-positions.json'
import {
  addFootballer, candidates, capacityError, compatible, decide, footballer, keepCatalog, newKeepGame,
  legendCatalog, openTurn, restoreKeep, selectedId, startKeep, turnAt, undoKeep, validDraw, versionLabel, type KeepGame, type KeepMode,
} from '../src/keep'

function setup(mode: KeepMode = 'mixed', fiveAside = false, size = 2) {
  const game = newKeepGame()
  game.mode = mode
  game.randomOrder = false
  game.match.fiveAside = fiveAside
  game.match.players = Array.from({ length: size }, (_, i) => ({ id: String(i), name: 'Jugador ' + i, lineup: {} }))
  return game
}

function orderedGame(game: KeepGame, random: () => number) {
  return openTurn({ ...game, match: { ...game.match, stage: 'draft' } }, random)
}

test('el catálogo distingue versiones, leyendas y posiciones de ambas formaciones', () => {
  assert.equal(new Set(keepCatalog.map(p => p.id)).size, keepCatalog.length)
  assert.ok(keepCatalog.some(p => p.type === 'retirado' && !p.isLegend))
  assert.ok(keepCatalog.some(p => p.type === 'activo' && p.isLegend))
  assert.ok(keepCatalog.some(p => p.type === 'retro' && p.isLegend))
  const keeper = keepCatalog.find(p => p.name === 'Courtois')!
  assert.equal(compatible(keeper, 'ATA-I', true), false)
  const defender = keepCatalog.find(p => p.position === 'DFC')!
  assert.ok(compatible(defender, 'DFC-I') && compatible(defender, 'DFC-D'))
  assert.ok(compatible(defender, 'DEF', true))
  const secondary = { ...defender, position: 'MC', secondaryPositions: ['SD', 'LD'] }
  assert.ok(compatible(secondary, 'ATA-D', true))
  assert.ok(compatible(secondary, 'LD'))
})

test('Leyendas solo ofrece los puestos destacados de cada carrera', () => {
  const names = legendPositions.flatMap(group => group.players)
  assert.equal(new Set(names).size, names.length)
  assert.deepEqual(new Set(names), new Set(legendCatalog.map(p => p.name)))
  const legend = (name: string) => legendCatalog.find(profile => profile.name === name)!
  const bale = legend('Gareth Bale')
  assert.equal(bale.position, 'ED')
  assert.deepEqual(bale.secondaryPositions, ['EI'])
  assert.ok(compatible(bale, 'ED') && compatible(bale, 'EI'))
  assert.ok(!compatible(bale, 'LI') && !compatible(bale, 'DEF', true))
  assert.equal(compatible(legend('Jorge Campos'), 'DC'), false)
  assert.equal(compatible(legend('Sergio Busquets'), 'MC'), false)
  assert.equal(compatible(legend('Xavi Hernández'), 'MCD'), false)
  assert.ok(compatible(legend('Paolo Maldini'), 'LI') && compatible(legend('Paolo Maldini'), 'DFC-D'))
  assert.ok(compatible(legend('Sergio Ramos'), 'LD') && compatible(legend('Sergio Ramos'), 'DFC-I'))
  assert.ok(compatible(legend('Philipp Lahm'), 'MCD'))
  assert.ok(keepCatalog.some(p => p.name === 'Gareth Bale' && compatible(p, 'LI')))
})

test('Leyendas agrupa cada carrera y conserva sus posiciones sin mostrar temporadas', () => {
  const game = setup('legends')
  game.versions = true
  const all = new Map<string, string>()
  for (let i = 0; i < fieldSlots().length; i++) {
    const position = fieldSlots()[i][0]
    const pool = legendCatalog.filter(p => compatible(p, position))
    assert.equal(new Set(pool.map(p => p.playerId)).size, pool.length)
    for (const profile of pool) {
      assert.equal(profile.type, 'career')
      assert.equal(profile.displayName, profile.name)
      assert.equal(profile.team, null)
      assert.equal(profile.season, null)
      assert.equal(versionLabel(profile), 'Carrera completa')
      assert.equal(all.get(profile.playerId) ?? profile.id, profile.id)
      all.set(profile.playerId, profile.id)
    }
    if (position === 'ED' || position === 'EI' || position === 'DC') {
      assert.ok(pool.some(profile => profile.name === 'Cristiano Ronaldo'))
    }
  }
  assert.equal(all.size, new Set(keepCatalog.filter(p => p.isLegend).map(p => p.playerId)).size)
  assert.ok(all.has('karim-benzema'))
  assert.equal(startKeep(game).versions, false)
  assert.ok(candidates(setup('mixed')).some(profile => profile.type === 'retro'))
})

test('se corrigen las opciones pendientes incompatibles de un guardado de Leyendas', () => {
  let game = orderedGame(setup('legends'), () => 0)
  for (let i = 0; i < 2; i++) game = decide(decide(game, 'keep'), 'confirm', () => 0)
  assert.equal(turnAt(game).slot[0], 'LI')
  const draw = game.draws[game.match.turn]
  draw.first = 'career-gareth-bale'
  const restored = restoreKeep(game)
  assert.ok(validDraw(restored))
  assert.notEqual(restored.draws[game.match.turn].first, draw.first)
  assert.equal(restored.draws[game.match.turn].second, draw.second)
  assert.deepEqual(restored.match, game.match)
  assert.deepEqual(restoreKeep(restored), restored)
})

test('un guardado de Leyendas conserva sus fichajes al pasar de temporadas a carreras', () => {
  const old = orderedGame(setup('mixed'), () => 0)
  old.draws[0].first = keepCatalog.find(p => p.name === 'Courtois' && p.type === 'retro')!.id
  old.draws[0].second = 'iker-casillas-retirado'
  const review = decide(old, 'keep')
  const game = restoreKeep({ ...review, mode: 'legends' })
  assert.equal(game.match.players[0].lineup.POR?.name, 'Courtois')
  assert.equal(game.match.players[0].lineup.POR?.source, 'Carrera completa')
  assert.equal(game.draws[0].first, 'career-courtois')
  assert.equal(game.draws[0].second, 'career-iker-casillas')
  assert.equal(decide(game, 'confirm').match.turn, 1)
  assert.deepEqual(restoreKeep(game), game)
})

test('exige dos participantes, valida la capacidad y permite sortear el orden', () => {
  const one = setup('current', false, 1)
  assert.equal(startKeep(one), one)
  const many = setup('current', false, 100)
  assert.ok(capacityError(many))
  assert.equal(startKeep(many), many)
  assert.equal(capacityError({ ...many, repeats: true }), '')
  const game = setup()
  assert.equal(startKeep(game, () => 0).match.players[0].id, '0')
  assert.equal(startKeep({ ...game, randomOrder: true }, () => 0).match.players[0].id, '1')
})

test('ambas opciones se sortean sin reemplazo y sobreviven a la recarga y al deshacer', () => {
  const game = orderedGame(setup(), () => 0)
  const pool = candidates(game)
  assert.deepEqual(game.draws[0], { first: pool[0].id, second: pool[1].id })
  const last = orderedGame(setup(), () => .99999)
  assert.equal(last.draws[0].first, pool.at(-1)!.id)
  assert.equal(last.draws[0].second, pool.at(-2)!.id)
  const restored: KeepGame = JSON.parse(JSON.stringify(game))
  assert.equal(openTurn(restored, () => .99999), restored)
  const review = decide(restored, 'keep', () => 0)
  assert.equal(review.match.turn, 0)
  assert.equal(review.match.players[0].lineup.POR?.name, pool[0].displayName)
  assert.equal(review.draws[0].second, pool[1].id)
  assert.equal(decide(review, 'pass'), review)
  const kept = decide(JSON.parse(JSON.stringify(review)), 'confirm', () => 0)
  const undone = undoKeep(kept)
  assert.deepEqual(undone.draws, kept.draws)
  assert.deepEqual(decide(undone, 'confirm', () => .99999), kept)
  assert.equal(kept.draws[1].first, game.draws[0].second)
  assert.equal(decide(undone, 'pass'), undone)
  const passed = decide(game, 'pass')
  assert.equal(passed.match.turn, 0)
  assert.equal(passed.match.players[0].lineup.POR?.name, pool[1].displayName)
  assert.equal(decide(passed, 'keep'), passed)
  assert.equal(decide(passed, 'pass'), passed)
  assert.equal(decide(game, 'confirm'), game)
  const confirmed = decide(passed, 'confirm', () => 0)
  assert.equal(confirmed.match.turn, 1)
  assert.deepEqual(undoKeep(confirmed).draws[0], passed.draws[0])
})

test('el sorteo de extremos izquierdos agota los EI principales antes de recurrir a secundarios', () => {
  const count = keepCatalog.filter(p => p.type === 'activo' && p.position === 'EI').length
  let game = orderedGame(setup('current', false, count + 1), () => .99999)
  const advance = () => {
    game = decide(decide(game, 'keep'), 'confirm', () => .99999)
  }
  const start = fieldSlots().findIndex(([id]) => id === 'EI') * game.match.players.length
  for (let i = 0; i < start; i++) advance()
  assert.equal(turnAt(game).slot[0], 'EI')
  for (let i = 0; i <= count; i++) {
    const draw = game.draws[game.match.turn]
    const first = footballer(game, draw.first)
    const second = footballer(game, draw.second)
    assert.equal(first.position === 'EI', i < count)
    assert.equal(second.position === 'EI', i < count - 1)
    assert.ok(compatible(first, 'EI') && compatible(second, 'EI'))
    advance()
  }
})

test('las dos reglas de duplicados son independientes y nunca se repite el jugador en un equipo', () => {
  for (const repeats of [false, true]) for (const versions of [false, true]) {
    const game = orderedGame({ ...setup(), repeats, versions }, () => 0)
    const next = decide(decide(game, 'keep'), 'confirm', () => 0)
    const available = candidates(next)
    assert.equal(available.some(p => p.id === game.draws[0].first), repeats)
    assert.equal(available.some(p => p.playerId === 'courtois' && p.type === 'retro'), versions)
    const other = decide(decide(next, 'keep'), 'confirm', () => 0)
    assert.ok(!candidates(other).some(p => p.playerId === 'courtois'))
  }
})

test('si faltan opciones se amplía la lista sin perder las decisiones', () => {
  const game = setup('current')
  const keepers = candidates(game).length
  const short = setup('current', false, keepers)
  short.match.stage = 'draft'
  let blocked = openTurn(short, () => 0)
  for (let i = 0; i < keepers - 1; i++) blocked = decide(decide(blocked, 'keep'), 'confirm', () => 0)
  assert.equal(blocked.match.turn, keepers - 1)
  assert.equal(candidates(blocked).length, 1)
  assert.equal(blocked.draws.length, blocked.match.turn)
  assert.equal(addFootballer(blocked, 'Courtois', 'POR', false), blocked)
  const extended = addFootballer(blocked, 'Portero extra', 'POR', false)
  assert.ok(validDraw(extended))
  assert.deepEqual(extended.match, blocked.match)
  assert.deepEqual(extended.draws.slice(0, -1), blocked.draws)
})

for (const mode of ['current', 'mixed', 'legends'] as const) for (const fiveAside of [false, true]) {
  test('partida completa ' + mode + ' · ' + (fiveAside ? '5' : '11'), () => {
    let game = startKeep(setup(mode, fiveAside, 3), () => .4)
    const slots = fieldSlots(fiveAside)
    const total = slots.length * 3
    const ids = new Set<string>()
    const expected = slots.map(([id]) => id).sort()
    assert.equal(new Set(game.positionOrders!.map(order => order[0])).size, 3)
    for (const order of game.positionOrders!) assert.deepEqual([...order].sort(), expected)
    const restored = restoreKeep(JSON.parse(JSON.stringify(game)))
    assert.deepEqual(restored.positionOrders, game.positionOrders)
    assert.deepEqual(restored.draws, game.draws)
    for (let i = 0; i < total; i++) {
      assert.equal(game.match.stage, 'draft')
      const { slot, player } = turnAt(game)
      assert.equal(slot[0], game.positionOrders![i % 3][Math.floor(i / 3)])
      assert.equal(player.id, String(i % 3))
      assert.ok(validDraw(game))
      const draw = game.draws[i]
      for (const id of [draw.first, draw.second]) {
        const p = footballer(game, id)
        assert.ok(compatible(p, slot[0], fiveAside))
        if (!fiveAside) {
          assert.equal(p.position, slot[0].startsWith('DFC') ? 'DFC' : slot[0])
        } else {
          assert.ok(compatible({ ...p, secondaryPositions: [] }, slot[0], true))
        }
        assert.ok(mode === 'mixed' || (mode === 'current' ? p.type === 'activo' : p.isLegend))
      }
      game = decide(game, i % 2 ? 'pass' : 'keep')
      const chosen = footballer(game, selectedId(game.draws[i]))
      assert.ok(!ids.has(chosen.playerId))
      ids.add(chosen.playerId)
      game = decide(game, 'confirm', () => .4)
    }
    assert.equal(game.match.stage, 'ready')
    assert.equal(game.draws.length, total)
    for (const player of game.match.players) assert.deepEqual(Object.keys(player.lineup).sort(), expected)
    let debate = startDebate(game.match)
    for (const [slot] of slots) {
      debate = setWinner(debate, slot, String(debate.comparison % 2))
      debate = nextPosition(debate, false)
    }
    assert.equal(debate.stage, 'final')
    assert.equal(finalRanking(debate).reduce((sum, p) => sum + p.points, 0), slots.length)
    const corrected = setWinner(debate, 'POR', '2', 0, false)
    assert.equal(finalRanking(corrected).filter(row => row.place === 1).length, 2)
    assert.equal(corrected.stage, 'final')
    assert.equal(corrected.tiebreaks.length, 0)
  })
}
