import { initUpgradeServer } from './server/upgradeServer'
import { initUpgradeClient } from './client/upgradeClient'
import { isServer as isServerApi } from '~system/EngineApi'
import './shared/messages'
import { initLeaderboardServer } from './server/leaderboardServer'
import { initKudosServer } from './server/kudosServer'
import { initClaimServer } from './server/claimServer'
import { createApexUfo, createDome, createGreeter, createInterior, createVideoPlayer } from './client/dome'
import { initTour } from './client/tour'
import { createArrivalBeam } from './client/arrival'
import { createSpaceWindows } from './client/space'
import { createCowGame } from './client/game'
import { createCargoLoop } from './client/cargo'
import { createSpaceBattles } from './client/battles'
import { createEarthZoom } from './client/earthZoom'
import { initMusic } from './client/music'
import { createBarrier, createGround, createNightSky } from './client/plaza'
import { hubUi, initUi } from './client/ui'
import { initStartScreen, StartScreen } from './client/startScreen'
import { initStory } from './client/story'
import { initLanguage } from './client/i18n'
import { createCosmos } from './client/cosmos'
import { createRadio } from './client/radio'
import { TapeLayer } from './client/tapeDeck'
import { createBatSignals } from './client/batSignals'
import { createCrew } from './client/crew'
import { createCrewCast } from './client/crewCast'

/**
 * Abducted! - They appear to be enjoying it. A 12x12 World: a closed video dome with the
 * cow game pasture floating above it.
 *
 * The same bundle runs on the authoritative server (rewards, leaderboard) and on every
 * client (everything you can see). Ask the runtime which one we are.
 */
export async function main() {
  const server = (await isServerApi({})).isServer
  console.log(`[Abducted] ${server ? 'server' : 'client'}`)
  if (server) {
    initUpgradeServer()

    initLeaderboardServer()
    initKudosServer()
    initClaimServer()
    return
  }
  initClient()
}

/**
 * The TV in the house is the game's menu, and the player is never set down on the ship (the
 * owner's direction of 2026-12-09, docs/V1-DIRECTION.md): the ship is only seen in the shots of
 * the pod taking them up and of the cows being fired. With this off, the game is as it was
 * before: the beam sets them down on the deck and everything is walked to.
 */
const TV_MENU: boolean = true

function initClient() {
  hubUi.on = TV_MENU
  initLanguage()
  initUi(StartScreen, TapeLayer)
  initStartScreen()
  initStory()
  createNightSky()
  createGround()

  const video = createVideoPlayer()
  initMusic(video)
  createDome(video)
  createSpaceWindows()
  // the beam that sets a player down on the deck
  if (!TV_MENU) createArrivalBeam()
  createApexUfo()
  createInterior()
  createCrewCast(createGreeter())
  initTour()

  createBarrier()
  createCowGame()
  createCargoLoop()
  createCrew()
  createCosmos()
  createRadio()
  createSpaceBattles()
  createEarthZoom(video)
  createBatSignals()
  initUpgradeClient()
}
