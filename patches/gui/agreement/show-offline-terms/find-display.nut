    let eulaText = loadAndProcessText()
    if (eulaText == null)
      showObjById("eula_online_link", hasFeature("AllowExternalLink"), this.scene).link = getCurCircuitOverride("eulaURL", loc("url/eula"))
    textObj.setValue(eulaText ?? loc("eula/textMissing"))
    let hasOneOkBtn = this.isForView || this.isNewEulaVersion
