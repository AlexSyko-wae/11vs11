import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  account, addLots, adjudicate, advanceAuctionDebate, applySelection, availableLots, bid, bidMaximum, blindClue, controlSale, currentBidder, drawableLots, leader, moveDestinations, movePurchase,
  newAuction, nextBid, openSale, parseLots, placePurchase, remainingSkips, revealNextClue, seedAuctionCatalog, skipAuction, skipTurn, startAuctionDebate, startMarket, toggleWithdrawal, undoPurchase, visibleClueCount, voteAuction,
} from '../src/auction'
import { finalRanking, positions, type Position } from '../src/game'

function market(count = 44, names = ['Ana', 'Luis', 'Pedro', 'Sara'], random = () => 0.999) {
  let game = newAuction()
  game.lots = []
  game.players = names.map(name => ({ id: name, name, lineup: {} }))
  let index = 0
  game = addLots(game, Array.from({ length: count }, (_, i) => 'Futbolista ' + (i + 1)), () => String(index++))
  return startMarket(game, random)
}

test('cada ficha del catálogo tiene cuatro pistas distintas y una referencia a su selección', () => {
  const seen = new Set<string>()
  for (const lot of newAuction().lots) {
    const clue = blindClue(lot)
    assert.equal(new Set(clue.hints).size, 4, lot.name)
    const hints = clue.hints.join(' ')
    const sequence = [lot.profile!.type, clue.position, hints].join('|')
    assert.ok(!seen.has(sequence), lot.name)
    seen.add(sequence)
    assert.match(hints, /Representó a /, lot.name)
    assert.ok(!hints.includes(lot.profile!.name), lot.name)
    const profile = lot.profile!
    if (profile.type === 'retro') {
      assert.doesNotMatch(hints, /Juega en /, lot.name)
      if (profile.season?.includes('/')) {
        assert.equal(clue.hints[2], 'En esa temporada jugaba en ' + profile.team + '.', lot.name)
      } else {
        assert.match(clue.hints[2]!, /Copa del Mundo|Eurocopa/, lot.name)
        assert.ok(clue.hints[3]!.includes(profile.team!), lot.name)
      }
    }
    if (profile.type === 'activo' && profile.team) {
      assert.ok(clue.hints.some(hint => hint.startsWith('Juega en ' + profile.team + ' ')), lot.name)
    }
  }
  const custom = blindClue({ id: 'manual', name: 'Ángel Ruiz' })
  assert.deepEqual(custom.hints, ['Su nombre empieza por Á', 'Su nombre tiene 9 letras', 'Su nombre termina en Z', 'Su nombre tiene 2 palabras'])
})

test('las pistas distinguen el club actual de los anteriores y la versión retro de cada jugador', () => {
  const lots = newAuction().lots
  const hints = (name: string) => blindClue(lots.find(lot => lot.name === name)!).hints
  assert.deepEqual(hints('Ferran Torres').slice(0, 2), hints('Gabriel Jesus').slice(0, 2))
  assert.equal(hints('Ferran Torres')[2], 'Antes jugó en Barcelona.')
  assert.match(hints('Ferran Torres')[3]!, /Juega en Paris Saint-Germain.*España/)
  assert.notEqual(hints('Ferran Torres')[2], hints('Gabriel Jesus')[2])
  const keylor = lots.find(lot => lot.name === 'Keylor Navas (Real Madrid 2015/16)')!
  assert.notDeepEqual(blindClue(keylor).hints.slice(0, 2), blindClue(keylor, 1).hints.slice(0, 2))
  assert.match(blindClue(keylor).hints[3]!, /penales en Milán/)
  assert.match(hints('Kylian Mbappé (Francia 2018)')[3]!, /19 años/)
  assert.match(hints('Kylian Mbappé (Francia 2022)')[3]!, /tres goles/)
})

