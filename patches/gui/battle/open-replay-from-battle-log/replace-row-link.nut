  function addLocalReplayLink(logObj, rowData) {
    let sessionId = logObj?.wtoSessionId
    if (logObj.type != EULT_SESSION_RESULT || sessionId == null)
      return

    if (this.localBattleReplays == null) {
      let replayScreen = require("%scripts/replays/replayScreen.nut")
      this.localBattleReplays = replayScreen?.getLocalBattleReplays?() ?? {}
    }
    if (!(sessionId in this.localBattleReplays))
      return

    let link = format("button { talign:t='left'; text:t='#mainmenu/btnViewReplay'; logIdx:t='%d'; "
      + "on_click:t='onViewLocalBattleReplay'; underline{} }", logObj.idx)
    rowData.descriptionBlk <- link + (rowData?.descriptionBlk ?? "")
  }

  function fillLog(logObj) {
    let rowName =$"row{logObj.idx}"
    let rowObj = this.listObj.findObject(rowName)
    let rowData = getUserlogViewData(logObj, this.ugcAllowed)
    this.addLocalReplayLink(logObj, rowData)
