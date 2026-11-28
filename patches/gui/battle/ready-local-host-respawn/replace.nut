function syncWtoLocalHostLoadingState() {
  if (!isInFlight() || !require("multiplayer").is_mplayer_host())
    return
  if (!(getCurState() & MIS_LOAD.ECONOMIC_STATE))
    setCurState(getCurState() | MIS_LOAD.ECONOMIC_STATE)
  if (!(getCurState() & MIS_LOAD.RESPAWN_BASES)) {
    g_mis_loading_state.checkRespawnBases()
    if (getCurState() & MIS_LOAD.RESPAWN_BASES)
      require("dagor.workcycle").defer(@() broadcastEvent("ChangedMissionRespawnBasesStatus"))
  }
}

g_mis_loading_state.isReadyToShowRespawn <- function isReadyToShowRespawn() {
  syncWtoLocalHostLoadingState()
  return (getCurState() & MIS_LOAD.RESPAWN_DATA_LOADED) == MIS_LOAD.RESPAWN_DATA_LOADED
}

g_mis_loading_state.isCrewsListReceived <- function isCrewsListReceived() {
  syncWtoLocalHostLoadingState()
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
  else
    syncWtoLocalHostLoadingState()
}