test('la subasta a ciegas revela una pista por vez hasta un máximo de cuatro', () => {
  const normal = openSale(market(), '0', 0)
  assert.equal(revealNextClue(normal, 1), normal)
  const game = market()
  const blind = openSale({ ...game, settings: { ...game.settings, blind: true } }, '0', 0)
  const timed = { ...blind, sale: { ...blind.sale!, openingRound: undefined, deadline: 30000 } }
  assert.equal(revealNextClue(timed, 30000), timed)
  assert.equal(visibleClueCount(blind.sale!), 0)
  let revealed: typeof normal = blind
  for (const count of [1, 2, 3, 4]) {
    revealed = revealNextClue(revealed, count)
    assert.equal(visibleClueCount(revealed.sale!), count)
  }
  assert.equal(revealNextClue(revealed, 5), revealed)
  const next = openSale(adjudicate(skipAuction(revealed), 6), '1', 7)
  assert.equal(visibleClueCount(next.sale!), 0)
  assert.equal(visibleClueCount(normal.sale!), 1)
  assert.equal(visibleClueCount({ ...normal.sale!, secondClue: true }), 2)
})

test('la selección aplicada controla los próximos sorteos y se conserva al crear otra subasta', () => {
  const game = market(3)
  const draft = { ...game, pendingExclusions: ['0', '1'] }
  assert.equal(drawableLots(draft).length, 3)
  const selected = applySelection(draft)
  assert.deepEqual(drawableLots(selected).map(lot => lot.id), ['2'])
  assert.equal(openSale(selected, '0', 0), selected)
  const active = openSale(selected, '2', 0)
  const restored = applySelection({ ...active, pendingExclusions: ['1'] })
  assert.equal(restored.sale, active.sale)
  assert.ok(drawableLots(controlSale(skipAuction(restored), 'cancel', 0)).some(lot => lot.id === '0'))

  const setup = newAuction()
  const id = setup.lots.find(lot => lot.name === 'Courtois')!.id
  const started = startMarket({ ...setup, players: game.players, pendingExclusions: [id] })
  assert.equal(started.stage, 'market')
  const next = newAuction(undefined, started.excludedLots)
  assert.ok(!availableLots(next).some(lot => lot.id === id))
})

test('carga el catálogo con sus posiciones y actualiza un guardado sin duplicar lotes', () => {
  const fresh = newAuction()
  assert.equal(fresh.lots.length, 641)
  assert.equal(fresh.lots.find(lot => lot.name === 'Courtois')?.profile?.position, 'POR')
  const retro = fresh.lots.find(lot => lot.name === 'Cristiano Ronaldo (Manchester United 2007/08)')!
  assert.deepEqual(retro.profile?.secondaryPositions, ['EI', 'DC'])
  const saved = seedAuctionCatalog({
    ...market(1), catalogSeeded: undefined, lots: [{ id: 'kept', name: 'Courtois', unsold: true }],
  })
  assert.equal(saved.lots.length, 641)
  assert.equal(saved.lots[0].id, 'kept')
  assert.equal(saved.lots[0].unsold, true)
  assert.equal(seedAuctionCatalog(saved), saved)
})

test('el modo mixto reúne a los actuales y todas las temporadas retro', () => {
  const fresh = newAuction()
  const current = availableLots(fresh)
  assert.equal(current.length, 163)
  assert.ok(current.every(lot => lot.profile?.type === 'activo'))
  assert.ok(current.some(lot => lot.name === 'Ferran Torres' && lot.profile?.season === '2026/27'))
  const mixed = availableLots({ ...fresh, mode: 'mixed' })
  assert.equal(mixed.length, 372)
  assert.ok(mixed.some(lot => lot.name.includes('Zanetti') && lot.profile?.season === '2009/10'))
  assert.ok(mixed.every(lot => lot.profile?.type === 'activo' || lot.profile?.type === 'retro'))
  assert.ok(mixed.some(lot => lot.name === 'Keylor Navas (Real Madrid 2015/16)' && lot.profile?.position === 'POR'))
})

