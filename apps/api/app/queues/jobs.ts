/**
 * Job names and payloads, in one place so the producer and the processor cannot
 * drift apart.
 */
export const JOBS = {
  /** Poll spectator-v5 for every tracked account. */
  livePoll: 'live:poll',
  /** Pull new matches for every tracked account. */
  recentSync: 'recent:sync',
  /** Pull new matches for one account, right after its game ended. */
  recentSyncAccount: 'recent:sync-account',
  /** Snapshot ranked standings. */
  rankSnapshot: 'recent:rank-snapshot',
  /** Walk one account's history one page backwards. */
  backfillStep: 'backfill:step',
  /** Re-import Data Dragon when the patch moves. */
  staticSync: 'backfill:static-sync',
  /**
   * Re-resolve every tracked puuid after the API key changed. Not scheduled:
   * enqueued the moment a key is stored, because until it has run every call
   * taking a puuid fails and a member's history is detached from them.
   */
  puuidRekey: 'recent:puuid-rekey',
  /** Re-read every account's Riot ID, following renames. */
  riotIdRefresh: 'backfill:riot-id-refresh',
  /** Re-read INSALAN's team list and every listed player's Solo/Duo rank. */
  insalanSync: 'backfill:insalan-sync',
  /** Read the lane of a few INSALAN players from their ranked games. */
  insalanLanes: 'backfill:insalan-lanes',
} as const

export type RecentSyncAccountPayload = { riotAccountId: number }
