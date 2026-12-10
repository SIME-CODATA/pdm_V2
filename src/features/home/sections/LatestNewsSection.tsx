import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, ExternalLink } from 'lucide-react'
import { Container } from '@/shared/components/layout/Container'
import newsImage from '@/assets/images/news_image.svg'
import streetsBackground from '@/assets/images/Ruas_02_cinza.svg'
import type { LegacyNews } from '../home.api'
import './style/LatestNewsSection.css'

// Notícias estáticas da Home, sem dependência da API.
const news: readonly LegacyNews[] = [
  {
    titulo: 'Prefeitura de São Paulo encaminha Projeto de Lei de Diretrizes Orçamentárias para 2027',
    link: 'https://prefeitura.sp.gov.br/web/planejamento/w/prefeitura-encaminha-pldo-2027',
    data: '16/04/2026',
    prioridade: 2,
  },
  {
    titulo: 'Prefeitura tem mais de 85% das metas atingidas ou em andamento no primeiro ano da gestão',
    link: 'https://prefeitura.sp.gov.br/web/planejamento/w/prefeitura-tem-mais-de-85-das-metas-atingidas-ou-em-andamento-no-primeiro-ano-da-gestao',
    data: '01/04/2026',
    prioridade: 1,
  },
  {
    titulo: 'Prefeitura inaugura Hub Sampa Games, espaço gratuito para ensino profissionalizante em desenvolvimento de jogos',
    link: 'https://prefeitura.sp.gov.br/w/prefeitura-inaugura-hub-sampa-games-espa%C3%A7o-gratuito-para-ensino-profissionalizante-em-desenvolvimento-de-jogos',
    data: '04/11/2025',
    prioridade: 2,
  },
  {
    titulo: 'Programa Smart Sampa atinge meta para 2025 e já soma 40 mil câmeras integradas ao maior sistema de monitoramento da América Latina',
    link: 'https://prefeitura.sp.gov.br/w/programa-smart-sampa-atinge-meta-para-2025-e-j%C3%A1-soma-40-mil-c%C3%A2meras-integradas-ao-maior-sistema-de-monitoramento-da-am%C3%A9rica-latina',
    data: '19/09/2025',
    prioridade: 3,
  },
]

// Tempo de exibição de cada notícia.
const NEWS_DURATION = 12_000

function isoDate(date: string) {
  const [day, month, year] = date.split('/')
  return `${year}-${month}-${day}`
}

export function LatestNewsSection() {
  const [slide, setSlide] = useState({
    index: 0,
    cycle: 0,
  })

  const progressRef = useRef<HTMLSpanElement>(null)

  const current = news[slide.index]!

  // Avança para a próxima notícia e reinicia o progresso.
  const nextNews = useCallback(() => {
    setSlide(previous => ({
      index: (previous.index + 1) % news.length,
      cycle: previous.cycle + 1,
    }))
  }, [])

  // Reprodução automática e linha de progresso.
  useEffect(() => {
    const progress = progressRef.current
    const startTime = performance.now()

    let animationFrame: number

    if (progress) {
      progress.style.transform = 'scaleX(0)'
    }

    // Atualiza visualmente a linha de progresso.
    function animate(now: number) {
      const elapsed = now - startTime
      const percentage = Math.min(elapsed / NEWS_DURATION, 1)

      if (progress) {
        progress.style.transform = `scaleX(${percentage})`
      }

      if (percentage < 1) {
        animationFrame = requestAnimationFrame(animate)
      }
    }

    animationFrame = requestAnimationFrame(animate)

    // A troca automática não depende mais da animação CSS.
    const timer = window.setTimeout(() => {
      nextNews()
    }, NEWS_DURATION)

    // Limpa o ciclo anterior quando a notícia muda.
    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(animationFrame)
    }
  }, [slide.cycle, nextNews])

  return (
    <section aria-labelledby="latest-news-title" className="pdm-news" style={{ backgroundImage: `url(${streetsBackground})`,  }}>
      <Container>
        <h2 id="latest-news-title" className="pdm-news__heading font-display">
          Destaques na mídia
        </h2>

        <div className="pdm-news__layout" role="group" aria-roledescription="carrossel" aria-label="Notícias em destaque">
          {/* Imagem institucional */}
          <div className="pdm-news__photo">
            <img src={newsImage} alt="" loading="lazy" decoding="async"/>
          </div>

          {/* Card da notícia */}
          <article className="pdm-news__card">
            <div className="pdm-news__content" aria-live="off" aria-atomic="true">
              <h3 className="pdm-news__title font-display">
                {current.titulo}
              </h3>

              <p className="pdm-news__summary">
                Notícia publicada no portal oficial da Prefeitura de
                São Paulo.
              </p>

              <div className="pdm-news__info">
                <time dateTime={isoDate(current.data)}>
                  {current.data}
                </time>

                <a className="pdm-news__read" href={current.link} target="_blank" rel="noopener noreferrer" aria-label={`Ler notícia completa (abre em nova aba): ${current.titulo}`}>
                  Ler notícia
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Único botão de navegação */}
            <div className="pdm-news__controls justify-end!">
              <button type="button" className="pdm-news__button pdm-news__button--next" onClick={nextNews} aria-label="Próxima notícia" title="Próxima notícia"  >
                <ArrowRight size={19} aria-hidden="true" />
              </button>
            </div>

            {/* Linha de progresso controlada pelo JavaScript */}
            <div className="pdm-news__progress" aria-hidden="true">
              <span key={slide.cycle} ref={progressRef} className="pdm-news__progress-fill" style={{  animation: 'none',  transform: 'scaleX(0)',  transformOrigin: 'left center',}}/>
            </div>
          </article>
        </div>
      </Container>
    </section>
  )
}