test('la subasta de leyendas incluye figuras activas y retiradas sin repetir versiones', () => {
  const fresh = newAuction()
  const legends = availableLots({ ...fresh, mode: 'legends' })
  assert.equal(legends.length, 292)
  assert.equal(new Set(legends.map(lot => lot.profile?.playerId)).size, legends.length)
  assert.ok(legends.every(lot => lot.profile?.type !== 'retro'))
  for (const name of ['Lionel Messi', 'Cristiano Ronaldo', 'Neymar', 'Robert Lewandowski', 'Son Heung-min', 'Ángel Di María']) {
    assert.equal(legends.find(lot => lot.name === name)?.profile?.type, 'activo')
  }
  for (const name of ['Rafael Márquez', 'Cuauhtémoc Blanco', 'Alessandro Del Piero', 'Ruud Gullit']) {
    assert.equal(legends.find(lot => lot.name === name)?.profile?.type, 'retirado')
  }
  assert.equal(legends.some(lot => lot.name === 'Pablo Barrios'), false)
  const mode = { ...fresh, mode: 'legends' as const }
  const old = { ...mode, legendsCatalogSeeded: undefined, lots: mode.lots
    .filter(lot => lot.name === 'Ángel Di María' || (!lot.profile?.legendOnly && lot.name !== 'Pelé'))
    .map(lot => lot.name === 'Ángel Di María' ? { ...lot, profile: { ...lot.profile!, type: 'retirado', legendOnly: false } } : lot) }
  const updated = seedAuctionCatalog(old)
  assert.equal(availableLots(updated).length, legends.length - 1)
  assert.ok(!updated.lots.some(lot => lot.name === 'Pelé'))
  assert.equal(updated.lots.find(lot => lot.name === 'Ángel Di María')?.profile?.type, 'activo')
  assert.equal(seedAuctionCatalog(updated), updated)
})

test('incorpora las temporadas ampliadas a un guardado previo sin restaurar fichas borradas', () => {
  const game = market(1)
  const old = { ...game, retroCatalogSeeded: undefined, mode: 'mixed' as const, retroSeason: '2012/13' }
  const seeded = seedAuctionCatalog(old)
  assert.equal(seeded.lots.length, 56)
  assert.equal(seeded.lots[0], game.lots[0])
  assert.ok(availableLots(seeded).some(lot => lot.name === 'Marco Reus (Borussia Dortmund 2012/13)'))
  assert.ok(availableLots(seeded).some(lot => lot.name.includes('2015/16')))
  assert.equal(seedAuctionCatalog(seeded), seeded)
})

test('agrega solo las fichas recientes a partidas guardadas y conserva la ficha actual', () => {
  const game = newAuction()
  const active = availableLots(game).find(lot => lot.name === 'Lamine Yamal')!
  const old = { ...game, lots: [active], recentRetroCatalogSeeded: undefined }
  const loaded = seedAuctionCatalog(old)
  assert.equal(loaded.lots.length, 45)
  assert.deepEqual(availableLots(loaded), [active])
  const versions = availableLots({ ...loaded, mode: 'mixed' }).filter(lot => lot.profile?.playerId === active.profile?.playerId)
  assert.deepEqual(versions.map(lot => lot.name), ['Lamine Yamal', 'Lamine Yamal (Barcelona 2024/25)', 'Lamine Yamal (Barcelona 2025/26)'])
  assert.equal(new Set(versions.map(lot => lot.id)).size, 3)
  assert.equal(seedAuctionCatalog(loaded), loaded)
})

