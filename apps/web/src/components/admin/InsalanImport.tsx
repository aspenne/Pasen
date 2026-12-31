import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ArrowUpRightIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { api, ApiError } from '@/lib/api'

const LIST_URL = 'https://api.insalan.fr/v1/tournament/tournament/19/full/'

/** insalan.fr refuses the server, so an admin opens the list and pastes it here. */
export function InsalanImport() {
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [incomplete, setIncomplete] = useState(false)

  const send = useMutation({
    mutationFn: (list: unknown) => api.importInsalanTeams(list),
    onSuccess: () => {
      setText('')
      queryClient.invalidateQueries({ queryKey: ['insalan-teams'] })
    },
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    send.reset()
    let list: unknown
    try {
      list = JSON.parse(text)
    } catch {
      setIncomplete(true)
      return
    }
    send.mutate(list)
  }

  const problem = incomplete
    ? 'This text is not complete. Copy the whole page, from the first { to the last }.'
    : send.error
      ? send.error instanceof ApiError && send.error.status === 422
        ? 'This is not the INSALAN League of Legends team list.'
        : 'Could not import the list. Try again in a moment.'
      : null

  return (
    <Card>
      <CardHeader>
        <CardTitle>INSALAN teams</CardTitle>
        <CardDescription>
          Open the list, select everything, copy it and paste it below. It replaces the teams Pasen
          has, validated or not.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col items-start gap-3" onSubmit={submit}>
          <a
            href={LIST_URL}
            target="_blank"
            rel="noreferrer"
            className="flex h-10 items-center gap-1.5 text-[15px] font-semibold text-link hover:text-ink"
          >
            Open the list on insalan.fr
            <ArrowUpRightIcon className="size-4" aria-hidden />
          </a>
          <Label htmlFor="insalan-list">Team list</Label>
          <textarea
            id="insalan-list"
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setIncomplete(false)
            }}
            spellCheck={false}
            autoComplete="off"
            placeholder='{"id":19,"teams":[…'
            className="h-40 w-full resize-y rounded-[8px] border border-line bg-ground px-3 py-2 font-mono text-[13px] text-ink placeholder:text-ink-muted focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          />
          {problem && (
            <p role="alert" className="text-[14px] font-medium text-loss">
              {problem}
            </p>
          )}
          {send.data && (
            <p role="status" className="text-[14px] font-medium text-ink">
              {send.data.teams} teams, {send.data.validated} validated, {send.data.players} players:{' '}
              {send.data.added} added, {send.data.removed} removed.{' '}
              {send.data.ranksQueued
                ? 'Their ranks are being read from Riot.'
                : 'Their ranks come with the next hourly update.'}
            </p>
          )}
          <Button type="submit" disabled={!text.trim() || send.isPending}>
            {send.isPending ? 'Importing…' : 'Import'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
