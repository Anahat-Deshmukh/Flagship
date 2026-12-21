import { useState } from 'react'
import {
  Box,
  ChartNoAxesColumn,
  ChevronDown,
  Flag,
  Moon,
  RotateCcw,
  ShoppingBag,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const flags = [
  {
    key: 'new-checkout',
    name: 'New checkout',
    Icon: ShoppingBag,
    color: 'text-blue-400 bg-blue-400/10',
  },
  {
    key: 'beta-search',
    name: 'Beta search',
    Icon: Sparkles,
    color: 'text-violet-400 bg-violet-400/10',
  },
  { key: 'dark-mode', name: 'Dark mode', Icon: Moon, color: 'text-amber-300 bg-amber-300/10' },
  {
    key: 'premium-reports',
    name: 'Premium reports',
    Icon: ChartNoAxesColumn,
    color: 'text-teal-400 bg-teal-400/10',
  },
]
type Setting = { enabled: boolean; rollout: number }
type Environment = 'Development' | 'Staging' | 'Production'
const initial: Record<Environment, Setting[]> = {
  Production: [
    { enabled: true, rollout: 35 },
    { enabled: false, rollout: 10 },
    { enabled: true, rollout: 100 },
    { enabled: true, rollout: 65 },
  ],
  Development: flags.map(() => ({ enabled: true, rollout: 100 })),
  Staging: flags.map((_, i) => ({ enabled: true, rollout: i === 1 ? 50 : 100 })),
}

export function ConfigPreview() {
  const [env, setEnv] = useState<Environment>('Production')
  const [config, setConfig] = useState(initial)
  const [selected, setSelected] = useState(0)
  const [notice, setNotice] = useState('')
  const current = config[env][selected]!
  const active = flags[selected]!
  function update(index: number, patch: Partial<Setting>) {
    setNotice('')
    setSelected(index)
    setConfig((previous) => ({
      ...previous,
      [env]: previous[env].map((setting, i) => (i === index ? { ...setting, ...patch } : setting)),
    }))
  }
  return (
    <section id="demo" className="preview scroll-mt-8" aria-labelledby="demo-title">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Flag className="size-4.5 text-blue-400" aria-hidden />
          <h2 id="demo-title" className="font-semibold tracking-tight">
            Feature flags
          </h2>
          <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-xs text-muted-foreground">
            Local preview
          </span>
        </div>
        <div className="flex items-center gap-2">
          <label className="relative flex items-center">
            <span
              className={cn(
                'pointer-events-none absolute left-3 size-2 rounded-full',
                env === 'Production'
                  ? 'bg-emerald-400'
                  : env === 'Staging'
                    ? 'bg-amber-300'
                    : 'bg-blue-400',
              )}
            />
            <select
              aria-label="Preview environment"
              value={env}
              onChange={(e) => {
                setEnv(e.target.value as Environment)
                setNotice('')
              }}
              className="h-8.5 appearance-none rounded-lg border border-white/12 bg-[#181a20] pr-8 pl-7 text-[13px]"
            >
              {Object.keys(config).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2.5 size-3.5 text-zinc-400"
              aria-hidden
            />
          </label>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Reset preview"
            title="Reset preview"
            onClick={() => {
              setEnv('Production')
              setConfig(initial)
              setSelected(0)
              setNotice('Preview reset.')
            }}
          >
            <RotateCcw />
          </Button>
        </div>
      </div>
      <div className="grid md:grid-cols-[1.25fr_1fr]">
        <div className="divide-y divide-white/7 border-white/10 md:border-r">
          {flags.map(({ Icon, color, name, key }, i) => {
            const setting = config[env][i]!
            return (
              <div
                key={key}
                className={cn(
                  'flex items-center gap-5 px-4 sm:px-6',
                  i === selected
                    ? 'bg-blue-500/7 shadow-[inset_2px_0_#5286ff]'
                    : 'hover:bg-white/3',
                )}
              >
                <button
                  aria-pressed={i === selected}
                  onClick={() => {
                    setSelected(i)
                    setNotice('')
                  }}
                  className="flex flex-1 items-center gap-3.5 py-4 text-left"
                >
                  <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', color)}>
                    <Icon className="size-4.5" />
                  </span>
                  <span className="flex flex-1 flex-col gap-1">
                    <span className="text-sm font-medium">{name}</span>
                    <span className="font-mono text-xs text-muted-foreground">{key}</span>
                  </span>
                  <span className="hidden font-mono text-[13px] text-muted-foreground sm:inline">
                    {setting.enabled ? setting.rollout + '%' : 'Off'}
                  </span>
                </button>
                <button
                  role="switch"
                  aria-checked={setting.enabled}
                  aria-label={name}
                  onClick={() => update(i, { enabled: !setting.enabled })}
                  className="switch"
                >
                  <span />
                </button>
              </div>
            )
          })}
        </div>
        <div className="flex flex-col justify-center gap-5 border-t border-white/10 bg-black/10 p-5 md:border-none md:px-8">
          <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <Box className="size-4" />
            {active.key}
          </div>
          <label
            htmlFor="rollout"
            className="flex items-center justify-between text-sm font-medium"
          >
            Rollout percentage{' '}
            <output htmlFor="rollout" className="font-mono text-base text-blue-300">
              {current.rollout}%
            </output>
          </label>
          <input
            className="w-full cursor-pointer"
            id="rollout"
            type="range"
            value={current.rollout}
            onChange={(event) => update(selected, { rollout: event.target.valueAsNumber })}
            style={{
              background: `linear-gradient(to right,#5687ff ${current.rollout}%,#30333b ${current.rollout}%)`,
            }}
            min="0"
            max="100"
          />
          <div aria-hidden className="grid grid-cols-20 gap-1.5">
            {Array.from({ length: 100 }, (_, index) => (
              <span
                className={cn(
                  'h-2.5 rounded-[2px]',
                  current.enabled && index < current.rollout ? 'bg-blue-500' : 'bg-[#282b34]',
                )}
                key={index}
              />
            ))}
          </div>
          <p className="text-[13px] text-muted-foreground" role="status">
            {notice ||
              (current.enabled
                ? `Configured for ${current.rollout}% in ${env}.`
                : `Off in ${env}. Rollout is paused.`)}
          </p>
        </div>
      </div>
    </section>
  )
}
