import { Schemas } from '@dcl/sdk/ecs'
import { registerMessages } from '@dcl/sdk/network'
export const upgradeRoom = registerMessages({
  hello: Schemas.Map({ v: Schemas.Int }),
  enter: Schemas.Map({ entered: Schemas.Boolean }),
  status: Schemas.Map({ state: Schemas.String, rewardCount: Schemas.Int, roster: Schemas.Array(Schemas.Map({ address: Schemas.String, name: Schemas.String })), lastWinner: Schemas.String, lastWinnerName: Schemas.String, volunteers: Schemas.Int, owned: Schemas.Boolean, active: Schemas.Boolean, remaining: Schemas.Int, next: Schemas.Int, entered: Schemas.Boolean, text: Schemas.String }),
  scan: Schemas.Map({ slot: Schemas.Int }),
  outcome: Schemas.Map({ text: Schemas.String, empty: Schemas.Boolean }),
  winner: Schemas.Map({ address: Schemas.String, rewardId: Schemas.String })
})
