import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { EyeIcon, EyeOffIcon } from 'lucide-react'

import { api, ApiError } from '@/lib/api'

/** As long as the server asks for, so the form says so before it is sent. */
export const MIN_PASSWORD = 12

const FIELD =
  'h-11 w-full rounded-[8px] border border-line bg-ground px-3.5 text-[15px] font-medium text-ink outline-none placeholder:text-ink-muted focus-visible:border-accent'
const SUBMIT =
  'flex h-11 w-full items-center justify-center rounded-[8px] bg-accent px-4 text-[15px] font-bold text-on-accent transition-opacity hover:opacity-90 disabled:opacity-60'

/**
 * Signing in and signing up, one panel that switches between the two. Both
 * end the same way: the session query is refetched, and whatever page holds
 * the panel renders for whoever is now signed in.
 */
export function AccountForms({ initial = 'sign-in' }: { initial?: 'sign-in' | 'sign-up' }) {
  const [mode, setMode] = useState(initial)
  return (
    <section className="flex w-full max-w-[440px] flex-col gap-5 rounded-[12px] bg-panel p-7">
      <h1 className="text-[26px] font-bold text-ink">{mode === 'sign-in' ? 'Sign in' : 'Create an account'}</h1>
      {mode === 'sign-in' ? <SignInForm /> : <SignUpForm />}
      <p className="flex flex-wrap items-center gap-2 text-[15px] font-medium text-ink-muted">
        {mode === 'sign-in' ? 'No account yet?' : 'Already have one?'}
        <button
          type="button"
          onClick={() => setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')}
          className="font-semibold text-link hover:text-ink"
        >
          {mode === 'sign-in' ? 'Create one' : 'Sign in'}
        </button>
      </p>
    </section>
  )
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-[7px]">
      <label htmlFor={id} className="text-[14px] font-semibold text-ink-muted">
        {label}
      </label>
      {children}
    </div>
  )
}

/** A password field with the eye to show what was typed. */
function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  minLength,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  autoComplete: string
  minLength?: number
}) {
  const [shown, setShown] = useState(false)
  const Icon = shown ? EyeOffIcon : EyeIcon
  return (
    <div className="relative">
      <input
        id={id}
        type={shown ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        minLength={minLength}
        required
        className={`${FIELD} pr-11`}
      />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-label={shown ? 'Hide the password' : 'Show the password'}
        className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-[6px] text-ink-muted hover:text-ink"
      >
        <Icon className="size-[17px]" aria-hidden />
      </button>
    </div>
  )
}

function SignInForm() {
  const queryClient = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const signIn = useMutation({
    mutationFn: () => api.signIn(email, password),
    onSuccess: () => queryClient.invalidateQueries(),
    onError: () => toast.error('That email and password do not match.'),
  })

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        signIn.mutate()
      }}
    >
      <Field id="sign-in-email" label="Email">
        <input
          id="sign-in-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
          required
          className={FIELD}
        />
      </Field>
      <Field id="sign-in-password" label="Password">
        <PasswordInput id="sign-in-password" value={password} onChange={setPassword} autoComplete="current-password" />
      </Field>
      <button type="submit" disabled={signIn.isPending} className={SUBMIT}>
        {signIn.isPending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}

function SignUpForm() {
  const queryClient = useQueryClient()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const short = password.length > 0 && password.length < MIN_PASSWORD

  const signUp = useMutation({
    mutationFn: () => api.signUp({ email, password, fullName: fullName.trim() || undefined }),
    onSuccess: () => {
      queryClient.invalidateQueries()
      toast.success('Account created. You are signed in.')
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError && error.status === 409
          ? 'An account already uses that email.'
          : 'That did not go through. Check the email and password.',
      ),
  })

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        signUp.mutate()
      }}
    >
      <Field id="sign-up-name" label="Name">
        <input
          id="sign-up-name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          autoComplete="nickname"
          maxLength={60}
          placeholder="How the group knows you"
          className={FIELD}
        />
      </Field>
      <Field id="sign-up-email" label="Email">
        <input
          id="sign-up-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
          className={FIELD}
        />
      </Field>
      <Field id="sign-up-password" label="Password">
        <PasswordInput
          id="sign-up-password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          minLength={MIN_PASSWORD}
        />
        <span className={`text-[14px] font-medium ${short ? 'text-loss' : 'text-ink-muted'}`}>
          Use at least {MIN_PASSWORD} characters.
        </span>
      </Field>
      <button type="submit" disabled={signUp.isPending} className={SUBMIT}>
        {signUp.isPending ? 'Creating…' : 'Create the account'}
      </button>
      <p className="text-[14px] leading-[1.45] font-medium text-ink-muted">
        New accounts start as members. An admin can give yours more rights.
      </p>
    </form>
  )
}
