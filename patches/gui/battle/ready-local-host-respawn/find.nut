g_mis_loading_state.isReadyToShowRespawn <- function isReadyToShowRespawn() {
  return (getCurState() & MIS_LOAD.RESPAWN_DATA_LOADED) == MIS_LOAD.RESPAWN_DATA_LOADED
}

g_mis_loading_state.isCrewsListReceived <- function isCrewsListReceived() {
  return (getCurState() & MIS_LOAD.ECONOMIC_STATE) != 0
}

g_mis_loading_state.onEventUpdateEsFromHost <- function onEventUpdateEsFromHost(_p) {
  if (getCurState() & MIS_LOAD.ECONOMIC_STATE)
    return

  log("misLoadState: received initial  economicState")
  setCurState(getCurState() | MIS_LOAD.ECONOMIC_STATE)
  this.checkRespawnBases()
}

g_mis_loading_state.onEventLoadingStateChange <- function onEventLoadingStateChange(_p) {
  if (!isInFlight()) {
    if (getCurState() != 0)
      log("misLoadState: reset mision loading state")
    setCurState(0)
  }
}
