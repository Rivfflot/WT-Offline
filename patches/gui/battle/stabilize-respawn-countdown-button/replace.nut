    local mainBtnText = this.applyText
    if (!this.stayOnRespScreen && this.readyForRespawn && this.isApplyPressed) {
      let countdown = get_mp_respawn_countdown()
      if (countdown > 0)
        mainBtnText = "".concat(mainBtnText, loc("ui/parentheses/space", { text = "".concat(countdown, loc("mainmenu/seconds")) }))
    }

    foreach (btnId in this.mainButtonsId) {
      let buttonSelectObj = setColoredDoubleTextToButton(this.scene.findObject("nav-help"), btnId, mainBtnText)
