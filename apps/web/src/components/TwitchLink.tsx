import { twitchUrl } from '@/lib/twitch'

/** A player's channel, in Twitch's own purple so it reads as theirs and not as a site control. */
export function TwitchLink({ login }: { login: string }) {
  return (
    <a
      href={twitchUrl(login)}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2.5 inline-flex items-center gap-1.5 rounded-[5px] bg-[#9146FF] px-2.5 py-1 text-[12px] font-semibold text-white transition-colors hover:bg-[#772CE8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
    >
      <svg aria-hidden viewBox="0 0 24 24" width={14} height={14} fill="currentColor">
        <path d="M11.64 5.93h1.43v4.28h-1.43m3.93-4.28H17v4.28h-1.43M7 2 3.43 5.57v12.86h4.28V22l3.58-3.57h2.85L20.57 12V2m-1.43 9.29-2.85 2.85h-2.86l-2.5 2.5v-2.5H7.71V3.43h11.43Z" />
      </svg>
      {login}
      <span className="sr-only">on Twitch (opens in a new tab)</span>
    </a>
  )
}
