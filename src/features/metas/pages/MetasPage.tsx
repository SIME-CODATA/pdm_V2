import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  getActiveMetaLayers,
  getMascaraGeojson,
  getMetaLineLayer,
  getMetaPolygonLayer,
  getMetaPublishedGeojson,
  getSubprefeiturasGeojson,
} from '../api/metas.repository'
import { useMetas, useMetaMapPayload } from '../hooks/useMetas'
import { getPublishedPoints, getTerritories, territoryForPoint, territoryKey, territoryName } from '../map/metas.geo'
import { mergePublishedPoints, metaShapeIntersectsTerritory, parsePublishedMetaLayers } from '../map/metas.layers'
import { getMapIconTags, getPublicMapIconUrls, iconCategoryFromMeta } from '../map/metas.media'
import type { MapIconUrls } from '../map/metas.media'
import { searchMatches, sameName } from '../lib/metas.utils'
import type { MetaSummary } from '../api/metas.schemas'
import { MetaCard } from '../components/MetaCard'
import { MetaModal } from '../components/MetaModal'
import { MetasFilters } from '../components/MetasFilters'
import { OverviewPanel } from '../components/OverviewPanel'
import { metasContent } from '../data/metas.content'

const LazyMetasMap = lazy(() => import('../map/MetasMap').then(module => ({ default: module.MetasMap })))
const NO_METAS: MetaSummary[] = []
const NO_ICONS: MapIconUrls = {}
const NOTICE_CLASS = 'my-1 rounded bg-[#fff4e5] px-3 py-2 text-xs text-[#594226]'
const FEEDBACK_CLASS = 'px-4 py-6 text-center text-sm text-[#45515a]'
const LEGEND_BADGE = 'inline-block min-w-[114px] rounded-full px-3 py-1 text-center text-[10px] leading-tight whitespace-nowrap text-white'

/** Fallback exclusivamente de GeoJSON público, quando a API agregada não traz pontos. */
async function loadPublishedIndividual(metas: MetaSummary[], signal: AbortSignal): Promise<{ raw: unknown[]; errors: number }> {
  const eligible = metas.filter(meta => meta.regionalizada)
  const raw: unknown[] = []
  let index = 0
  let errors = 0
  await Promise.all(Array.from({ length: Math.min(4, eligible.length) }, async () => {
    while (index < eligible.length && !signal.aborted) {
      const meta = eligible[index++]
      try {
        const payload = await getMetaPublishedGeojson(meta.codigo, signal)
        raw.push({ codigo: meta.codigo, mapa: payload })
      } catch (error) {
        if (signal.aborted) return
        errors++
        console.warn('GeoJSON público indisponível para a meta', meta.codigo, error)
      }
    }
  }))
  return { raw, errors }
}

/** As três rotas podem ser respondidas por versões diferentes do backend.
 * Promise.allSettled mantém o material que chegou, mesmo se uma das rotas falhar.
 * O parser desduplica as geometrias retornadas por mais de uma rota. */
async function loadActiveLayers(signal: AbortSignal): Promise<{ payloads: unknown[]; errors: number }> {
  const results = await Promise.allSettled([
    getActiveMetaLayers(signal),
    getMetaLineLayer(signal),
    getMetaPolygonLayer(signal),
  ])
  if (signal.aborted) throw new Error('Consulta cancelada')
  const payloads: unknown[] = []
  let errors = 0
  for (const result of results) {
    if (result.status === 'fulfilled') payloads.push(result.value)
    else errors++
  }
  if (!payloads.length) throw new Error('As três rotas de geometrias públicas falharam')
  return { payloads, errors }
}

