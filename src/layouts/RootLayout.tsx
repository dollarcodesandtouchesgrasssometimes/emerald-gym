import { useEffect } from 'react'
import { Outlet, ScrollRestoration } from 'react-router'
import { Toaster } from '@/components/ui'
import { DemoPortalBar, showDemoPortalSwitcher } from '@/features/demo-portal'
import { ConnectivityBanner, UpdatePrompt } from '@/features/pwa'
import { useSettings } from '@/store/settings'

/** Wraps every route: the dev-only demo bar, the page, toasts, offline and update notices. */
export function RootLayout() {
  const { branding } = useSettings()

  // Apply the accent colour chosen in Settings → Branding (CSS reads data-accent on <html>).
  useEffect(() => {
    document.documentElement.dataset.accent = branding.accent
  }, [branding.accent])

  return (
    <>
      {showDemoPortalSwitcher && <DemoPortalBar />}
      <Outlet />
      <Toaster />
      <ConnectivityBanner />
      <UpdatePrompt />
      <ScrollRestoration />
    </>
  )
}