test('sortea según los huecos de todos y permite pujar por una posición secundaria disponible', () => {
  const base = market(1, ['Ana', 'Luis'])
  const pick = { name: 'Fichaje', source: '', round: 1 }
  const lineupUnless = (vacancies: Position[]) => Object.fromEntries(
    positions.filter(([position]) => !vacancies.includes(position)).map(([position]) => [position, pick]),
  )
  const profile = newAuction().lots[0].profile!
  const game = {
    ...base,
    players: [
      { ...base.players[0], lineup: lineupUnless(['POR']) },
      { ...base.players[1], lineup: lineupUnless(['ED', 'LI']) },
    ],
    lots: [
      { id: 'mc', name: 'Medio', profile: { ...profile, position: 'MC', secondaryPositions: [] } },
      { id: 'mc-ed', name: 'Medio y extremo', profile: { ...profile, position: 'MC', secondaryPositions: ['ED'] } },
      { id: 'por', name: 'Portero', profile },
      { id: 'manual', name: 'Futbolista sin ficha' },
    ],
  }
  assert.deepEqual(drawableLots(game).map(lot => lot.id), ['mc-ed', 'por', 'manual'])
  assert.equal(openSale(game, 'mc', 0), game)
  let sale = openSale(game, 'mc-ed', 0)
  assert.equal(currentBidder(sale, sale.sale!)?.id, 'Luis')
  assert.equal(bid(sale, 'Ana', 5, 1), sale)
  sale = bid(sale, 'Luis', 5, 1)
  assert.equal(movePurchase(sale, 'Luis', 'LD', 'ED'), sale)
  sale = adjudicate(controlSale(sale, 'finish', 2), 2)
  assert.equal(placePurchase(sale, 'LI'), sale)
  sale = placePurchase(sale, 'ED')
  assert.deepEqual(drawableLots(sale).map(lot => lot.id), ['por', 'manual'])
})

test('al reorganizar a Xavi, valida su posición y la del futbolista intercambiado', () => {
  const game = market(1, ['Ana', 'Luis'])
  const catalog = newAuction().lots
  const xavi = catalog.find(lot => lot.name === 'Xavi Hernández (Barcelona 2010/11)')!
  const kante = catalog.find(lot => lot.profile?.id === 'n-golo-kante-2015-16-leicester-city')!
  const kaka = catalog.find(lot => lot.name === 'Kaká')!
  game.lots = [xavi, kante, kaka]
  const lineup = { MCD: xavi, MC: kante, MCO: kaka } as const
  for (const [position, lot] of Object.entries(lineup)) {
    game.players[0].lineup[position as Position] = { name: lot.name, source: '', round: 1 }
    game.purchases.push({ playerId: 'Ana', lotId: lot.id, amount: 5, position: position as Position })
  }
  assert.deepEqual(moveDestinations(game, game.players[0], 'MCD'), ['MC'])
  assert.equal(movePurchase(game, 'Ana', 'MCD', 'DC'), game)
  assert.equal(movePurchase(game, 'Ana', 'MCD', 'MCO'), game)
  const moved = movePurchase(game, 'Ana', 'MCD', 'MC')
  assert.equal(moved.players[0].lineup.MC?.name, xavi.name)
  assert.equal(moved.players[0].lineup.MCD?.name, kante.name)
  assert.equal(moved.purchases[0].position, 'MC')
})

test('presupuesto reservado, pujas, prórroga, pausa y compra confirmada', () => {
  const setup = newAuction()
  assert.equal(startMarket(setup), setup)
  let game = market()
  game.settings = { ...game.settings, opening: 5, increment: 5 }
  game = openSale(game, '0', 0)
  assert.equal(account(game, 'Ana').maximum, 450)
  assert.equal(bidMaximum(game, 'Ana'), 50)
  assert.equal(bid(game, 'Ana', 451, 2000), game)
  game = bid(game, 'Ana', 30, 1000)
  game = bid(game, 'Luis', 20, 1000)
  game = bid(game, 'Pedro', 15, 1000)
  game = bid(game, 'Sara', 10, 1000)
  assert.equal(game.sale?.deadline, 31000)
  game = bid(game, 'Luis', 35, 29000)
  assert.equal(game.sale?.deadline, 34000)
  assert.equal(account(game, 'Ana').remaining, 500)
  assert.equal(bid(game, 'Luis', 40, 30000), game)
  assert.equal(bid(game, 'Pedro', 39, 30000), game)
  game = controlSale(game, 'pause', 31000)
  assert.equal(game.sale?.paused, 3000)
  game = controlSale(game, 'resume', 42000)
  game = controlSale(game, 'extend', 42000)
  assert.equal(game.sale?.deadline, 55000)
  assert.equal(adjudicate(game, 54999), game)
  assert.equal(bid(game, 'Pedro', 40, 55000), game)
  game = adjudicate(game, 55000)
  assert.equal(account(game, 'Luis').remaining, 465)
  assert.equal(account(game, 'Luis').slots, 10)
  assert.ok(!availableLots(game).some(lot => lot.id === '0'))
  game = placePurchase(game, 'POR')
  assert.equal(game.players[1].lineup.POR?.price, 35)
  game = movePurchase(game, 'Luis', 'POR', 'DC')
  assert.equal(game.purchases[0].position, 'DC')
  assert.equal(account(game, 'Luis').remaining, 465)
  game = undoPurchase(game)
  assert.equal(account(game, 'Luis').remaining, 500)
  assert.equal(game.players[1].lineup.DC, undefined)
  assert.ok(availableLots(game).some(lot => lot.id === '0'))
})

