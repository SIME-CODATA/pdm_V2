import { Banknote } from 'lucide-react'

/** Caixa alternativa, estilizada localmente em Tailwind. */
export function BudgetPanel() {
  return (
    <aside className="flex items-start gap-3 rounded-xl border border-[#bee2ea] bg-white p-4 text-[#0079ab]">
      <Banknote size={21} className="shrink-0" aria-hidden="true" />
      <div>
        <strong>Orçamento</strong>
        <p className="mt-1 text-[13px] text-[#303c45]">
          Os valores reais são exibidos no detalhamento de cada meta. Nenhum valor é estimado pelo frontend.
        </p>
      </div>
    </aside>
  )
}
