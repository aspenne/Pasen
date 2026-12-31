import router from '@adonisjs/core/services/router'

import { middleware } from '#start/kernel'

const HealthController = () => import('#controllers/health_controller')
const GroupsController = () => import('#controllers/groups_controller')
const MembersController = () => import('#controllers/members_controller')
const StaticController = () => import('#controllers/static_controller')
const CustomGamesController = () => import('#controllers/custom_games_controller')
const SessionController = () => import('#controllers/admin/session_controller')
const AdminController = () => import('#controllers/admin/admin_controller')
const CustomsController = () => import('#controllers/admin/customs_controller')
const CaptureDevicesController = () => import('#controllers/admin/capture_devices_controller')
const CaptureController = () => import('#controllers/capture_controller')
const FearlessController = () => import('#controllers/fearless_controller')
const AdminFearlessController = () => import('#controllers/admin/fearless_controller')
const RouletteController = () => import('#controllers/roulette_controller')
const LesController = () => import('#controllers/les_controller')
const InsalanTeamsController = () => import('#controllers/insalan_teams_controller')
const DraftsController = () => import('#controllers/drafts_controller')
const AdminDraftsController = () => import('#controllers/admin/drafts_controller')
const AdminRouletteController = () => import('#controllers/admin/roulette_controller')
const RiotIdAliasesController = () => import('#controllers/admin/riot_id_aliases_controller')
const AccountController = () => import('#controllers/account_controller')
const AdminInsalanController = () => import('#controllers/admin/insalan_controller')
const UsersController = () => import('#controllers/admin/users_controller')

/*
 * Registered twice on purpose. The bare path is what a container health check
 * hits; the /api one means a reverse proxy only has to be told about a single
 * prefix, which is one less thing to get wrong in a routing table.
 */
router.get('/health', [HealthController, 'show'])

