  function sendWtoAircraftAndWeaponRequest(requestData, isSilent = false) {
    let wtoNdb = require("nestdb")
    if (!wtoNdb.ndbExists(["wto", "activeBattle"]))
      return requestAircraftAndWeaponWithSpare(requestData, requestData.idInCountry,
        requestData.respBaseId, requestData.spareUid)
    let wtoBattle = wtoNdb.ndbTryRead(["wto", "activeBattle"])
    let wtoGuiRespawn = require("guiRespawn")
    let wtoChardRes = require("chardResearch")
    let wtoBlkGetters = require("blkGetters")
    let wtoUnitName = requestData?.name ?? ""
    local wtoExtraSlot = null
    foreach (slot in (wtoBattle?.extraBattleSlots ?? [])) {
      if (slot?.unitName == wtoUnitName) {
        wtoExtraSlot = slot
        break
      }
    }
    if ((wtoExtraSlot?.forceWeapon ?? "") != "")
      requestData.weapon = wtoExtraSlot.forceWeapon
    let wtoIsSpaded = wtoExtraSlot?.spaded == true
    let wtoUnit = getAircraftByName(wtoUnitName) ?? this.getCurSlotUnit()
    let wtoEnabledMods = []
    let wtoDisabledMods = []
    foreach (wtoMod in (wtoUnit?.getModifications() ?? [])) {
      let wtoModName = wtoMod?.name ?? ""
      if (wtoModName == "")
        continue
      if (wtoIsSpaded || wtoChardRes.shopIsModificationEnabled(wtoUnitName, wtoModName))
        wtoEnabledMods.append(wtoModName)
      else if (wtoChardRes.shopIsModificationPurchased(wtoUnitName, wtoModName))
        wtoDisabledMods.append(wtoModName)
    }
    let wtoEdiff = this.getCurrentEdiff()
    let wtoDiffRem = wtoEdiff >= 0 ? (wtoEdiff % 3) : 1
    let wtoDiffSuffix = wtoDiffRem == 0 ? "Arcade" : wtoDiffRem == 1 ? "Historical" : "Simulation"
    let wtoUnitCost = get_wpcost_blk()?[wtoUnitName]
    let wtoWarBlk = wtoBlkGetters.get_warpoints_blk()
    let wtoBlk = DataBlock()
    wtoBlk.enabledMods = ";".join(wtoEnabledMods)
    wtoBlk.disabledMods = ";".join(wtoDisabledMods)
    wtoBlk.isSilentPreview = isSilent ? "1" : "0"
    if (wtoUnitCost != null && wtoWarBlk != null) {
      let wtoClassKillMul = wtoWarBlk.units[wtoUnitCost.unitClass].tofloat()
      let wtoRewardMul = wtoUnitCost[$"rewardMul{wtoDiffSuffix}"].tofloat()
      wtoBlk.wpPerKill = (wtoWarBlk.aKill.tofloat() * wtoClassKillMul * wtoWarBlk.wpMultiplier.tofloat() * wtoRewardMul).tofloat()
      wtoBlk.expMul = wtoUnitCost.expMul.tofloat()
      wtoBlk.battleTimeAward = wtoUnitCost[$"battleTimeAward{wtoDiffSuffix}"].tofloat()
      wtoBlk.aiKillK = wtoWarBlk.aiKillK.tofloat()
      wtoBlk.winK = wtoWarBlk.winK.tofloat()
    }
    if (!isSilent && (requestData?.spareUid ?? "") != "" && wtoUnitName != "") {
      let prevSpares = wtoBattle?.usedSpares ?? {}
      prevSpares[wtoUnitName] <- (prevSpares?[wtoUnitName] ?? 0) + 1
      wtoBattle.usedSpares <- prevSpares
      wtoNdb.ndbWrite(["wto", "activeBattle"], wtoBattle)
    }
    return wtoGuiRespawn.requestAircraftAndWeaponWithSlots(requestData, requestData.idInCountry,
      requestData.respBaseId, requestData.spareUid, wtoBlk, DataBlock())
  }

  function requestAircraftAndWeapon(requestData) {
    if (this.requestInProgress)
      return

    set_aircraft_accepted_cb(this, this.aircraftAcceptedCb);
    let _taskId = this.sendWtoAircraftAndWeaponRequest(requestData, false)
    if (_taskId < 0)
      set_aircraft_accepted_cb(null, null);
    else {
      this.requestInProgress = true
      this.showTaskProgressBox(loc("charServer/purchase0"), function() { this.requestInProgress = false })

      this.lastRequestData = requestData
    }
  }

  function requestChangeUnitSilent() {
    let unit = this.getCurSlotUnit()
    if (!unit?.isHuman() || !this.canChangeAircraft || this.isApplyPressed) {
      this.isSilentRequestPending = false
      return
    }
    this.isSilentRequestPending = this.requestInProgress || !canRequestAircraftNow()
    if (this.isSilentRequestPending)
      return

    let requestData = this.getSelectedRequestData(true)
    if (!requestData)
      return

    set_aircraft_accepted_cb(this, this.silentAircraftAcceptedCb);
    let _taskId = this.sendWtoAircraftAndWeaponRequest(requestData, true)
    if (_taskId < 0)
      set_aircraft_accepted_cb(null, null);
    else {
      this.requestInProgress = true
      this.lastRequestData = requestData
    }
  }
