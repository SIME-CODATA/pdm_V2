import { useState } from 'react'

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function ToggleMapa({ checked, onChange, color }) {
  return (
    <label className="relative inline-flex cursor-pointer items-center">
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        aria-label="Exibir mapa executado em vez do planejado"
      />
      <span
        className="h-6 w-10 rounded-full duration-300 lg:h-8 lg:w-16"
        style={{ boxShadow: `0 0 17px 3px color-mix(in srgb, ${color}, black 40%) inset` }}
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute left-1 top-1 h-4 w-4 rounded-full bg-white duration-300 peer-checked:translate-x-4 lg:h-6 lg:w-6 lg:peer-checked:translate-x-8"
        aria-hidden="true"
      />
    </label>
  )
}

export default function MetaModalRegionalizacao({ meta }) {
  const [isExecutada, setIsExecutada] = useState(true)
  const [failedImage, setFailedImage] = useState(null)
  const card = meta?.card
  const color = card?.eixo_cor_principal || '#16A34A'
  const metamap = card?.regionalizacao_metamap || {}
  const planned = card?.regionalizacao_planejado || {}
  const executed = card?.regionalizacao_executado || {}

  const status = metamap.status_regionalizacao
  if (!status || normalize(status) === 'nao regionalizavel') return null

  const selected = isExecutada ? executed : planned
  const imageUrl = selected.map_image
  const activeUrl = typeof imageUrl === 'string' && /^https?:\/\//i.test(imageUrl)
    ? imageUrl
    : null
  const canShowImage = activeUrl && activeUrl !== failedImage

  const caption = selected.map_legenda
  const footnote = selected.map_rodape

  return (
    <section className="flex w-full flex-col gap-4 bg-white px-4 py-6" aria-label="Regionalização da meta">
      <div className="h-0.5 w-full" style={{ backgroundColor: color }} />
      <h3
        className="text-xl font-semibold uppercase tracking-wide lg:text-4xl"
        style={{ color }}
      >
        Regionalização
      </h3>

      <div className="text-sm text-gray-700">
        <p className="font-bold capitalize">{status}</p>
        {metamap.nota_regionalizacao && (
          <p className="mt-2 whitespace-pre-line">{metamap.nota_regionalizacao}</p>
        )}
      </div>

      <div className="w-full min-w-0">
        <div
          className="mx-auto flex w-fit max-w-full items-center justify-center gap-2 rounded-t-xl px-3 py-2 text-xs font-bold uppercase text-white sm:gap-3 sm:px-6"
          style={{ backgroundColor: color }}
        >
          <span className={isExecutada ? 'opacity-60' : 'opacity-100'}>Planejada</span>
          <ToggleMapa checked={isExecutada} onChange={setIsExecutada} color={color} />
          <span className={isExecutada ? 'opacity-100' : 'opacity-60'}>Executada</span>
        </div>

        <div className="flex min-h-60 w-full items-center justify-center overflow-hidden rounded-2xl bg-gray-50 lg:rounded-3xl">
          {canShowImage ? (
            <img
              key={activeUrl}
              src={activeUrl}
              alt={`Mapa da regionalização ${isExecutada ? 'executada' : 'planejada'} da meta ${card?.numero ?? ''}`}
              className="block h-auto max-h-[75vh] w-full object-contain"
              loading="lazy"
              onError={() => setFailedImage(activeUrl)}
            />
          ) : (
            <p className="px-4 py-12 text-center text-sm font-medium text-gray-500" role="status">
              Mapa indisponível no momento.
            </p>
          )}
        </div>
        {caption && <p className="mt-3 text-center text-xs text-gray-700">{caption}</p>}
        {footnote && <p className="mt-2 whitespace-pre-line text-xs text-gray-600">{footnote}</p>}
      </div>
    </section>
  )
}