router
  .group(() => {
    router.get('/groups', [GroupsController, 'index'])
    router.get('/groups/:slug', [GroupsController, 'show'])
    router.get('/groups/:slug/feed', [GroupsController, 'feed'])
    router.get('/groups/:slug/live', [GroupsController, 'live'])
    router.get('/groups/:slug/duos', [GroupsController, 'duos'])
    router.get('/groups/:slug/leaderboards', [GroupsController, 'leaderboards'])
    router.get('/groups/:slug/champions', [GroupsController, 'champions'])
    router.get('/groups/:slug/activity', [GroupsController, 'activity'])
    router.get('/groups/:slug/matches/:matchId', [GroupsController, 'match'])
    /*
     * The capture app. Not behind the admin session: it carries its own token,
     * which the controller checks and which can do nothing but send a custom
     * and read the fearless night.
     */
    router.get('/capture/whoami', [CaptureController, 'whoami'])
    router.post('/capture/customs', [CaptureController, 'store'])
    router.get('/capture/fearless', [CaptureController, 'fearless'])
    router.post('/capture/lobby', [CaptureController, 'lobby'])

    router.get('/groups/:slug/customs', [CustomGamesController, 'index'])
    router.get('/groups/:slug/customs/standings', [CustomGamesController, 'standings'])
    router.get('/groups/:slug/customs/dashboard', [CustomGamesController, 'dashboard'])
    router.get('/groups/:slug/customs/:id', [CustomGamesController, 'show']).where('id', /^\d+$/)
    router.get('/groups/:slug/fearless', [FearlessController, 'show'])
    router.get('/groups/:slug/roulette', [RouletteController, 'show'])
    router.get('/groups/:slug/roulette/cards', [RouletteController, 'cards'])
    router.get('/groups/:slug/events/insalan/teams', [InsalanTeamsController, 'show'])
    router.get('/groups/:slug/events/:event', [LesController, 'show'])
    router.get('/groups/:slug/drafts/current', [DraftsController, 'current'])
    router.get('/groups/:slug/drafts', [DraftsController, 'index'])
    router.post('/groups/:slug/drafts', [DraftsController, 'store'])
    router.post('/groups/:slug/drafts/:id/seats', [DraftsController, 'takeSeat']).where('id', /^\d+$/)
    router.post('/groups/:slug/drafts/:id/toss', [DraftsController, 'toss']).where('id', /^\d+$/)
    router.delete('/groups/:slug/drafts/:id/toss', [DraftsController, 'cancelToss']).where('id', /^\d+$/)
    router.delete('/groups/:slug/drafts/:id/seats/:side', [DraftsController, 'leaveSeat']).where('id', /^\d+$/)
    router.put('/groups/:slug/drafts/:id/hover', [DraftsController, 'hover']).where('id', /^\d+$/)
    router.post('/groups/:slug/drafts/:id/actions', [DraftsController, 'act']).where('id', /^\d+$/)
    router.post('/groups/:slug/drafts/:id/undo', [DraftsController, 'undo']).where('id', /^\d+$/)

    router.get('/members/:slug', [MembersController, 'show'])
    router.get('/members/:slug/matches', [MembersController, 'matches'])
    router.get('/members/:slug/champions', [MembersController, 'champions'])
    router.get('/members/:slug/lp-history', [MembersController, 'lpHistory'])
    router.get('/members/:slug/ladder', [MembersController, 'ladder'])
    router.get('/members/:slug/card', [MembersController, 'card'])

    router.get('/health', [HealthController, 'show'])
    router.get('/status', [HealthController, 'status'])
    router.get('/static', [StaticController, 'index'])

    /*
     * Signing in and signing up are public by necessity. A new account is a
     * member's, and everything else that writes is behind an admin's session.
     * The read endpoints above stay open - the site is meant to be shared.
     */
    router.get('/admin/session', [SessionController, 'show'])
    router.post('/admin/session', [SessionController, 'store'])
    router.delete('/admin/session', [SessionController, 'destroy'])
    router.post('/account', [AccountController, 'store'])

    // What a signed-in member does with their own account.
    router
      .group(() => {
        router.put('/account/password', [AccountController, 'updatePassword'])
        router.put('/account/player-request', [AccountController, 'requestPlayer'])
        router.delete('/account/player-request', [AccountController, 'cancelPlayerRequest'])
      })
      .use(middleware.auth())

    router
      .group(() => {
        router.get('/admin/status', [AdminController, 'status'])
        router.post('/admin/riot-key', [AdminController, 'setRiotKey'])
        router.post('/admin/groups', [AdminController, 'createGroup'])
        router.post('/admin/groups/:slug/accounts', [AdminController, 'addAccount'])
        router.delete('/admin/accounts/:id', [AdminController, 'removeAccount'])
        router.post('/admin/accounts/:id/resync', [AdminController, 'resync'])
        router.patch('/admin/members/:slug', [AdminController, 'updateMember'])
        router.post('/admin/accounts/:id/aliases', [RiotIdAliasesController, 'store'])
        router.post('/admin/accounts/:id/main', [AdminController, 'setMain'])
        router.delete('/admin/aliases/:id', [RiotIdAliasesController, 'destroy'])

        /*
         * Customs come in by hand. They exist nowhere but the capture, so the
         * upload is the only way in - and keeping it behind the session means
         * the agent never has to hold a credential on a gaming PC.
         */
        router.get('/admin/groups/:slug/customs', [CustomsController, 'index'])
        router.post('/admin/groups/:slug/customs', [CustomsController, 'store'])
        router.patch('/admin/customs/:id', [CustomsController, 'update'])
        router.delete('/admin/customs/:id', [CustomsController, 'destroy'])

        router.get('/admin/groups/:slug/devices', [CaptureDevicesController, 'index'])
        router.post('/admin/groups/:slug/devices', [CaptureDevicesController, 'store'])
        router.delete('/admin/devices/:id', [CaptureDevicesController, 'destroy'])

        router.post('/admin/groups/:slug/fearless', [AdminFearlessController, 'store'])
        router.patch('/admin/fearless/:id', [AdminFearlessController, 'update'])
        router.put('/admin/fearless/:id/champions/:championId', [AdminFearlessController, 'adjust'])
        router.delete('/admin/fearless/:id/champions/:championId', [
          AdminFearlessController,
          'unadjust',
        ])

        router.post('/admin/groups/:slug/roulette/draw', [AdminRouletteController, 'draw'])
        router.put('/admin/groups/:slug/roulette/lobby', [AdminRouletteController, 'lobby'])
        router.delete('/admin/drafts/:id', [AdminDraftsController, 'destroy'])
        router.delete('/admin/drafts/:id/seats/:side', [AdminDraftsController, 'freeSeat'])
        router.post('/admin/drafts/:id/undo', [AdminDraftsController, 'undo'])

        router.post('/admin/insalan/teams', [AdminInsalanController, 'store'])

        router.get('/admin/users', [UsersController, 'index'])
        router.patch('/admin/users/:id', [UsersController, 'update']).where('id', /^\d+$/)
      })
      .use([middleware.auth(), middleware.admin()])
  })
  .prefix('/api')