export function MetasPage() {
  const [axis, setAxis] = useState('')
  const [search, setSearch] = useState('')
  const [territory, setTerritory] = useState<string | null>(null)
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [activeCode, setActiveCode] = useState<string | null>(null)
  const [shapeMode, setShapeMode] = useState<'normal' | 'emphasis'>('normal')
  const [focusedShapeId, setFocusedShapeId] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const { data, error, isPending, refetch } = useMetas()
  const mapPayload = useMetaMapPayload()
  const subprefPayload = useQuery({
    queryKey: ['pdm-v2', 'geo', 'subprefeituras', 'api'],
    queryFn: ({ signal }) => getSubprefeiturasGeojson(signal),
    staleTime: 30 * 60_000, retry: 1,
  })
  const maskPayload = useQuery({
    queryKey: ['pdm-v2', 'geo', 'mascara', 'api'],
    queryFn: ({ signal }) => getMascaraGeojson(signal),
    staleTime: 30 * 60_000, retry: 0,
  })
  const activeLayersPayload = useQuery({
    queryKey: ['pdm-v2', 'geo', 'camadas', 'metas', 'ativa', 'completa'],
    queryFn: ({ signal }) => loadActiveLayers(signal),
    staleTime: 5 * 60_000, retry: 1,
  })

  const publicIcons = useQuery({
    queryKey: ['pdm-v2', 'media', 'icons', 'map'],
    queryFn: ({ signal }) => getPublicMapIconUrls(signal),
    enabled: Boolean(territory),
    staleTime: 30 * 60_000,
    retry: 1,
  })

  const metas = data?.metas ?? NO_METAS
  const territories = useMemo(() => getTerritories(subprefPayload.data), [subprefPayload.data])
  const metaLayers = useMemo(
    () => parsePublishedMetaLayers(activeLayersPayload.data?.payloads ?? [], metas),
    [activeLayersPayload.data, metas],
  )
  const allPublishedPoints = useMemo(
    () => getPublishedPoints(mapPayload.data, metas), [mapPayload.data, metas],
  )
  const explicitNotPublished = (mapPayload.data as { metadata?: { fonte_publicada?: boolean } } | undefined)
    ?.metadata?.fonte_publicada === false
  const missingGlobalPoints = !mapPayload.isPending && !activeLayersPayload.isPending &&
    allPublishedPoints.length === 0 && metaLayers.points.length === 0
  const individual = useQuery({
    queryKey: ['pdm-v2', 'geo', 'individual', metas.map(meta => meta.codigo).join(',')],
    queryFn: ({ signal }) => loadPublishedIndividual(metas, signal),
    enabled: metas.length > 0 && missingGlobalPoints && !explicitNotPublished,
    staleTime: 15 * 60_000, retry: 0,
  })

  const points = useMemo(() => mergePublishedPoints(
    metaLayers.points,
    allPublishedPoints,
    getPublishedPoints({ items: individual.data?.raw }, metas),
  ), [metaLayers.points, allPublishedPoints, individual.data, metas])
  const filtered = useMemo(() => metas.filter(meta =>
    searchMatches(meta, search) && (!axis || sameName(meta.eixo.nome, axis))), [metas, axis, search])

  /** Índice único meta -> subprefeituras derivado de pontos, linhas e polígonos. */
  const byCode = useMemo(() => {
    const codes = new Map<string, Set<string>>()
    const assign = (code: string, key: string) => {
      if (!key) return
      const list = codes.get(code) ?? new Set<string>()
      list.add(key)
      codes.set(code, list)
    }
    for (const point of points) {
      assign(point.code, territoryForPoint(point.position, territories.features))
    }
    for (const shape of [...metaLayers.lines, ...metaLayers.polygons]) {
      for (const feature of territories.features) {
        if (metaShapeIntersectsTerritory(shape, feature)) {
          assign(shape.properties.code, String(feature.properties.pdmKey || ''))
        }
      }
    }
    return codes
  }, [points, metaLayers.lines, metaLayers.polygons, territories.features])

  const selectedFeature = territory
    ? territories.features.find(feature => feature.properties.pdmKey === territory)
    : undefined
  const selectedTerritoryName = selectedFeature ? territoryName(selectedFeature) : ''
  // A informação publicada no GeoJSON também regionaliza uma meta sem pin.
  const isRegional = (meta: MetaSummary) => meta.regionalizada || byCode.has(meta.codigo)
  const regionalMetas = territory ? filtered.filter(meta => isRegional(meta) && (
    meta.subprefeituras.some(name => territoryKey(name) === territory) ||
    byCode.get(meta.codigo)?.has(territory)
  )) : []
  const generalMetas = territory ? filtered.filter(meta => !isRegional(meta)) : []
  const shown = territory ? [...regionalMetas, ...generalMetas] : filtered
  const numberWithPoints = useMemo(() => new Set(points.map(point => point.code)), [points])
  const allShapes = useMemo(() => [...metaLayers.lines, ...metaLayers.polygons], [metaLayers])
  const visibleShapeCodes = useMemo(() => new Set(filtered.map(meta => meta.codigo)), [filtered])
  const selectedShape = focusedShapeId
    ? allShapes.find(shape => shape.properties.id === focusedShapeId &&
      visibleShapeCodes.has(shape.properties.code)) ?? null : null
  const visibleRegionalShapes = useMemo(() => {
    if (!territory) return []
    const region = territories.features.find(item => item.properties.pdmKey === territory)
    if (!region) return []
    return allShapes.filter(shape => visibleShapeCodes.has(shape.properties.code) &&
      metaShapeIntersectsTerritory(shape, region))
  }, [territory, territories.features, allShapes, visibleShapeCodes])
  // Busca tags somente das metas com geometria visível na subprefeitura selecionada.
  const visibleShapeMetaCodes = useMemo(() => [...new Set(visibleRegionalShapes.map(
    shape => shape.properties.code))].sort(), [visibleRegionalShapes])
  const mapTags = useQuery({
    queryKey: ['pdm-v2', 'geo', 'icone-tema', visibleShapeMetaCodes.join(',')],
    queryFn: ({ signal }) => getMapIconTags(visibleShapeMetaCodes, signal),
    enabled: Boolean(territory && visibleShapeMetaCodes.length),
    staleTime: 30 * 60_000, retry: 0,
  })
  const shapesWithIcons = useMemo(() => {
    const summaryCategories = new Map(metas.map(meta => [meta.codigo, iconCategoryFromMeta(meta)]))
    const update = (shape: (typeof metaLayers.lines)[number]) => {
      const category = mapTags.data?.[shape.properties.code] ?? summaryCategories.get(shape.properties.code)
      if (!category || category === shape.properties.iconCategory) return shape
      return { ...shape, properties: { ...shape.properties, iconCategory: category } }
    }
    return { lines: metaLayers.lines.map(update), polygons: metaLayers.polygons.map(update) }
  }, [metaLayers.lines, metaLayers.polygons, mapTags.data, metas])

  const visibleLinesCount = visibleRegionalShapes.filter(shape =>
    shape.geometry.type === 'LineString' || shape.geometry.type === 'MultiLineString').length
  const visiblePolygonsCount = visibleRegionalShapes.length - visibleLinesCount



  useEffect(() => { if (listRef.current) listRef.current.scrollTop = 0 }, [territory, axis, search])

  function changeTerritory(next: string | null) {
    setTerritory(next)
    setFocusedShapeId(null)
    setShapeMode('normal')
  }
  function selectShape(id: string) {
    const shape = allShapes.find(item => item.properties.id === id)
    if (!shape || !territory) return
    setFocusedShapeId(id)
    setShapeMode('emphasis')
    setActiveCode(shape.properties.code)
  }
  function selectPoint(code: string) {
    setActiveCode(code)
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-meta-code="${code}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }))
  }
  function openMeta(code: string) {
    setActiveCode(code)
    setSelectedCode(code)
  }
  function renderMeta(meta: MetaSummary) {
    const aggregated = Boolean(territory && meta.regionalizada &&
      meta.subprefeituras.some(name => territoryKey(name) === territory) &&
      !byCode.get(meta.codigo)?.has(territory))
    return (
      <div key={meta.codigo} className="shrink-0">
        <MetaCard meta={meta} aggregated={aggregated} isRegionalized={isRegional(meta)}
          selected={meta.codigo === activeCode} onOpen={openMeta} />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-content px-6 pt-7.5 pb-25 text-[#182035] sm:px-8">
      <OverviewPanel metas={metas} total={data?.total ?? metas.length} />

      <section className="mt-[clamp(34px,5vw,72px)]" aria-labelledby="metas-rework-title">
        <header className="mb-4">
          <h1 id="metas-rework-title" className="mb-3 text-[clamp(22px,2.1vw,31px)] leading-tight font-normal uppercase text-[#66c5d6]">
            VISUALIZAÇÃO REGIONALIZADA
          </h1>
          <p className="text-[13px] leading-snug text-[#151515] sm:text-[15px]">
            Aqui você encontra todas as metas do Programa.<br />
            Use o filtro ao lado ou clique nas regiões do mapa<br />
            para navegar. Clique na meta para ver mais detalhes.
          </p>
        </header>

        <div className="mt-3 grid grid-cols-1 items-center gap-4 min-[981px]:grid-cols-[minmax(0,1fr)_minmax(400px,1fr)] min-[981px]:gap-0">
          <section className="min-w-0 min-[981px]:pt-7" aria-label="Visualização territorial de São Paulo">
            <div className="relative h-[min(70vw,520px)] min-h-75 w-full min-[981px]:h-195">
              <Suspense fallback={<div className="grid h-full place-items-center text-sm">Carregando mapa...</div>}>
                <LazyMetasMap
                  features={territories.features}
                  points={points}
                  lines={shapesWithIcons.lines}
                  polygons={shapesWithIcons.polygons}
                  visibleCodes={filtered.map(meta => meta.codigo)}
                  mask={maskPayload.data}
                  axis={axis}
                  territory={territory}
                  onTerritory={changeTerritory}
                  onSelectMeta={selectPoint}
                  onSelectShape={selectShape}
                  shapeMode={shapeMode}
                  focusedShapeId={selectedShape?.properties.id ?? null}
                  iconUrls={publicIcons.data ?? NO_ICONS}
                />
              </Suspense>
              {territory && (
                <button type="button" onClick={() => changeTerritory(null)}
                  className="absolute top-4 left-4 z-4 rounded-full bg-[#0079ab] px-4 py-2.5 text-xs font-semibold text-white shadow-lg hover:bg-[#00628d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#272361]">
                  ← Ver São Paulo inteira
                </button>
              )}
              {territory && (
                <div className="absolute top-14.25 right-3 z-5 flex max-w-[95%] sm:top-4 sm:max-w-[53%] flex-col items-end gap-1.5 sm:right-4">
                  <div className="flex overflow-hidden rounded-full border border-[#d4e0e8] bg-white/95 text-[11px] font-semibold shadow-md backdrop-blur-sm">
                    <button type="button" onClick={() => { setShapeMode('normal'); setFocusedShapeId(null) }}
                      aria-pressed={shapeMode === 'normal' && !focusedShapeId}
                      className={`px-3 py-2 transition-colors ${shapeMode === 'normal' && !focusedShapeId
                        ? 'bg-[#0079ab] text-white' : 'text-[#25415b] hover:bg-[#edf4f7]'}`}>
                      Pontos + projetos
                    </button>
                    <button type="button" onClick={() => { setShapeMode('emphasis'); setFocusedShapeId(null) }}
                      disabled={visibleRegionalShapes.length === 0}
                      aria-pressed={shapeMode === 'emphasis' && !focusedShapeId}
                      className={`px-3 py-2 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${shapeMode === 'emphasis' && !focusedShapeId
                        ? 'bg-[#0079ab] text-white' : 'text-[#25415b] hover:bg-[#edf4f7]'}`}>
                      Destacar projetos
                    </button>
                  </div>
                  <span className="rounded-full bg-white/90 px-2.5 py-1 text-[10px] text-[#5c6570] shadow-sm">
                    {visibleLinesCount} linhas · {visiblePolygonsCount} áreas
                  </span>
                </div>
              )}
              {territory && selectedShape && (
                <div role="region" aria-label="Projeto geográfico selecionado"
                  className="absolute bottom-4 left-3 z-5 w-[min(320px,calc(100%-24px))] rounded-2xl border border-[#dfe6eb] bg-white/95 p-4 shadow-xl backdrop-blur-sm sm:left-4">
                  <div className="mb-1 flex items-start justify-between gap-3">
                    <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: selectedShape.properties.color }}>
                      Meta {selectedShape.properties.number} · {selectedShape.geometry.type.includes('Polygon') ? 'Área' : 'Trajeto'}
                    </span>
                    <button type="button" onClick={() => setFocusedShapeId(null)}
                      className="rounded-full px-2 text-lg leading-none text-[#64748b] hover:bg-[#edf0f2]"
                      aria-label="Fechar destaque da geometria">×</button>
                  </div>
                  <p className="text-sm leading-snug font-bold text-[#263346]">
                    {selectedShape.properties.project || metas.find(meta => meta.codigo === selectedShape.properties.code)?.titulo ||
                      `Projeto vinculado à Meta ${selectedShape.properties.number}`}
                  </p>
                  {selectedShape.properties.segment && (
                    <p className="mt-1 text-xs text-[#626e7b]">{selectedShape.properties.segment}</p>
                  )}
                  {selectedShape.properties.recordCode && (
                    <p className="mt-1 text-[10px] text-[#788592]">Registro {selectedShape.properties.recordCode}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                    <button type="button" onClick={() => openMeta(selectedShape.properties.code)}
                      className="rounded-full bg-[#0079ab] px-3 py-2 text-white hover:bg-[#005f88]">
                      Abrir ficha da meta
                    </button>
                    <button type="button" onClick={() => setFocusedShapeId(null)}
                      className="rounded-full border border-[#d6dee5] px-3 py-2 text-[#35485c] hover:bg-[#eff4f6]">
                      Ver todas as geometrias
                    </button>
                  </div>
                </div>
              )}
            </div>
            {!!subprefPayload.data && territories.features.length === 0 && (
              <p className={NOTICE_CLASS} role="alert">A API não retornou subprefeituras identificáveis em EPSG:4326.</p>
            )}
            {subprefPayload.isError && <p className={NOTICE_CLASS} role="alert">Falha nas subprefeituras: {subprefPayload.error.message}</p>}
            {mapPayload.isError && !activeLayersPayload.data && (
              <p className={NOTICE_CLASS}>Serviço anterior de pontos indisponível: {mapPayload.error.message}</p>
            )}
            {territory && publicIcons.isError && (
              <p className={NOTICE_CLASS}>Ícones da Media Library indisponíveis; os marcadores simplificados continuam funcionando.</p>
            )}
            {activeLayersPayload.isError && (
              <p className={NOTICE_CLASS} role="alert">Novas camadas indisponíveis. Os pontos antigos continuam em uso.</p>
            )}
            {activeLayersPayload.data && activeLayersPayload.data.errors > 0 && (
              <p className={NOTICE_CLASS}>Algumas rotas de geometrias falharam ({activeLayersPayload.data.errors}/3).</p>
            )}
            {activeLayersPayload.data && !metaLayers.lines.length && !metaLayers.polygons.length && (
              <p className={NOTICE_CLASS}>Nenhuma linha ou polígono válido foi reconhecido nas camadas públicas. Verifique o formato retornado pela API.</p>
            )}
            {!mapPayload.isPending && !activeLayersPayload.isPending && !points.length &&
              !metaLayers.lines.length && !metaLayers.polygons.length && !individual.isFetching &&
              !subprefPayload.isPending && (
                <p className={NOTICE_CLASS}>Ainda não há geometrias públicas autorizadas para exibição neste mapa.</p>
              )}
            {individual.isFetching && <p className={NOTICE_CLASS}>Consultando localizações públicas das metas...</p>}
            {individual.data && individual.data.errors > 0 && (
              <p className={NOTICE_CLASS}>Algumas localizações não puderam ser consultadas ({individual.data.errors}).</p>
            )}
          </section>

          <aside className="relative z-2 flex h-150 min-w-0 flex-col overflow-hidden rounded-[18px] border border-[#e1e3e5] bg-[#f8f8f8] px-4 py-6 shadow-sm sm:h-216.25 min-[981px]:h-216.25 min-[981px]:px-[clamp(16px,3.3vw,40px)] min-[981px]:py-9" aria-label="Filtros e lista das metas">
            <MetasFilters
              features={territories.features}
              search={search}
              axis={axis}
              territory={territory}
              onSearch={(next) => { setSearch(next); setFocusedShapeId(null) }}
              onAxis={(next) => { setAxis(next); setFocusedShapeId(null) }}
              onTerritory={changeTerritory}
            />
            <div role="status" className="shrink-0 pb-2.5 text-[11px] text-[#666]">
              {shown.length} {shown.length === 1 ? 'meta' : 'metas'} {territory ? `· ${selectedTerritoryName}` : '· São Paulo'}
              {numberWithPoints.size > 0 && !territory && <span className="text-[#888]"> · {numberWithPoints.size} com pontos públicos</span>}
            </div>
            <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1 pb-3 scrollbar-thin">
              {isPending ? <p className={FEEDBACK_CLASS}>Consultando API de metas...</p> :
                error ? <div className={FEEDBACK_CLASS} role="alert">
                  <p>{error.message}</p>
                  <button type="button" className="mt-3 text-[#0079ab] underline" onClick={() => void refetch()}>Tentar novamente</button>
                </div> : territory ? <>
                  <p className="shrink-0 px-1 pt-1 text-xs font-bold text-[#38465a]">Metas de {selectedTerritoryName || 'subprefeitura'}</p>
                  {regionalMetas.length ? regionalMetas.map(renderMeta) :
                    <p className={FEEDBACK_CLASS}>Nenhuma meta regionalizada corresponde aos filtros nesta região.</p>}
                  <div className="my-1 flex shrink-0 items-center gap-2 text-[11px] text-[#777] before:h-px before:flex-1 before:bg-[#d7d7d7] after:h-px after:flex-1 after:bg-[#d7d7d7]">
                    <span>Metas gerais, não regionalizáveis</span>
                  </div>
                  {generalMetas.length ? generalMetas.map(renderMeta) :
                    <p className={FEEDBACK_CLASS}>Nenhuma meta geral corresponde aos filtros selecionados.</p>}
                </> : shown.length ? shown.map(renderMeta) :
                  <p className={FEEDBACK_CLASS}>{metasContent.noResults}</p>}
            </div>
          </aside>
        </div>

        <div className="grid gap-2 px-1 pt-6 pb-2 min-[981px]:ml-[51%]">
          <p className="flex items-center gap-3 text-xs text-[#777]">
            <span className={`${LEGEND_BADGE} bg-[#272361]`}>Não regionalizável</span>
            Metas que se aplicam à cidade como um todo.
          </p>
          <p className="flex items-center gap-3 text-xs text-[#777]">
            <span className={`${LEGEND_BADGE} bg-[#0079ab]`}>Agregadas</span>
            Metas vinculadas às regiões, sem geometria pública específica.
          </p>
        </div>
      </section>

      <MetaModal summary={metas.find(meta => meta.codigo === selectedCode) ?? null}
        onClose={() => setSelectedCode(null)} />
    </div>
  )
}

export default MetasPage
