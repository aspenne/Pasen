import { Link } from '@tanstack/react-router'
import type { QueueScope } from '@pasen/shared'

import { SECTION_ICONS } from '@/components/layout/Sidebar'
import { SECTIONS, type Section } from '@/lib/nav'

/** The five places on a phone, under the thumb rather than in a side bar. */
export function BottomBar({ group, scope, active }: { group: string; scope: QueueScope; active: Section['key'] }) {
  return (
    <nav
      aria-label="Sections"
      className="fixed inset-x-0 bottom-0 z-30 flex justify-between border-t border-line bg-nav px-1.5 pt-2 pb-[max(18px,env(safe-area-inset-bottom))] min-[900px]:hidden"
    >
      {SECTIONS.map((section) => {
        const Icon = SECTION_ICONS[section.key]
        const current = section.key === active
        return (
          <Link
            key={section.key}
            to={section.to}
            params={{ group }}
            search={{ scope }}
            aria-current={current ? 'page' : undefined}
            className="flex w-[75px] flex-col items-center gap-[3px]"
          >
            <span
              className={`flex h-[29px] w-[52px] items-center justify-center rounded-[9px] ${
                current ? 'bg-panel-raised text-accent' : 'text-ink-muted'
              }`}
            >
              <Icon className="size-5" aria-hidden />
            </span>
            <span className={`text-[13px] ${current ? 'font-bold text-ink' : 'font-medium text-ink-muted'}`}>
              {section.label}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
