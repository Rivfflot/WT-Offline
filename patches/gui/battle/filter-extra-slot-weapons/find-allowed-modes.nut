  let missionState = get_mission_custom_state(false)
  let economicName = missionState?.matchingEconomicName ?? ""
  let tag = missionState?.matchingTag ?? ""
  if (economicName == "" && tag == "")
    return false
