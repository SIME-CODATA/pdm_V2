import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { metasContent } from '../data/metas.content'
import { simplifyPdmBasemap } from './metas.basemap'
import { spreadOverlappingPins } from './metas.spiderfy'
import type { MapPinFeature } from './metas.spiderfy'
import type { PublishedPoint, TerritoryFeature, GeographicBounds } from './metas.geo'
import { allBounds, asPolygonCollection, featureBounds, validBounds, territoryKey, territoryForPoint } from './metas.geo'
import type { MetaShapeFeature } from './metas.layers'
import { metaShapeIntersectsTerritory } from './metas.layers'
import { MAP_ICON_CATEGORIES } from './metas.media'
import type { MapIconUrls } from './metas.media'
import { shapeBounds, shapeIconPoint } from './metas.shape-view'

maplibregl.setWorkerUrl(workerUrl)

interface Props {
  features: TerritoryFeature[]
  points: PublishedPoint[]
  lines: MetaShapeFeature[]
  polygons: MetaShapeFeature[]
  visibleCodes: string[]
  mask: unknown
  axis: string
  territory: string | null
  onTerritory: (key: string) => void
  onSelectMeta: (code: string) => void
  onSelectShape: (id: string) => void
  shapeMode: 'normal' | 'emphasis'
  focusedShapeId: string | null
  iconUrls: MapIconUrls
}

const SP_FALLBACK: GeographicBounds = { west: -46.85, east: -46.34, south: -24.02, north: -23.35 }
const asMapBounds = (b: GeographicBounds): [[number, number], [number, number]] =>
  [[b.west, b.south], [b.east, b.north]]
const asGeo = <T,>(data: T) => data as unknown as Parameters<maplibregl.GeoJSONSource['setData']>[0]
const EMPTY = { type: 'FeatureCollection' as const, features: [] as never[] }

// Apenas uma camada de acabamento: não substitui o mapa-base nem altera a geografia.
const OVERVIEW_COVER = {
  type: 'Feature' as const,
  geometry: {
    type: 'Polygon' as const,
    coordinates: [[[-48, -25], [-45, -25], [-45, -22], [-48, -22], [-48, -25]]],
  },
  properties: {},
}

/**
 * Ajusta os PNGs do CMS sem distorcer a arte: identifica o retângulo realmente
 * desenhado (alpha), mantém a proporção original e preserva a transparência.
 * O sprite final tem o mesmo tamanho do marcador de reserva.
 */
function prepareIconImage(source: HTMLImageElement | ImageBitmap): ImageData | null {
  const width = source.width
  const height = source.height
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return null

  const original = document.createElement('canvas')
  original.width = width
  original.height = height
  const originalCtx = original.getContext('2d', { willReadFrequently: true })
  if (!originalCtx) return null
  originalCtx.drawImage(source, 0, 0)

  const pixels = originalCtx.getImageData(0, 0, width, height).data
  let left = width, right = -1, top = height, bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = pixels[(y * width + x) * 4 + 3]
      if (alpha <= 18) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  if (right < left || bottom < top) return null

  const size = 36
  const margin = 4
  const contentWidth = right - left + 1
  const contentHeight = bottom - top + 1
  const scale = Math.min((size - 2 * margin) / contentWidth, (size - 2 * margin) / contentHeight)
  const drawWidth = contentWidth * scale
  const drawHeight = contentHeight * scale
  const output = document.createElement('canvas')
  output.width = size
  output.height = size
  const ctx = output.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(original, left, top, contentWidth, contentHeight,
    (size - drawWidth) / 2, (size - drawHeight) / 2, drawWidth, drawHeight)
  return ctx.getImageData(0, 0, size, size)
}

function fallbackIconImage(category: string): ImageData | null {
  const canvas = document.createElement('canvas')
  canvas.width = 36
  canvas.height = 36
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.arc(18, 18, 14, 0, 2 * Math.PI)
  ctx.fill()
  ctx.strokeStyle = '#557080'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.fillStyle = '#334c5c'
  ctx.font = 'bold 16px Arial'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(category.slice(0, 1).toUpperCase(), 18, 18)
  return ctx.getImageData(0, 0, 36, 36)
}

