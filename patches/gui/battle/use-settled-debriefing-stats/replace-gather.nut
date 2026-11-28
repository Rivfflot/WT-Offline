function getDebriefingRoomLogs() {
  return getUserLogsList({ currentRoomOnly = true, needStackItems = false, disableVisible = true })
}

function gatherDebriefingFlightState() {
  let gm = get_game_mode()
  let gameType = get_game_type()
  if (gm == GM_DYNAMIC)
    dynamicResult = dynamicApplyStatus()

  debriefingResult = {
    roomUserlogs = getDebriefingRoomLogs()
