/** Leitura temporária da API legada até a migração do conteúdo ao CMS V2. */
export interface LegacyNews {
  titulo: string
  link: string
  data: string
  prioridade: number
}

export interface LegacyAbout {
  titulo?: string
  subtitulo?: string
  paragrafo?: string
  link_pdf_about?: string
  carta_prefeito?: {
    titulo?: string
    nome_prefeito?: string
    paragrafos?: string[]
  }
}

// /frontend/ em produção, / em desenvolvimento. Mesma origem para evitar CORS.
// Configurar proxy do Vite e location do Nginx conforme LEIA-ME.
const defaultLegacyBase = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/legacy-pdm-api`
const legacyBase = ((import.meta.env.VITE_PDM_LEGACY_BASE_URL as string | undefined)?.trim() || defaultLegacyBase).replace(/\/$/, '')

async function legacyJson(path: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(`${legacyBase}/secoes_pagina_inicial/${path}`, {
    signal,
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw new Error(`API antiga: HTTP ${response.status} (${path})`)
  const contentType = response.headers.get('content-type') ?? ''
  if (!/json/i.test(contentType)) throw new Error(`API antiga: recebeu ${contentType || 'resposta sem tipo'}, esperado JSON (${path}). Verifique o proxy.`)
  return (await response.json()) as unknown
}

export async function getLegacyNews(signal?: AbortSignal): Promise<LegacyNews[]> {
  const data = await legacyJson('noticias', signal)
  if (!Array.isArray(data)) return []
  return data.filter((entry): entry is LegacyNews =>
    typeof entry === 'object' && entry !== null &&
    typeof entry.titulo === 'string' &&
    typeof entry.link === 'string' &&
    typeof entry.data === 'string'
  ).map(entry => ({ ...entry, prioridade: Number(entry.prioridade) || 0 }))
    .sort((a, b) => parseLegacyDate(b.data) - parseLegacyDate(a.data) || b.prioridade - a.prioridade)
}

export async function getLegacyAbout(signal?: AbortSignal): Promise<LegacyAbout> {
  const data = await legacyJson('about_pdm', signal)
  return data && typeof data === 'object' && !Array.isArray(data) ? data as LegacyAbout : {}
}

function parseLegacyDate(text: string): number {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  return match ? Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1])) : 0
}

export function cleanMayorText(text: string): string {
  // Nunca executar HTML remoto via dangerouslySetInnerHTML.
  return text.replace(/<br\s*\/?\s*>/gi, '\n').replace(/<\/?b>/gi, '').trim()
}