test('antes de la primera oferta se puede pasar por adelantado sin cambiar el turno actual', () => {
  const game = openSale(market(1, ['Ana', 'Luis', 'Sara']), '0', 0)
  const passed = skipTurn(game, 'Luis', 1)
  assert.equal(currentBidder(passed, passed.sale!)?.id, 'Ana')
  assert.equal(remainingSkips(passed, 'Luis'), 4)
  assert.equal(remainingSkips(passed, 'Ana'), 5)
  assert.equal(remainingSkips(passed), 5)
  assert.equal(skipTurn(passed, 'Luis', 2), passed)
  const offered = bid(passed, 'Ana', 15, 3)
  assert.equal(currentBidder(offered, offered.sale!)?.id, 'Sara')
  assert.equal(bid(offered, 'Luis', 10, 4), offered)
  const complete = bid(offered, 'Sara', 5, 4)
  assert.equal(currentBidder(complete, complete.sale!)?.id, 'Sara')
  assert.equal(toggleWithdrawal(complete, 'Luis', 5), complete)
})

test('los pases personales se descuentan por participante y admiten cinco turnos seguidos', () => {
  let game = market(6, ['Ana', 'Luis'])
  for (let i = 0; i < 5; i++) {
    game = openSale(game, String(i), 0)
    const first = currentBidder(game, game.sale!)!
    const second = game.players.find(p => p !== first)!
    assert.equal(remainingSkips(game, first.id), 5 - i)
    game = skipTurn(game, first.id, 0)
    assert.equal(skipTurn(game, first.id, 0), game)
    assert.equal(currentBidder(game, game.sale!)?.id, second.id)
    game = skipTurn(game, second.id, 0)
    assert.equal(game.sale?.phase, 'closed')
    assert.equal(leader(game.sale!), undefined)
    game = adjudicate(game, 1)
    assert.equal(game.lots[i].unsold, true)
    assert.equal(remainingSkips(game), 5)
    assert.equal(game.purchases.length, 0)
    game = seedAuctionCatalog(JSON.parse(JSON.stringify(game)))
  }
  game = openSale(game, '5', 0)
  assert.equal(remainingSkips(game, 'Ana'), 0)
  assert.equal(skipTurn(game, 'Luis', 1), game)
  assert.equal(controlSale(game, 'cancel', 1), game)
  assert.equal(bid(game, 'Luis', 5, 1).sale?.bids.length, 1)
})

test('el pase grupal sustituye a los personales del lote y se bloquea después de una oferta', () => {
  const base = market(2, ['Ana', 'Luis'])
  const game = openSale({ ...base, settings: { ...base.settings, groupSkips: 1, personalSkips: 2 } }, '0', 0)
  const passed = skipTurn(game, 'Ana', 1)
  assert.equal(remainingSkips(passed, 'Ana'), 1)
  const skipped = skipAuction(passed)
  assert.equal(skipped.sale?.phase, 'closed')
  assert.equal(remainingSkips(skipped), 0)
  assert.equal(remainingSkips(skipped, 'Ana'), 2)
  assert.equal(skipAuction(skipped), skipped)
  const next = openSale(adjudicate(skipped, 2), '1', 3)
  assert.equal(skipAuction(next), next)
  const offered = bid(next, 'Luis', 10, 4)
  assert.equal(skipAuction(offered), offered)
  const closed = skipTurn(offered, 'Ana', 5)
  assert.equal(closed.sale?.phase, 'closed')
  assert.equal(leader(closed.sale!)?.playerId, 'Luis')
  assert.equal(remainingSkips(closed, 'Ana'), 1)
  assert.equal(remainingSkips(closed, 'Luis'), 2)
})

