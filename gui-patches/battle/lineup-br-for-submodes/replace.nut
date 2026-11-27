function getCurRank(event) {
  if (isInSquad())
    return getRecentSquadMrank()

  let ediff = events.getEDiffByEvent(event)
  if (events.isEventMultiSlotEnabled(event)) {
    let ownCraftNames = getOwnCraftNames()
    let mrankDeltaByUnit = getMrankDeltaByUnit(ownCraftNames)
    local maxMrank = null
    foreach (unitName in ownCraftNames) {
      let unit = getAircraftByName(unitName)
      if (unit != null && events.isUnitAllowedForEvent(event, unit)) {
        let mrank = getEffectiveMrank(unit, ediff, mrankDeltaByUnit?[unitName] ?? 0)
        maxMrank = maxMrank == null ? mrank : max(maxMrank, mrank)
      }
    }
    if (maxMrank != null)
      return maxMrank
  }

  let unit = getPlayerCurUnit()
  return unit == null ? null : getEffectiveMrank(unit, ediff)
}
