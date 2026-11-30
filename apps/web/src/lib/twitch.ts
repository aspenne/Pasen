/** Twitch logins: 4-25 letters, digits and underscores. */
const LOGIN = /^[a-z0-9_]{4,25}$/

export function twitchUrl(login: string): string {
  return `https://www.twitch.tv/${login}`
}

/**
 * What to store for whatever an admin typed. They will paste the channel's
 * address as often as its name, so both are accepted; anything else is null.
 * An empty string is not invalid, it is "nobody": the caller tells the two apart.
 */
export function parseTwitchLogin(input: string): string | null {
  const trimmed = input.trim().toLowerCase()
  const login = trimmed.replace(/^(?:https?:\/\/)?(?:www\.)?twitch\.tv\//, '').replace(/[/?#].*$/, '').replace(/^@/, '')
  return LOGIN.test(login) ? login : null
}
