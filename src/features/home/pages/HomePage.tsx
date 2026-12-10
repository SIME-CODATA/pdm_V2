import { useQuery } from '@tanstack/react-query'
import { getLegacyAbout } from '../home.api'
import { HeroSection } from '../sections/HeroSection'
import { MayorMessageSection } from '../sections/MayorMessageSection'
import { GoalsSection } from '../sections/GoalsSection'
import { LatestNewsSection } from '../sections/LatestNewsSection'

export function HomePage() {
  const { data: about, isPending, isError, refetch } = useQuery({
    queryKey: ['pdm', 'home', 'legacy', 'about'],
    queryFn: ({ signal }) => getLegacyAbout(signal),
    staleTime: 30 * 60_000,
    retry: 1,
  })

  return (
    <>
      <HeroSection aboutPdf={about?.link_pdf_about} />
      <MayorMessageSection
        name={about?.carta_prefeito?.nome_prefeito}
        title={about?.carta_prefeito?.titulo}
        paragraphs={about?.carta_prefeito?.paragrafos}
        isPending={isPending}
        isError={isError}
        onRetry={() => void refetch()}
      />
      <GoalsSection description={about?.paragrafo} />
      <LatestNewsSection />
    </>
  )
}
