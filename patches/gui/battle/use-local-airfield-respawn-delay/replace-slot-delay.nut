    let respawnBaseId = this.curRespawnBase?.id ?? 0
    let syncRecvTime = getSpawnDelayTimesRecvTime()
    let wtoHasDelays = "hasLocalRespawnDelays" in respawnBases && respawnBases.hasLocalRespawnDelays()
    foreach (crew in crews) {
      let idInCountry = crew.idInCountry
      let cacheKey = $"{idInCountry}_{respawnBaseId}"
      let wtoDelay = wtoHasDelays
        ? respawnBases.getLocalRespawnDelay(getCrewUnit(crew)?.name, this.curRespawnBase)
        : null
      let curSlotDelay = wtoDelay ?? get_slot_delay_by_slot(idInCountry, respawnBaseId)
      let slotRecvTime = wtoDelay == null ? syncRecvTime : get_time_msec()
      local slotDelayChanged = false
      if (!(cacheKey in this.slotDelayDataCached)) {
        this.slotDelayDataCached[cacheKey] <- {
          slotDelay = curSlotDelay
          updateTime = curSlotDelay >= 0 ? slotRecvTime : 0
        }
        slotDelayChanged = curSlotDelay >= 0
      }
      else {
        let slotDelayData = this.slotDelayDataCached[cacheKey]
        if (slotDelayData.slotDelay != curSlotDelay) {
          slotDelayData.slotDelay = curSlotDelay
          slotDelayData.updateTime = slotRecvTime
          slotDelayChanged = true
        }
      }