test('todos pujan antes de retirarse y el tope solo se aplica en la primera vuelta', () => {
  assert.equal(market(2, ['Ana']).stage, 'setup')
  let game = openSale(market(2, ['Ana', 'Luis']), '0', 0)
  assert.equal(bid(game, 'Ana', 100, 1), game)
  game = bid(game, 'Ana', 50, 1)
  assert.equal(bid(game, 'Ana', 25, 2), game)
  assert.equal(bid(game, 'Luis', 51, 2), game)
  assert.equal(toggleWithdrawal(game, 'Ana', 2), game)
  assert.equal(toggleWithdrawal(game, 'Luis', 2), game)
  assert.equal(controlSale(game, 'finish', 2), game)
  assert.equal(adjudicate(game, 99999), game)
  assert.equal(game.sale?.deadline, null)
  game = seedAuctionCatalog(JSON.parse(JSON.stringify(game)))
  assert.equal(currentBidder(game, game.sale!)?.id, 'Luis')
  assert.equal(game.sale?.bids.length, 1)
  game = bid(game, 'Luis', 5, 2)
  assert.equal(leader(game.sale!)?.amount, 50)
  assert.equal(nextBid(game, game.sale!), 51)
  assert.equal(bid(game, 'Luis', 50, 3), game)
  assert.equal(bidMaximum(game, 'Luis'), 490)
  game = bid(game, 'Luis', 100, 3)
  assert.equal(leader(game.sale!)?.amount, 100)
  assert.equal(bid(game, 'Ana', 491, 3), game)
  game = toggleWithdrawal(game, 'Ana', 3)
  assert.equal(game.sale?.phase, 'closed')
  assert.equal(bid(game, 'Ana', 26, 4), game)
  assert.equal(account(game, 'Luis').remaining, 500)
  game = placePurchase(adjudicate(game, 4), 'POR')
  assert.equal(account(game, 'Luis').remaining, 400)
  game = openSale(game, '1', 5)
  game.settings.bidLimit = 40
  assert.equal(bid(game, 'Luis', 41, 6), game)
  game = bid(game, 'Luis', 40, 6)
  assert.equal(game.sale?.phase, 'open')
  game = bid(game, 'Ana', 40, 7)
  assert.equal(game.sale?.phase, 'open')
  assert.equal(leader(game.sale!)?.playerId, 'Luis')
  game = bid(game, 'Ana', 150, 8)
  assert.equal(leader(game.sale!)?.amount, 150)
})

test('el saldo disponible puede limitar la oferta por debajo del máximo configurado', () => {
  const game = market(1, ['Ana', 'Luis'])
  game.settings.budget = 25
  const sale = openSale(game, '0', 0)
  assert.equal(bidMaximum(sale, 'Ana'), 15)
  assert.equal(bid(sale, 'Ana', 16, 1), sale)
  const first = bid(sale, 'Ana', 15, 1)
  assert.equal(first.sale?.phase, 'open')
  const result = bid(first, 'Luis', 1, 2)
  assert.equal(result.sale?.phase, 'closed')
  assert.equal(leader(result.sale!)?.playerId, 'Ana')
})

