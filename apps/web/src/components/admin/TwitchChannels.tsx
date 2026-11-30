import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, type AdminAccount } from '@/lib/api'
import { parseTwitchLogin } from '@/lib/twitch'

type Streamer = { slug: string; name: string; twitchLogin: string | null }

/**
 * Who streams, and where. One row per player rather than per account: a
 * channel belongs to the person, not to one of their smurfs.
 */
export function TwitchChannels({ accounts }: { accounts: AdminAccount[] }) {
  const players: Streamer[] = [
    ...new Map(
      accounts.map((account) => [
        account.memberSlug,
        { slug: account.memberSlug, name: account.displayName, twitchLogin: account.twitchLogin },
      ])
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name))

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-[14px]">Twitch channels</CardTitle>
        <CardDescription>
          A channel puts a Twitch link on the player&apos;s page. Paste the name or the address.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Player</TableHead>
              <TableHead>Channel</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {players.map((player) => (
              // Keyed on the saved value too, so a save resets the field to what is stored.
              <ChannelRow key={`${player.slug}:${player.twitchLogin ?? ''}`} player={player} />
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

function ChannelRow({ player }: { player: Streamer }) {
  const queryClient = useQueryClient()
  const [value, setValue] = useState(player.twitchLogin ?? '')

  const empty = value.trim() === ''
  const login = empty ? null : parseTwitchLogin(value)
  const invalid = !empty && login === null
  const changed = login !== player.twitchLogin

  const save = useMutation({
    mutationFn: () => api.updateMember(player.slug, { twitchLogin: login }),
    onSuccess: () => {
      queryClient.invalidateQueries()
      toast.success(login ? `${player.name} is on twitch.tv/${login}.` : `${player.name} has no channel now.`)
    },
    onError: () => toast.error('Could not save that. Are you still signed in?'),
  })

  return (
    <TableRow>
      <TableCell className="font-normal text-ink">{player.name}</TableCell>
      <TableCell>
        <form
          className="flex items-center gap-2"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            if (!invalid && changed) save.mutate()
          }}
        >
          <Input
            aria-label={`Twitch channel of ${player.name}`}
            aria-invalid={invalid}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="channel name"
            className="w-48"
          />
          <Button type="submit" size="sm" disabled={invalid || !changed || save.isPending}>
            Save
          </Button>
          {invalid && <span className="text-[11px] text-loss">Not a Twitch channel.</span>}
        </form>
      </TableCell>
    </TableRow>
  )
}
