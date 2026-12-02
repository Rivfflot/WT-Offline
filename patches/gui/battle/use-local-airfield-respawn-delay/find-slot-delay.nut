    let respawnBaseId = this.curRespawnBase?.id ?? 0
    let syncRecvTime = getSpawnDelayTimesRecvTime()
    foreach (crew in crews) {
      let idInCountry = crew.idInCountry
      let cacheKey = $"{idInCountry}_{respawnBaseId}"
      let curSlotDelay = get_slot_delay_by_slot(idInCountry, respawnBaseId)
      local slotDelayChanged = false
      if (!(cacheKey in this.slotDelayDataCached)) {
        this.slotDelayDataCached[cacheKey] <- {
          slotDelay = curSlotDelay
          updateTime = curSlotDelay >= 0 ? syncRecvTime : 0
        }
        slotDelayChanged = curSlotDelay >= 0
      }
      else {
        let slotDelayData = this.slotDelayDataCached[cacheKey]
        if (slotDelayData.slotDelay != curSlotDelay) {
          slotDelayData.slotDelay = curSlotDelay
          slotDelayData.updateTime = syncRecvTime
          slotDelayChanged = true
        }
      }
