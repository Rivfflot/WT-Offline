  // WTOffline: while a LocalMP battle is being settled, take the debriefing statistics the local
  // service computed (nestdb wto.settledExp, written by report-local-battle-settlement) instead of
  // the local SessionStatsNet, which no battle server fills on a LocalMP host.
  let wtoSettledExp = require("nestdb").ndbTryRead(["wto", "settledExp"])
  let exp = wtoSettledExp != null ? u.copy(wtoSettledExp) : (stat_get_exp() ?? {})
