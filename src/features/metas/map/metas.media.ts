/** Ícones públicos do CMS e associação por tags temáticas das fichas de metas. */
import { getMeta } from '../api/metas.repository'
import type { IconCategory } from './metas.layers'

export const MAP_ICON_CATEGORIES = [
  'economia', 'educacao', 'emprego', 'gov.agil', 'habitacao', 'infra',
  'inovacao', 'mobilidade', 'natureza', 'negocios', 'saude', 'seguranca',
  'social', 'transparencia', 'urbana',
] as const satisfies readonly IconCategory[]

export type MapIconUrls = Partial<Record<IconCategory, string>>
export type MapIconTags = Partial<Record<string, IconCategory>>
const KNOWN_PUBLIC_ICONS: MapIconUrls = {
  mobilidade: '/backend/api/media/24/file',
  natureza: '/backend/api/media/27/file',
  urbana: '/backend/api/media/45/file',
  infra: '/backend/api/media/18/file',
}

const normalize = (value: string) => value.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, ' ')
  .replace(/\s+/g, ' ')

/** Só tags de tema conhecidas determinam os ícones. Tags de monitoramento são ignoradas. */
const ICON_BY_TAG: Record<string, IconCategory> = {
  'economia criativa': 'economia',
  'educacao': 'educacao',
  'emprego': 'emprego',
  'governo agil': 'gov.agil', 'governanca agil': 'gov.agil',
  'habitacao': 'habitacao',
  'infraestrutura': 'infra',
  'inovacao': 'inovacao',
  'mobilidade': 'mobilidade', 'mobilidade urbana': 'mobilidade',
  'natureza e ambiente': 'natureza', 'meio ambiente': 'natureza',
  'negocios': 'negocios',
  'saude': 'saude',
  'seguranca': 'seguranca', 'seguranca urbana': 'seguranca',
  'assistencia social': 'social', 'protecao social': 'social',
  'transparencia': 'transparencia',
  'urbanismo': 'urbana', 'requalificacao urbana': 'urbana',
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null
}

/** Na ficha a tag costuma estar em classificacoes.tags; também aceita tags no nível raiz. */
export function iconCategoryFromMeta(meta: unknown): IconCategory | null {
  const obj = record(meta)
  if (!obj) return null
  const classification = record(obj.classificacoes)
  const raw = classification?.tags ?? obj.tags
  if (!Array.isArray(raw)) return null
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const category = ICON_BY_TAG[normalize(item)]
    if (category) return category
  }
  return null
}

/** Apenas uma consulta por meta com geometria na região visível; máx. 4 em paralelo. */
export async function getMapIconTags(codes: string[], signal: AbortSignal): Promise<MapIconTags> {
  const unique = [...new Set(codes)].filter(code => /^\d{1,3}$/.test(code))
  const result: MapIconTags = {}
  let index = 0
  await Promise.all(Array.from({ length: Math.min(4, unique.length) }, async () => {
    while (index < unique.length && !signal.aborted) {
      const code = unique[index++]
      try {
        const detail = await getMeta(code, signal)
        const category = iconCategoryFromMeta(detail)
        if (category) result[code] = category
      } catch (error) {
        if (signal.aborted) return
        // Tag opcional: uma falha individual não oculta a geometria nem os pins.
        console.warn(`Não foi possível consultar tags da meta ${code}:`, error)
      }
    }
  }))
  return result
}

/** Lê o catálogo de mídia sem dependência de IDs fixos ou cópias locais dos PNGs. */
export function parseMapIconUrls(payload: unknown): MapIconUrls {
  const obj = record(payload)
  if (!obj || !Array.isArray(obj.icons)) return {}
  const result: MapIconUrls = {}
  for (const entry of obj.icons) {
    const icon = record(entry)
    if (!icon || icon.mime_type !== 'image/png') continue
    const name = String(icon.name ?? '').toLowerCase()
    const category = MAP_ICON_CATEGORIES.find(key => name === `pdm2528_icone_${key}-mapa`)
    if (!category || result[category]) continue
    const url = String(icon.url ?? '')
    if (!/^\/backend\/api\/media\/\d+\/file$/.test(url)) continue
    result[category] = url
  }
  return result
}


export async function getPublicMapIconUrls(signal?: AbortSignal,): Promise<MapIconUrls> {
  const configured = (import.meta.env.VITE_METAS_MEDIA_PUBLIC_URL as string | undefined  )?.trim()
  const url = configured || '/backend/api/media/public'

  try {
    const response = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${url}`)
    }

    const payload: unknown = await response.json()
    const catalogIcons = parseMapIconUrls(payload)

    return {
      ...KNOWN_PUBLIC_ICONS,
      ...catalogIcons,
    }
  } catch (error) {
    if (signal?.aborted) throw error

    console.warn(
      'Catálogo indisponível. Usando URLs públicas conhecidas:',
      error,
    )

    return KNOWN_PUBLIC_ICONS
  }
}

