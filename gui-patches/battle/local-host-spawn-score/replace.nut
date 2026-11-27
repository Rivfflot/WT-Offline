function calcWtoMaxSpawnScore(_userId, _maxRank) {
  let ranksShared = require("%appGlobals/ranks_common_shared.nut")
  let mathMod = require("math")
  let baseCoef = ranksShared.get_spawn_score_param("base_respawn_points_coef", 450)
  let maxMul = ranksShared.get_spawn_score_param("maxRespawnPointsMul", 1.0)
  return mathMod.max(0, mathMod.round(baseCoef * maxMul).tointeger())
}

function calcWtoUnitSpawnScore(_userId, unitName, _unitRankArg) {
  if (unitName == null || unitName == "")
    return 0
  let ranksShared = require("%appGlobals/ranks_common_shared.nut")
  let { get_current_mission_info_cached, get_wpcost_blk } = require("blkGetters")
  let { round_by_value } = require("%sqstd/math.nut")
  let mathMod = require("math")
  let misBlk = get_current_mission_info_cached()
  let persistentCost = misBlk?.customSpawnScore?.persistent_costs?[unitName] ?? 0
  if (persistentCost > 0)
    return persistentCost.tointeger()
  let unitClass = ranksShared.getWpcostUnitClass(unitName)
  let costMul = ranksShared.get_spawn_score_param(unitName, null)
    ?? ranksShared.get_spawn_score_param(unitClass, 0.0)
  if (costMul <= 0.0)
    return 0
  let baseCoef = ranksShared.get_spawn_score_param("base_respawn_points_coef", 450)
  let unitType = ranksShared.get_unit_type_by_unit_name(unitName)
  let brDiffMul = ranksShared.get_spawn_score_param($"br_diff_mul_{unitType}", 0.0)
  let maxBrDiff = ranksShared.get_spawn_score_param("max_br_diff", 1.0)
  let sessionMaxRank = misBlk?.ranks?.max ?? 0
  let unitBlk = get_wpcost_blk()?[unitName]
  let ediff = ranksShared.get_mission_mode()
  let unitRank = ranksShared.get_unit_blk_economic_rank_by_mode(unitBlk, ediff, sessionMaxRank)
  local brFactor = 1.0
  if (maxBrDiff > 0.0 && brDiffMul != 0.0) {
    let sessionBr = ranksShared.calcBattleRatingFromRank(sessionMaxRank)
    let unitBr = ranksShared.calcBattleRatingFromRank(unitRank)
    let brDiff = mathMod.clamp(sessionBr - unitBr, 0.0, maxBrDiff)
    brFactor = 1.0 - brDiffMul * (brDiff / maxBrDiff)
  }
  let rawScore = baseCoef * costMul * brFactor
  return mathMod.max(1, round_by_value(rawScore, 10).tointeger())
}

function calcWtoUnitSpawnScoreWeaponMul(unitname, weapon, bulletArray, presetTbl = {}) {
  let { get_current_mission_info_cached } = require("blkGetters")
  let persistentCost = get_current_mission_info_cached()?.customSpawnScore?.persistent_costs?[unitname] ?? 0
  if (persistentCost > 0)
    return 1.0
  return get_unit_spawn_score_weapon_mul(unitname, weapon, bulletArray, presetTbl)
}

registerRespondent("get_max_spawn_score", calcWtoMaxSpawnScore)
registerRespondent("get_unit_spawn_score", calcWtoUnitSpawnScore)
registerRespondent("get_spawn_score_type_mul", get_spawn_score_type_mul)
registerRespondent("get_unit_spawn_score_weapon_mul", calcWtoUnitSpawnScoreWeaponMul)
