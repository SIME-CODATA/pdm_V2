/** Posição cartográfica do marcador e enquadramento, sem criar geometrias novas. */
import type { GeographicBounds, TerritoryFeature } from './metas.geo'
import { territoryForPoint } from './metas.geo'
import type { LngLat, MetaShapeFeature } from './metas.layers'

function paths(shape: MetaShapeFeature): LngLat[][] {
  const geometry = shape.geometry
  if (geometry.type === 'LineString') return [geometry.coordinates]
  if (geometry.type === 'MultiLineString') return geometry.coordinates
  if (geometry.type === 'Polygon') return geometry.coordinates
  return geometry.coordinates.flat()
}

export function shapeBounds(shape: MetaShapeFeature): GeographicBounds | null {
  const box = { west: Infinity, east: -Infinity, south: Infinity, north: -Infinity }
  for (const part of paths(shape)) for (const [lng, lat] of part) {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue
    box.west = Math.min(box.west, lng)
    box.east = Math.max(box.east, lng)
    box.south = Math.min(box.south, lat)
    box.north = Math.max(box.north, lat)
  }
  if (!Number.isFinite(box.west) || !Number.isFinite(box.south)) return null
  // Uma geometria muito curta ainda precisa de uma área visível para fitBounds.
  const pad = 0.0015
  if (box.east - box.west < pad) {
    const center = (box.east + box.west) / 2
    box.west = center - pad / 2; box.east = center + pad / 2
  }
  if (box.north - box.south < pad) {
    const center = (box.north + box.south) / 2
    box.south = center - pad / 2; box.north = center + pad / 2
  }
  return box
}

function distance(a: LngLat, b: LngLat): number {
  return Math.hypot((a[0] - b[0]) * 0.917, a[1] - b[1])
}
function middleOfLine(parts: LngLat[][]): LngLat | null {
  const lengths = parts.flatMap(part => part.slice(1).map((p, index) =>
    ({ a: part[index], b: p, length: distance(part[index], p) })))
  const total = lengths.reduce((sum, segment) => sum + segment.length, 0)
  if (total <= 0) return parts[0]?.[0] ?? null
  let remaining = total / 2
  for (const segment of lengths) {
    if (remaining <= segment.length) {
      const t = remaining / segment.length
      return [segment.a[0] + (segment.b[0] - segment.a[0]) * t,
        segment.a[1] + (segment.b[1] - segment.a[1]) * t]
    }
    remaining -= segment.length
  }
  return parts[0]?.[0] ?? null
}
function inRing(point: LngLat, ring: LngLat[]): boolean {
  const [x, y] = point
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j]
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside
  }
  return inside
}
function polygonCenter(ring: LngLat[]): LngLat | null {
  if (!ring.length) return null
  // Centroide do anel principal. Para formas côncavas, garante ponto na área.
  let sum = 0, x = 0, y = 0
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[i + 1]
    const f = ax * by - bx * ay
    sum += f; x += (ax + bx) * f; y += (ay + by) * f
  }
  const center: LngLat = Math.abs(sum) > 1e-12
    ? [x / (3 * sum), y / (3 * sum)]
    : ring[0]
  if (inRing(center, ring)) return center
  // Ponto entre o centro e uma aresta, recuado para dentro do contorno.
  const vertex = ring[0]
  for (const fraction of [0.2, 0.4, 0.6, 0.8]) {
    const candidate: LngLat = [vertex[0] + (center[0] - vertex[0]) * fraction,
      vertex[1] + (center[1] - vertex[1]) * fraction]
    if (inRing(candidate, ring)) return candidate
  }
  return vertex
}
export function shapeIconPoint(shape: MetaShapeFeature, territory?: TerritoryFeature): LngLat | null {
  const geometry = shape.geometry
  const parts = paths(shape)
  let result: LngLat | null
  if (geometry.type === 'LineString' || geometry.type === 'MultiLineString') {
    result = middleOfLine(parts)
  } else {
    const polygonRings = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    // Preferir a maior área quando um MultiPolygon tiver partes separadas.
    const sorted = [...polygonRings].sort((a, b) => {
      const area = (ring: LngLat[]) => Math.abs(ring.slice(1).reduce((sum, p, i) =>
        sum + ring[i][0] * p[1] - p[0] * ring[i][1], 0))
      return area(b[0] ?? []) - area(a[0] ?? [])
    })
    result = polygonCenter(sorted[0]?.[0] ?? [])
  }
  if (!territory || !result) return result
  const target = String(territory.properties.pdmKey || '')
  if (territoryForPoint(result, [territory]) === target) return result
  // Trajeto ou área cruzando subprefeituras: põe o marcador dentro da escolhida.
  for (const part of parts) for (let i = 1; i < part.length; i++) {
    const candidate: LngLat = [(part[i - 1][0] + part[i][0]) / 2,
      (part[i - 1][1] + part[i][1]) / 2]
    if (territoryForPoint(candidate, [territory]) === target) return candidate
  }
  return parts.flat().find(point => territoryForPoint(point, [territory]) === target) ?? null
}
