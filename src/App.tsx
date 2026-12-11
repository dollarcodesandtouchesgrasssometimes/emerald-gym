import { RouterProvider } from 'react-router'
import { ThemeProvider } from '@/features/theme'
import { router } from '@/router'

/**
 * Root component: app-wide providers around the router.
 * The router (src/router.tsx) chooses the portal layout and page from the URL.
 */
function App() {
  return (
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>
  )
}

export default App
