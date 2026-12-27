import { useState } from 'react'
import { ChevronDown, ExternalLink } from 'lucide-react'
import { catalog, catalogPlayerCount, legendCareer, legendCareerReviewDate, legendPlayerCount, legendsCatalog, nationalCatalog, nationalPlayerCount, retiredLegendClubs, retiredLegendCount, searchKey } from './catalog'
import type { GameMode } from './game'

const dateFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeZone: 'UTC' })

export function CatalogScreen() {
  const [input, setInput] = useState('')
  const [mode, setMode] = useState<GameMode | 'national'>('current')
  const retired = mode === 'retired-legends'
  const legends = mode === 'legends' || retired
  const national = mode === 'national'
  const teams = national ? nationalCatalog.teams : retired ? retiredLegendClubs : legends ? legendsCatalog.clubs : catalog.clubs
  const title = national ? 'Plantillas de selecciones' : retired ? 'Leyendas retiradas' : legends ? 'Leyendas de clubes' : 'Plantillas de clubes'
  const source = national ? nationalCatalog : legends ? legendsCatalog : catalog
  const summary = 'snapshotDate' in source
    ? `${national ? nationalPlayerCount : catalogPlayerCount} futbolistas · Consulta del ${dateFormat.format(new Date(source.snapshotDate))}`
    : `${retired ? retiredLegendCount : legendPlayerCount} leyendas · Revisión del ${dateFormat.format(new Date(legendCareerReviewDate))}`
  const sourceTitle = national ? 'Ranking mundial masculino de la FIFA'
    : legends ? 'Ranking histórico de la RSSSF · corte de enero de 2019' : 'Ranking mundial masculino de la IFFHS'
  const query = searchKey(input)
  const matches = teams.map((club, index) => {
    const clubMatches = [club.name, ...club.aliases].some(name => searchKey(name).includes(query))
    const players = clubMatches ? club.players : club.players.filter(player => searchKey(player.name).includes(query))
    return { club, players, catalogNumber: index + 1 }
  }).filter(entry => entry.players.length > 0)

  return <>
    <header className="page-head">
      <h1>{title}</h1>
      <p>{teams.length} {national ? 'selecciones' : 'clubes'} y {summary}</p>
      <p><a href={source.rankingSource} target="_blank" rel="noreferrer">{sourceTitle}</a></p>
      {legends && <p>El catálogo también incluye clubes europeos populares añadidos a la selección histórica.</p>}
    </header>
    <div className="row catalog-modes" aria-label="Catálogo">
      <button className="button secondary" aria-pressed={mode === 'current'} onClick={() => setMode('current')}>Plantillas actuales</button>
      <button className="button secondary" aria-pressed={national} onClick={() => setMode('national')}>Selecciones</button>
      <button className="button secondary" aria-pressed={mode === 'legends'} onClick={() => setMode('legends')}>Leyendas</button>
      <button className="button secondary" aria-pressed={retired} onClick={() => setMode('retired-legends')}>Solo retiradas</button>
    </div>
    <div className="catalog-search stack">
      <label htmlFor="squad-search">{national ? 'Buscar selección o futbolista' : 'Buscar club o futbolista'}</label>
      <input id="squad-search" type="search" placeholder={national ? 'Ej. México, Raúl Jiménez' : 'Ej. Barcelona, Lamine Yamal'} value={input} onChange={event => setInput(event.target.value)} />
    </div>
    <div className="catalog-grid">
      {matches.map(({ club, players, catalogNumber }) => <details className="panel club-card" key={club.id} open={query !== ''}>
        <summary>
          {club.rank === null
            ? <span className="rank-place" title="Número en el catálogo">{catalogNumber}</span>
            : <span className="rank-place">{club.rank}.º</span>}
          <span><strong>{club.name}</strong><small>{'country' in club ? club.country : club.confederation} · {players.length} futbolistas</small></span>
          <ChevronDown size={17} />
        </summary>
        <ul className={'squad-list' + (legends ? ' legends-list' : '')} aria-label={`Futbolistas de ${club.name}`}>
          {players.map(player => {
            const career = legends && !retired ? legendCareer(player.name) : undefined
            return <li key={player.name}>
              {!legends && <span className="tag">{player.number ?? '—'}</span>}
              <div className="squad-player">
                <strong>{player.name}</strong>
                <small>{player.positions.join(' · ')}{career === 'active' ? ' · En activo' : career === 'unconfirmed' ? ' · Retiro sin confirmar' : ''}</small>
              </div>
            </li>
          })}
        </ul>
        <a className="catalog-source" href={club.source} target="_blank" rel="noreferrer">{legends ? 'Consultar fuente histórica' : 'Consultar fuente de la plantilla'} <ExternalLink size={13} /></a>
      </details>)}
    </div>
    {!matches.length && <p role="status">No hay {national ? 'selecciones' : 'clubes'} ni futbolistas con ese nombre.</p>}
  </>
}
