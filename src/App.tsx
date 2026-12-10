import { ThemeProvider } from '@/features/theme'
import { AppShell } from '@/layouts/app-shell/AppShell'
import { HomePage } from '@/pages/HomePage'

/**
 * Root component: wires app-wide providers around the layout and the page.
 * When routing arrives, the router will choose the page here.
 */
function App() {
  return (
    <ThemeProvider>
      <AppShell title="Dashboard" activeNavId="dashboard">
        <HomePage />
      </AppShell>
    </ThemeProvider>
  )
}

export default App
