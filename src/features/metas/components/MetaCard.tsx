import { ArrowRight } from 'lucide-react'
import type { MetaSummary } from '../api/metas.schemas'
import { axisColor } from '../lib/metas.utils'

interface Props {
  meta: MetaSummary
  onOpen: (code: string) => void
  selected?: boolean
  aggregated?: boolean
  isRegionalized?: boolean
}

const BADGE_CLASS = 'rounded-full px-2 py-1 text-[10px] leading-none whitespace-nowrap text-white'

/** Card único da lista. Estado e cores vêm das propriedades da meta. */
export function MetaCard({ meta, onOpen, selected = false, aggregated = false, isRegionalized }: Props) {
  const color = axisColor(meta)
  const title = meta.titulo_destaque?.trim() || meta.titulo
  const complement = meta.titulo_complemento?.trim()
  const description = complement && complement !== title ? complement : ''
  const nonRegional = !(isRegionalized ?? meta.regionalizada)

  return (
    <button
      type="button"
      onClick={() => onOpen(meta.codigo)}
      data-meta-code={meta.codigo}
      aria-pressed={selected}
      aria-label={`Abrir detalhes da Meta ${meta.numero}`}
      className={`group relative flex min-h-[148px] w-full items-center gap-4 rounded-2xl bg-white px-4 py-7 text-left transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#272361] sm:gap-5 sm:px-5 ${selected ? 'ring-2 ring-[#272361] shadow-md' : ''}`}
    >
      <span className="min-w-[66px] shrink-0 text-center font-display text-[64px] leading-none tracking-tight sm:min-w-[78px] sm:text-[76px]" style={{ color }}>
        {String(meta.numero).padStart(2, '0')}
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-2 pr-7">
        <span className="font-display text-[21px] leading-tight text-[#292929] break-words">{title}</span>
        {description && <span className="text-[13px] leading-snug text-[#696969] sm:text-sm">{description}</span>}
        {!!meta.orgaos?.length && (
          <span className="mt-1 text-[11px] font-medium text-[#777777]">{meta.orgaos.join(' | ')}</span>
        )}
      </span>

      {(nonRegional || aggregated) && (
        <span className="absolute top-2.5 right-3 flex max-w-[70%] flex-wrap justify-end gap-1" aria-hidden="true">
          {nonRegional && <span className={`${BADGE_CLASS} bg-[#272361]`}>Não regionalizável</span>}
          {aggregated && <span className={`${BADGE_CLASS} bg-[#0079AB]`}>Agregadas</span>}
        </span>
      )}
      <span
        className="absolute top-10 right-3 flex size-[24px] items-center justify-center rounded-full text-white transition-transform duration-200 group-hover:translate-x-0.5 group-hover:scale-110"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      >
        <ArrowRight size={14} strokeWidth={2.5} />
      </span>
    </button>
  )
}
