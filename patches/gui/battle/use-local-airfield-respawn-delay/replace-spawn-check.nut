      let wtoDelay = "getLocalRespawnDelay" in respawnBases
        ? respawnBases.getLocalRespawnDelay(unit.name, this.curRespawnBase)
        : null
      let slotDelay = wtoDelay ?? this.getInterpolatedSlotDelay(crew.idInCountry, this.curRespawnBase.id)
      if (slotDelay > 0) {
