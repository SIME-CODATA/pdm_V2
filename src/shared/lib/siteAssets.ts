/**
 * Arquivos opcionais fornecidos pela equipe de design.
 * O Vite identifica as imagens e o vídeo adicionados ao src/assets sem mudar imports.
 * Não cria URLs fictícias para arquivos que ainda não foram copiados.
 */
import currentLogo from '@/assets/images/logo_navbar.svg'
import currentNewsImage from '@/assets/images/news_image.svg'
import currentBackground from '@/assets/images/bg-defundo.svg'
import currentHeroImage from '@/assets/images/fundo_home_secao_planejamento.svg'
import currentSime from '@/assets/images/sime.svg'
import currentCodata from '@/assets/images/codata.svg'
import currentCpma from '@/assets/images/cpma.svg'

const images = import.meta.glob('/src/assets/images/*', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>
const videos = import.meta.glob('/src/assets/video/*', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>

function asset(entries: Record<string, string>, name: string, fallback = ''): string {
  const expected = name.toLocaleLowerCase('pt-BR')
  const match = Object.entries(entries).find(([file]) =>
    (file.split('/').pop() ?? '').toLocaleLowerCase('pt-BR').startsWith(expected),
  )
  return match?.[1] ?? fallback
}

export const siteAssets = {
  video: asset(videos, 'video_introdutorio'),
  heroBackground: asset(images, 'Ruas_02_cinza', currentHeroImage),
  background: asset(images, 'Ruas_02_cinza', currentBackground),
  newsPlaceholder: asset(images, 'imagem-noticias', currentNewsImage),
  headerLogo: asset(images, 'logo_inicio', currentLogo),
  sime: asset(images, 'SEPLAN_SIME_Logo_PB-POSITIVO', currentSime),
  codata: asset(images, 'SEPLAN_SIME_CODATA_Sigla_PB-POSITIVA', currentCodata),
  cpma: asset(images, 'SEPLAN_SIME_CPMA_Sigla_PB-POSITIVA', currentCpma),
}
