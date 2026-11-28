function gatherDebriefingResult() {
  let gm = get_game_mode()
  let gameType = get_game_type()
  if (gm == GM_DYNAMIC)
    dynamicResult = dynamicApplyStatus()

  debriefingResult = {
    roomUserlogs = getUserLogsList({
      currentRoomOnly = true
      needStackItems = false
      disableVisible = true
    })
