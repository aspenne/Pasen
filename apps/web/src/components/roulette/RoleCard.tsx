import type { RouletteCard, RouletteSeat, RouletteSide, StaticData } from '@/lib/api'
import { championCentered } from '@/lib/ddragon'
import { tierColor, tierCrest } from '@/lib/format'
import { signed } from '@/lib/ladder'
import { ROLES, roleIcon } from '@/lib/roulette'

type Role = (typeof ROLES)[number]

const APEX = new Set(['MASTER', 'GRANDMASTER', 'CHALLENGER'])

/** "Grandmaster 1929 LP", "Platinum III 49 LP", or null when unranked. */
export function cardRank(card: Pick<RouletteCard, 'tier' | 'rank' | 'leaguePoints'>): string | null {
  if (!card.tier) return null
  const upper = card.tier.toUpperCase()
  const name = upper.charAt(0) + upper.slice(1).toLowerCase()
  return `${APEX.has(upper) ? name : `${name} ${card.rank ?? ''}`.trim()} ${card.leaguePoints ?? 0} LP`
}

function RankLine({ card }: { card: RouletteCard }) {
  const label = cardRank(card)
  const crest = tierCrest(card.tier)
  return (
    <span className="flex items-center justify-center gap-[7px] text-[14px] font-medium text-ink-muted">
      {crest && <img src={crest} alt="" aria-hidden width={18} height={18} className="size-[18px]" />}
      {label ?? 'Unranked'}
    </span>
  )
}

/**
 * One player of the lobby, face down until their role is drawn, then turned
 * over: their most played champion's art, the role they drew in a medallion,
 * their rank and how often they win.
 */
export function RoleCard({
  side,
  seat,
  card,
  role,
  revealed,
  staticData,
  drawn = false,
  gap = null,
}: {
  side: RouletteSide
  /** Null when nobody in this team drew the lane. */
  seat: RouletteSeat | null
  card?: RouletteCard
  role: Role | null
  revealed: boolean
  /** For a bot's champion name. */
  staticData?: StaticData
  /**
   * Roles are dealt: the cards now sit in lane order, so a name on a card's
   * back would tell its role before it turns. The back goes blank until then.
   */
  drawn?: boolean
  /** LP above (or below) the lane opponent; shown once both are face up. */
  gap?: number | null
}) {
  const botChampion = seat?.bot && seat.championId ? staticData?.champions[String(seat.championId)]?.name : undefined
  const name = card?.displayName ?? (botChampion ? `${botChampion} bot` : (seat?.name.split('#')[0] ?? ''))
  const championId = card?.championId ?? (seat?.bot ? seat.championId : null)
  const art = championId ? championCentered(championId) : null
  const border = card?.tier ? tierColor(card.tier) : 'var(--color-line)'

  if (!seat) {
    return (
      <div
        className="roulette-slot h-full"
        data-revealed={revealed}
        data-side={side}
        aria-label={revealed && role ? `${role.label}: no player` : 'Hidden card'}
      >
        <div className="roulette-card">
          <CardBack />
          <div className="roulette-face roulette-front flex flex-col items-center justify-center gap-2 border border-dashed border-line-strong bg-ground text-ink-muted">
            {role && <img src={roleIcon(role.icon)} alt="" width={32} height={32} className="opacity-40" />}
            <span className="text-[14px] font-medium">No player</span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="roulette-slot h-full"
      data-revealed={revealed}
      data-side={side}
      aria-label={
        revealed && role ? `${name}, ${role.label}` : drawn ? 'Hidden card' : `${name}, role not revealed yet`
      }
    >
      <div className="roulette-card">
        <CardBack name={drawn ? undefined : name} card={drawn ? undefined : card} />

        <div className="roulette-face roulette-front flex flex-col border bg-panel" style={{ borderColor: border }}>
          <div className="relative h-[58%] shrink-0 overflow-hidden bg-panel-raised">
            {art && (
              <img src={art} alt="" className="absolute inset-0 size-full object-cover object-[center_22%]" loading="lazy" />
            )}
            {gap !== null && (
              <span
                aria-label={`${Math.abs(gap)} LP ${gap >= 0 ? 'above' : 'below'} the lane opponent`}
                className="tnum absolute top-2.5 right-2.5 z-10 flex h-[26px] items-center rounded-[6px] bg-nav px-[9px] text-[14px] font-semibold text-ink"
              >
                {signed(gap)} LP
              </span>
            )}
          </div>

          {role && (
            <span className="roulette-badge relative z-10 mx-auto -mt-8 flex size-[60px] shrink-0 items-center justify-center rounded-full bg-panel">
              <img src={roleIcon(role.icon)} alt={role.label} width={32} height={32} />
            </span>
          )}

          <div className={`flex min-h-0 flex-1 flex-col items-center gap-1 px-3 text-center ${role ? 'pt-0.5' : 'pt-4'}`}>
            {role && <span className="text-[15px] font-semibold text-ink-muted">{role.label}</span>}
            <span className="max-w-full truncate text-[18px] font-bold text-ink">{name}</span>
            {card ? (
              <>
                <RankLine card={card} />
                <span className="text-[13px] font-medium text-ink-muted">
                  {card.winRate}% of {card.games} games won
                </span>
              </>
            ) : (
              <span className="text-[14px] font-medium text-ink-muted">{seat.bot ? 'Bot' : 'Not on Pasen'}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** The face-down side: a question mark, and - before any draw - who it is and their rank. */
function CardBack({ name, card }: { name?: string; card?: RouletteCard }) {
  return (
    <div className="roulette-face border border-line bg-panel p-3">
      <div className="relative flex size-full flex-col items-center rounded-[7px] border border-line">
        <span className="mt-[28%] flex size-[72px] shrink-0 items-center justify-center rounded-full bg-panel-raised text-[30px] font-bold text-ink-muted">
          ?
        </span>
        {name && (
          <span className="mt-auto mb-[14%] flex max-w-full flex-col items-center gap-1.5 px-2 text-center">
            <span className="max-w-full truncate text-[18px] font-bold text-ink">{name}</span>
            {card && <RankLine card={card} />}
          </span>
        )}
      </div>
    </div>
  )
}
