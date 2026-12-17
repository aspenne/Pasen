import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

/**
 * What every page of a group shares on the right of its title: the queue and
 * the search. The layout owns them; a page's header places them. A page with
 * no header of its own still gets them, on a line above it.
 */
type Shell = {
  queue: ReactNode
  search: ReactNode
  /** Called by a page header on mount: the layout stops drawing its own line. */
  claim: () => () => void
}

const ShellContext = createContext<Shell | null>(null)

export function ShellProvider({
  queue,
  search,
  children,
}: {
  queue: ReactNode
  search: ReactNode
  children: (claimed: boolean) => ReactNode
}) {
  const [headers, setHeaders] = useState(0)
  const claim = () => {
    setHeaders((count) => count + 1)
    return () => setHeaders((count) => count - 1)
  }
  return <ShellContext.Provider value={{ queue, search, claim }}>{children(headers > 0)}</ShellContext.Provider>
}

/** The shared tools, for a page header to place beside its own. */
export function useShellTools(): Pick<Shell, 'queue' | 'search'> | null {
  const shell = useContext(ShellContext)
  const claim = shell?.claim
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => claim?.(), [])
  return shell
}
