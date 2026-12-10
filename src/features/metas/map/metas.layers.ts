/**
 * Leituras defensivas da camada GeoJSON PÚBLICA de metas.
 * Aceita FeatureCollection padrão e envelopes { data/geojson/camadas/linhas/poligonos/... }.
 * Não atribui códigos de meta por proximidade e não publica flags explicitamente negativas.
 * Nenhum fallback de coordenadas é gerado.
 */
import type { MetaSummary } from '../api/metas.schemas'
import type { PublishedPoint, TerritoryFeature } from './metas.geo'

export type LngLat = [number, number]
export type IconCategory = 'economia' | 'educacao' | 'emprego' | 'gov.agil' | 'habitacao' | 'infra'
  | 'inovacao' | 'mobilidade' | 'natureza' | 'negocios' | 'saude' | 'seguranca'
  | 'social' | 'transparencia' | 'urbana'
/** Associações oficiais futuras podem ser registradas por código de registro ou meta.
 * O catálogo de mídia NÃO fornece esta correspondência atualmente.
 * Exemplo: MAP_ICON_BY_RECORD['53.04.01'] = 'natureza' (quando aprovado).
 */
export const MAP_ICON_BY_RECORD: Record<string, IconCategory> = {}
export const MAP_ICON_BY_META: Record<string, IconCategory> = {}
export type MetaLineGeometry =
  | { type: 'LineString'; coordinates: LngLat[] }
  | { type: 'MultiLineString'; coordinates: LngLat[][] }
export type MetaPolygonGeometry =
  | { type: 'Polygon'; coordinates: LngLat[][] }
  | { type: 'MultiPolygon'; coordinates: LngLat[][][] }
export type MetaShapeGeometry = MetaLineGeometry | MetaPolygonGeometry

export interface MetaShapeFeature {
  type: 'Feature'
  geometry: MetaShapeGeometry
  properties: {
    id: string; code: string; number: string; axis: string; color: string
    project: string; recordCode: string; segment: string; iconCategory: IconCategory
  }
}
export interface PublishedMetaLayers {
  points: PublishedPoint[]
  lines: MetaShapeFeature[]
  polygons: MetaShapeFeature[]
}

const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown): string => typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''
const normalized = (v: string): string => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '')

function metaCode(raw: unknown): string {
  const match = text(raw).match(/^(?:meta[_ -]?)?(\d{1,3})(?:\.\d+)*$/i)
  return match && Number(match[1]) > 0 ? String(Number(match[1])).padStart(2, '0') : ''
}
/** Resolve os campos da API com caixa e acentuação variáveis.
 * No GeoJSON oficial, "Meta" é o número; "Código" (53.01.01) é o registro.
 * Por isso priorizamos "Meta" e usamos "Código" apenas como alternativa. */
