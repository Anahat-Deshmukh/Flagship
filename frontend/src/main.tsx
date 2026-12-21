import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Landing } from '@/pages/Landing'
import './index.css'

const Guide = lazy(() => import('@/pages/Guide'))
const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: false, refetchOnWindowFocus: false } },
})

function App() {
  return (
    <>
      <header className="border-b border-white/9">
        <div className="wrap flex h-[72px] items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-[22px] font-semibold tracking-[-.055em]"
          >
            <img src="/flagship.svg" width="30" height="30" alt="" />
            Flagship
          </Link>
          <nav className="flex items-center gap-7 text-sm sm:gap-9" aria-label="Main navigation">
            <a className="navlink hidden sm:inline" href="/#demo">
              Demo
            </a>
            <a className="navlink hidden sm:inline" href="/#features">
              Features
            </a>
            <Link className="navlink hidden sm:inline" to="/docs">
              Documentation
            </Link>
            <Button asChild size="sm" variant="light">
              <Link to="/docs">
                Get started <ArrowUpRight />
              </Link>
            </Button>
          </nav>
        </div>
      </header>
      <Suspense
        fallback={
          <main className="wrap py-20" role="status">
            Loading…
          </main>
        }
      >
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/docs" element={<Guide />} />
          <Route
            path="*"
            element={
              <main className="wrap py-20">
                <h1 className="mb-5 text-xl">Page not found</h1>
                <Button asChild>
                  <Link to="/">Return to Flagship</Link>
                </Button>
              </main>
            }
          />
        </Routes>
      </Suspense>
      <footer className="wrap flex items-center justify-between border-t border-white/10 py-8 text-sm text-muted-foreground">
        <Link to="/" className="inline-flex items-center gap-2 font-semibold text-white">
          <img alt="" width="22" height="22" src="/flagship.svg" />
          Flagship
        </Link>
        <Link to="/docs" className="navlink">
          Documentation
        </Link>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
