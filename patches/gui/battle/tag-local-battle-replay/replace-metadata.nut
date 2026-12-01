  blk.uiScriptsData.playersInfo = datablockConverter.dataToBlk(getSessionLobbyPlayersInfo())
  let sessionId = require("nestdb").ndbTryRead(["wto", "activeBattle"])?.sessionId
  if (sessionId != null && !is_replay_playing())
    blk.uiScriptsData.wtoSessionId = sessionId
