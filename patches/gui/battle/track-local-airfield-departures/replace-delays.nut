  wtoAirfieldDepartures = {}

  function hasLocalRespawnDelays() {
    return this.wtoAirfieldDepartures.len() > 0
  }

  function getLocalRespawnDelay(unitName, spawn) {
    if (unitName == null || spawn == null || !isPerBaseDelayRow(spawn))
      return null
    let departedAt = this.wtoAirfieldDepartures?[unitName]?[spawn.id]
    if (departedAt == null)
      return null
    let delay = get_current_mission_info_cached()?.afterRespawnDelaySec ?? 0
    let elapsed = (require("dagor.time").get_time_msec() - departedAt) / 1000
    return max(0, delay - elapsed.tointeger())
  }

  function getPerBaseRespawnDelays(respawnBasesList, unitName) {
    local baseDelays = {}
    if ((get_current_mission_info_cached()?.afterRespawnDelaySec ?? 0) <= 0)
      return baseDelays
    foreach (spawn in respawnBasesList)
      if (isPerBaseDelayRow(spawn))
        baseDelays[spawn.id] <- this.getLocalRespawnDelay(unitName, spawn) ?? get_slot_delay(unitName, spawn.id)
    return baseDelays
  }
