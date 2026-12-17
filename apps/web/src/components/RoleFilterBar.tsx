import { ROLE_FILTERS, type RoleFilter } from '@/lib/roles'
import { roleIcon } from '@/lib/roulette'

/** All / Top / Jungle / Mid / Bot / Support, above any champion grid. */
export function RoleFilterBar({ value, onChange }: { value: RoleFilter; onChange: (next: RoleFilter) => void }) {
  return (
    <div role="radiogroup" aria-label="Role" className="flex h-10 items-center gap-0.5 rounded-[8px] bg-panel p-1">
      {ROLE_FILTERS.map((filter) => {
        const active = value === filter.key
        return (
          <button
            key={filter.key}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={filter.label}
            title={filter.label}
            onClick={() => onChange(filter.key)}
            className={`tap flex h-8 items-center justify-center rounded-[6px] text-[14px] font-semibold transition-colors ${
              filter.icon ? 'w-[42px]' : 'px-3.5'
            } ${active ? 'bg-panel-raised text-ink' : 'text-ink-muted hover:text-ink'}`}
          >
            {filter.icon ? (
              <img
                src={roleIcon(filter.icon as Parameters<typeof roleIcon>[0])}
                alt=""
                width={18}
                height={18}
                className={active ? '' : 'opacity-70'}
              />
            ) : (
              filter.label
            )}
          </button>
        )
      })}
    </div>
  )
}
