import { modulePath } from '@/config/modules'
import type { AppModule } from '@/types/navigation'

/** The module a URL belongs to (longest matching path wins; '' is the portal home). */
export function moduleForPath(pathname: string, modules: AppModule[]): AppModule | undefined {
  return [...modules]
    .sort((a, b) => b.path.length - a.path.length)
    .find((item) => (item.path === '' ? pathname === modulePath(item) || pathname === `${modulePath(item)}/` : pathname === modulePath(item) || pathname.startsWith(`${modulePath(item)}/`)))
}
