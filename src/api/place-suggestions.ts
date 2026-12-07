import { z } from 'zod'
import type { Place } from '../types/domain'
import { isPlausibleCoordinate } from '../utils/distance'
import { fold } from '../utils/text'

const featureSchema = z.object({
    geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
    properties: z.object({
      name: z.string().optional(), street: z.string().optional(), housenumber: z.string().optional(),
      city: z.string().optional(), locality: z.string().optional(), district: z.string().optional(),
      county: z.string().optional(), state: z.string().optional(), postcode: z.string().optional(),
      countrycode: z.string().optional(), type: z.string().optional(),
      osm_id: z.number().optional(), osm_type: z.string().optional(), osm_value: z.string().optional(),
      extra: z.object({ admin_level: z.string().optional() }).optional(),
    }),
})

const photonSchema = z.object({ features: z.array(z.unknown()) })
type Properties = z.infer<typeof featureSchema>['properties']

export interface PlaceSuggestion extends Place {
  id: string
  title: string
  description: string
}

const normalize = (value: string) => fold(value).replace(/[,.]/g, ' ').replace(/\s+/g, ' ').trim()

function distinct(values: readonly (string | undefined)[]): string[] {
  const seen = new Set<string>()
  return values.flatMap((value) => {
    const text = value?.trim()
    if (!text || seen.has(normalize(text))) return []
    seen.add(normalize(text))
    return [text]
  })
}

function kind(props: Properties) {
  if (props.type === 'postcode' || (props.name && /^\d{5}$/.test(props.name))) return 'Código postal'
  switch (props.type) {
    case 'city': return 'Ciudad'
    case 'town':
    case 'village': return 'Municipio'
    case 'district': return 'Barrio'
    case 'locality': return 'Localidad'
    case 'street': return 'Calle'
    case 'house': return props.name ? 'Lugar' : 'Dirección'
    default: return props.street && !props.name ? 'Dirección' : 'Lugar'
  }
}

function tooBroad(props: Properties): boolean {
  const admin = Number(props.extra?.admin_level ?? 0)
  return ['county', 'state', 'country', 'province'].includes(props.type ?? '') ||
    props.osm_value === 'province' || (props.osm_value === 'administrative' && admin > 0 && admin < 8)
}

/** Province centroids aren't driving destinations; points with the same name retain type and local context. */
export function parsePlaceSuggestions(body: unknown, query: string): PlaceSuggestion[] {
  const parsed = photonSchema.safeParse(body)
  if (!parsed.success) return []
  const terms = normalize(query)
  const ranked: { place: PlaceSuggestion; score: number }[] = []
  const seen = new Set<string>()
  for (const feature of parsed.data.features) {
    const row = featureSchema.safeParse(feature)
    if (!row.success) continue
    const { properties: p, geometry } = row.data
    if ((p.countrycode && p.countrycode.toUpperCase() !== 'ES') || tooBroad(p)) continue
    const [longitude, latitude] = geometry.coordinates
    if (!isPlausibleCoordinate(latitude, longitude)) continue
    const title = p.name || [p.street, p.housenumber].filter(Boolean).join(' ') || p.postcode
    if (!title) continue

    const placeKind = kind(p)
    const municipality = ['Ciudad', 'Municipio', 'Localidad'].includes(placeKind)
    const parent = p.city || p.locality
    const contexts = distinct(municipality
      ? [title, parent, p.county?.startsWith('Comarca ') ? p.state : p.county || p.state]
      : [title, p.district, parent, parent ? p.postcode : p.county || p.state])
    const label = contexts.join(', ')
    const description = contexts.length > 1 ? `${placeKind} en ${contexts.slice(1).join(', ')}` : placeKind
    const key = normalize(`${label} ${placeKind}`)
    if (seen.has(key)) continue
    seen.add(key)

    const match = normalize(title)
    const exact = terms === match
    const combined = distinct([parent, p.county, p.state, p.postcode]).some((part) =>
      terms === normalize(`${title} ${part}`) || terms === normalize(`${part} ${title}`),
    )
    const related = parent && ` ${terms} `.includes(` ${normalize(parent)} `)
    const precision = placeKind === 'Ciudad' || placeKind === 'Municipio' ? 4 :
      placeKind === 'Barrio' || placeKind === 'Código postal' ? 3 : municipality ? 1 : 0
    const score = (exact ? 10 : combined ? 8 : related ? 3 : 0) + precision
    ranked.push({
      score,
      place: { id: p.osm_id === undefined ? `${longitude},${latitude},${key}` : `${p.osm_type ?? ''}:${p.osm_id}`,
        title, description, label, latitude, longitude, source: 'search' },
    })
  }
  return ranked.sort((a, b) => b.score - a.score).slice(0, 6).map(({ place }) => place)
}