function findCode(props: Record<string, unknown>): string {
  const fields = new Map<string, unknown>()
  for (const [key, value] of Object.entries(props)) fields.set(normalized(key), value)

  const aliases = [
    'meta', 'numero_meta', 'meta_numero', 'codigo_meta', 'meta_codigo',
    'metaCode', 'meta_number', 'meta_id', 'id_meta', 'nr_meta',
    'num_meta', 'cod_meta', 'meta_code', 'codigo',
  ]
  for (const alias of aliases) {
    const code = metaCode(fields.get(normalized(alias)))
    if (code) return code
  }
  return ''
}
function isPublic(properties: Record<string, unknown>): boolean {
  const meta = record(properties.metadata) ? properties.metadata : undefined
  const publicationFlags = new Set([
    'publicavel', 'publicado', 'publica', 'fontepublicada',
    'localizacaopublicavel', 'localizacaoepublicavel',
    'localizacaoautorizada', 'localizacaopublicada',
    'podepublicar', 'autorizadopublicacao', 'publicacaoautorizada',
  ])
  for (const props of [properties, meta]) {
    if (!props) continue
    for (const [key, value] of Object.entries(props)) {
      if (!publicationFlags.has(normalized(key))) continue
      if (value === false || value === 0 ||
        ['nao', 'false', '0', 'n'].includes(normalized(text(value)))) return false
    }
  }
  return true
}
// Mesmo recorte de coordenadas empregado pelos pins oficiais já presentes no mapa.
function position(raw: unknown): LngLat | null {
  if (!Array.isArray(raw) || raw.length < 2) return null
  const lng = raw[0], lat = raw[1]
  if (typeof lng !== 'number' || typeof lat !== 'number' ||
    !Number.isFinite(lng) || !Number.isFinite(lat) ||
    lng < -46.95 || lng > -46.25 || lat < -24.15 || lat > -23.25) return null
  return [lng, lat]
}
function line(raw: unknown): LngLat[] | null {
  if (!Array.isArray(raw)) return null
  const points = raw.map(position)
  return points.length >= 2 && points.every((p): p is LngLat => p !== null) ? points : null
}
function ring(raw: unknown): LngLat[] | null {
  const points = line(raw)
  if (!points || points.length < 4) return null
  const a = points[0], b = points[points.length - 1]
  return a[0] === b[0] && a[1] === b[1] ? points : null
}
function polygon(raw: unknown): LngLat[][] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null
  const rings = raw.map(ring)
  return rings.every((r): r is LngLat[] => r !== null) ? rings : null
}
function geometry(raw: unknown): (MetaShapeGeometry | { type: 'Point'; coordinates: LngLat } |
  { type: 'MultiPoint'; coordinates: LngLat[] }) | null {
  if (!record(raw)) return null
  switch (raw.type) {
    case 'Point': {
      const coordinates = position(raw.coordinates)
      return coordinates ? { type: 'Point', coordinates } : null
    }
    case 'MultiPoint': {
      if (!Array.isArray(raw.coordinates)) return null
      const coordinates = raw.coordinates.map(position)
      return coordinates.length > 0 && coordinates.every((p): p is LngLat => p !== null)
        ? { type: 'MultiPoint', coordinates } : null
    }
    case 'LineString': {
      const coordinates = line(raw.coordinates)
      return coordinates ? { type: 'LineString', coordinates } : null
    }
    case 'MultiLineString': {
      if (!Array.isArray(raw.coordinates)) return null
      const coordinates = raw.coordinates.map(line)
      return coordinates.length > 0 && coordinates.every((p): p is LngLat[] => p !== null)
        ? { type: 'MultiLineString', coordinates } : null
    }
    case 'Polygon': {
      const coordinates = polygon(raw.coordinates)
      return coordinates ? { type: 'Polygon', coordinates } : null
    }
    case 'MultiPolygon': {
      if (!Array.isArray(raw.coordinates)) return null
      const coordinates = raw.coordinates.map(polygon)
      return coordinates.length > 0 && coordinates.every((p): p is LngLat[][] => p !== null)
        ? { type: 'MultiPolygon', coordinates } : null
    }
    default: return null
  }
}

