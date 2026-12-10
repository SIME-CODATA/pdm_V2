import { metaDetailSchema, metasListSchema } from './metas.schemas'
import type { MetaDetail, MetasList } from './metas.schemas'
// Dev: proxy Vite; build de produção: caminho absoluto servido pelo Traefik.
// VITE_METAS_API_URL pode sobrescrever o padrão em cada ambiente.
export const apiBase = ((import.meta.env.VITE_METAS_API_URL as string | undefined)?.trim()
  || (import.meta.env.DEV ? '/pdm-api/api/site' : '/api/site')).replace(/\/+$/, '')
async function fetchJson(path: string, signal?: AbortSignal): Promise<unknown> {
  const res = await fetch(`${apiBase}/${path}`, { signal, headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`API de metas: HTTP ${res.status} (${path})`)
  return (await res.json()) as unknown
}
export async function getMetas(signal?: AbortSignal): Promise<MetasList> {
  return metasListSchema.parse(await fetchJson('metas', signal))
}
export async function getMeta(codigo: string, signal?: AbortSignal): Promise<MetaDetail> {
  if (!/^\d{1,3}$/.test(codigo)) throw new Error('Código de meta inválido')
  return metaDetailSchema.parse(
    await fetchJson(`metas/${encodeURIComponent(codigo.padStart(2, '0'))}`, signal),
  )
}
// O esquema dos endpoints /filtros e /mapa não foi fornecido. Preservamos o JSON bruto,
// sem assumir que seus campos representam geometria, IDs ou relacionamentos.
export async function getMetaFilterPayload(signal?: AbortSignal): Promise<unknown> {
  return fetchJson('metas/filtros', signal)
}
export async function getMetaMapPayload(signal?: AbortSignal): Promise<unknown> {
  return fetchJson('metas/mapa', signal)
}

/** Camadas publicáveis. Não use /completa ou /geografia para montar pins públicos. */
export const getSubprefeiturasGeojson = (signal?: AbortSignal): Promise<unknown> =>
  fetchJson('fontes/camadas/subprefeituras', signal)
export const getMascaraGeojson = (signal?: AbortSignal): Promise<unknown> =>
  fetchJson('fontes/camadas/mascara', signal)
export const getMetaPublishedGeojson = (code: string, signal?: AbortSignal): Promise<unknown> => {
  if (!/^\d{1,3}$/.test(code)) throw new Error('Código inválido')
  return fetchJson(`metas/${code.padStart(2, '0')}/fontes/geojson`, signal)
}

/** Novas geometrias públicas: a URL aponta sempre para a versão ativa. */
export const getActiveMetaLayers = (signal?: AbortSignal): Promise<unknown> =>
  fetchJson('camadas/metas', signal)
/** Rotas auxiliares para consulta isolada e diagnóstico. */
export const getMetaLineLayer = (signal?: AbortSignal): Promise<unknown> =>
  fetchJson('camadas/metas?camada=linhas', signal)
export const getMetaPolygonLayer = (signal?: AbortSignal): Promise<unknown> =>
  fetchJson('camadas/metas?camada=poligonos', signal)
export const getActiveMetaLayersInfo = (signal?: AbortSignal): Promise<unknown> =>
  fetchJson('camadas/metas/info', signal)
export const getActiveMetaLayersForCode = (code: string, signal?: AbortSignal): Promise<unknown> => {
  if (!/^\d{1,3}$/.test(code)) throw new Error('Código de meta inválido')
  return fetchJson(`camadas/metas/${code.padStart(2, '0')}`, signal)
}
