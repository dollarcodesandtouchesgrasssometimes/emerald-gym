import { CheckCircle2, Download } from 'lucide-react'
import { brand } from '@/config/brand'
import { Button, Card, CardContent, CardHeader } from '@/components/ui'
import { installPlatform, isRunningInstalled, promptInstall, useCanPromptInstall, type InstallPlatform } from './install-prompt'

const steps: Record<InstallPlatform, string> = {
  ios: 'iPhone or iPad: open this site in Safari, tap Share, then "Add to Home Screen".',
  android: 'Android: in Chrome, open the ⋮ menu, then "Install app" or "Add to Home screen".',
  desktop: 'Computer: in Chrome or Edge, click the install icon at the right of the address bar (or menu → "Install"). In Safari on a Mac: File → "Add to Dock".',
}

/** How to install the app, with the browser's own install button where it offers one. */
export function InstallAppCard() {
  const canPrompt = useCanPromptInstall()
  const platform = installPlatform(navigator.userAgent, navigator.maxTouchPoints)
  const order = [platform, ...(['ios', 'android', 'desktop'] as const).filter((item) => item !== platform)]

  return (
    <Card>
      <CardHeader title="Install the app" description={`Open ${brand.name} from your home screen or dock, full screen, like any other app.`} />
      <CardContent className="space-y-3 text-sm">
        {isRunningInstalled() ? (
          <p className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
            You're using the installed app.
          </p>
        ) : (
          <>
            {canPrompt && (
              <Button onClick={() => void promptInstall()}>
                <Download aria-hidden="true" />
                Install {brand.shortName}
              </Button>
            )}
            <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
              {order.map((item) => (
                <li key={item} className={item === platform ? 'text-foreground' : undefined}>
                  {steps[item]}
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}
