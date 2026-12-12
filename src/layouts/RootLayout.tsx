import { useEffect } from 'react'
import { Outlet, ScrollRestoration } from 'react-router'
import { Toaster } from '@/components/ui'
import { presetFor, presetVariables } from '@/config/brand-presets'
import { DemoPortalBar, showDemoPortalSwitcher } from '@/features/demo-portal'
import { ConnectivityBanner, UpdatePrompt } from '@/features/pwa'
import { useSettings } from '@/store/settings'

/** Wraps every route: the dev-only demo bar, the page, toasts, offline and update notices. */
export function RootLayout() {
  const { branding } = useSettings()

  // Apply the brand preset chosen in Settings → Branding (theme.css reads the --brand-* variables).
  useEffect(() => {
    const root = document.documentElement
    root.dataset.accent = branding.accent
    for (const [name, value] of Object.entries(presetVariables(presetFor(branding.accent)))) root.style.setProperty(name, value)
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
