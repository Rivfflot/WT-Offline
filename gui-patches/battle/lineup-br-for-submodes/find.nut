function getCurRank(event) {
  if (isInSquad())
    return getRecentSquadMrank()

  let unit = getPlayerCurUnit()
  return unit == null ? null : getEffectiveMrank(unit, events.getEDiffByEvent(event))
}
