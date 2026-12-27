import { useState } from 'react'
import { UserRound } from 'lucide-react'
import { searchKey } from './catalog'
import photoCredits from './data/auction-photos.json'
import legendCareers from './data/legend-careers.json'

type PhotoCredit = { file: string; author: string; license: string; licenseUrl: string; source: string }
type Portrait = { src: string; credit?: PhotoCredit }
const photos: Record<string, PhotoCredit> = photoCredits
const nameKey = (name: string) => searchKey(name).replaceAll(' ', '-')
const playerAliases = new Map(Object.entries({
  ...legendCareers.aliases,
  'Thibaut Courtois': 'Courtois', 'Alisson Becker': 'Alisson', 'Ederson Moraes': 'Ederson',
  'Gianluigi Donnarumma': 'Donnarumma', 'Jan Oblak': 'Oblak', 'Mike Maignan': 'Maignan',
  'Trent Alexander-Arnold': 'Alexander-Arnold', 'Vini Jr': 'Vinícius Júnior', 'Vinícius Jr': 'Vinícius Júnior',
  'Figo': 'Luís Figo',
}).map(([alias, name]) => [nameKey(alias), nameKey(name)]))

export function bundledPortrait(playerId: string): Portrait | undefined {
  if (!Object.hasOwn(photos, playerId)) return
  const credit = photos[playerId]
  return { src: import.meta.env.BASE_URL + 'futbolistas/' + credit.file, credit }
}

export function PlayerPortrait({ photo, compact = false }: { photo?: Portrait; compact?: boolean }) {
  const [failed, setFailed] = useState(false)
  if (!photo || failed) return compact ? null : <div className="auction-portrait-placeholder" aria-label="Foto no disponible" role="img"><UserRound size={40} /></div>
  const image = <img src={photo.src} alt="" loading={compact ? 'lazy' : undefined} onError={() => setFailed(true)} />
  const credit = photo.credit
  if (compact) return credit ? <a className="auction-portrait-small" href={credit.source} target="_blank" rel="noreferrer"
    title={[credit.author, credit.license].filter(Boolean).join(' · ')} aria-label="Créditos de la foto">{image}</a>
    : <span className="auction-portrait-small">{image}</span>
  return <figure className="auction-portrait">
    {image}
    {credit && <figcaption>
      <a href={credit.source} target="_blank" rel="noreferrer">{credit.author || 'Foto'}</a>
      {' · '}{credit.licenseUrl ? <a href={credit.licenseUrl} target="_blank" rel="noreferrer">{credit.license}</a> : credit.license}
    </figcaption>}
  </figure>
}

export function LineupPortrait({ name, src, season }: { name: string; src?: string; season?: string | null }) {
  const [failed, setFailed] = useState(false)
  return <>
    {src && !failed ? <img className="pitch-portrait" src={src}
      alt="" onError={() => setFailed(true)} /> : <div className="pitch-portrait pitch-portrait-fallback" aria-hidden="true"><UserRound size={20} /></div>}
    <strong className="pitch-portrait-name">{name}</strong>
    {season && <small className="pitch-portrait-season">{season}</small>}
  </>
}

export default function MatchPortrait({ name, onPitch = false }: { name: string; onPitch?: boolean }) {
  const key = nameKey(name)
  const photo = bundledPortrait(key) ?? bundledPortrait(playerAliases.get(key) ?? '')
  if (onPitch) return <LineupPortrait key={name} name={name} src={photo?.src} />
  return <div className="auction-debate-portrait"><PlayerPortrait key={name} photo={photo} /></div>
}
