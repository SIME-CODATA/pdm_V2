import { ChevronDown, Search } from 'lucide-react'
import type { TerritoryFeature } from '../map/metas.geo'
import { territoryName, territoryKey } from '../map/metas.geo'
import { metasContent } from '../data/metas.content'

interface Props {
  features: TerritoryFeature[]
  search: string
  axis: string
  territory: string | null
  onSearch: (next: string) => void
  onAxis: (next: string) => void
  onTerritory: (next: string | null) => void
}

/** Filtros reutilizáveis: busca, subprefeitura e eixo, sem CSS de escopo global. */
export function MetasFilters({ features, search, axis, territory, onSearch, onAxis, onTerritory }: Props) {
  const names = features.map(territoryName)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))

  return (
    <div aria-label="Filtros das metas" className="w-full min-w-0">
      <div className="grid grid-cols-[minmax(0,1.7fr)_minmax(125px,1fr)] gap-2.5 max-[540px]:grid-cols-[minmax(0,1.5fr)_minmax(105px,1fr)]">
        <label className="flex min-h-9 items-center gap-2 rounded bg-white px-3 text-[#272361]">
          <Search size={16} className="shrink-0" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={event => onSearch(event.target.value)}
            placeholder={metasContent.searchPlaceholder}
            aria-label="Pesquisar metas"
            className="w-full min-w-0 bg-transparent text-xs outline-none placeholder:text-[#7D8590]"
          />
        </label>
        <label className="relative flex min-h-9 items-center rounded bg-white text-[#272361]">
          <select
            aria-label="Selecionar subprefeitura"
            value={territory ?? ''}
            onChange={event => onTerritory(event.target.value || null)}
            className="h-9 w-full min-w-0 appearance-none bg-transparent px-2 pr-6 text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-[#272361]"
          >
            <option value="">Subprefeitura</option>
            {names.map(name => (
              <option key={territoryKey(name)} value={territoryKey(name)}>{name}</option>
            ))}
          </select>
          <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-1.5 text-[#0079AB]" />
        </label>
      </div>
      <div role="group" aria-label="Eixo do Programa" className="my-3 grid grid-cols-4 gap-2 max-[540px]:gap-1">
        {metasContent.axes.map(item => {
          const selected = axis === item.name
          return (
            <button
              key={item.name}
              type="button"
              aria-pressed={selected}
              onClick={() => onAxis(selected ? '' : item.name)}
              style={selected ? { backgroundColor: item.color } : undefined}
              className={`min-h-9 rounded-full border border-transparent px-1 py-1 text-center font-sans text-xs font-bold uppercase leading-tight text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#272361] max-[540px]:text-[9px] ${selected ? 'border-white shadow-[0_6px_6px_#10213b47]' : 'bg-[#d6d6d6]'}`}
            >
              {item.name}
            </button>
          )
        })}
      </div>
    </div>
  )
}
