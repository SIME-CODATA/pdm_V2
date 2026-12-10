import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Container } from '@/shared/components/layout/Container'
import { useMetas } from '@/features/metas/hooks/useMetas'
import type { MetaSummary } from '@/features/metas/api/metas.schemas'
import { MetaModal } from '@/features/metas/components/MetaModal'
import securityImage from '@/assets/images/seguranca.jpg'
import newsImage from '@/assets/images/news_image.svg'
import environmentImage from '@/assets/images/meio_ambiente.svg'
import streetsBackground from '@/assets/images/Ruas_02_cinza.svg'
import './style/GoalsSection.css'

const publicMetasPath = '/conheca-as-metas'
const defaultDescription = 'No Programa de Metas aliam-se o planejamento técnico da gestão e a governança participativa. É uma ferramenta de análise de desempenho, de monitoramento de ações, de fiscalização e de transparência.'

interface GoalsSectionProps {
  description?: string | null
}

// Imagens ilustrativas, escolhidas conforme o assunto da meta.
function getGoalImage(meta: MetaSummary) {
  const subject = `${meta.eixo.nome} ${meta.titulo}`
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

  if (/seguranca|guarda civil|policiamento|videomonitoramento/.test(subject)) return securityImage
  if (/meio ambiente|sustentabilidade|arborizacao|parques|ambiental|climat|residuos/.test(subject)) return environmentImage
  return newsImage
}

function FeaturedCard({ meta, onOpen }: { meta: MetaSummary; onOpen: (meta: MetaSummary) => void }) {
  const photo = getGoalImage(meta)
  const color = meta.eixo.cor_principal || '#29245f'
  const detail = meta as MetaSummary & { tags?: string[] }

  return (
    <button
      type="button"
      className="pdm-goals__card"
      onClick={() => onOpen(meta)}
      aria-label={`Abrir ficha da Meta ${meta.numero}: ${meta.titulo}`}
    >
      <div className="pdm-goals__photo">
        <img src={photo} alt="" loading="lazy" decoding="async" />
      </div>

      <div className="pdm-goals__glass">
        {/* A fotografia atrás do vidro cria a transição de cor e o desfoque. */}
        <img className="pdm-goals__glass-image" src={photo} alt="" aria-hidden="true" loading="lazy" decoding="async" />
        <div className="pdm-goals__glass-frost" aria-hidden="true" />

        <div className="pdm-goals__card-content">
          <div className="pdm-goals__card-heading" style={{ color }}>
            <strong className="font-display pdm-goals__number">META {meta.numero}</strong>
            <span className="pdm-goals__arrow" style={{ backgroundColor: color }} aria-hidden="true">
              <ArrowRight size={13} strokeWidth={2.4} />
            </span>
          </div>
          <p className="pdm-goals__axis" style={{ color }}>
            {detail.tags?.[0] || meta.eixo.nome}
          </p>
          <p className="pdm-goals__description">{meta.titulo}</p>
        </div>
      </div>
    </button>
  )
}

export function GoalsSection({ description }: GoalsSectionProps) {
  const { data, isPending, error, refetch } = useMetas()
  const [chosen, setChosen] = useState<MetaSummary | null>(null)

  const codes = ((import.meta.env.VITE_METAS_HOME_FEATURED_CODES as string | undefined) || '')
    .split(',').map(code => code.trim()).filter(Boolean)
  const items = data?.metas || []
  const selected = codes.length
    ? codes.map(code => items.find(meta => Number(meta.codigo) === Number(code)))
        .filter((meta): meta is MetaSummary => Boolean(meta))
    : items
  const goals = Array.from(new Map(selected.map(meta => [meta.codigo, meta])).values()).slice(0, 5)

  return (
    <>
      <section className="pdm-goals" aria-labelledby="home-goals-title">
        <div className="pdm-goals__header" style={{ backgroundImage: `url(${streetsBackground})` }}>
          <Container>
            <h2 id="home-goals-title" className="font-display pdm-goals__title">NOSSAS METAS</h2>
          </Container>
        </div>

        <div className="pdm-goals__panel">
          {isPending ? (
            <p className="pdm-goals__feedback" role="status">Carregando metas publicadas...</p>
          ) : error && !goals.length ? (
            <div className="pdm-goals__feedback" role="alert">
              <p>Não foi possível carregar as metas publicadas.</p>
              <button type="button" onClick={() => void refetch()} className="pdm-goals__retry">Tentar novamente</button>
            </div>
          ) : goals.length ? (
            <div className="pdm-goals__cards">
              {goals.map(meta => <FeaturedCard key={meta.codigo} meta={meta} onOpen={setChosen} />)}
            </div>
          ) : (
            <p className="pdm-goals__feedback">Nenhuma meta pública disponível nesta seleção.</p>
          )}

          <p className="pdm-goals__intro">{description?.trim() || defaultDescription}</p>
          <a href={publicMetasPath} className="font-display pdm-goals__more">
            Conheça todas as metas <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>
      </section>
      <MetaModal summary={chosen} onClose={() => setChosen(null)} />
    </>
  )
}
