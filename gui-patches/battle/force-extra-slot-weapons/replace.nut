  function getForcedUnitWeapon(unit) {
    let { ndbTryRead } = require("nestdb")
    let wtoBattle = ndbTryRead(["wto", "activeBattle"])
    foreach (wtoSlot in (wtoBattle?.extraBattleSlots ?? [])) {
      if (wtoSlot?.unitName == unit.name && (wtoSlot?.forceWeapon ?? "") != "")
        return wtoSlot.forceWeapon
    }
    let groupName = this.getRandomUnitsGroupName(unit.name)
    if (groupName == null)
      return this.missionParams?.editSlotbar[unit.shopCountry][unit.name]["forceWeapon"]

    let wtoRoomEcon = getEventEconomicName(getRoomEvent())
    let wtoEconName = wtoRoomEcon != "" ? wtoRoomEcon : (wtoBattle?.randomUnitsEventName ?? "")
    return getRandomUnitsForceWeapon(wtoEconName, unit.name)
  }
