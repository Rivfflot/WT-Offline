  let missionState = get_mission_custom_state(false)
  let wtoBattle = require("nestdb").ndbTryRead(["wto", "activeBattle"])
  let economicName = (missionState?.matchingEconomicName ?? "") != ""
    ? missionState.matchingEconomicName
    : (wtoBattle?.economicName ?? "")
  let tag = (missionState?.matchingTag ?? "") != ""
    ? missionState.matchingTag
    : (wtoBattle?.modeTag ?? "")
  if (economicName == "" && tag == "")
    return false