export function parsePublishedMetaLayers(raw: unknown, metas: MetaSummary[]): PublishedMetaLayers {
  const byCode = new Map(metas.map(meta => [metaCode(meta.codigo), meta]))
  const points = new Map<string, PublishedPoint>()
  const lines: MetaShapeFeature[] = []
  const polygons: MetaShapeFeature[] = []
  const seenShapes = new Set<string>()

  const add = (feature: Record<string, unknown>, inheritedCode: string) => {
    const props = record(feature.properties) ? feature.properties : {}
    if (!isPublic(props)) return
    const code = findCode(props) || inheritedCode
    const meta = byCode.get(code)
    // A geometria pública é fonte territorial independente de meta.regionalizada.
    if (!meta) return
    const geo = geometry(feature.geometry)
    if (!geo) return
    const color = meta.eixo.cor_principal || '#0079AB'
    const actionCode = text(props.geocodigo ?? props.codigo_acao ?? props.action_code ?? feature.id)
    const id = text(feature.id ?? props.id) || `${code}:${actionCode}:${seenShapes.size + points.size}`
    const project = text(props['Descrição Projeto'] ?? props.descricao_projeto ?? props.projeto)
    const recordCode = text(props['Código'] ?? props.Código ?? props.codigo)
    const segment = text(props.Trecho ?? props.trecho)

    if (geo.type === 'Point' || geo.type === 'MultiPoint') {
      const coords = geo.type === 'Point' ? [geo.coordinates] : geo.coordinates
      coords.forEach(([lng, lat]) => {
        const unique = `${code}:${lng.toFixed(6)}:${lat.toFixed(6)}`
        if (!points.has(unique)) points.set(unique, {
          id: unique, code: meta.codigo, number: meta.numero, actionCode, position: [lng, lat],
          color, axis: meta.eixo.nome,
        })
      })
      return
    }
    const unique = [code, geo.type, JSON.stringify(geo.coordinates)].join(':')
    if (seenShapes.has(unique)) return
    seenShapes.add(unique)
    // A API de mídia não oferece vínculo ícone -> meta. Esta associação é visual,
    // por tipo de geometria e pelo nome do projeto, sem alegar classificação oficial.
    const iconCategory: IconCategory = MAP_ICON_BY_RECORD[recordCode] ??
      MAP_ICON_BY_META[meta.codigo] ??
      (geo.type === 'LineString' || geo.type === 'MultiLineString'
        ? 'mobilidade' : /parque|jardim|verde|ambiental|arboriz/i.test(project) ? 'natureza' : 'urbana')
    const shape: MetaShapeFeature = {
      type: 'Feature', geometry: geo, properties: { code: meta.codigo, number: meta.numero,
        axis: meta.eixo.nome, color, id: `${code}:${id}`, project, recordCode,
        segment, iconCategory },
    }
    if (geo.type === 'LineString' || geo.type === 'MultiLineString') lines.push(shape)
    else polygons.push(shape)
  }

  const visit = (value: unknown, inheritedCode = '', depth = 0): void => {
    if (depth > 9) return
    if (Array.isArray(value)) {
      for (const item of value) visit(item, inheritedCode, depth + 1)
      return
    }
    if (!record(value) || !isPublic(value)) return
    const context = findCode(value) || inheritedCode
    if (value.type === 'Feature') {
      add(value, context)
      return
    }
    if (value.type === 'FeatureCollection' && Array.isArray(value.features)) {
      visit(value.features, context, depth + 1)
      return
    }
    // Os nomes das chaves são opcionais: o endpoint pode retornar GeoJSON puro
    // ou um conjunto de camadas dentro de um envelope JSON.
    for (const key of ['features', 'data', 'geojson', 'camada', 'camadas', 'metas', 'pontos',
      'linhas', 'poligonos', 'polígonos', 'lines', 'polygons', 'items', 'itens', 'resultados',
      'geometrias', 'localizacoes', 'mapa', 'registros', 'dados', 'layers']) {
      if (key in value) visit(value[key], context, depth + 1)
    }
  }
  visit(raw)
  return { points: [...points.values()], lines, polygons }
}

/** Um ponto representa uma meta/posição. Conserva a prioridade da versão ativa. */
export function mergePublishedPoints(...groups: PublishedPoint[][]): PublishedPoint[] {
  const result = new Map<string, PublishedPoint>()
  for (const group of groups) for (const point of group) {
    const [lng, lat] = point.position
    const key = `${point.code}:${lng.toFixed(6)}:${lat.toFixed(6)}`
    if (!result.has(key)) result.set(key, point)
  }
  return [...result.values()]
}

