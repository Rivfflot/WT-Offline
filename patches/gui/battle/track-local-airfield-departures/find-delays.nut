  function getPerBaseRespawnDelays(respawnBasesList, unitName) {
    local baseDelays = {}
    if ((get_current_mission_info_cached()?.afterRespawnDelaySec ?? 0) <= 0)
      return baseDelays
    foreach (spawn in respawnBasesList)
      if (isPerBaseDelayRow(spawn))
        baseDelays[spawn.id] <- get_slot_delay(unitName, spawn.id)
    return baseDelays
  }
