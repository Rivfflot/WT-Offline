    let crewId = crew.idInCountry
    let wtoHasDelays = "hasLocalRespawnDelays" in respawnBases && respawnBases.hasLocalRespawnDelays()
    let syncRecvTime = wtoHasDelays ? (get_time_msec() / 1000).tointeger() : getSpawnDelayTimesRecvTime()
    let prevState = this.lastRespawnBaseLockState
