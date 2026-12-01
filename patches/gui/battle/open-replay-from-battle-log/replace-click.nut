  function onViewLocalBattleReplay(obj) {
    let logIdx = to_integer_safe(obj?.logIdx, -1)
    let startReplay = function() {
      if (!isInMenu.get() || !checkObj(this.scene))
        return

      let logObj = this.logs?.findvalue(@(entry) entry.idx == logIdx)
      if (logObj?.type != EULT_SESSION_RESULT || logObj?.wtoSessionId == null)
        return

      let replayScreen = require("%scripts/replays/replayScreen.nut")
      // The recording may have been renamed or deleted since the log was opened.
      this.localBattleReplays = replayScreen?.getLocalBattleReplays?() ?? {}
      let replay = this.localBattleReplays?[logObj.wtoSessionId]
      if (replay == null) {
        this.initPage(this.curPage)
        return
      }

      replayScreen?.viewLocalBattleReplay?(replay, function() {
        require("%scripts/mainmenu/guiStartMainmenu.nut").gui_start_mainmenu()
        let { loadHandler } = require("%scripts/baseGuiHandlerManagerWT.nut")
        let { get_gui_handler } = require("%scripts/sqDagui/framework/gui_handlers.nut")
        loadHandler(get_gui_handler("UserLogHandler"))
      })
    }.bindenv(this)
    this.checkedNewFlight(@() defer(startReplay))
  }

  function copyToClipboard() {
