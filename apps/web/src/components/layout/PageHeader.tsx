import { Link, type LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { useShellTools } from '@/components/layout/shell'

/**
 * A page's title, the line under it, and its tools on the right. Every page of
 * a group opens on one, so the title always sits in the same place.
 */
export function PageHeader({
  title,
  subtitle,
  tools,
  back,
  queue = true,
}: {
  title: ReactNode
  subtitle?: ReactNode
  tools?: ReactNode
  /** The page above this one, written over the title. */
  back?: ReactNode
  /** The queue filter, for a page whose figures depend on it. */
  queue?: boolean
}) {
  const shell = useShellTools()
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        {back}
        <h1 className="text-[28px] leading-tight font-bold text-ink">{title}</h1>
        {subtitle && <div className="text-[15px] font-medium text-ink-muted">{subtitle}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {tools}
        {queue && shell?.queue}
        {/* On a phone the search sits in the top bar, beside the group. */}
        <span className="hidden min-[900px]:contents">{shell?.search}</span>
      </div>
    </header>
  )
}

export type PageTab = {
  label: string
  exact?: boolean
  /** For tabs that differ only by a search parameter on the same path. */
  matchSearch?: boolean
} & Pick<LinkProps, 'to' | 'params' | 'search'>

/**
 * A strip of tabs under the title: the current one bold with a bar under it,
 * the filters for every tab on the right of the same line.
 */
export function PageTabs({ tabs, label, filters }: { tabs: PageTab[]; label: string; filters?: ReactNode }) {
  return (
    <div className="border-b border-line-strong">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <nav aria-label={label} className="-mb-px flex gap-7 overflow-x-auto">
          {tabs.map((tab) => (
            <Link
              key={tab.label}
              to={tab.to}
              params={tab.params as never}
              search={tab.search as never}
              activeOptions={{ exact: tab.exact ?? false, includeSearch: tab.matchSearch ?? false }}
              className="flex h-[46px] shrink-0 items-center border-b-[3px] text-[16px] whitespace-nowrap transition-colors"
              activeProps={{ className: 'border-accent font-bold text-ink', 'aria-current': 'page' }}
              inactiveProps={{ className: 'border-transparent font-medium text-ink-muted hover:text-ink' }}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        {filters && <div className="flex flex-wrap items-center gap-2.5 pb-2">{filters}</div>}
      </div>
    </div>
  )
}
