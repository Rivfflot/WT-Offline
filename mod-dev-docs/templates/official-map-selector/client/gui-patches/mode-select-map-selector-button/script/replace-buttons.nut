  function updateButtons() {
    let wikiLinkBtn = showObjById("wiki_link", hasFeature("AllowExternalLink"), this.scene)
    wikiLinkBtn.link = getCurCircuitOverride("wikiMatchmakerURL", loc("url/wiki_matchmaker"))
    this.updateWtoMapSelectorButton()
  }

  function updateWtoMapSelectorButton() {
    let btnObj = this.scene.findObject("wto_map_selector_button")
    if (!checkObj(btnObj))
      return
    let curGm = getCurrentGameMode()
    let hasMode = curGm != null
    btnObj.show(hasMode)
    btnObj.enable(hasMode)
    if (!hasMode)
      return
    let modeTitle = (curGm?.getText != null) ? curGm.getText() : (curGm?.id ?? "")
    btnObj.setValue(modeTitle != ""
      ? loc("wto/mapSelector/btnWithMode", { mode = modeTitle })
      : loc("wto/mapSelector/btnTitle"))
    btnObj.tooltip = modeTitle != ""
      ? loc("wto/mapSelector/btnTooltipWithMode", { mode = modeTitle })
      : loc("wto/mapSelector/btnTooltip")
  }

  function onOpenWtoMapSelector(_obj) {
    let curGm = getCurrentGameMode()
    if (curGm == null)
      return
    wtoMapSelectorModal.open({ gameMode = curGm })
  }
