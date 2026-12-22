import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { DropdownMenu } from 'radix-ui'
import type { QueueScope } from '@pasen/shared'
import {
  CalendarIcon,
  CheckIcon,
  Gamepad2Icon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  LinkIcon,
  LogInIcon,
  LogOutIcon,
  SettingsIcon,
  SwordsIcon,
  TrendingUpIcon,
  TrophyIcon,
  UserIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react'

import { ChampionIcon } from '@/components/ChampionIcon'
import { LiveGameCard } from '@/components/LiveGameCard'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { api, type GroupMember, type LiveGame, type Session, type StaticData } from '@/lib/api'
import { profileIcon } from '@/lib/ddragon'
import { duration } from '@/lib/format'
import { SECTIONS, roleLabel, type Section } from '@/lib/nav'

export const SECTION_ICONS: Record<Section['key'], LucideIcon> = {
  today: CalendarIcon,
  players: UsersIcon,
  stats: TrendingUpIcon,
  customs: SwordsIcon,
  lan: TrophyIcon,
}

/** A row of a menu: 40px, the hovered or chosen one lifted onto the line colour. */
const MENU_ITEM =
  'flex h-10 cursor-pointer items-center gap-3 rounded-[7px] px-3 text-[15px] font-medium text-ink outline-none data-[highlighted]:bg-line-strong'
const MENU =
  'z-50 min-w-[216px] rounded-[10px] border border-line-strong bg-panel-raised p-1.5 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.6)]'

/**
 * The left bar, on every page of a group: the group, its five places, who is
 * in a game right now, and the account at the bottom.
 */
export function Sidebar({
  group,
  groupName,
  scope,
  active,
  members,
  games,
  staticData,
  session,
}: {
  group: string
  groupName?: string
  scope: QueueScope
  active: Section['key']
  members: GroupMember[]
  games: LiveGame[]
  staticData?: StaticData
  session?: Session
}) {
  return (
    <aside className="sticky top-0 hidden h-screen w-[216px] shrink-0 flex-col justify-between overflow-y-auto border-r border-line bg-nav px-3 pt-7 pb-4 min-[900px]:flex">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-0.5 px-3">
          <Link to="/" className="text-[28px] leading-tight font-bold text-ink">
            Pasen
          </Link>
          <GroupMenu group={group} name={groupName} />
        </div>

        <nav aria-label="Sections" className="flex flex-col gap-0.5">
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
                className={`flex h-[42px] items-center gap-3 rounded-[8px] px-3 text-[15px] transition-colors ${
                  current
                    ? 'bg-panel-raised font-bold text-ink'
                    : 'font-medium text-ink-muted hover:bg-panel hover:text-ink'
                }`}
              >
                <Icon className={`size-[18px] ${current ? 'text-accent' : ''}`} aria-hidden />
                {section.label}
              </Link>
            )
          })}
        </nav>

        <InGameNow group={group} scope={scope} games={games} members={members} staticData={staticData} />
      </div>

      <AccountButton session={session} group={group} scope={scope} members={members} staticData={staticData} />
    </aside>
  )
}

