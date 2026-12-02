  function onLocalAirfieldSpawn(event) {
    let { unitName, baseId } = event
    let departures = this.wtoAirfieldDepartures?[unitName] ?? {}
    departures[baseId] <- require("dagor.time").get_time_msec()
    this.wtoAirfieldDepartures[unitName] <- departures
  }

  function onEventHudEventManagerReset(_p) {
    let { g_hud_event_manager } = require("%scripts/hud/hudEventManager.nut")
    g_hud_event_manager.subscribe("wtoLocalMpAirfieldSpawn", this.onLocalAirfieldSpawn, this)
  }

  function onEventLoadingStateChange(_p) {
    if (!isInFlight()) {
      this.resetSelectedBase()
      this.wtoAirfieldDepartures.clear()
    }
  }