test('sortea el orden una vez, avanza los turnos y rota quién abre el siguiente lote', () => {
  let game = market(2, ['Ana', 'Luis', 'Sara'], () => 0)
  assert.deepEqual(game.players.map(player => player.id), ['Luis', 'Sara', 'Ana'])
  assert.equal(startMarket(game, () => 0), game)
  game = openSale(game, '0', 0)
  assert.equal(currentBidder(game, game.sale!)?.id, 'Luis')
  assert.equal(bid(game, 'Sara', 2, 1), game)
  game = bid(game, 'Luis', 2, 1)
  assert.equal(currentBidder(game, game.sale!)?.id, 'Sara')
  game = bid(game, 'Sara', 1, 2)
  assert.equal(currentBidder(game, game.sale!)?.id, 'Ana')
  game = bid(game, 'Ana', 3, 3)
  assert.equal(currentBidder(game, game.sale!)?.id, 'Luis')
  game = placePurchase(adjudicate(controlSale(game, 'finish', 4), 4), 'POR')
  game = openSale(game, '1', 5)
  assert.equal(currentBidder(game, game.sale!)?.id, 'Sara')
})

test('acepta una primera oferta libre e ignora los precios de salida guardados', () => {
  const base = market(1, ['Ana', 'Luis'])
  const lot = { ...base.lots[0], name: 'Cristiano 2008 Prime', opening: 20 }
  const game = openSale({ ...base, lots: [lot] }, '0', 0)
  assert.equal(nextBid(game, game.sale!), 1)
  const saved = { ...game, sale: { ...game.sale!, opening: 45 } }
  assert.equal(bid(saved, 'Ana', 0, 1), saved)
  const withBid = bid(saved, 'Ana', 1, 1)
  assert.equal(withBid.sale?.bids[0].amount, 1)
  assert.equal(nextBid(withBid, withBid.sale!), 1)
  const round = bid(withBid, 'Luis', 1, 2)
  assert.equal(nextBid(round, round.sale!), 2)
})

test('importa listas, deduplica y permite dejar un futbolista sin comprador', () => {
  assert.deepEqual(parseLots('\uFEFF["Pelé", "Ortega"]', true), ['Pelé', 'Ortega'])
  assert.throws(() => parseLots('{"futbolista":"Pelé"}', true))
  let game = addLots({ ...newAuction(), lots: [] }, ['Pelé', 'pele', 'Ortega'])
  assert.equal(game.lots.length, 2)
  game = openSale(market(), '0', 0)
  game = controlSale(skipAuction(game), 'cancel', 1)
  assert.ok(availableLots(game).some(lot => lot.id === '0'))
  game = openSale(game, '0', 0)
  assert.equal(controlSale(game, 'finish', 1), game)
  game = adjudicate({ ...game, sale: { ...game.sale!, openingRound: undefined, phase: 'closed' } }, 1)
  assert.equal(game.lots[0].unsold, true)
  assert.equal(game.purchases.length, 0)
})

test('completa cuatro onces, bloquea plantillas llenas y termina con empate tras once posiciones', () => {
  let game = market()
  for (const player of game.players) {
    for (const [position] of positions) {
      game = openSale(game, String(game.purchases.length), 0)
      while (game.sale?.openingRound) {
        const bidder = currentBidder(game, game.sale)!
        game = bid(game, bidder.id, bidder.id === player.id ? 5 : 1, 0)
      }
      game = adjudicate(controlSale(game, 'finish', 0), 0)
      game = placePurchase(game, position)
    }
    assert.equal(account(game, player.id).maximum, 0)
  }
  assert.equal(game.stage, 'ready')
  game = undoPurchase(game)
  assert.equal(game.stage, 'market')
  game = openSale(game, '43', 0)
  assert.equal(bid(game, 'Ana', 5, 0), game)
  game = placePurchase(adjudicate(controlSale(bid(game, 'Sara', 5, 0), 'finish', 0), 0), 'ED')
  game = startAuctionDebate(game)
  assert.equal(game.debate?.comparison, 0)
  for (const [index, [position]] of positions.entries()) {
    game = voteAuction(game, position, game.players[index % 4].id)
    game = advanceAuctionDebate(game)
  }
  assert.equal(game.stage, 'final')
  assert.deepEqual(finalRanking(game.debate!).map(row => row.place), [1, 1, 1, 4])
})

