import { Container } from '@/shared/components/layout/Container'
import streetsBackground from '@/assets/images/Ruas_02_cinza.svg'

import prefeituraLogo from '@/assets/images/logo_PrefSP_sem fundo_horizontal_preto_monocromático.png'
import simeLogo from '@/assets/images/SEPLAN_SIME_Logo_PB-POSITIVO.png'
import cpmaLogo from '@/assets/images/SEPLAN_SIME_CPMA_Sigla_PB-POSITIVA.png'
import codataLogo from '@/assets/images/SEPLAN_SIME_CODATA_Sigla_PB-POSITIVA.png'

import facebookIcon from '@/assets/icons/facebook.svg'
import instagramIcon from '@/assets/icons/instagram.svg'
import ttIcon from '@/assets/icons/tt.svg'
import youtubeIcon from '@/assets/icons/youtube.svg'

import '../../../../styles/Footer.css'

const socialLinks = [
  {
    id: 'facebook',
    href: 'https://www.facebook.com/prefsp/',
    label: 'Facebook da Prefeitura de São Paulo',
    icon: facebookIcon,
  },
  {
    id: 'x',
    href: 'https://x.com/prefsp',
    label: 'X da Prefeitura de São Paulo',
    icon: ttIcon,
  },
  {
    id: 'instagram',
    href: 'https://www.instagram.com/prefsp/',
    label: 'Instagram da Prefeitura de São Paulo',
    icon: instagramIcon,
  },
  {
    id: 'youtube',
    href: 'https://www.youtube.com/@PrefeituraSaoPaulo',
    label: 'YouTube da Prefeitura de São Paulo',
    icon: youtubeIcon,
  },
] as const

export function Footer() {
  return (
    <footer
      className="pdm-footer"
      style={{ backgroundImage: `url(${streetsBackground})` }}
    >
      <div className="pdm-footer__topline">
        <Container>
          <p className="pdm-footer__toptext">
            Prefeitura de SP: Aqui o trabalho não para
          </p>
        </Container>
      </div>

      <Container>
        <div className="pdm-footer__content">
          {/* BLOCO ESQUERDO */}
          <div className="pdm-footer__left">
            <div className="pdm-footer__brand-row">
              <img
                src={prefeituraLogo}
                alt="Prefeitura de São Paulo"
                className="pdm-footer__pref-logo"
              />

              <nav
                className="pdm-footer__social"
                aria-label="Redes sociais da Prefeitura de São Paulo"
              >
                {socialLinks.map(({ id, href, label, icon }) => (
                  <a
                    key={id}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className="pdm-footer__social-link"
                  >
                    <img src={icon} alt="" aria-hidden="true" />
                  </a>
                ))}
              </nav>
            </div>
          </div>

          {/* TEXTO CENTRAL */}
          <div className="pdm-footer__middle">
            <p> O Programa de Metas é elaborado pela SIME. <br/> Secretaria de Informações e  <br/> Monitoramento Estratégicos. <br/>
              <a href="https://prefeitura.sp.gov.br/web/seplan/w/sime" target="_blank" rel="noopener noreferrer" >
                Acesse o site para mais informações.
              </a>
            </p>
          </div>

          {/* BLOCO DIREITO */}
          <div className="pdm-footer__right">
            <div className="pdm-footer__org">
              <img
                src={simeLogo}
                alt="SIME"
                className="pdm-footer__org-logo pdm-footer__org-logo--sime"
              />
            </div>

            <div className="pdm-footer__org">
              <img
                src={cpmaLogo}
                alt="CPMA"
                className="pdm-footer__org-logo"
              />
              <p className="pdm-footer__org-text relative right-0">
                Coordenadoria de planejamento e monitoramento e avaliação
              </p>
            </div>

            <div className="pdm-footer__org">
              <img
                src={codataLogo}
                alt="CODATA"
                className="pdm-footer__org-logo"
              />
              <p className="pdm-footer__org-text">
                Coordenadoria de tecnologia e dados
              </p>
            </div>
          </div>
        </div>
      </Container>
    </footer>
  )
}