import { useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { SearchIcon } from 'lucide-react'

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import type { QueueScope } from '@pasen/shared'

import type { GroupMember } from '@/lib/api'
import { memberColor } from '@/lib/format'

/** What the shortcut is called on this machine. */
const SHORTCUT = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'

/** Every page a group has, with the section it lives in. */
const PAGES = [
  { label: 'Today', section: 'Today', to: '/$group' },
  { label: 'Players', section: 'Players', to: '/$group/players' },
  { label: 'Stats', section: 'Stats', to: '/$group/stats' },
  { label: 'Customs', section: 'Customs', to: '/$group/customs' },
  { label: 'Fearless', section: 'Customs', to: '/$group/customs/fearless' },
  { label: 'Role roulette', section: 'Customs', to: '/$group/roulette' },
  { label: 'Draft', section: 'Customs', to: '/$group/draft' },
  { label: 'Road to INSALAN', section: 'LAN', to: '/$group/lan' },
  { label: 'INSALAN teams', section: 'LAN', to: '/$group/lan/teams' },
  { label: 'Lyon e-Sport', section: 'LAN', to: '/$group/lan/les' },
] as const

/**
 * Jumping between members. With eleven of them the header cannot list everyone,
 * and a dropdown of eleven names is not much better than a wall of links - so
 * the roster moves behind a search box that is one keystroke away.
 */
export function JumpToButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      /*
       * Named explicitly, because below `sm` the only thing left in the
       * button is an aria-hidden icon - a screen reader announced "button"
       * and nothing else. The label matches the visible one word for word so
       * the two never disagree where both are present.
       */
      aria-label="Jump to…"
      className="tap flex h-10 items-center gap-2.5 rounded-[8px] bg-panel px-3.5 text-ink-muted transition-colors hover:bg-panel-raised min-[900px]:w-[210px]"
    >
      <SearchIcon className="size-[17px] shrink-0" aria-hidden />
      <span className="hidden flex-1 text-left text-[15px] font-medium sm:inline">Jump to…</span>
      <kbd className="hidden font-sans text-[13px] font-medium sm:inline">{SHORTCUT}</kbd>
    </button>
  )
}

/**
 * The search itself, mounted once per page however many buttons open it, and
 * opened from anywhere with the shortcut.
 */
export function JumpToDialog({
  group,
  members,
  scope,
  open,
  setOpen,
}: {
  group: string
  members: GroupMember[]
  scope: QueueScope
  open: boolean
  setOpen: (open: boolean | ((previous: boolean) => boolean)) => void
}) {
  const navigate = useNavigate()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Cmd+K on a Mac, Ctrl+K elsewhere.
      if (event.key === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setOpen((previous) => !previous)
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [setOpen])

  const go = (to: string, params: Record<string, string>) => {
    setOpen(false)
    // Keep the active scope: jumping to a player should not reset the filter.
    navigate({ to, params, search: { scope } } as never)
  }

  return (
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Jump to"
        description="Search members and pages"
      >
        <CommandInput placeholder="Search a player or a page…" />
        <CommandList>
          <CommandEmpty>Nothing by that name.</CommandEmpty>

          <CommandGroup heading="Pages">
            {PAGES.map((page) => (
              <CommandItem key={page.label} value={`${page.label} ${page.section}`} onSelect={() => go(page.to, { group })}>
                <span className="flex-1">{page.label}</span>
                {page.section !== page.label && <span className="text-[13px] text-ink-dim">{page.section}</span>}
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandGroup heading="Players">
            {members.map((member, index) => (
              <CommandItem
                key={member.slug}
                // Riot IDs are searchable too: people know each other by those
                // as often as by the nickname on the site.
                value={`${member.displayName} ${member.accounts.map((a) => a.riotId).join(' ')}`}
                onSelect={() => go('/$group/players/$member', { group, member: member.slug })}
              >
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: memberColor(member.accentColor, index) }}
                />
                <span className="flex-1">{member.displayName}</span>
                <span className="tnum text-[11px] text-ink-dim">
                  {member.totals.games} games
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
  )
}
