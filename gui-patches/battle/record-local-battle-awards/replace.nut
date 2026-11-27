// WTOffline: record the local player's lives and combat events in a LocalMP battle and show the
// reward banner. A LocalMP host has no battle server to price events: the native bridge raises the
// HUD event "wtoLocalMpExpEvent" with the facts, the banner amount comes from the parameters the
// local service sent at launch (nestdb wto.activeBattle.awards, battle-economy.ts BannerParams), and
// the record (nestdb wto.battleLog) is settled by the local service after the battle.
function wtoAppendBattleLog(key, entry) {
  let { ndbTryRead, ndbWrite } = require("nestdb")
  let list = (ndbTryRead(["wto", "battleLog", key]) ?? []).map(@(v) v)
  list.append(entry)
  ndbWrite(["wto", "battleLog", key], list)
}

function wtoBannerReward(awards, unit, ev) {
  let code = ev?.messageCode ?? -1
  let isCapture = code == EXP_EVENT_CAPTURE_ZONE
  let expClass = ev?.expClass ?? ""
  let group = isCapture ? "own" : (awards?.groups?[expClass] ?? "ground")
  let base = awards?.vehicles?[unit]?[$"{code}:{group}"]
  if (base == null)
    return null
  let ai = (isCapture || (ev?.victimIsPlayer ?? 0) != 0) ? 1.0 : awards.aiKillK
  let slClass = isCapture ? 1.0 : (awards?.slClass?[expClass] ?? 1.0)
  let rpClass = isCapture ? 1.0 : (awards?.rpClass?[expClass] ?? 1.0)
  if ((ev?.friendly ?? 0) != 0)
    return { wp = -(base[0] * slClass * ai * awards.friendlyKillPenaltyMul + 0.5).tointeger(), exp = 0 }
  let count = code == EXP_EVENT_UNIT_DAMAGE ? (ev?.damage ?? 0) : 1
  return {
    wp = (base[0] * slClass * ai * count + 0.5).tointeger()
    exp = (base[1] * rpClass * ai * count + 0.5).tointeger()
  }
}

function wtoOnLocalMpExpEvent(ev) {
  let { ndbTryRead } = require("nestdb")
  let battle = ndbTryRead(["wto", "activeBattle"])
  if (battle == null)
    return
  let wtoMission = require("mission")
  let unit = ndbTryRead(["wto", "battleLog", "openLife"])?.unit ?? require("unit").get_player_unit_name()
  wtoAppendBattleLog("events", {
    time = wtoMission.get_mission_time()
    unit
    code = ev?.messageCode ?? -1
    expClass = ev?.expClass ?? ""
    victim = ev?.victim ?? ""
    victimIsPlayer = (ev?.victimIsPlayer ?? 0) != 0
    friendly = (ev?.friendly ?? 0) != 0
    modifier = ev?.messageModifier ?? ""
    damage = ev?.damage ?? 0
  })
  let reward = wtoBannerReward(battle?.awards, unit, ev)
  if (reward == null)
    return
  let { g_hud_event_manager } = require("%scripts/hud/hudEventManager.nut")
  g_hud_event_manager.onHudEvent("InBattleReward", {
    messageCode = ev?.messageCode ?? -1
    warpoints = reward.wp
    experience = reward.exp
    counter = 1
    expClass = ev?.expClass ?? ""
    messageModifier = ev?.messageModifier ?? ""
  })
}

function wtoCloseBattleLife() {
  let { ndbTryRead, ndbDelete } = require("nestdb")
  let life = ndbTryRead(["wto", "battleLog", "openLife"])
  if (life == null)
    return
  ndbDelete(["wto", "battleLog", "openLife"])
  wtoAppendBattleLog("lives", life.__merge({ end = require("mission").get_mission_time() }))
}

function wtoOnLocalPlayerAlive(_ev) {
  let { ndbExists, ndbWrite } = require("nestdb")
  if (!ndbExists(["wto", "activeBattle"]))
    return
  wtoCloseBattleLife()
  let unit = require("unit").get_player_unit_name()
  if ((unit ?? "") != "")
    ndbWrite(["wto", "battleLog", "openLife"], { unit, start = require("mission").get_mission_time() })
}

function wtoOnLocalPlayerDead(_ev) {
  if (require("nestdb").ndbExists(["wto", "activeBattle"]))
    wtoCloseBattleLife()
}

function wtoSubscribeBattleAwards() {
  let { g_hud_event_manager } = require("%scripts/hud/hudEventManager.nut")
  g_hud_event_manager.subscribe("wtoLocalMpExpEvent", wtoOnLocalMpExpEvent)
  g_hud_event_manager.subscribe("LocalPlayerAlive", wtoOnLocalPlayerAlive)
  g_hud_event_manager.subscribe("LocalPlayerDead", wtoOnLocalPlayerDead)
}

// The battle ends for the local player here: close the open life and keep the end time, which the
// settlement report needs after the mission has been left.
function wtoOnQuitToDebriefing(_p) {
  let { ndbExists, ndbWrite } = require("nestdb")
  if (!ndbExists(["wto", "activeBattle"]))
    return
  wtoCloseBattleLife()
  ndbWrite(["wto", "battleLog", "sessionEnd"], require("mission").get_mission_time())
}

wtoSubscribeBattleAwards()
require("%sqStdLibs/helpers/subscriptions.nut").add_event_listener("HudEventManagerReset", @(_p) wtoSubscribeBattleAwards())
require("eventbus").eventbus_subscribe("onQuitToDebriefing", wtoOnQuitToDebriefing)

return {
  g_hud_reward_message
}
