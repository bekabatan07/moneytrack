import { Link } from 'react-router-dom'
import { ArrowLeft, Compass } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useI18n } from '../contexts/I18nContext'
import { Logo } from '../components/Logo'
import { Button, Card } from '../components/ui'

export default function NotFound() {
  const { profile } = useAuth()
  const { t } = useI18n()
  return (
    <div className="app-canvas flex min-h-dvh flex-col bg-bg">
      <div className="px-5 py-5 sm:px-8">
        <Logo />
      </div>
      <div className="flex flex-1 items-center justify-center px-5 pb-20">
        <Card className="w-full max-w-md p-8 text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand/10 text-brand">
            <Compass className="size-6" />
          </div>
          <p className="num mt-5 text-4xl font-bold tracking-tight text-ink">404</p>
          <h1 className="mt-2 text-lg font-semibold text-ink">{t('errors.notFound')}</h1>
          <p className="mt-1.5 text-sm text-muted">{t('errors.notFoundDesc')}</p>
          <Link to={profile ? '/dashboard' : '/login'} className="mt-5 inline-flex">
            <Button icon={ArrowLeft}>{profile ? t('errors.goHome') : t('auth.signIn')}</Button>
          </Link>
        </Card>
      </div>
    </div>
  )
}
