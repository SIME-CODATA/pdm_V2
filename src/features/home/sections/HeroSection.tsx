import { ArrowRight, Coins, FileDown, FileSearch, UsersRound } from 'lucide-react'
import logoPDM from '@/assets/images/logo_pdm_letras.svg'
import bookPDM from '@/assets/images/livro.svg'
import introVideo from '@/assets/video/video_introdutorio.mp4'
import { siteAssets } from '@/shared/lib/siteAssets'
import './style/HeroSection.css'

interface HeroSectionProps {
  aboutPdf?: string | null
  executionReportPdf?: string | null
}

const highlights = [
  { id: 'cooperation', icon: UsersRound, label: 'Execução em conjunto' },
  { id: 'transparency', icon: FileSearch, label: 'Transparência em todas as etapas' },
  { id: 'resources', icon: Coins, label: 'Otimização de recursos' },
] as const

const aboutPath = '/sobre-o-pdm'

function DocumentLink({ label, href }: { label: string; href?: string | null }) {
  const content = (
    <>
      <FileDown size={16} strokeWidth={1.8} aria-hidden="true" />
      <span>{label}</span>
    </>
  )

  if (!href?.trim()) {
    return (
      <button type="button" className="pdm-hero__document" disabled title="Documento ainda não disponível"  >
        {content}
      </button>
    )
  }

  return (
    <a className="pdm-hero__document"  href={href}  target="_blank"  rel="noopener noreferrer">
      {content}
    </a>
  )
}

export function HeroSection({ aboutPdf, executionReportPdf }: HeroSectionProps) {
  const programPdf =
    import.meta.env.VITE_PDM_PROGRAM_PDF_URL?.trim() || aboutPdf

  const reportPdf =
    executionReportPdf?.trim() ||
    import.meta.env.VITE_PDM_EXECUTION_REPORT_URL?.trim()

  return (
    <section className="pdm-hero" aria-labelledby="pdm-hero-title" style={{ backgroundImage: `url(${siteAssets.background})` }}>
      <div className="pdm-hero__stage">
        {/* Vídeo de fundo com reprodução automática e contínua */}
        <video className="pdm-hero__video" src={introVideo} poster={siteAssets.heroBackground} autoPlay muted loop playsInline preload="auto" aria-hidden="true"/>

        <div className="pdm-hero__overlay" aria-hidden="true" />
        <div className="pdm-hero__content">
          <h1 id="pdm-hero-title" className="pdm-hero__title">
            <img className="pdm-hero__logo"  src={logoPDM}  alt="Programa de Metas 2025 / 2028"/>
          </h1>
          <p className="pdm-hero__subtitle"> Planejamento, gestão e <br className="pdm-hero__desktop-break" /> {' '}governança participativa
          </p>

          <div className="pdm-hero__documents" role="group" aria-label="Documentos do Programa de Metas"  >
            <DocumentLink label="PDF Programa de Metas"  href={programPdf}/>
            <DocumentLink  label="Relatório de Execução"  href={reportPdf}/>
          </div>
        </div>
      </div>

      <div className="pdm-hero__book" aria-hidden="true">
        <img src={bookPDM} alt="" />
      </div>

      <div className="pdm-hero__band" role="group" aria-labelledby="pdm-hero-highlights-title"  >
        <ul className="pdm-hero__highlights">
          {highlights.map(({ id, icon: Icon, label }) => (
            <li key={id} className="pdm-hero__highlight">
                <Icon size={30}  strokeWidth={2.2}  aria-hidden="true"/>
                <span>{label}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="pdm-hero__footer">
        <a href={aboutPath} className="pdm-hero__more">
          Saiba mais sobre o PDM
          <ArrowRight size={17} aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}