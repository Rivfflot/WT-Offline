  let appendWtoExtraBattleCrews = function(baseCrews) {
    let { ndbTryRead } = require("nestdb")
    let wtoBattle = ndbTryRead(["wto", "activeBattle"])
    let extraSlots = wtoBattle?.extraBattleSlots
    if (extraSlots == null || extraSlots.len() == 0)
      return baseCrews
    if ((wtoBattle?.country ?? "") != "" && wtoBattle.country != curCountry)
      return baseCrews
    let merged = [].extend(baseCrews)
    foreach (idx, slot in extraSlots) {
      if (merged.len() >= 32)
        break
      let unitName = slot?.unitName ?? ""
      if (unitName == "")
        continue
      merged.append({
        id = -1 - idx
        idCountry = 0
        idInCountry = merged.len()
        country = curCountry
        aircraft = unitName
        isEmpty = 0
        trainedSpec = { [unitName] = 2 }
        trained = [unitName]
        skillPoints = 0
        lockedTillSec = 0
        isLocked = 0
      })
    }
    return merged
  }
  let res = crewInfo.filter(@(v) v.country == curCountry)
  if (res.len() == 1)
    return res.map(
      @(countryInfo) countryInfo.__merge({
        crews = appendWtoExtraBattleCrews(
          countryInfo.crews.map(@(crew) crew.__merge({idCountry = 0}))
        )
      })
    )