/** The group's name under the wordmark, opening onto the other groups. */
function GroupMenu({ group, name }: { group: string; name?: string }) {
  const navigate = useNavigate()
  const { data } = useQuery({ queryKey: ['groups'], queryFn: api.groups })

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="tap flex h-[22px] items-center gap-1.5 self-start text-[14px] font-medium tracking-[0.02em] text-ink-muted uppercase hover:text-ink">
        {name ?? group}
        <ChevronsUpDownIcon className="size-3.5" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} className={MENU}>
          {(data?.groups ?? []).map((entry) => (
            <DropdownMenu.Item
              key={entry.slug}
              className={`${MENU_ITEM} ${entry.slug === group ? 'bg-line-strong font-bold' : ''}`}
              onSelect={() => navigate({ to: '/$group', params: { group: entry.slug }, search: (prev) => prev as never })}
            >
              <span className="flex-1 uppercase">{entry.name}</span>
              {entry.slug === group && <CheckIcon className="size-[17px]" aria-hidden />}
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Item className={MENU_ITEM} onSelect={() => navigate({ to: '/' })}>
            All groups
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

/** Seconds since a game started, ticking. */
function useElapsed(games: LiveGame[]): number | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (games.length === 0) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [games.length])
  if (games.length === 0) return null
  const first = Math.min(...games.map((game) => new Date(game.startedAt).getTime()))
  return Math.max(0, Math.floor((now - first) / 1000))
}

/**
 * The members in a game, each on the champion they are playing. "Both teams"
 * opens the games themselves, all ten players.
 */
function InGameNow({ group, scope, games, members, staticData }: InGameProps) {
  const [open, setOpen] = useState(false)
  const elapsed = useElapsed(games)
  const names = new Map(members.map((member) => [member.slug, member.displayName]))
  const playing = games.flatMap((game) =>
    game.participants
      .filter((participant) => participant.memberSlug !== null)
      .map((participant) => ({ ...participant, slug: participant.memberSlug as string }))
  )
  if (playing.length === 0) return null

  return (
    <section aria-labelledby="in-game-now" className="flex flex-col gap-1 px-3 pt-3">
      <h2 id="in-game-now" className="flex h-6 items-center justify-between">
        <span className="text-[14px] font-bold text-ink">In game now</span>
        {elapsed !== null && <span className="tnum text-[13px] font-medium text-ink-muted">{duration(elapsed)}</span>}
      </h2>
      <ul>
        {playing.map((participant) => (
          <li key={participant.slug}>
            <Link
              to="/$group/players/$member"
              params={{ group, member: participant.slug }}
              search={{ scope }}
              className="flex h-9 items-center gap-2.5 text-[14px] font-medium text-ink hover:text-link"
            >
              <ChampionIcon
                championId={participant.championId}
                championName={staticData?.champions?.[String(participant.championId)]?.name ?? ''}
                staticData={staticData}
                size={26}
                className="!rounded-[7px]"
              />
              <span className="truncate">{names.get(participant.slug) ?? participant.displayName}</span>
            </Link>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="tap flex h-8 items-center gap-1.5 self-start text-[14px] font-semibold text-link hover:text-ink"
      >
        Both teams
        <ChevronRightIcon className="size-[15px]" aria-hidden />
      </button>

      <GamesDialog open={open} onOpenChange={setOpen} games={games} group={group} scope={scope} staticData={staticData} />
    </section>
  )
}

type InGameProps = {
  group: string
  scope: QueueScope
  games: LiveGame[]
  members: GroupMember[]
  staticData?: StaticData
}

/** Both teams of every game in progress. */
function GamesDialog({
  open,
  onOpenChange,
  games,
  group,
  scope,
  staticData,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  games: LiveGame[]
  group: string
  scope: QueueScope
  staticData?: StaticData
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto border border-line bg-panel sm:max-w-[760px]">
        <DialogTitle className="text-[18px] font-bold text-ink">In game now</DialogTitle>
        <div className="space-y-3">
          {games.map((game) => (
            <LiveGameCard
              key={game.gameId}
              game={game}
              staticData={staticData}
              queueLabel={staticData?.queues?.[String(game.queueId)]?.description ?? game.gameMode}
              to={{ group, scope }}
            />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** On a phone, the same list folded into one line that opens the games. */
export function InGameBar({ group, scope, games, members, staticData }: InGameProps) {
  const [open, setOpen] = useState(false)
  const elapsed = useElapsed(games)
  const names = new Map(members.map((member) => [member.slug, member.displayName]))
  const playing = games.flatMap((game) =>
    game.participants.flatMap((participant) =>
      participant.memberSlug ? [names.get(participant.memberSlug) ?? participant.displayName ?? ''] : []
    )
  )
  if (playing.length === 0) return null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-[52px] w-full items-center gap-2.5 panel px-3.5 text-left"
      >
        <Gamepad2Icon className="size-5 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{playing.join(', ')}</span>
        {elapsed !== null && <span className="tnum text-[14px] font-medium text-ink-muted">{duration(elapsed)}</span>}
        <ChevronRightIcon className="size-[18px] shrink-0 text-ink-muted" aria-hidden />
      </button>
      <GamesDialog open={open} onOpenChange={setOpen} games={games} group={group} scope={scope} staticData={staticData} />
    </>
  )
}

/** Signing in, or the account of whoever is, with what they can reach from it. */
function AccountButton({
  session,
  group,
  scope,
  members,
  staticData,
}: {
  session?: Session
  group: string
  scope: QueueScope
  members: GroupMember[]
  staticData?: StaticData
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const signOut = useMutation({
    mutationFn: api.signOut,
    onSuccess: () => queryClient.invalidateQueries(),
  })

  if (!session?.authenticated) {
    return (
      <Link
        to="/account"
        className="flex h-[42px] items-center gap-3 rounded-[8px] px-3 text-[15px] font-semibold text-ink hover:bg-panel"
      >
        <LogInIcon className="size-[18px] text-ink-muted" aria-hidden />
        Sign in
      </Link>
    )
  }

  const name = session.memberName ?? session.fullName ?? session.email ?? 'Account'
  const role = roleLabel(session)
  const member = members.find((entry) => entry.slug === session.memberSlug)
  const icon = profileIcon(staticData?.version ?? null, member?.accounts[0]?.profileIconId ?? null)

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="flex h-[52px] w-full items-center gap-2.5 rounded-[8px] bg-panel-raised px-3 text-left hover:bg-line-strong">
        {icon ? (
          <img src={icon} alt="" aria-hidden width={34} height={34} className="size-[34px] shrink-0 rounded-[9px]" />
        ) : (
          <span aria-hidden className="flex size-[34px] shrink-0 items-center justify-center rounded-[9px] bg-line-strong text-[14px] font-bold text-ink">
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[14px] font-semibold text-ink">{name}</span>
          <span className="text-[13px] font-medium text-ink-muted">{role}</span>
        </span>
        <ChevronsUpDownIcon className="size-4 shrink-0 text-ink-muted" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content side="top" align="start" sideOffset={8} className={MENU}>
          <DropdownMenu.Label className="flex h-[30px] items-center px-3 text-[13px] font-medium text-ink-muted">
            {name}, {role.toLowerCase()}
          </DropdownMenu.Label>
          {session.memberSlug ? (
            <DropdownMenu.Item
              className={MENU_ITEM}
              onSelect={() =>
                navigate({ to: '/$group/players/$member', params: { group, member: session.memberSlug as string }, search: { scope } })
              }
            >
              <UserIcon className="size-[17px]" aria-hidden />
              My player page
            </DropdownMenu.Item>
          ) : (
            <DropdownMenu.Item className={MENU_ITEM} onSelect={() => navigate({ to: '/account' })}>
              <LinkIcon className="size-[17px]" aria-hidden />
              Link my player
            </DropdownMenu.Item>
          )}
          {session.admin && (
            <DropdownMenu.Item className={MENU_ITEM} onSelect={() => navigate({ to: '/admin' })}>
              <SettingsIcon className="size-[17px]" aria-hidden />
              Admin
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item className={MENU_ITEM} onSelect={() => signOut.mutate()}>
            <LogOutIcon className="size-[17px]" aria-hidden />
            Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
