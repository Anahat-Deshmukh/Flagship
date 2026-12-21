import { ArrowRight, Braces, Layers3, Play, SlidersHorizontal } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { FlagArt } from '@/components/FlagArt'
import { ConfigPreview } from '@/components/ConfigPreview'

export function Landing() {
  return (
    <main className="wrap">
      <section className="hero">
        <div className="relative z-10">
          <div className="eyebrow">
            <span />
            Feature flag management
          </div>
          <h1 className="my-6 font-semibold">
            Deploy code.
            <br />
            <span>Control releases.</span>
          </h1>
          <p className="max-w-[460px] text-base leading-relaxed text-muted-foreground sm:text-lg">
            Turn features on or off, target specific users, and roll out changes gradually without
            redeploying.
          </p>
          <div className="mt-8 flex gap-3">
            <Button asChild>
              <Link to="/register">
                Get started <ArrowRight />
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/app/demo">
                <Play className="size-3.5!" />
                Explore demo
              </Link>
            </Button>
          </div>
        </div>
        <FlagArt />
      </section>
      <ConfigPreview />
      <p className="mt-4 text-center text-[13px] text-muted-foreground">
        Try the switches and slider. This example stays in your tab and doesn’t evaluate users.
      </p>
      <section id="features" className="grid gap-9 py-16 md:grid-cols-3 md:gap-14 md:py-24">
        {[
          {
            Icon: Layers3,
            title: 'Separate environments',
            desc: 'Test the new checkout in development while keeping the current version in production.',
          },
          {
            Icon: SlidersHorizontal,
            title: 'Gradual rollouts',
            desc: 'Start with a small percentage of users. Increase the rollout as you gain confidence.',
          },
          {
            Icon: Braces,
            title: 'A boolean in your code',
            desc: 'A feature flag gives your app a yes or no answer at runtime. Use that answer to select a code path.',
          },
        ].map(({ Icon, title, desc }) => (
          <div key={title}>
            <Icon className="mb-4 size-5 text-blue-400" />
            <h2 className="mb-2 font-medium">{title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{desc}</p>
          </div>
        ))}
      </section>
      <section className="preview mb-20 grid items-center gap-7 p-6 md:grid-cols-2 sm:p-9">
        <div>
          <h2 className="mb-3 text-xl font-semibold">Ship behind a flag</h2>
          <p className="text-sm text-muted-foreground">
            Ask the server for a decision at checkout. Choose a safe default if your app loses its
            connection.
          </p>
          <Link className="mt-4 inline-block text-sm text-blue-300" to="/docs">
            Read the developer guide →
          </Link>
        </div>
        <pre className="overflow-auto rounded-lg bg-black/25 p-4 text-sm leading-7 text-blue-200">{`const enabled = await flags.isEnabled(
  'new-checkout',
  { userId, attributes: { plan } },
  false
)`}</pre>
      </section>
    </main>
  )
}
