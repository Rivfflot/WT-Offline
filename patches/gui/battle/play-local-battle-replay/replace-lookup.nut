function playLocalReplay(path, onReturn, isBackToReplayList) {
  setBackFromReplaysFn(onReturn, isBackToReplayList)
  reqUnlockByClient("view_replay")
  currentReplay.path = path
  on_view_replay(currentReplay.path)
}

function getLocalBattleReplays() {
  let replaysBySession = {}
  if (!hasFeature("ClientReplay") || !is_replay_turned_on())
    return replaysBySession

  foreach (replay in get_replays_list()) {
    if (!canPlayReplay(replay))
      continue
    let replayInfo = get_replay_info(replay.path)
    if (replayInfo == null || isCorruptedReplay(replayInfo))
      continue
    let sessionId = replayInfo?.comments?.uiScriptsData?.wtoSessionId
    if (typeof sessionId == "string" && !(sessionId in replaysBySession))
      replaysBySession[sessionId] <- replay
  }
  return replaysBySession
}

function viewLocalBattleReplay(replay, onReturn) {
  if (!canPlayReplay(replay) || !canJoinFlightMsgBox())
    return

  set_presence_to_player("replay")
  playLocalReplay(replay.path, function() {
    resetSessionLobbyPlayersInfo()
    onReturn()
  }, false)
}

function getReplayUrlBySessionId(sessionId) {
