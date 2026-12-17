import { Link, createFileRoute, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Gamepad2Icon } from 'lucide-react'
import type { QueueScope } from '@pasen/shared'

import { PageHeader } from '@/components/layout/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type GroupMember, type StaticData } from '@/lib/api'
import { profileIcon, useStaticData } from '@/lib/ddragon'
import { rankedQueueFor, tierCrest } from '@/lib/format'
import { tierBands } from '@/lib/rails'

export const Route = createFileRoute('/$group/players/')({ component: PlayersPage })

const ROMAN: Record<string, string> = { I: '1', II: '2', III: '3', IV: '4' }
const APEX = new Set(['MASTER', 'GRANDMASTER', 'CHALLENGER'])

/** "Grandmaster", from Riot's "GRANDMASTER". */
function tierName(tier: string | null): string {
  if (!tier) return 'Unranked'
  return tier.charAt(0) + tier.slice(1).toLowerCase()
}

/** The whole roster, by ladder tier, three columns to a band. */
function PlayersPage() {
  const { group } = useParams({ from: '/$group/players/' })
  const { scope } = useSearch({ from: '/$group' })
  const { data: staticData } = useStaticData()
  const { data, isPending } = useQuery({
    queryKey: ['group', group, scope],
    queryFn: () => api.group(group, { scope }),
  })
  const { data: live } = useQuery({
    queryKey: ['live', group],
    queryFn: () => api.live(group),
    refetchInterval: 20_000,
  })

  const playing = new Set(
    (live?.games ?? []).flatMap((game) => game.participants.flatMap((participant) => participant.memberSlug ?? []))
  )
  const members = data?.members ?? []
  const bands = tierBands(members, scope)

  return (
    <div className="space-y-[18px]">
      <PageHeader
        title="Players"
        subtitle={
          data && (
            <span className="flex flex-wrap items-center gap-x-[18px] gap-y-1">
              <span>
                {members.length} {members.length === 1 ? 'player' : 'players'}
              </span>
              {playing.size > 0 && (
                <span className="flex items-center gap-[7px]">
                  <Gamepad2Icon className="size-[17px] text-accent" aria-hidden />
                  {playing.size} in game now
                </span>
              )}
            </span>
          )
        }
      />

      {isPending ? (
        <Skeleton className="h-[420px] rounded-[12px]" />
      ) : (
        <div className="rounded-[12px] bg-panel px-5 py-1.5">
          {bands.map((band, place) => (
            <section
              key={band.tier ?? 'unranked'}
              aria-label={tierName(band.tier)}
              className={`flex flex-col gap-x-6 gap-y-1 py-3 min-[700px]:flex-row ${place > 0 ? 'border-t border-line' : ''}`}
            >
              <h2 className="flex h-[46px] w-[190px] shrink-0 items-center gap-3.5 text-[18px] font-bold text-ink">
                {tierCrest(band.tier) ? (
                  <img src={tierCrest(band.tier) as string} alt="" aria-hidden width={36} height={36} className="size-9" />
                ) : (
                  <span aria-hidden className="size-9" />
                )}
                {tierName(band.tier)}
              </h2>
              <ul className="grid min-w-0 flex-1 grid-cols-1 gap-x-9 @[760px]:grid-cols-2 @[1020px]:grid-cols-3">
                {band.members.map(({ member }) => (
                  <PlayerRow
                    key={member.slug}
                    member={member}
                    group={group}
                    scope={scope}
                    inGame={playing.has(member.slug)}
                    staticData={staticData}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

function PlayerRow({
  member,
  group,
  scope,
  inGame,
  staticData,
}: {
  member: GroupMember
  group: string
  scope: QueueScope
  inGame: boolean
  staticData?: StaticData
}) {
  const standing = member.ranks.find((rank) => rank.queueType === rankedQueueFor(scope))
  const icon = profileIcon(staticData?.version ?? null, member.accounts[0]?.profileIconId ?? null)
  const tier = standing?.tier?.toUpperCase() ?? null
  const division = tier && !APEX.has(tier) && standing?.rank ? `${ROMAN[standing.rank] ?? standing.rank} · ` : ''

  return (
    <li>
      <Link
        to="/$group/players/$member"
        params={{ group, member: member.slug }}
        search={{ scope }}
        className="group flex h-[46px] items-center gap-3"
      >
        {icon ? (
          <img src={icon} alt="" aria-hidden width={32} height={32} loading="lazy" className="size-8 shrink-0 rounded-[8px]" />
        ) : (
          <span aria-hidden className="size-8 shrink-0 rounded-[8px] bg-line-strong" />
        )}
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate text-[15px] font-semibold text-ink group-hover:text-link">{member.displayName}</span>
          {inGame && <Gamepad2Icon aria-label="in game" className="size-[17px] shrink-0 text-accent" />}
        </span>
        {standing?.tier && (
          <span className="tnum shrink-0 text-[15px] font-medium text-ink-muted">
            {division}
            {standing.leaguePoints} LP
          </span>
        )}
      </Link>
    </li>
  )
}