export function MetasMap({
  features, points, lines, polygons, visibleCodes, mask, axis, territory,
  onTerritory, onSelectMeta, onSelectShape, shapeMode, focusedShapeId, iconUrls,
}: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const initialized = useRef(false)
  const frameKey = useRef('')
  const current = useRef({ territory, onTerritory, onSelectMeta, onSelectShape })
  // Refs atualizadas após o render, conforme as regras atuais do React Hooks.
  useEffect(() => {
    current.current = { territory, onTerritory, onSelectMeta, onSelectShape }
  }, [territory, onTerritory, onSelectMeta, onSelectShape])

  const pointFeatures = useMemo<MapPinFeature[]>(() => points.flatMap(point => {
    const key = territoryForPoint(point.position, features)
    return key ? [{
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: point.position },
      properties: { code: point.code, number: point.number, color: point.color,
        axis: point.axis, key, id: point.id },
    }] : []
  }), [points, features])

  const filteredPoints = useMemo(() => {
    const selected = new Set(visibleCodes)
    return pointFeatures.filter(point => selected.has(point.properties.code) &&
      (!axis || point.properties.axis === axis))
  }, [pointFeatures, visibleCodes, axis])

  const filteredShapes = useMemo(() => {
    const visible = new Set(visibleCodes)
    const region = territory ? features.find(f => f.properties.pdmKey === territory) : undefined
    const matches = (shape: MetaShapeFeature) => visible.has(shape.properties.code) &&
      (!axis || shape.properties.axis === axis) &&
      (!region || metaShapeIntersectsTerritory(shape, region))
    return { lines: lines.filter(matches), polygons: polygons.filter(matches) }
  }, [lines, polygons, visibleCodes, axis, territory, features])

  const focusedShape = useMemo(() =>
    [...filteredShapes.lines, ...filteredShapes.polygons].find(
      shape => shape.properties.id === focusedShapeId,
    ), [filteredShapes, focusedShapeId])
  const displayedShapes = useMemo(() => {
    if (!territory) return { lines: [], polygons: [] }
    if (!focusedShape) return filteredShapes
    return {
      lines: filteredShapes.lines.filter(shape => shape.properties.id === focusedShapeId),
      polygons: filteredShapes.polygons.filter(shape => shape.properties.id === focusedShapeId),
    }
  }, [territory, focusedShape, focusedShapeId, filteredShapes])

  // Uma fonte para linhas/áreas e outra para os ícones. Os pins originais são independentes.
  const renderShapesRef = useRef<() => void>(() => {})
  useEffect(() => {
    renderShapesRef.current = () => {
      const map = mapRef.current
      if (!map || !initialized.current) return
      ;(map.getSource('pdm-meta-lines') as maplibregl.GeoJSONSource | undefined)
        ?.setData(asGeo({ type: 'FeatureCollection', features: displayedShapes.lines }))
      ;(map.getSource('pdm-meta-polygons') as maplibregl.GeoJSONSource | undefined)
        ?.setData(asGeo({ type: 'FeatureCollection', features: displayedShapes.polygons }))
      const selectedRegion = territory
        ? features.find(feature => feature.properties.pdmKey === territory) : undefined
      const icons = [...displayedShapes.lines, ...displayedShapes.polygons].flatMap(shape => {
        const position = shapeIconPoint(shape, selectedRegion)
        const category = 'iconCategory' in shape.properties &&
          typeof shape.properties.iconCategory === 'string'
          ? shape.properties.iconCategory
          : (shape.geometry.type === 'LineString' || shape.geometry.type === 'MultiLineString'
            ? 'mobilidade' : 'urbana')
        return position ? [{
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: position },
          properties: { ...shape.properties, icon: `pdm-icon-${category}` },
        }] : []
      })
      ;(map.getSource('pdm-meta-icons') as maplibregl.GeoJSONSource | undefined)
        ?.setData(asGeo({ type: 'FeatureCollection', features: icons }))
    }
  }, [displayedShapes, territory, features])

  // Funções sempre atuais para os eventos do MapLibre (sem recriar o mapa a cada filtro).
  const renderPinsRef = useRef<() => void>(() => {})
  useEffect(() => {
    renderPinsRef.current = () => {
      const map = mapRef.current
      if (!map || !initialized.current) return
      const dots = map.getSource('pdm-public-points') as maplibregl.GeoJSONSource | undefined
      if (dots) dots.setData(asGeo({ type: 'FeatureCollection', features: filteredPoints }))
      const numberSource = map.getSource('pdm-detail-points') as maplibregl.GeoJSONSource | undefined
      const lineSource = map.getSource('pdm-pin-leaders') as maplibregl.GeoJSONSource | undefined
      const anchorSource = map.getSource('pdm-pin-anchors') as maplibregl.GeoJSONSource | undefined
      if (!numberSource || !lineSource || !anchorSource) return
      const local = territory ? filteredPoints.filter(point => point.properties.key === territory) : []
      const spread = local.length ? spreadOverlappingPins(local,
        coords => map.project(coords), coords => map.unproject(coords)) : null
      numberSource.setData(asGeo({ type: 'FeatureCollection', features: spread?.pins ?? [] }))
      lineSource.setData(asGeo({ type: 'FeatureCollection', features: spread?.leaders ?? [] }))
      anchorSource.setData(asGeo({ type: 'FeatureCollection', features: spread?.anchors ?? [] }))
    }
  }, [filteredPoints, territory])

  const applyCamera = useCallback((animate = true) => {
    const map = mapRef.current
    const holder = container.current
    if (!map || !initialized.current || !holder || holder.clientWidth < 50 || holder.clientHeight < 50) return
    const feature = territory ? features.find(item => item.properties.pdmKey === territory) : undefined
    const focusBounds = territory && focusedShape ? shapeBounds(focusedShape) : null
    const selection = focusBounds ?? (feature ? featureBounds(feature) : null)
    const isRegion = validBounds(selection)
    const cityBounds = allBounds(features)
    const bounds = isRegion ? selection : validBounds(cityBounds) ? cityBounds : SP_FALLBACK
    const key = [territory || 'cidade', focusedShape?.properties.id ?? '',
      bounds.west, bounds.south, bounds.east, bounds.north,
      holder.clientWidth, holder.clientHeight].join(':')
    if (frameKey.current === key) return
    frameKey.current = key

    if (isRegion) {
      // Enquadramento por geometria: mostra o território inteiro sem aplicar zoom
      // artificial que corte as bordas. maxZoom alto permite ampliar os menores.
      const camera = map.cameraForBounds(asMapBounds(bounds), {
        padding: focusBounds
          ? { top: 100, right: 56, bottom: 150, left: 56 }
          : { top: 24, right: 24, bottom: 24, left: 24 },
        maxZoom: 15,
      })
      if (camera && typeof camera.zoom === 'number' && Number.isFinite(camera.zoom)) {
        map.easeTo({ center: camera.center, zoom: camera.zoom,
          duration: animate ? (focusBounds ? 950 : 850) : 0, essential: true })
      }
    } else {
      map.fitBounds(asMapBounds(bounds), { padding: 24, duration: animate ? 700 : 0, essential: true })
    }
  }, [features, territory, focusedShape])
  const applyCameraRef = useRef(applyCamera)
  useEffect(() => {
    applyCameraRef.current = applyCamera
  }, [applyCamera])

  useEffect(() => {
    if (!container.current) return
    const map = new maplibregl.Map({
      container: container.current,
      style: metasContent.mapStyle,
      // O estilo Liberty contém filtros highway-shield inválidos e um endpoint
      // de glifos que responde 404. Corrigimos ANTES de o worker processá-lo.
      // O texto continua com o fallback de fontes locais do MapLibre moderno.
      transformStyle: (_previousStyle, nextStyle) => {
        const corrected = { ...nextStyle }
        delete corrected.glyphs
        const shieldLayers = new Set([
          'highway-shield-non-us', 'highway-shield-us-interstate', 'road_shield_us',
        ])
        corrected.layers = nextStyle.layers.filter(layer => !shieldLayers.has(layer.id))
        return corrected
      },
      bounds: asMapBounds(SP_FALLBACK),
      fitBoundsOptions: { padding: 20 },
      attributionControl: {},
      dragPan: false, dragRotate: false, scrollZoom: false,
      boxZoom: false, doubleClickZoom: false, keyboard: false, touchZoomRotate: false,
    })
    mapRef.current = map
    initialized.current = false
    frameKey.current = ''

    const clickedTerritory = (e: maplibregl.MapLayerMouseEvent) => {
      // Um pin numerado tem prioridade sobre a camada invisível de territórios.
      if (current.current.territory && map.queryRenderedFeatures(e.point, {
        layers: ['pdm-public-numbered', 'pdm-meta-lines-layer', 'pdm-meta-polygon-fill',
          'pdm-meta-icon-symbol', 'pdm-meta-icon-backdrop'].filter(id => Boolean(map.getLayer(id))),
      }).length) return
      const props = e.features?.[0]?.properties
      const key = typeof props?.pdmKey === 'string' ? props.pdmKey : territoryKey(String(props?.nome || ''))
      if (key) current.current.onTerritory(key)
    }
    const clickedDetailPoint = (e: maplibregl.MapLayerMouseEvent) => {
      const code = e.features?.[0]?.properties?.code
      if (typeof code === 'string' && current.current.territory) current.current.onSelectMeta(code)
    }
    const clickedShape = (e: maplibregl.MapLayerMouseEvent) => {
      if (!current.current.territory) return
      // O pin numerado prevalece quando os alvos se sobrepõem.
      if (map.queryRenderedFeatures(e.point, { layers: ['pdm-public-numbered'] }).length) return
      const id = e.features?.[0]?.properties?.id
      if (typeof id === 'string') current.current.onSelectShape(id)
    }
    const hoverOn = () => { map.getCanvas().style.cursor = 'pointer' }
    const hoverOff = () => { map.getCanvas().style.cursor = '' }
    const afterMovement = () => renderPinsRef.current()

    const loaded = () => {
      simplifyPdmBasemap(map)
      // No modo cidade, cobrir todos os nomes e ruas com cinza claro.
      // Na subprefeitura selecionada esta cobertura desaparece.
      map.addSource('pdm-overview-cover-source', { type: 'geojson', data: asGeo(OVERVIEW_COVER) })
      map.addLayer({ id: 'pdm-overview-cover', type: 'fill', source: 'pdm-overview-cover-source',
        paint: { 'fill-color': '#F1F2F3', 'fill-opacity': 1 } })
      map.addSource('pdm-regions', { type: 'geojson', data: asGeo(EMPTY) })
      map.addLayer({ id: 'pdm-area-fill', type: 'fill', source: 'pdm-regions',
        paint: { 'fill-color': '#A7ABB1', 'fill-opacity': 0.30 } })
      // No detalhe, o restante da cidade recebe um véu muito leve. No mapa
      // inteiro ele fica oculto, preservando 100% do visual já aprovado.
      map.addLayer({ id: 'pdm-neighbor-veil', type: 'fill', source: 'pdm-regions',
        filter: ['!=', ['get', 'pdmKey'], ''],
        layout: { visibility: 'none' },
        paint: { 'fill-color': '#F2F3F5', 'fill-opacity': 0.36 } })
      map.addLayer({ id: 'pdm-region-selected', type: 'fill', source: 'pdm-regions',
        filter: ['==', ['get', 'pdmKey'], ''],
        paint: { 'fill-color': '#93C5E0', 'fill-opacity': .12 } })
      map.addLayer({ id: 'pdm-region-border', type: 'line', source: 'pdm-regions',
        paint: { 'line-color': '#596168', 'line-width': 1.35, 'line-opacity': .9 } })
      // Halo suavemente desfocado + traço nítido para destacar a borda real.
      map.addLayer({ id: 'pdm-selected-border-halo', type: 'line', source: 'pdm-regions',
        filter: ['==', ['get', 'pdmKey'], ''], layout: { visibility: 'none' },
        paint: { 'line-color': '#FFFFFF', 'line-width': 7,
          'line-opacity': .86, 'line-blur': 1.4 } })
      map.addLayer({ id: 'pdm-selected-border', type: 'line', source: 'pdm-regions',
        filter: ['==', ['get', 'pdmKey'], ''], layout: { visibility: 'none' },
        paint: { 'line-color': '#3F4853', 'line-width': 3.3, 'line-opacity': 1 } })
      map.addLayer({ id: 'pdm-region-hit', type: 'fill', source: 'pdm-regions',
        paint: { 'fill-color': '#FFFFFF', 'fill-opacity': 0.005 } })
      map.addSource('pdm-exterior-mask', { type: 'geojson', data: asGeo(EMPTY) })
      map.addLayer({ id: 'pdm-exterior-fill', type: 'fill', source: 'pdm-exterior-mask',
        paint: { 'fill-color': '#F2F3F4', 'fill-opacity': 1 } }, 'pdm-area-fill')
      // Sobreposição de geometrias ativas, abaixo dos contornos territoriais
      // e abaixo dos pins. Sem mexer na cobertura, máscara ou mapa-base.
      map.addSource('pdm-meta-polygons', { type: 'geojson', data: asGeo(EMPTY) })
      map.addLayer({ id: 'pdm-meta-polygon-fill', type: 'fill', source: 'pdm-meta-polygons',
        paint: { 'fill-color': ['get', 'color'], 'fill-opacity': .22 } }, 'pdm-region-border')
      map.addLayer({ id: 'pdm-meta-polygon-outline', type: 'line', source: 'pdm-meta-polygons',
        paint: { 'line-color': ['get', 'color'], 'line-width': 1.5, 'line-opacity': .72 } }, 'pdm-region-border')
      map.addSource('pdm-meta-lines', { type: 'geojson', data: asGeo(EMPTY) })
      map.addLayer({ id: 'pdm-meta-lines-layer', type: 'line', source: 'pdm-meta-lines',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': .82 } }, 'pdm-region-border')
      // Um ícone compacto por geometria, com borda clara para não poluir o mapa.
      map.addSource('pdm-meta-icons', { type: 'geojson', data: asGeo(EMPTY) })
      for (const category of MAP_ICON_CATEGORIES) {
        const image = fallbackIconImage(category)
        if (image && !map.hasImage(`pdm-icon-${category}`)) {
          map.addImage(`pdm-icon-${category}`, image)
        }
      }
      map.addLayer({ id: 'pdm-meta-icon-backdrop', type: 'circle', source: 'pdm-meta-icons',
        paint: { 'circle-radius': 16, 'circle-color': '#FFFFFF',
          'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 1.1,
          'circle-opacity': .92 } })
      map.addLayer({ id: 'pdm-meta-icon-symbol', type: 'symbol', source: 'pdm-meta-icons',
        layout: { 'icon-image': ['get', 'icon'], 'icon-size': .85,
          'icon-allow-overlap': true, 'icon-ignore-placement': false } })
      map.addSource('pdm-public-points', { type: 'geojson', data: asGeo(EMPTY) })
      map.addLayer({ id: 'pdm-public-dots', type: 'circle', source: 'pdm-public-points',
        paint: { 'circle-color': ['get', 'color'], 'circle-radius': 3.5,
          'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 0.4 } })
      map.addSource('pdm-pin-leaders', { type: 'geojson', data: asGeo(EMPTY) })
      map.addLayer({ id: 'pdm-pin-leaders-layer', type: 'line', source: 'pdm-pin-leaders',
        paint: { 'line-color': '#5F666D', 'line-width': 1, 'line-opacity': .6 } })
      map.addSource('pdm-pin-anchors', { type: 'geojson', data: asGeo(EMPTY) })
      map.addLayer({ id: 'pdm-pin-anchors-layer', type: 'circle', source: 'pdm-pin-anchors',
        paint: { 'circle-color': '#596168', 'circle-radius': 2, 'circle-opacity': .7 } })
      map.addSource('pdm-detail-points', { type: 'geojson', data: asGeo(EMPTY) })
      map.addLayer({ id: 'pdm-public-numbered', type: 'circle', source: 'pdm-detail-points',
        layout: { visibility: 'none' },
        paint: { 'circle-color': ['get', 'color'], 'circle-radius': 12,
          'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2 } })
      map.addLayer({ id: 'pdm-public-numbers', type: 'symbol', source: 'pdm-detail-points',
        layout: { visibility: 'none', 'text-field': ['get', 'number'], 'text-size': 11,
          'text-allow-overlap': true, 'text-ignore-placement': true },
        paint: { 'text-color': '#FFFFFF' } })

      for (const id of ['pdm-meta-lines-layer', 'pdm-meta-polygon-fill',
        'pdm-meta-polygon-outline', 'pdm-meta-icon-backdrop', 'pdm-meta-icon-symbol']) {
        map.on('click', id, clickedShape)
        map.on('mouseenter', id, hoverOn)
        map.on('mouseleave', id, hoverOff)
      }
      map.on('click', 'pdm-region-hit', clickedTerritory)
      map.on('click', 'pdm-public-numbered', clickedDetailPoint)
      map.on('mouseenter', 'pdm-region-hit', hoverOn)
      map.on('mouseleave', 'pdm-region-hit', hoverOff)
      map.on('mouseenter', 'pdm-public-numbered', hoverOn)
      map.on('mouseleave', 'pdm-public-numbered', hoverOff)
      map.on('moveend', afterMovement)
      initialized.current = true
      // Os dados podem ter chegado antes do style.load. Inicializar já com os dados atuais.
      applyCameraRef.current(false)
      renderShapesRef.current()
      renderPinsRef.current()
    }
    map.on('load', loaded)

    // O ResizeObserver detecta quando o layout/CSS e o painel lateral terminam
    // de ajustar o espaço. Não é necessário atualizar o navegador para redesenhar.
    let frame: number | null = null
    let lastWidth = 0
    let lastHeight = 0
    const observer = new ResizeObserver(() => {
      if (frame !== null) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        frame = null
        if (mapRef.current !== map || !container.current) return
        const { clientWidth, clientHeight } = container.current
        if (!clientWidth || !clientHeight || (lastWidth === clientWidth && lastHeight === clientHeight)) return
        lastWidth = clientWidth
        lastHeight = clientHeight
        map.resize()
        // Não interromper uma transição territorial com um enquadramento instantâneo.
        if (initialized.current && !map.isMoving()) {
          frameKey.current = ''
          applyCameraRef.current(true)
        }
      })
    })
    observer.observe(container.current)

    return () => {
      observer.disconnect()
      if (frame !== null) cancelAnimationFrame(frame)
      map.off('load', loaded)
      map.off('moveend', afterMovement)
      for (const id of ['pdm-meta-lines-layer', 'pdm-meta-polygon-fill',
        'pdm-meta-polygon-outline', 'pdm-meta-icon-backdrop', 'pdm-meta-icon-symbol']) {
        if (!map.getLayer(id)) continue
        map.off('click', id, clickedShape)
        map.off('mouseenter', id, hoverOn)
        map.off('mouseleave', id, hoverOff)
      }
      if (map.getLayer('pdm-region-hit')) {
        map.off('click', 'pdm-region-hit', clickedTerritory)
        map.off('mouseenter', 'pdm-region-hit', hoverOn)
        map.off('mouseleave', 'pdm-region-hit', hoverOff)
      }
      if (map.getLayer('pdm-public-numbered')) {
        map.off('click', 'pdm-public-numbered', clickedDetailPoint)
        map.off('mouseenter', 'pdm-public-numbered', hoverOn)
        map.off('mouseleave', 'pdm-public-numbered', hoverOff)
      }
      initialized.current = false
      map.remove()
      mapRef.current = null
      frameKey.current = ''
    }
  }, [])

  // As fontes oficiais são independentes: cada uma pode carregar em um momento diferente.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !initialized.current) {
      const onLoad = () => {
        const source = map?.getSource('pdm-regions') as maplibregl.GeoJSONSource | undefined
        source?.setData(asGeo({ type: 'FeatureCollection', features }))
        applyCameraRef.current(false)
      }
      map?.once('load', onLoad)
      return () => { map?.off('load', onLoad) }
    }
    const source = map.getSource('pdm-regions') as maplibregl.GeoJSONSource | undefined
    source?.setData(asGeo({ type: 'FeatureCollection', features }))
    applyCameraRef.current()
  }, [features])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const sync = () => {
      (map.getSource('pdm-exterior-mask') as maplibregl.GeoJSONSource | undefined)
        ?.setData(asGeo(asPolygonCollection(mask)))
    }
    if (initialized.current) sync()
    else map.once('load', sync)
    return () => { map.off('load', sync) }
  }, [mask])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const sync = () => {
      if (!initialized.current) return
      map.setLayoutProperty('pdm-overview-cover', 'visibility', territory ? 'none' : 'visible')
      map.setLayoutProperty('pdm-public-dots', 'visibility', territory ? 'none' : 'visible')
      const showGeometries = Boolean(territory)
      for (const id of ['pdm-meta-polygon-fill', 'pdm-meta-polygon-outline',
        'pdm-meta-lines-layer', 'pdm-meta-icon-backdrop', 'pdm-meta-icon-symbol']) {
        map.setLayoutProperty(id, 'visibility', showGeometries ? 'visible' : 'none')
      }
      const showPins = Boolean(territory && shapeMode === 'normal' && !focusedShape)
      for (const id of ['pdm-public-numbered', 'pdm-public-numbers',
        'pdm-pin-leaders-layer', 'pdm-pin-anchors-layer']) {
        map.setLayoutProperty(id, 'visibility', showPins ? 'visible' : 'none')
      }
      const emphasis = shapeMode === 'emphasis' || Boolean(focusedShape)
      map.setPaintProperty('pdm-meta-polygon-fill', 'fill-opacity', emphasis ? .30 : .10)
      map.setPaintProperty('pdm-meta-polygon-outline', 'line-opacity', emphasis ? 1 : .52)
      map.setPaintProperty('pdm-meta-polygon-outline', 'line-width', emphasis ? 2.6 : 1.2)
      map.setPaintProperty('pdm-meta-lines-layer', 'line-opacity', emphasis ? 1 : .46)
      map.setPaintProperty('pdm-meta-lines-layer', 'line-width', emphasis ? 4.2 : 2)
      const axisColor = metasContent.axes.find(item => item.name === axis)?.color
      // Fora do detalhe, as mesmas regras visuais anteriores são mantidas.
      map.setPaintProperty('pdm-area-fill', 'fill-color', axis && !territory
        ? axisColor ?? '#A7ABB1' : '#A7ABB1')
      map.setPaintProperty('pdm-area-fill', 'fill-opacity', axis && !territory ? .35 : .30)
      map.setPaintProperty('pdm-region-border', 'line-color', axis && !territory
        ? axisColor ?? '#596168' : '#596168')
      map.setPaintProperty('pdm-region-border', 'line-width', territory ? 1.05 : axis ? 1.6 : 1.35)
      map.setPaintProperty('pdm-region-border', 'line-opacity', territory ? .58 : .9)
      map.setPaintProperty('pdm-region-border', 'line-blur', territory ? .35 : 0)

      // Com território selecionado: clarear os vizinhos e reforçar o contorno.
      // O contorno passa à cor do eixo apenas se houver eixo selecionado.
      for (const id of ['pdm-neighbor-veil', 'pdm-selected-border-halo', 'pdm-selected-border']) {
        map.setLayoutProperty(id, 'visibility', territory ? 'visible' : 'none')
      }
      map.setFilter('pdm-neighbor-veil', ['!=', ['get', 'pdmKey'], territory || ''])
      map.setFilter('pdm-region-selected', ['==', ['get', 'pdmKey'], territory || ''])
      map.setFilter('pdm-selected-border-halo', ['==', ['get', 'pdmKey'], territory || ''])
      map.setFilter('pdm-selected-border', ['==', ['get', 'pdmKey'], territory || ''])
      map.setPaintProperty('pdm-region-selected', 'fill-color', territory && axisColor ? axisColor : '#93C5E0')
      map.setPaintProperty('pdm-region-selected', 'fill-opacity', territory ? .12 : 0)
      map.setPaintProperty('pdm-selected-border', 'line-color', territory && axisColor ? axisColor : '#3F4853')
      renderPinsRef.current()
      renderShapesRef.current()
      applyCameraRef.current()
    }
    if (initialized.current) sync()
    else map.once('load', sync)
    return () => { map.off('load', sync) }
  }, [filteredPoints, displayedShapes, axis, territory, features, shapeMode, focusedShape])

  // Carrega o PNG original da Media Library e recorta apenas as margens
  // transparentes. Não reinicializa o MapLibre nem altera as geometrias.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    let cancelled = false

    const load = async () => {
      for (const [category, url] of Object.entries(iconUrls)) {
        if (cancelled || !url) continue
        try {
          const response = await map.loadImage(url)
          if (cancelled || mapRef.current !== map) return
          const image = prepareIconImage(response.data as HTMLImageElement | ImageBitmap)
          if (!image) {
            console.warn('PNG sem área visível:', category)
            continue
          }
          const name = `pdm-icon-${category}`
          if (map.hasImage(name)) map.updateImage(name, image)
          else map.addImage(name, image)
        } catch (error) {
          if (!cancelled) {
            console.warn('Falha ao carregar ícone da Media Library:', category, url, error)
          }
        }
      }
    }
    if (initialized.current) sync()
    else map.once('load', sync)
    return () => { map.off('load', sync) }
  }, [mask])

    if (initialized.current) void load()
    else map.once('load', load)
    return () => {
      cancelled = true
      map.off('load', load)
    }
  }, [iconUrls])

  return <div className="h-full min-h-75 w-full overflow-hidden bg-[#f4f5f5] min-[981px]:min-h-82.5" ref={container} role="region"
    aria-label={territory ? 'Mapa da subprefeitura selecionada, com pins numerados' : 'Mapa de São Paulo em cinza com pontos das metas'} />
}
