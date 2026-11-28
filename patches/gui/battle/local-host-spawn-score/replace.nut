let { ndbTryRead } = require("nestdb")
let wtoSpawnScore = @() ndbTryRead(["wto", "activeBattle"])?.spawnScore

function wtoUnitSpawnScoreWeaponMul(unitname, weapon, bulletArray, presetTbl = {}) {
  let { get_current_mission_info_cached } = require("blkGetters")
  let persistentCost = get_current_mission_info_cached()?.customSpawnScore?.persistent_costs?[unitname] ?? 0
  if (persistentCost > 0)
    return 1.0
  return get_unit_spawn_score_weapon_mul(unitname, weapon, bulletArray, presetTbl)
}

registerRespondent("get_max_spawn_score", @(_userId, _maxRank) wtoSpawnScore()?.maxScore ?? 0)
registerRespondent("get_unit_spawn_score", @(_userId, unitName, _unitRank) wtoSpawnScore()?.unitCosts?[unitName] ?? 0)
registerRespondent("get_spawn_score_type_mul", get_spawn_score_type_mul)
registerRespondent("get_unit_spawn_score_weapon_mul", wtoUnitSpawnScoreWeaponMul)