function segments(points: LngLat[]): [LngLat, LngLat][] {
  const result: [LngLat, LngLat][] = []
  for (let i = 1; i < points.length; i++) result.push([points[i - 1], points[i]])
  return result
}
function ringsOfPolygon(geo: { type: 'Polygon'; coordinates: number[][][] } |
  { type: 'MultiPolygon'; coordinates: number[][][][] }): LngLat[][][] {
  const polygons = geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates
  return polygons.map(poly => poly.map(r => r as LngLat[]))
}
function shapeLines(geometry: MetaShapeGeometry): LngLat[][] {
  switch (geometry.type) {
    case 'LineString': return [geometry.coordinates]
    case 'MultiLineString': return geometry.coordinates
    case 'Polygon': return geometry.coordinates
    case 'MultiPolygon': return geometry.coordinates.flat()
  }
}
function inRing([x, y]: LngLat, ring: LngLat[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j]
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) {
      inside = !inside
    }
  }
  return inside
}
function withinPolygons(point: LngLat, polys: LngLat[][][]): boolean {
  return polys.some(rings => !!rings[0] && inRing(point, rings[0]) &&
    !rings.slice(1).some(hole => inRing(point, hole)))
}
function cross(a: LngLat, b: LngLat, c: LngLat): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}
function onSegment(a: LngLat, b: LngLat, p: LngLat): boolean {
  const e = 1e-9
  return Math.abs(cross(a, b, p)) < e && p[0] >= Math.min(a[0], b[0]) - e &&
    p[0] <= Math.max(a[0], b[0]) + e && p[1] >= Math.min(a[1], b[1]) - e &&
    p[1] <= Math.max(a[1], b[1]) + e
}
function crosses(a: LngLat, b: LngLat, c: LngLat, d: LngLat): boolean {
  const abC = cross(a, b, c), abD = cross(a, b, d)
  const cdA = cross(c, d, a), cdB = cross(c, d, b)
  if (onSegment(a, b, c) || onSegment(a, b, d) || onSegment(c, d, a) || onSegment(c, d, b)) return true
  return (abC > 0) !== (abD > 0) && (cdA > 0) !== (cdB > 0)
}

/**
 * Só associa uma linha/área a uma subprefeitura se houver interseção geométrica.
 * Não inventa localização de meta nem usa a lista de regiões como geocodificação.
 */
export function metaShapeIntersectsTerritory(shape: MetaShapeFeature, territory: TerritoryFeature): boolean {
  const territoryPolys = ringsOfPolygon(territory.geometry)
  const shapeParts = shapeLines(shape.geometry)
  const territoryRings = territoryPolys.flat()
  // Rejeição rápida por bounding boxes antes das interseções segmento a segmento.
  const box = (parts: LngLat[][]) => {
    const result = { west: Infinity, east: -Infinity, south: Infinity, north: -Infinity }
    for (const part of parts) for (const [lng, lat] of part) {
      result.west = Math.min(result.west, lng)
      result.east = Math.max(result.east, lng)
      result.south = Math.min(result.south, lat)
      result.north = Math.max(result.north, lat)
    }
    return result
  }
  const a = box(shapeParts), b = box(territoryRings)
  if (a.east < b.west || a.west > b.east || a.north < b.south || a.south > b.north) return false
  if (shapeParts.some(part => part.some(point => withinPolygons(point, territoryPolys)))) return true

  if (shape.geometry.type === 'Polygon' || shape.geometry.type === 'MultiPolygon') {
    const shapePolys = shape.geometry.type === 'Polygon'
      ? [shape.geometry.coordinates] : shape.geometry.coordinates
    if (territoryRings.some(ring => ring.some(point => withinPolygons(point, shapePolys)))) return true
  }
  const shapeEdges = shapeParts.flatMap(segments)
  const territoryEdges = territoryRings.flatMap(segments)
  return shapeEdges.some(([a, b]) => territoryEdges.some(([c, d]) => crosses(a, b, c, d)))
}
