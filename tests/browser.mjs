import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
try {
  await server.listen()
  const browser = await chromium.launch(process.env.BROWSER_PATH
    ? { executablePath: process.env.BROWSER_PATH, headless: true }
    : { channel: 'msedge', headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'no-preference' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    await page.goto(server.resolvedUrls.local[0])
    if (process.env.HOME_SCREENSHOT) await page.screenshot({ path: process.env.HOME_SCREENSHOT })
    assert.equal(await button('Continuar partida', page.getByRole('main')).isDisabled(), true)
    await button('Plantillas').click()
    await page.getByRole('heading', { name: 'Plantillas de clubes' }).waitFor()
    assert.equal(await page.locator('.club-card').count(), 23)
    await page.getByLabel('Buscar club o futbolista').fill('Milán')
    const milan = page.getByRole('list', { name: 'Futbolistas de AC Milan', exact: true })
    await milan.getByRole('listitem').filter({ hasText: 'Mike Maignan' }).getByText('POR', { exact: true }).waitFor()
    await page.getByLabel('Buscar club o futbolista').fill('United')
    const united = page.getByRole('list', { name: 'Futbolistas de Manchester United', exact: true })
    await united.getByRole('listitem').filter({ hasText: 'Bruno Fernandes' }).getByText('MCO', { exact: false }).waitFor()
    await page.getByLabel('Buscar club o futbolista').fill('Como')
    const como = page.getByRole('list', { name: 'Futbolistas de Como 1907' })
    await como.getByText('Nico Paz', { exact: true }).waitFor()
    assert.equal(await como.getByRole('listitem').count(), 27)
    await page.setViewportSize({ width: 375, height: 800 })
    await page.getByLabel('Buscar club o futbolista').fill('Real Madrid')
    for (const name of ['Federico Valverde', 'Arda Güler']) {
      const player = page.getByRole('list', { name: 'Futbolistas de Real Madrid' }).getByRole('listitem').filter({ hasText: name })
      const layout = await player.evaluate(row => {
        const name = row.querySelector('strong').getBoundingClientRect()
        const positions = row.querySelector('small').getBoundingClientRect()
        return { nameWidth: name.width, nameHeight: name.height, nameBottom: name.bottom, positionsTop: positions.top }
      })
      assert.ok(layout.nameWidth > 140 && layout.nameHeight < 28)
      assert.ok(layout.positionsTop >= layout.nameBottom)
    }
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.getByLabel('Buscar club o futbolista').fill('Lamine Yamal')
    await page.getByRole('list', { name: 'Futbolistas de Barcelona' }).getByText('Lamine Yamal').waitFor()
    assert.equal(await page.locator('.club-card').count(), 1)
    await button('Selecciones', page.getByRole('main')).click()
    await page.getByLabel('Buscar selección o futbolista').fill('Mexico')
    const mexico = page.getByRole('list', { name: 'Futbolistas de México' })
    await mexico.getByRole('listitem').filter({ hasText: 'Raúl Rangel' }).getByText('POR', { exact: true }).waitFor()
    await button('Leyendas', page.getByRole('main')).click()
    await page.getByLabel('Buscar club o futbolista').fill('Riquelme')
    await page.getByRole('list', { name: 'Futbolistas de Boca Juniors' }).getByText('Juan Román Riquelme').waitFor()
    await page.getByLabel('Buscar club o futbolista').fill('Henry')
    await page.getByRole('list', { name: 'Futbolistas de Arsenal' }).getByText('Thierry Henry').waitFor()
    assert.equal(await page.locator('.club-card').filter({ hasText: 'Arsenal' }).getByTitle('Número en el catálogo').innerText(), '21')
    await page.getByLabel('Buscar club o futbolista').fill('Cristiano Ronaldo')
    await page.getByRole('list', { name: 'Futbolistas de Real Madrid' }).getByText('En activo', { exact: false }).waitFor()
    await button('Solo retiradas', page.getByRole('main')).click()
    await page.getByText('No hay clubes ni futbolistas con ese nombre.').waitFor()
    await page.getByLabel('Buscar club o futbolista').fill('Iker Casillas')
    await page.getByRole('list', { name: 'Futbolistas de Real Madrid' }).getByText('Iker Casillas').waitFor()
    await button('Inicio', page.getByRole('navigation')).click()
    await button('Configuración', page.getByRole('main')).click()
    const selections = page.getByRole('region', { name: 'Selecciones' })
    const clubs = page.getByRole('region', { name: 'Clubes' })
    assert.equal(await clubs.getByRole('checkbox').count(), 23)
    assert.equal(await selections.getByRole('checkbox').count(), 20)
    assert.equal(await page.getByRole('button', { name: /Agregar .* del top 20/ }).count(), 0)
    await page.getByLabel('Nombres de selecciones').fill('Costa Rica')
    await button('Agregar selecciones').click()
    await button('Editar Costa Rica', selections).click()
    await page.getByLabel('Nuevo nombre').fill('Ecuador')
    await button('Guardar nombre', selections).click()
    await page.getByLabel('Incluir Ecuador en la ruleta').uncheck()
    await button('Eliminar AC Milan', clubs).click()
    assert.equal(await page.getByLabel('Incluir Flamengo en la ruleta').isChecked(), true)
    await page.reload()
    await button('Configuración', page.getByRole('navigation')).click()
    assert.equal(await page.getByLabel('Incluir Ecuador en la ruleta').isChecked(), false)
    assert.equal(await button('Eliminar AC Milan', clubs).count(), 0)
    await button('Inicio', page.getByRole('navigation')).click()
    await button('Nueva partida', page.getByRole('main')).click()
    await button('Empezar partida', page.getByRole('dialog')).click()
    await page.setViewportSize({ width: 320, height: 800 })
    const addButton = await button('Agregar').evaluate(element => {
      const range = document.createRange()
      range.selectNodeContents(element.lastChild)
      return { textLines: range.getClientRects().length, height: element.getBoundingClientRect().height }
    })
    assert.equal(addButton.textLines, 1)
    assert.ok(addButton.height < 56)
    await page.setViewportSize({ width: 1920, height: 1080 })
    assert.equal(await button('Sortear orden').isDisabled(), true)
    for (const name of ['Luciano', 'Carlos']) {
      await page.getByLabel('Nombre del participante').fill(name)
      await button('Agregar').click()
      if (name === 'Luciano') assert.equal(await button('Sortear orden').isDisabled(), true)
    }
    await button('Sortear orden').click()
    const order = page.getByRole('list', { name: 'Orden sorteado' }).locator('strong')
    await order.first().waitFor()
    const names = await order.allTextContents()
    assert.deepEqual([...names].sort(), ['Carlos', 'Luciano'])
    const [first, second] = names
    await page.reload()
    await button('Continuar partida', page.getByRole('main')).click()
    assert.deepEqual(await order.allTextContents(), names)
    await button('Confirmar orden').click()
    await button('Iniciar partida').click()

    const slots = ['POR', 'LI', 'DFC-I', 'DFC-D', 'LD', 'MCD', 'MC', 'MCO', 'EI', 'DC', 'ED']
    const keepers = { [first]: 'Thibaut Courtois', [second]: 'Jan Oblak' }
    const draftPick = (name, position) => position === 'POR' ? keepers[name] : name + ' ' + position
    const drawn = new Set()
    let checkedSuggestions = false
    for (let round = 0; round < slots.length; round++) {
      let roundTeam
      const openingIndex = round % names.length
      const roundOrder = [...names.slice(openingIndex), ...names.slice(0, openingIndex)]
      const starter = roundOrder[0]
      for (const name of roundOrder) {
        await page.getByRole('heading', { name: 'Turno de ' + name, exact: true }).waitFor()
        if (round === 0 && name === first) {
          await button('Probar sonido').click()
          await page.waitForFunction(() => {
            const audio = document.querySelector('audio[src$="ruleta-resultado.wav"]')
            return audio && !audio.paused && audio.currentTime > 0.1
          })
          await page.getByRole('button', { name: /Ver opciones disponibles/ }).click()
          assert.equal(await page.getByRole('listitem').filter({ hasText: 'Ecuador' }).count(), 0)
          await button('Editar ruleta').click()
          await page.getByLabel('Incluir Ecuador en la ruleta').check()
          await button('Cerrar', page.getByRole('dialog')).click()
          await page.getByRole('listitem').filter({ hasText: 'Ecuador' }).waitFor()
        }
        if (name === starter) {
          await page.getByText(starter + ' gira y elige primero en esta ronda.', { exact: true }).waitFor()
          await button('Girar ruleta').click()
        }
        else assert.equal(await button('Girar ruleta').count(), 0)
        if (round === 0 && name === first) {
          assert.equal(await button('Girando…').isDisabled(), true)
          assert.equal(await page.locator('.wheel-disc').evaluate(disc => getComputedStyle(disc).animationDuration), '3.2s')
          await page.waitForFunction(() => {
            const audio = document.querySelector('audio[src$="ruleta-giro.wav"]')
            return audio && !audio.paused && audio.currentTime > 1.8 && audio.duration > 3.7
          })
          assert.equal(await button('Girando…').isDisabled(), true)
          await page.reload()
          await button('Continuar partida', page.getByRole('main')).click()
          await page.emulateMedia({ reducedMotion: 'reduce' })
        }
        const team = page.getByRole('status').filter({ hasText: 'Equipo de la ronda' }).locator('strong')
        await team.waitFor()
        if (name === starter) {
          roundTeam = await team.innerText()
          assert.ok(!drawn.has(roundTeam))
          drawn.add(roundTeam)
        } else {
          if (round === 0) {
            await page.reload()
            await button('Continuar partida', page.getByRole('main')).click()
            await team.waitFor()
          }
          assert.equal(await team.innerText(), roundTeam)
        }
        if (round === 0 && name === first) {
          const result = await page.getByRole('status').innerText()
          await button('Ver onces').click()
          await page.getByRole('dialog').getByLabel('Participante').selectOption({ label: second + ' · 0/11' })
          await button('Volver al turno').click()
          await page.reload()
          await button('Continuar partida', page.getByRole('main')).click()
          assert.equal(await page.getByRole('status').innerText(), result)
          await page.getByRole('button', { name: 'Portero, disponible' }).click()
        } else {
          await page.getByLabel('Posición', { exact: true }).selectOption(slots[round])
        }
        const playerField = page.getByLabel('Futbolista', { exact: true })
        if (!checkedSuggestions && await playerField.getAttribute('role') === 'combobox') {
          await playerField.click()
          const suggestions = page.getByRole('listbox', { name: 'Futbolistas sugeridos' })
          assert.ok(await suggestions.getByRole('option').count() > 0)
          const bounds = await suggestions.boundingBox()
          const confirmBounds = await button('Confirmar elección').boundingBox()
          assert.ok(bounds.height <= 160 && bounds.y >= confirmBounds.y + confirmBounds.height)
          await playerField.press('Escape')
          await suggestions.waitFor({ state: 'hidden' })
          checkedSuggestions = true
        }
        await playerField.fill(draftPick(name, slots[round]))
        await button('Confirmar elección').click()
        if (round === 0 && name === first) {
          await page.reload()
          await button('Continuar partida', page.getByRole('main')).click()
          await page.getByText('Elección guardada').waitFor()
          await page.locator('.pitch').getByText(keepers[first], { exact: true }).waitFor()
          await page.locator('.pitch .pitch-portrait').evaluate(img => img.decode())
          await button('Deshacer elección').click()
          await team.waitFor()
          assert.equal(await team.innerText(), roundTeam)
          await page.getByRole('button', { name: 'Portero, disponible' }).click()
          await playerField.fill(draftPick(name, slots[round]))
          await button('Confirmar elección').click()
          await page.getByText('Elección guardada').waitFor()
        }
        if (name === starter) await button('Siguiente turno').click()
        else if (round !== 10) await button('Siguiente ronda').click()
      }
    }
    await page.getByRole('heading', { name: 'Alineaciones completadas' }).waitFor()
    await button('Deshacer última elección').click()
    await page.getByRole('heading', { name: 'Turno de ' + second, exact: true }).waitFor()
    await page.getByLabel('Futbolista', { exact: true }).fill(second + ' ED')
    await page.getByLabel('Posición', { exact: true }).selectOption('ED')
    await button('Confirmar elección').click()
    await page.getByRole('heading', { name: 'Alineaciones completadas' }).waitFor()
    assert.ok(checkedSuggestions)
    await button('Ver onces').click()
    const lineups = page.getByRole('dialog')
    await lineups.getByLabel('Participante').selectOption({ label: 'Carlos · 11/11' })
    await button('Corregir Carlos DC', lineups).click()
    await lineups.getByLabel('Posición', { exact: true }).selectOption('ED')
    await button('Intercambiar posiciones', lineups).click()
    await button('Corregir Carlos ED', lineups).click()
    assert.equal(await lineups.getByLabel('Posición', { exact: true }).inputValue(), 'DC')
    await lineups.getByLabel('Posición', { exact: true }).selectOption('ED')
    await button('Intercambiar posiciones', lineups).click()
    await button('Cerrar', lineups).click()
    await button('Iniciar debate').click()
    for (let index = 0; index < slots.length; index++) {
      const winner = draftPick(names[index % names.length], slots[index])
      const candidate = page.getByRole('article').filter({ has: page.getByRole('heading', { name: winner, exact: true }) })
      if (index === 0) {
        await page.locator('.candidate-grid .auction-debate-portrait img').last().waitFor()
        const images = page.locator('.candidate-grid .auction-debate-portrait img')
        assert.equal(await images.count(), 2)
        await images.evaluateAll(photos => Promise.all(photos.map(photo => photo.decode())))
      }
      await button('Elegir ganador', candidate).click()
      await candidate.getByText('Ganador de la posición').waitFor()
      await button(index === 10 ? 'Ver resultados finales' : 'Siguiente posición').click()
    }
    await page.getByRole('heading', { name: first, exact: true }).waitFor()
    await button('Revisar resultados').click()
    await page.getByLabel('Corregir ganador de Portero').selectOption({ label: second + ' · ' + keepers[second] })
    await button('Cerrar').click()
    await page.getByRole('heading', { name: second, exact: true }).waitFor()
    await button('Nueva partida', page.getByRole('main')).click()
    await button('Cancelar').click()
    await page.getByRole('heading', { name: second, exact: true }).waitFor()

    const tiedNames = ['Ana', 'Luis', 'Pedro', 'Julia']
    await page.evaluate(({ slots, tiedNames }) => {
      const key = 'once-contra-once:v1'
      const saved = JSON.parse(localStorage.getItem(key))
      const template = saved.game.players[0].lineup
      const players = tiedNames.map((name, i) => ({
        id: String(i),
        name,
        lineup: Object.fromEntries(slots.map(slot => [slot, { ...template[slot], name: name + ' ' + slot }])),
      }))
      saved.game = {
        ...saved.game, stage: 'debate', players, comparison: 10, tiebreaks: [],
        winners: Object.fromEntries(slots.map((slot, i) => [slot, String(i % players.length)])),
      }
      localStorage.setItem(key, JSON.stringify(saved))
    }, { slots, tiedNames })
    await page.reload()
    await button('Continuar partida', page.getByRole('main')).click()
    await button('Iniciar desempate').click()
    for (let i = 0; i < slots.length; i++) {
      await page.getByText(`Desempate 1 · Comparación ${i + 1} de 11`, { exact: true }).waitFor()
      await page.getByText('Desempate por el primer puesto con los onces existentes.').waitFor()
      const candidates = page.getByRole('article')
      assert.equal(await candidates.count(), 2)
      assert.equal(await candidates.filter({ hasText: 'Pedro' }).count(), 0)
      assert.equal(await button('Girar ruleta').count(), 0)
      const winner = tiedNames[i < 7 ? 0 : 1] + ' ' + slots[i]
      await button('Elegir ganador', candidates.filter({ has: page.getByRole('heading', { name: winner, exact: true }) })).click()
      await button(i !== 10 ? 'Siguiente posición' : 'Ver resultados finales').click()
      if (i === 0) {
        await page.reload()
        await button('Continuar partida', page.getByRole('main')).click()
      }
    }
    await page.getByRole('heading', { name: 'Ana', exact: true }).waitFor()
    await page.getByText('3 puntos en el debate inicial · 7 en su último desempate').waitFor()
    assert.match(await page.locator('.ranking li').nth(1).innerText(), /Luis/)
    await button('Revisar resultados').click()
    const history = page.getByRole('dialog')
    await history.getByLabel('Ronda del debate', { exact: true }).selectOption('1')
    assert.equal(await history.getByLabel('Corregir ganador de Portero').locator('option').count(), 2)
    await history.getByLabel('Ronda del debate', { exact: true }).selectOption('0')
    assert.equal(await history.getByLabel('Corregir ganador de Portero').locator('option').count(), 4)
    await button('Cerrar', history).click()
    await button('Nueva partida', page.getByRole('main')).click()
    const newMatch = page.getByRole('dialog', { name: 'Nueva partida' })
    await newMatch.getByRole('radio', { name: /^Todas las leyendas/ }).check()
    await button('Reemplazar partida', newMatch).click()
    await page.getByText('Leyendas · Participantes', { exact: true }).waitFor()
    for (const name of ['Ana', 'Luis']) {
      await page.getByLabel('Nombre del participante').fill(name)
      await button('Agregar').click()
    }
    await button('Sortear orden').click()
    await button('Confirmar orden').click()
    const legendsClubs = page.getByRole('region', { name: 'Clubes' })
    const eligible = await legendsClubs.getByRole('checkbox').all()
    assert.equal(eligible.length, 32)
    for (const checkbox of eligible) {
      if (await checkbox.getAttribute('aria-label') !== 'Incluir Arsenal en la ruleta') await checkbox.uncheck()
    }
    await button('Guardar equipos').click()
    await page.getByText('Equipos guardados.', { exact: true }).waitFor()
    await button('Iniciar partida').click()
    await button('Girar ruleta').click()
    await page.getByRole('status').getByText('Arsenal').waitFor()
    const playerField = page.getByRole('combobox', { name: 'Futbolista' })
    await playerField.fill('cesc fabregas')
    await page.getByRole('option', { name: /Cesc Fàbregas/ }).waitFor()
    await playerField.press('ArrowDown')
    await playerField.press('Enter')
    assert.equal(await playerField.inputValue(), 'Cesc Fàbregas')
    await playerField.fill('thierry')
    await page.getByRole('option', { name: /Thierry Henry/ }).click()
    assert.equal(await playerField.inputValue(), 'Thierry Henry')
    await playerField.fill('Futbolista fuera del catálogo')
    await page.getByText('Sin coincidencias. Puedes registrar el nombre que escribiste.').waitFor()
    await page.getByLabel('Posición', { exact: true }).selectOption('MCO')
    await button('Confirmar elección').click()
    await page.getByText('Elección guardada').waitFor()
    await page.reload()
    await button('Continuar partida', page.getByRole('main')).click()
    await page.getByText('Leyendas · Selección', { exact: true }).waitFor()
    await page.getByText('Futbolista fuera del catálogo', { exact: true }).waitFor()

    await button('Nueva partida', page.getByRole('navigation')).click()
    await newMatch.getByRole('radio', { name: /^Todas las leyendas/ }).check()
    await button('Reemplazar partida', newMatch).click()
    for (const name of ['Ana', 'Luis']) {
      await page.getByLabel('Nombre del participante').fill(name)
      await button('Agregar').click()
    }
    await button('Sortear orden').click()
    await button('Confirmar orden').click()
    assert.equal(await legendsClubs.getByRole('checkbox', { checked: true }).count(), 1)
    assert.equal(await legendsClubs.getByRole('checkbox', { name: 'Incluir Arsenal en la ruleta' }).isChecked(), true)

    await button('Nueva partida', page.getByRole('navigation')).click()
    await button('Reemplazar partida', newMatch).click()
    for (const name of ['Ana', 'Luis']) {
      await page.getByLabel('Nombre del participante').fill(name)
      await button('Agregar').click()
    }
    await button('Sortear orden').click()
    await button('Confirmar orden').click()
    assert.equal(await selections.getByRole('checkbox', { name: 'Incluir Japón en la ruleta' }).isChecked(), true)
    assert.equal(await page.getByRole('button', { name: /Agregar .* del top 20/ }).count(), 0)
    const wheelOptions = await page.getByRole('checkbox', { name: /^Incluir / }).all()
    for (const checkbox of wheelOptions) {
      if (await checkbox.isChecked() && await checkbox.getAttribute('aria-label') !== 'Incluir México en la ruleta') {
        await checkbox.uncheck()
      }
    }
    await button('Iniciar partida').click()
    await button('Girar ruleta').click()
    await page.getByRole('status').getByText('México').waitFor()
    await page.getByRole('button', { name: 'Portero, disponible' }).click()
    const filtered = page.getByRole('listbox', { name: 'Futbolistas sugeridos' })
    assert.equal(await filtered.getByRole('option').count(), 3)
    assert.equal(await filtered.getByRole('option', { name: /Santiago Giménez/ }).count(), 0)
    const mexicoPlayer = page.getByRole('combobox', { name: 'Futbolista' })
    await mexicoPlayer.fill('raul rangel')
    const suggestion = filtered.getByRole('option', { name: /Raúl Rangel/ })
    await suggestion.getByText('POR', { exact: true }).waitFor()
    await suggestion.click()
    assert.equal(await mexicoPlayer.inputValue(), 'Raúl Rangel')
    const mexicoPosition = page.getByLabel('Posición', { exact: true })
    assert.equal(await mexicoPosition.inputValue(), 'POR')
    assert.equal(await mexicoPosition.locator('option[value="DC"]').count(), 0)
    await page.getByRole('button', { name: 'Delantero centro, no compatible' }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Delantero centro, no compatible' }).isDisabled(), true)
    await mexicoPosition.selectOption('')
    await mexicoPlayer.fill('raul rangel')
    assert.equal(await mexicoPosition.inputValue(), 'POR')
    await button('Confirmar elección').click()
    await button('Siguiente turno').click()
    await page.reload()
    await button('Continuar partida', page.getByRole('main')).click()
    await page.getByRole('button', { name: 'Portero, disponible' }).click()
    assert.equal(await filtered.getByRole('option').count(), 2)
    assert.equal(await filtered.getByRole('option', { name: /Raúl Rangel/i }).count(), 0)
    await mexicoPlayer.fill('RAUL RANGEL')
    await page.getByRole('alert').getByText('ya eligió a este futbolista.', { exact: false }).waitFor()
    assert.equal(await button('Confirmar elección').isDisabled(), true)
    await button('Nueva partida', page.getByRole('navigation')).click()
    await newMatch.getByRole('radio', { name: /^Solo retiradas/ }).check()
    await button('Reemplazar partida', newMatch).click()
    for (const name of ['Ana', 'Luis']) {
      await page.getByLabel('Nombre del participante').fill(name)
      await button('Agregar').click()
    }
    await button('Sortear orden').click()
    await button('Confirmar orden').click()
    for (const checkbox of await page.getByRole('checkbox', { name: /^Incluir / }).all()) {
      if (await checkbox.getAttribute('aria-label') !== 'Incluir Real Madrid en la ruleta') await checkbox.uncheck()
    }
    await button('Iniciar partida').click()
    await button('Girar ruleta').click()
    await page.getByRole('status').getByText('Real Madrid').waitFor()
    await page.getByText('Solo retiradas · Selección', { exact: true }).waitFor()
    const legendField = page.getByRole('combobox', { name: 'Futbolista' })
    await legendField.click()
    const suggestedLegends = page.getByRole('listbox', { name: 'Futbolistas sugeridos' })
    assert.equal(await suggestedLegends.getByRole('option', { name: /Cristiano Ronaldo/ }).count(), 0)
    assert.equal(await suggestedLegends.getByRole('option', { name: /Iker Casillas/ }).count(), 1)
    await legendField.fill('CR7')
    await page.getByRole('alert').getByText('Este futbolista sigue en activo.').waitFor()
    assert.equal(await button('Confirmar elección').isDisabled(), true)
    await legendField.fill('Leyenda fuera del catálogo')
    await page.getByLabel('Posición', { exact: true }).selectOption('DC')
    assert.equal(await button('Confirmar elección').isDisabled(), true)
    await page.getByRole('checkbox', { name: 'Confirmo que este futbolista ya se retiró.' }).check()
    await button('Confirmar elección').click()
    await page.getByText('Elección guardada').waitFor()

    await button('Subasta Futbolera', page.getByRole('navigation')).click()
    await page.getByRole('radio', { name: 'Leyendas activas y retiradas', exact: true }).check()
    await page.getByText('Ver futbolistas (292)', { exact: true }).click()
    for (const name of ['Neymar', 'Rafael Márquez']) {
      const row = page.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })
      await row.locator('img').scrollIntoViewIfNeeded()
      await row.locator('img').evaluate(img => img.decode())
    }
    await page.getByText('Ver futbolistas (292)', { exact: true }).click()
    await page.getByRole('radio', { name: 'Actuales + retro', exact: true }).check()
    assert.equal(await page.getByLabel('Temporada retro').count(), 0)
    await page.getByText('Ver futbolistas (372)', { exact: true }).click()
    await page.getByText('Javier Zanetti (Inter 2009/10)', { exact: true }).waitFor()
    await page.getByText('Keylor Navas (Real Madrid 2015/16)', { exact: true }).waitFor()
    await page.getByText('Courtois', { exact: true }).waitFor()
    await page.getByText('Lamine Yamal (Barcelona 2025/26)', { exact: true }).waitFor()
    await page.getByText('Ver futbolistas (372)', { exact: true }).click()
    await page.getByRole('radio', { name: 'Jugadores actuales', exact: true }).check()
    await page.getByText('Ver futbolistas (163)', { exact: true }).click()
    const auctionCatalog = page.getByRole('list', { name: 'Futbolistas de la subasta' })
    const ederson = auctionCatalog.getByRole('checkbox', { name: 'Incluir Ederson en el sorteo', exact: true })
    await ederson.uncheck()
    await button('Aplicar selección').click()
    await page.getByText('162 de 163 seleccionados · Selección aplicada').waitFor()
    const testPhoto = await page.evaluate(() => document.createElement('canvas').toDataURL('image/png').split(',')[1])
    await auctionCatalog.getByLabel('Agregar foto de Pablo Barrios', { exact: true }).setInputFiles({
      name: 'retrato.png', mimeType: 'image/png', buffer: Buffer.from(testPhoto, 'base64'),
    })
    const barriosPhoto = auctionCatalog.getByRole('listitem').filter({ has: page.getByText('Pablo Barrios', { exact: true }) }).locator('img')
    await barriosPhoto.scrollIntoViewIfNeeded()
    await barriosPhoto.evaluate(img => img.decode())
    await page.reload()
    await button('Subasta Futbolera', page.getByRole('navigation')).click()
    await page.getByText('Ver futbolistas (163)', { exact: true }).click()
    assert.equal(await ederson.isChecked(), false)
    await ederson.check()
    await button('Aplicar selección').click()
    await barriosPhoto.scrollIntoViewIfNeeded()
    await barriosPhoto.evaluate(img => img.decode())
    await auctionCatalog.getByRole('listitem').filter({ has: page.getByText('Courtois', { exact: true }) }).getByText('Activo · POR', { exact: true }).waitFor()
    const courtois = auctionCatalog.getByText('Courtois', { exact: true })
    const courtoisPhoto = auctionCatalog.getByRole('listitem').filter({ has: page.getByText('Courtois', { exact: true }) }).locator('img')
    await courtoisPhoto.scrollIntoViewIfNeeded()
    await courtoisPhoto.evaluate(img => img.decode())
    const nameLines = locator => locator.evaluate(name => {
      const range = document.createRange()
      range.selectNodeContents(name)
      return range.getClientRects().length
    })
    assert.equal(await nameLines(courtois), 1)
    await page.setViewportSize({ width: 375, height: 800 })
    assert.equal(await nameLines(courtois), 1)
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.getByText('Ver futbolistas (163)', { exact: true }).click()
    await page.getByLabel('Presupuesto inicial (M€)', { exact: true }).fill('5000')
    const auctionNames = ['Ana', 'Luis']
    for (const name of auctionNames) {
      await page.getByLabel('Nombre del participante').fill(name)
      await button('Agregar').click()
    }
    await page.getByLabel('Importar TXT o JSON').setInputFiles({
      name: 'futbolistas.txt', mimeType: 'text/plain',
      buffer: Buffer.from(['Cristiano 2008 Prime', ...Array.from({ length: 21 }, (_, i) => 'Subastado ' + (i + 1))].join('\n')),
    })
    await page.getByText('Ver futbolistas (185)', { exact: true }).click()
    await auctionCatalog.getByText('Subastado 21', { exact: true }).waitFor()
    await page.getByText('Ver futbolistas (185)', { exact: true }).click()
    await page.getByRole('radio', { name: 'Actuales + retro', exact: true }).check()
    await button('Sortear orden y abrir mercado').click()
    await page.getByRole('heading', { name: 'Mercado de fichajes' }).waitFor()
    const auctionOrder = await page.locator('.auction-balances article').evaluateAll(cards =>
      cards.map(card => card.querySelector('strong').lastChild.textContent.trim()))
    assert.deepEqual([...auctionOrder].sort(), auctionNames)
    const revealed = new Set()
    const occupiedSlots = new Map(auctionOrder.map(name => [name, new Set()]))
    const positionAliases = { 'DFC-I': 'DFC', 'DFC-D': 'DFC', ED: 'MD', EI: 'MI' }
    const currentBidder = page.locator('.auction-turn strong')
    const quickAmounts = [1, 5, 10, 20, 30, 40, 50]
    const expectedPortraits = [
      { name: 'Keylor Navas (Real Madrid 2015/16)', shortName: 'Keylor Navas', season: '2015/16' },
      { name: 'Lamine Yamal', shortName: 'Lamine Yamal', season: '2026/27' },
      { name: 'Pablo Barrios', shortName: 'Pablo Barrios', season: '2026/27' },
      { name: 'Lamine Yamal (Barcelona 2025/26)', shortName: 'Lamine Yamal', season: '2025/26' },
    ]
    for (let lotNumber = 1; lotNumber <= auctionOrder.length * slots.length; lotNumber++) {
        const draw = button('Sortear y abrir subasta')
        const expectedPortrait = expectedPortraits[lotNumber - 1]
        if (expectedPortrait) {
          await draw.evaluate((element, name) => {
            const { lots, purchases } = JSON.parse(localStorage.getItem('once-contra-once:auction:v1'))
            const sold = new Set(purchases.map(purchase => purchase.lotId))
            const eligible = lots.filter(lot => !sold.has(lot.id) && !lot.profile?.legendOnly && (!lot.profile || ['activo', 'retro'].includes(lot.profile.type)))
            const index = eligible.findIndex(lot => lot.name === name)
            const random = Math.random
            try {
              Math.random = () => (index + 0.5) / eligible.length
              element.click()
            } finally { Math.random = random }
          }, expectedPortrait.name)
        } else await draw.click()
        const lot = await page.locator('.auction-lot').getByRole('heading', { level: 2 }).textContent()
        if (expectedPortrait) assert.equal(lot, expectedPortrait.name)
        assert.ok(!revealed.has(lot))
        revealed.add(lot)
        const turn = await currentBidder.textContent()
        assert.ok(auctionOrder.includes(turn))
        if (lotNumber === 1) assert.equal(turn, auctionOrder[0])
        const profile = page.locator('.auction-lot-profile')
        const roles = await profile.count() ? (await profile.textContent()).split(' · ')[1].split(', ') : null
        const matchesRole = slot => !roles || roles.includes(slot) || roles.includes(positionAliases[slot])
        const relevant = slots.filter(matchesRole)
        const positionSummaries = await page.locator('.auction-bid-positions').evaluateAll(summaries =>
          summaries.map(summary => [...summary.querySelectorAll('small')].map(group => {
            const list = group.lastChild.textContent.trim()
            return list === 'Ninguna' ? [] : list.split(', ').sort()
          })))
        assert.deepEqual(positionSummaries, auctionOrder.map(name => [
          relevant.filter(slot => occupiedSlots.get(name).has(slot)).sort(),
          relevant.filter(slot => !occupiedSlots.get(name).has(slot)).sort(),
        ]))
        const offer = page.getByLabel('Importe (M€)', { exact: true })
        assert.equal(await offer.inputValue(), '')
        assert.equal(await page.locator('.auction-price').count(), 0)
        if (lotNumber === 1) {
          for (const amount of quickAmounts) {
            await button(amount + ' M€').click()
            assert.equal(await offer.inputValue(), String(amount))
          }
          await offer.fill('0')
          assert.equal(await button('Registrar oferta').isDisabled(), true)
          await offer.fill('100')
          assert.equal(await button('Registrar oferta').isDisabled(), true)
          await offer.fill('50')
        } else await offer.fill('5')
        await button('Registrar oferta').click()
        if (lotNumber === 1) {
          const price = page.locator('.auction-price')
          await price.getByText('Líder provisional', { exact: true }).waitFor()
          await price.getByText(auctionOrder[0], { exact: true }).waitFor()
          await price.getByText('50 M€', { exact: true }).waitFor()
          assert.equal(await offer.inputValue(), '')
          assert.equal(await offer.getAttribute('min'), '1')
        }
        while (await page.getByText(/Primera vuelta obligatoria/).count()) {
          assert.ok(await button('Finalizar subasta').isDisabled())
          assert.equal(await page.getByText('Marcar fuera', { exact: true }).count(), 0)
          await offer.fill('5')
          await button('Registrar oferta').click()
        }
        if (lotNumber === 1) {
          await currentBidder.getByText(auctionOrder[1], { exact: true }).waitFor()
          await button('Pausar').click()
          await page.reload()
          await button('Subasta Futbolera', page.getByRole('navigation')).click()
          await button('Reanudar').waitFor()
          await button('Reanudar').click()
          await page.getByText('Más opciones', { exact: true }).click()
          await button('Añadir 10 s').click()
          await page.getByText('Más opciones', { exact: true }).click()
          assert.equal(await offer.inputValue(), '51')
          for (const increment of [...quickAmounts, 75, 100]) {
            await button('+' + increment + ' M€').click()
            assert.equal(await offer.inputValue(), String(50 + increment))
          }
          await page.locator('.auction-price').getByText('50 M€', { exact: true }).waitFor()
          await offer.fill('100')
          await button('Registrar oferta').click()
          await page.locator('.auction-price').getByText('100 M€', { exact: true }).waitFor()
          await offer.fill('110')
          await button('Registrar oferta').click()
          await button('Retirar a ' + auctionOrder[1]).click()
        }
        else if (await button('Finalizar subasta').count()) await button('Finalizar subasta').click()
        await button('Confirmar adjudicación').click()
        const placement = page.getByRole('group', { name: 'Posiciones disponibles' }).getByRole('button')
        const offered = await placement.evaluateAll(buttons => buttons.map(button => button.value))
        assert.ok(offered.length > 0)
        assert.ok(offered.every(matchesRole))
        await placement.first().click()
        occupiedSlots.get(turn).add(offered[0])
        if (expectedPortrait) {
          await button('Ver onces').click()
          const lineups = page.getByRole('dialog', { name: 'Onces de la subasta' })
          await lineups.getByLabel('Ver once de participante').selectOption({ label: turn })
          const pick = lineups.getByRole('button', { name: lot })
          await pick.locator('img').evaluate(img => img.decode())
          assert.equal(await pick.locator('.pitch-portrait-name').textContent(), expectedPortrait.shortName)
          assert.equal(await pick.locator('.pitch-portrait-season').textContent(), expectedPortrait.season)
          await pick.click()
          await lineups.getByRole('heading', { name: 'Posiciones compatibles para ' + lot }).waitFor()
          const enabled = await lineups.locator('button.slot:enabled').evaluateAll(buttons =>
            buttons.map(button => button.querySelector('.slot-position').textContent))
          assert.ok(enabled.includes(offered[0]))
          assert.ok(enabled.every(matchesRole))
          await button('Cerrar', lineups).click()
        }
    }
    await button('Iniciar debate').click()
    const debatePhotos = new Set()
    for (const [i] of slots.entries()) {
      await page.getByText(`Comparación ${i + 1} de 11`, { exact: true }).waitFor()
      for (const { name } of expectedPortraits) {
        const candidate = page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) })
        if (await candidate.count()) {
          await candidate.locator('.auction-debate-portrait img').evaluate(img => img.decode())
          debatePhotos.add(name)
        }
      }
      const name = auctionNames[i % auctionNames.length]
      const card = page.getByRole('article').filter({ hasText: name + ' ·' })
      await button('Elegir ganador', card).click()
      await button(i === slots.length - 1 ? 'Ver resultados finales' : 'Siguiente posición').click()
    }
    assert.equal(debatePhotos.size, expectedPortraits.length)
    await page.getByRole('heading', { name: 'Balance del mercado' }).waitFor()
    await button('Nueva subasta').click()
    await button('Empezar nueva subasta').click()
    await page.getByRole('radio', { name: 'Actuales + retro', exact: true }).check()
    await page.getByRole('checkbox', { name: 'Subasta a ciegas' }).check()
    await page.getByRole('checkbox', { name: 'Activar cronómetro' }).uncheck()
    await page.getByLabel('Límite de la primera vuelta (M€)').selectOption('40')
    assert.equal(await page.getByLabel('Pases por participante').inputValue(), '5')
    assert.equal(await page.getByLabel('Pases grupales').inputValue(), '5')
    await page.getByLabel('Pases por participante').fill('2')
    await page.getByLabel('Pases grupales').fill('1')
    for (const name of auctionNames) {
      await page.getByLabel('Nombre del participante').fill(name)
      await button('Agregar').click()
    }
    await button('Sortear orden y abrir mercado').click()
    await page.getByRole('heading', { name: 'Subasta a ciegas' }).waitFor()
    const hiddenName = 'Keylor Navas (Real Madrid 2015/16)'
    const blindDraw = button('Sortear y abrir subasta')
    await blindDraw.evaluate((element, name) => {
      const { lots } = JSON.parse(localStorage.getItem('once-contra-once:auction:v1'))
      const eligible = lots.filter(lot => !lot.profile.legendOnly && lot.profile.type !== 'retirado')
      const index = eligible.findIndex(lot => lot.name === name)
      const random = Math.random
      try {
        Math.random = () => (index + 0.5) / eligible.length
        element.click()
      } finally { Math.random = random }
    }, hiddenName)
    const blindCard = page.locator('.auction-lot')
    await blindCard.getByRole('heading', { name: 'Portero' }).waitFor()
    await blindCard.getByText('Retro', { exact: true }).waitFor()
    assert.equal(await blindCard.locator('.auction-clues p').count(), 0)
    await button('Ver pista').click()
    await blindCard.getByText(/Pista 1/).waitFor()
    assert.equal(await blindCard.getByText(/Costa Rica/).count(), 0)
    await button('Otra pista').click()
    await blindCard.getByText(/Pista 2/).waitFor()
    const firstClues = await blindCard.locator('.auction-clues p').allTextContents()
    await button('Otra pista').click()
    await blindCard.getByText('Pista 3 En esa temporada jugaba en Real Madrid.', { exact: true }).waitFor()
    await button('Otra pista').click()
    await blindCard.getByText(/Pista 4 Representó a Costa Rica.*penales en Milán/).waitFor()
    assert.equal(await button('Otra pista').count(), 0)
    const verifyHidden = async () => {
      assert.equal(await page.getByText(hiddenName, { exact: true }).count(), 0)
      assert.equal(await blindCard.locator('img').count(), 0)
      assert.doesNotMatch(await blindCard.textContent(), /Keylor|2015\/16/)
    }
    await verifyHidden()
    await button('10 M€').click()
    await button('Registrar oferta').click()
    await page.getByLabel('Importe (M€)', { exact: true }).fill('41')
    assert.ok(await button('Registrar oferta').isDisabled())
    await button('5 M€').click()
    await button('Registrar oferta').click()
    await button('Finalizar subasta').click()
    await button('Confirmar adjudicación').waitFor()
    await verifyHidden()
    await page.reload()
    await button('Subasta Futbolera', page.getByRole('navigation')).click()
    await button('Confirmar adjudicación').waitFor()
    assert.deepEqual((await blindCard.locator('.auction-clues p').allTextContents()).slice(0, 2), firstClues)
    await blindCard.getByText(/Pista 4 Representó a Costa Rica.*penales en Milán/).waitFor()
    await verifyHidden()
    await button('Confirmar adjudicación').click()
    await blindCard.getByRole('heading', { name: hiddenName }).waitFor()
    await blindCard.locator('img').evaluate(img => img.decode())
    await button('Portero', page.getByRole('group', { name: 'Posiciones disponibles' })).click()
    await blindDraw.evaluate(element => {
      const random = Math.random
      try { Math.random = () => 0.5; element.click() }
      finally { Math.random = random }
    })
    await button('Ver pista').waitFor()
    assert.equal(await blindCard.locator('.auction-clues p').count(), 0)
    const unsoldName = await page.evaluate(() => {
      const game = JSON.parse(localStorage.getItem('once-contra-once:auction:v1'))
      return game.lots.find(lot => lot.id === game.sale.lotId).name
    })
    assert.equal(await blindCard.getByText(unsoldName, { exact: true }).count(), 0)
    assert.ok(await button('Finalizar subasta').isDisabled())
    const firstBidder = await currentBidder.textContent()
    const waiting = auctionNames.find(name => name !== firstBidder)
    await button('Saltar puja de ' + waiting + ' (2)').click()
    assert.equal(await currentBidder.textContent(), firstBidder)
    assert.equal(await button('Saltar puja de ' + waiting + ' (2)').count(), 0)
    await page.getByText('Usó un pase', { exact: true }).waitFor()
    await button('Saltar subasta (1)').click()
    await blindCard.getByText('Sin comprador', { exact: true }).waitFor()
    await blindCard.getByRole('heading', { name: unsoldName, exact: true }).waitFor()
    await button('Continuar sin venta').click()
    await blindDraw.click()
    assert.ok(await button('Saltar subasta (0)').isDisabled())
    await page.getByRole('button', { name: /Saltar puja de .*\(2\)/ }).first().click()
    await page.reload()
    await button('Subasta Futbolera', page.getByRole('navigation')).click()
    await button('Saltar subasta (0)').waitFor()
    await page.getByText(/Pases personales 1/).waitFor()
    if (await button('Registrar oferta').count()) {
      await button('5 M€').click()
      await button('Registrar oferta').click()
      await button('Confirmar adjudicación').click()
      await page.getByRole('group', { name: 'Posiciones disponibles' }).getByRole('button').first().click()
    } else await button('Continuar sin venta').click()
    await button('Gestionar futbolistas').click()
    const pool = page.getByRole('dialog', { name: 'Gestionar futbolistas' })
    assert.equal(await pool.getByRole('list').count(), 0)
    await pool.getByRole('button', { name: /Volver a incluir sin comprador/ }).click()
    await button('Cerrar', pool).click()
    await button('Continuar partida', page.getByRole('navigation')).click()
    await page.getByText('Elección guardada').waitFor()

    const keepMenu = button('¿Te lo quedas o pasas?', page.getByRole('navigation'))
    await keepMenu.click()
    await page.getByLabel('Formación').selectOption('5')
    await page.getByLabel('Orden de participación').selectOption('list')
    await page.getByLabel('Modo de juego').selectOption('current')
    assert.ok(await button('Empezar partida').isDisabled())
    for (const name of ['Luciano', 'Ana']) {
      await page.getByLabel('Nombre del participante').fill(name)
      await button('Agregar').click()
    }
    await button('Empezar partida').evaluate(element => {
      const random = Math.random
      let call = 0
      try { Math.random = () => ++call >= 2 && call <= 4 ? .99 : 0; element.click() }
      finally { Math.random = random }
    })
    const card = page.locator('.keep-card')
    assert.deepEqual(await page.locator('.keep-order .tag').allTextContents(), ['POR', 'ATA-I'])
    await card.getByRole('heading', { name: 'Courtois' }).waitFor()
    await card.locator('img').evaluate(img => img.decode())
    assert.equal(await page.getByText('Alisson', { exact: true }).count(), 0)
    await button('Me lo quedo').click()
    await card.getByRole('heading', { name: 'Alisson' }).waitFor()
    await card.getByRole('heading', { name: 'Courtois' }).waitFor()
    await card.last().locator('img').evaluate(img => img.decode())
    assert.equal(await button('Paso al siguiente').count(), 0)
    await page.reload()
    await keepMenu.click()
    await card.getByRole('heading', { name: 'Alisson' }).waitFor()
    await button('Continuar').evaluate(element => {
      const random = Math.random
      try { Math.random = () => .99; element.click() }
      finally { Math.random = random }
    })
    await button('Historial de decisiones').click()
    const decisions = page.getByRole('dialog', { name: 'Historial de decisiones' })
    assert.match(await decisions.textContent(), /Opción descartada · Alisson/)
    await button('Cerrar', decisions).click()
    await button('Deshacer decisión').click()
    await button('Confirmar y volver al turno').click()
    await card.getByRole('heading', { name: 'Courtois' }).waitFor()
    await button('Continuar').click()
    await page.locator('.keep-turn').getByText('Atacante izquierdo', { exact: true }).waitFor()
    await button('Paso al siguiente').click()
    await card.getByText('Opción 2 de 2').waitFor()
    await card.locator('img').evaluate(img => img.decode())
    assert.equal(await button('Me lo quedo').count(), 0)
    await page.reload()
    await keepMenu.click()
    await card.getByText('Opción 2 de 2').waitFor()
    await button('Ver alineaciones').click()
    const teams = page.getByRole('dialog', { name: 'Alineaciones' })
    await teams.locator('.pitch-portrait').evaluate(img => img.decode())
    await teams.getByLabel('Participante').selectOption('1')
    await button('Cerrar', teams).click()
    await button('Confirmar fichaje').click()
    await page.getByText('Turno de Luciano', { exact: true }).waitFor()
    await page.setViewportSize({ width: 375, height: 800 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.setViewportSize({ width: 1920, height: 1080 })
    for (let i = 2; i < 10; i++) {
      await button('Me lo quedo').click()
      await button('Continuar').click()
    }
    await button('Iniciar debate').waitFor()
    assert.equal(await page.locator('.pitch .occupied').count(), 10)
    await button('Historial de decisiones').click()
    assert.equal(await decisions.getByText(/Opción descartada/).count(), 9)
    await button('Cerrar', decisions).click()
    await button('Iniciar debate').click()
    await page.locator('.candidate img').first().evaluate(img => img.decode())
    for (let i = 0; i < 5; i++) {
      await page.getByRole('button', { name: 'Elegir ganador' }).nth(i % 2).click()
      await button(i === 4 ? 'Ver resultados finales' : 'Siguiente posición').click()
    }
    await page.getByText('Campeón', { exact: true }).waitFor()
    await page.getByText('3 puntos', { exact: true }).waitFor()
    await button('Historial del debate').click()
    await page.getByLabel('Corregir ganador de Portero').selectOption({ index: 1 })
    await button('Cerrar', page.getByRole('dialog')).click()
    await page.getByRole('heading', { name: 'Ana', exact: true }).waitFor()
    await button('Volver al menú').click()
    await keepMenu.click()
    await page.getByRole('heading', { name: 'Ana', exact: true }).waitFor()
    await button('Reiniciar partida').click()
    await button('Reiniciar').click()
    await page.getByLabel('Modo de juego').selectOption('legends')
    assert.equal(await page.getByLabel('Permitir distintas versiones del mismo futbolista').count(), 0)
    for (const name of ['Ana', 'Luis']) {
      await page.getByLabel('Nombre del participante').fill(name)
      await button('Agregar').click()
    }
    await button('Empezar partida').click()
    await card.getByText('Carrera completa').waitFor()
    await button('Me lo quedo').click()
    assert.equal(await card.getByText('Carrera completa').count(), 2)
    assert.doesNotMatch(await page.locator('.keep-grid').textContent(), /\d{4}\/\d{2}/)
    await button('Historial de decisiones').click()
    assert.doesNotMatch(await decisions.textContent(), /\d{4}\/\d{2}/)
    await button('Cerrar', decisions).click()
    assert.deepEqual(errors, [])
    console.log('Flujo completo verificado en el navegador.')
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}

