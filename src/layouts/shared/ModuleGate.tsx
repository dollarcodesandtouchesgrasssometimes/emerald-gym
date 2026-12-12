import { PowerOff } from 'lucide-react'
import { Outlet } from 'react-router'
import { ButtonLink, Card, EmptyState, PageHeader } from '@/components/ui'
import { isFeatureEnabled, RETIRED_FLAGS } from '@/config/features'
import { useSettings } from '@/store/settings'
import type { AppModule } from '@/types/navigation'

/**
 * Shows a module's pages only while its feature flag is on. Switched-off modules show a
 * clear message (with a way back on for owners) instead of a broken or empty screen.
 */
export function ModuleGate({ module }: { module: AppModule }) {
  const { features } = useSettings()
  if (isFeatureEnabled(features, module.flag)) return <Outlet />
  if (module.flag && RETIRED_FLAGS.includes(module.flag)) {
    return (
      <>
        <PageHeader title={module.label} />
        <Card>
          <EmptyState icon={PowerOff} title={`${module.label} is not available`} description="This feature is not part of this app." />
        </Card>
      </>
    )
  }
  return (
    <>
      <PageHeader title={module.label} />
      <Card>
        <EmptyState
          icon={PowerOff}
          title={`${module.label} is turned off`}
          description={
            module.portal === 'owner'
              ? 'This optional module is switched off for your business. Turn it back on in Settings → Modules.'
              : 'This feature is not offered by your gym.'
          }
          action={module.portal === 'owner' ? <ButtonLink to="/owner/settings?section=modules" variant="secondary">Open module settings</ButtonLink> : undefined}
        />
      </Card>
    </>
  )
}
