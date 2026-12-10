import { useRef } from 'react'
import { MessageSquareQuote, X } from 'lucide-react'
import streetsBackground from '@/assets/images/Ruas_02_cinza.svg'
import { cleanMayorText } from '../home.api'

interface MayorMessageSectionProps {
  name?: string
  title?: string
  paragraphs?: string[]
  isPending?: boolean
  isError?: boolean
  onRetry?: () => void
}

const quote = 'A Prefeitura adquiriu a condição de formular e executar políticas públicas de maneira estruturada, a médio e longo prazo, e ao mesmo tempo oferecer respostas às necessidades urgentes da capital.'

export function MayorMessageSection({
  name,
  title,
  paragraphs = [],
  isPending = false,
  isError = false,
}: MayorMessageSectionProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const mayorName = name?.trim() || 'Ricardo Nunes'
  const heading = title?.trim() || 'Palavra do Prefeito'

  // A API divide um parágrafo entre os itens do array. Unir antes de
  // separar pelas quebras de linha preserva a continuidade da carta.
  const lines = cleanMayorText(paragraphs.join(' ').replace(/<\/br\s*>/gi, ''))
    .split(/\n+/)
    .map(line => line.trim())
    .filter(Boolean)

  return (
    <section aria-labelledby="mayor-quote"  className="relative z-0 bg-white bg-cover bg-center px-7 pt-12 pb-5 sm:px-8 sm:pt-16 sm:pb-7"  style={{    backgroundImage: `url(${streetsBackground})`,    fontFamily: 'Roboto, Arial, sans-serif',  }}>
      <div className="mx-auto w-full max-w-184 text-[#29245f]">
        <blockquote className="mx-auto max-w-140 text-center text-[clamp(0.875rem,1.25vw,1.0625rem)] leading-[1.35] font-normal">
          <p id="mayor-quote">“{quote}”</p>
        </blockquote>

        <div className="mt-6 grid grid-cols-1 items-center justify-items-center gap-3 sm:mt-7 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-4">
          <button
            type="button"
            onClick={() => dialogRef.current?.showModal()}
            className="inline-flex min-h-11 items-center justify-center gap-3 rounded-full border border-[#e5e7eb] bg-white px-6 py-2 text-xs font-bold text-[#08788a] shadow-[0_2px_3px_#0003] transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#29245f] sm:col-start-2"
          >
            <MessageSquareQuote size={19} aria-hidden="true" />
            <span>PALAVRA DO PREFEITO</span>
          </button>

          <p className="text-center text-xs leading-tight sm:col-start-3 sm:justify-self-end sm:text-right">
            <strong className="block font-bold">{mayorName},</strong>
            <span className="block font-normal">Prefeito de São Paulo</span>
          </p>
        </div>
      </div>

      <dialog ref={dialogRef} aria-labelledby="mayor-dialog-title" className="fixed inset-0 m-auto max-h-[auto] w-[min(90vw,auto)] overflow-y-autrounded-2xl border-0 bg-white p-0 text-[#29245f] shadow-2xl backdrop:bg-black/65" onClick={event => {if (event.target === event.currentTarget) dialogRef.current?.close()}}>
        <div className="p-6 sm:p-9">
          <div className="flex items-start justify-between gap-4">
            <h2 id="mayor-dialog-title" className="text-2xl font-bold capitalize sm:text-3xl">
              {heading}
            </h2>
            <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Fechar palavra do prefeito" className="shrink-0 rounded-md p-2 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#29245f]">
              <X size={23} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-6 space-y-4 text-left text-sm leading-7 sm:text-base">
            {lines.length ? (
              lines.map((line, index) => (
                <p key={index} className={index === lines.length - 1 && line.startsWith(mayorName) ? 'font-bold' : undefined}>
                  {line}
                </p>
              ))
            ) : isPending ? (
              <p role="status">Carregando a carta do prefeito...</p>
            ) : isError ? (
              <div role="alert" className="space-y-3">
                <p>É uma honra e uma felicidade enorme ser prefeito eleito de São Paulo. Um privilégio poder servir à população da cidade que amo, o lugar onde eu nasci. Uma missão que cumpro ciente da grande responsabilidade confiada a mim e à minha equipe, apaixonada pela cidade. Ciente também do imenso desafio de administrar a capital que, com os municípios vizinhos, forma a 5ª maior região metropolitana do mundo em número de habitantes. Uma cidade que exerce liderança, impacta a vida de milhões de pessoas de outros lugares, é motor de desenvolvimento e está preparada para continuar a ser.São Paulo hoje pode olhar para a frente e seguir adiante com otimismo e esperança. Já está no caminho certo e sabe aonde quer chegar. Tem uma gestão absolutamente comprometida com o trabalho responsável e incessante, com a inovação, com o planejamento e, acima de tudo, com as pessoas.A Prefeitura adquiriu a condição de formular e executar políticas públicas de maneira estruturada, a médio e longo prazo, e ao mesmo tempo oferecer respostas às necessidades urgentes da capital. Mas o que mais importa – e é o que busco como prefeito – é que as políticas resultem em melhorias reais, perceptíveis, na vida dos cidadãos. Quem se beneficia dos serviços municipais sabe a diferença que eles fazem no dia a dia e o transtorno que a falta deles provoca.Embora melhorias devam ser feitas em toda a cidade, são os bairros mais pobres que são e continuarão a ser priorizados sempre. O trabalho da Prefeitura tem de estar em todas as regiões da capital e em todas as áreas da gestão. Mas a obrigação de estabelecer prioridades exige um compromisso: garantir que os recursos cheguem aos lugares onde são mais necessários e na forma de medidas efetivas, com resultados concretos e mensuráveis.O Programa de Metas 2025–2028 é um marco para a gestão. Aqui ganham forma consolidada os objetivos que se tornaram compromissos públicos pactuados com a sociedade paulistana. O plano de governo, submetido à avaliação do cidadão durante o período eleitoral e escolhido pela população nas urnas, é honrado, e alçado à condição de política oficial. A palavra do prefeito ganha status de obrigação formal. Os anseios da população já não são mais expectativas de realizações da Prefeitura: são iniciativas em pleno andamento. São metas das quais se prestarão contas.Este Programa é orientado por critérios técnicos, como deve ser, e pela visão estratégica da cidade, organizada em torno de um tripé: infraestrutura, desenvolvimento social e sustentabilidade. São três pilares que caminham pari passu para garantir que a capital se modernize sem deixar ninguém para trás. Nesse horizonte, iniciativas como o programa Melhoramentos assumem papel central, levando investimentos em obras estruturantes, equipamentos e serviços a todas as regiões, especialmente às mais carentes.Segurança alimentar, combate às vulnerabilidades sociais e políticas voltadas para a população em situação de pobreza são prioridades absolutas. Sem garantir que cada paulistano tenha condições dignas de vida não se pode falar em desenvolvimento pleno.Um princípio igualmente inegociável é a responsabilidade fiscal. Governar com seriedade é respeitar as leis e assegurar que cada ação da Prefeitura esteja amparada em sustentabilidade financeira. Como destacou recentemente o estudo da Fipe sobre o endividamento público das capitais brasileiras, São Paulo conseguiu reduzir de forma expressiva a relação entre Dívida Consolidada Líquida e Receita Corrente Líquida, resultado de ajustes fiscais, aumento da arrecadação e melhor gestão das contas. Isso nos dá confiança para investir em políticas sociais e obras estruturais sem comprometer a saúde financeira da cidade.São Paulo pode contar comigo e com o comprometimento de uma gestão que está no caminho certo, que sabe aonde quer chegar e que avança, sob o lema que está na bandeira do Brasil e que também inspira a cidade: ordem e progresso. Avança com muito trabalho, todos os dias, guiada por essa união entre rigor fiscal, sensibilidade social e ousadia na construção de um futuro melhor.</p>
              </div>
            ) : (
              <p>O texto completo da carta ainda não está disponível.</p>
            )}
          </div>
        </div>
      </dialog>
    </section>
  )
}
