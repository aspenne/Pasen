import { Link } from '@tanstack/react-router'
import type { QueueScope } from '@pasen/shared'
import type { ReactNode } from 'react'

import { PageHeader, PageTabs } from '@/components/layout/PageHeader'

/**
 * The top of every Customs tab: the role roulette and the draft are one click
 * away whichever tab is open.
 */
export function CustomsHeader({
  group,
  scope,
  subtitle,
}: {
  group: string
  scope: QueueScope
  subtitle?: ReactNode
}) {
  return (
    <div className="space-y-[18px]">
      <PageHeader
        title="Customs"
        subtitle={subtitle}
        queue={false}
        tools={
          <>
            <Link
              to="/$group/roulette"
              params={{ group }}
              search={{ scope }}
              className="tap inline-flex h-10 items-center rounded-[8px] bg-panel px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-panel-raised"
            >
              Role roulette
            </Link>
            <Link
              to="/$group/draft"
              params={{ group }}
              search={{ scope }}
              className="tap inline-flex h-10 items-center rounded-[8px] bg-accent px-4 text-[15px] font-bold text-on-accent transition-opacity hover:opacity-90"
            >
              Draft
            </Link>
          </>
        }
      />
      <PageTabs
        label="Customs"
        tabs={[
          { label: 'Games', to: '/$group/customs', params: { group }, search: { scope }, exact: true, matchSearch: true },
          { label: 'Fearless', to: '/$group/customs/fearless', params: { group }, search: { scope } },
          ...(['players', 'records'] as const).map((tab) => ({
            label: tab === 'players' ? 'Players' : 'Records',
            to: '/$group/customs' as const,
            params: { group },
            search: { scope, tab },
            exact: true,
            matchSearch: true,
          })),
        ]}
      />
    </div>
  )
}
