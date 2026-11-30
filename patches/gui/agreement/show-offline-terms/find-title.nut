    let eulaTitle = getCurCircuitOverride("eulaPrefix", "") != "" ? ""
      : this.isNewEulaVersion ? loc("eula/eulaUpdateTitle")
      : loc("eula/eulaTitle")
