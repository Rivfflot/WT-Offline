  function getForcedUnitWeapon(unit) {
    let groupName = this.getRandomUnitsGroupName(unit.name)
    if (groupName == null)
      return this.missionParams?.editSlotbar[unit.shopCountry][unit.name]["forceWeapon"]

    return getRandomUnitsForceWeapon(getEventEconomicName(getRoomEvent()), unit.name)
  }
