function gatherDebriefingResult() {
  // WTOffline: while a LocalMP battle is being settled, nestdb wto.settled holds what the local
  // service settled: { exp = the debriefing table, roomId = the battle's room id }
  // (written by report-local-battle-settlement; the room id is read by match-settled-battle-room-logs).
  let wtoSettled = require("nestdb").ndbTryRead(["wto", "settled"])
  let gm = get_game_mode()
