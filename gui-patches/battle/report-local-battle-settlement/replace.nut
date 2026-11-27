let WTO_ADDITIVE_REWARD_CATS = [
  "AirKills", "GroundKills", "HumanKills", "NavalKills",
  "Landings", "Takeoffs", "Captures", "Destruction", "Damage",
  "Critical", "Hit", "Assist", "BattleTime", "Mission",
  "MissionObjective", "Race", "Scout", "ScoutCriticalHit",
  "ScoutKill", "ScoutKillUnknown", "Unlocks", "AwardDamage",
  "TimedAward", "AirSevereDamage", "ShipSevereDamage",
  "MissileEvade", "ShellInterception", "SectorCapture",
  "SuppliesDelivery", "SuppliesReturn", "SuppliesDestroy", "SuppliesEscort"
]

let WTO_MAIL_REWARD_CATS = [
  "AirKills", "GroundKills", "NavalKills", "HumanKills",
  "Assist", "AirSevereDamage", "ShipSevereDamage", "Critical",
  "Hit", "Captures", "SectorCapture", "Destruction", "Damage",
  "Scout", "ScoutCriticalHit", "ScoutKill", "ScoutKillUnknown",
  "Takeoffs", "Landings", "MissileEvade", "ShellInterception",
  "TimedAward", "Unlocks", "BattleTime",
  "SuppliesDelivery", "SuppliesReturn", "SuppliesDestroy", "SuppliesEscort"
]

let WTO_SCALABLE_EXTRA_EXP_KEYS = [
  "expTotal", "expFree", "expScouting", "expSkillBonus", "expSkillBonusTotal",
  "expModsTotal", "expUnitTotal", "expInvestModule", "expInvestModuleTotal",
  "expInvestUnit", "expInvestUnitTotal"
]

function hydrateWtoContainerTotals(tbl, isUnitTbl) {
  if (!u.isTable(tbl))
    return
  local wpSum = 0
  local expSum = 0
  foreach (cat in WTO_ADDITIVE_REWARD_CATS) {
    if (!isUnitTbl && cat == "Race")
      continue
    let wpVal = tbl?[$"wp{cat}"]
    if (is_numeric(wpVal) && wpVal > 0)
      wpSum += wpVal.tointeger()
    let expVal = tbl?[$"exp{cat}"]
    if (is_numeric(expVal) && expVal > 0)
      expSum += expVal.tointeger()
  }
  let tblTotal = tbl?.tblTotal
  if ((tbl?.wpTotal ?? 0) <= 0) {
    let fallbackWp = (tblTotal?.noBonusWp ?? 0).tointeger()
    tbl.wpTotal <- wpSum > fallbackWp ? wpSum : fallbackWp
  }
  if ((tbl?.expTotal ?? 0) <= 0) {
    let fallbackExp = (tblTotal?.noBonusExp ?? 0).tointeger()
    tbl.expTotal <- expSum > fallbackExp ? expSum : fallbackExp
  }
}

function ensureWtoDebriefingTotals(cur) {
  if (!u.isTable(cur?.exp))
    return
  hydrateWtoContainerTotals(cur.exp, false)
  foreach (_u, airData in (cur.exp?.aircrafts ?? {}))
    hydrateWtoContainerTotals(airData, true)
}

function writeWtoRewardCategories(dstBlk, srcTbl) {
  if (!u.isTable(srcTbl))
    return
  local catsBlk = null
  foreach (cat in WTO_MAIL_REWARD_CATS) {
    let tblRow = srcTbl?[$"tbl{cat}"]
    let countVal = (srcTbl?[$"num{cat}"] ?? tblRow?.count ?? 0).tointeger()
    let wpVal = (srcTbl?[$"wp{cat}"] ?? tblRow?.noBonusWp ?? 0).tointeger()
    let expVal = (srcTbl?[$"exp{cat}"] ?? tblRow?.noBonusExp ?? 0).tointeger()
    if (countVal <= 0 && wpVal <= 0 && expVal <= 0)
      continue
    if (catsBlk == null)
      catsBlk = dstBlk.addNewBlock("rewards")
    let cBlk = catsBlk.addNewBlock(cat)
    cBlk.count = countVal
    cBlk.wp = wpVal
    cBlk.exp = expVal
  }
}

function buildWtoFinishBattleBlk(wtoBattle, res) {
  ensureWtoDebriefingTotals(res)
  let guiMis = require("guiMission")
  let exp = res?.exp ?? {}
  let mStatus = guiMis.get_mission_status()
  let expRes = exp?.result
  let outcome = (mStatus == guiMis.MISSION_STATUS_SUCCESS || expRes == STATS_RESULT_SUCCESS || res?.isSucceed == true) ? "win"
    : (mStatus == guiMis.MISSION_STATUS_FAIL || expRes == STATS_RESULT_FAIL || res?.state == guiMis.MISSION_STATUS_FAIL) ? "lose"
    : "running"
  local teamAKills = 0
  local teamBKills = 0
  foreach (p in (res?.mplayers_list ?? [])) {
    let k = (p?.kills ?? 0) + (p?.groundKills ?? 0) + (p?.navalKills ?? 0)
    if (p?.team == 2)
      teamBKills += k
    else if (p?.team == 1)
      teamAKills += k
  }
  let blk = DataBlock()
  blk.sessionId = wtoBattle.sessionId
  blk.country = (wtoBattle?.country ?? "") != "" ? wtoBattle.country : (res?.country ?? "")
  blk.outcome = outcome
  blk.localTeam = (res?.localTeam ?? 1).tointeger()
  blk.teamAScore = (res?.mpTblTeams?[0]?.score ?? 0).tointeger()
  blk.teamBScore = (res?.mpTblTeams?[1]?.score ?? 0).tointeger()
  blk.teamAKills = teamAKills.tointeger()
  blk.teamBKills = teamBKills.tointeger()
  blk.wpTotal = (exp?.wpTotal ?? 0).tointeger()
  blk.expTotal = (exp?.expTotal ?? 0).tointeger()
  blk.expFree = (exp?.expFree ?? 0).tointeger()
  blk.wpMission = (exp?.wpMission ?? 0).tointeger()
  blk.wpTeamKills = (exp?.wpTeamKills ?? exp?.wpFriendlyKills ?? 0).tointeger()
  blk.expSkillBonusTotal = (exp?.expSkillBonusTotal ?? 0).tointeger()
  blk.expSkillBonusLevel = (exp?.expSkillBonusLevel ?? 0).tointeger()
  blk.activity = (exp?.activity ?? 0.0).tofloat()
  blk.sessionTime = (exp?.sessionTime ?? 0.0).tofloat()
  blk.battleTime = (exp?.battleTime ?? 0.0).tofloat()
  writeWtoRewardCategories(blk, exp)
  let usedSpares = wtoBattle?.usedSpares
  if (u.isTable(usedSpares) && usedSpares.len() > 0) {
    let spBlk = blk.addNewBlock("spares")
    foreach (spUnit, spCnt in usedSpares)
      if (spUnit != "" && is_numeric(spCnt) && spCnt > 0)
        spBlk[spUnit] = spCnt.tointeger()
  }
  let vehiclesBlk = blk.addNewBlock("vehicles")
  foreach (unitName, airData in (exp?.aircrafts ?? {})) {
    let uBlk = vehiclesBlk.addNewBlock(unitName)
    uBlk.wpTotal = (airData?.wpTotal ?? 0).tointeger()
    uBlk.expTotal = (airData?.expTotal ?? 0).tointeger()
    uBlk.expModsTotal = (airData?.expInvestModuleTotal ?? 0).tointeger()
    uBlk.expUnitTotal = (airData?.expInvestUnitTotal ?? 0).tointeger()
    uBlk.wpMission = (airData?.wpMission ?? 0).tointeger()
    uBlk.expSkillBonusTotal = (airData?.expSkillBonusTotal ?? 0).tointeger()
    uBlk.expSkillBonusLevel = (airData?.expSkillBonusLevel ?? 0).tointeger()
    uBlk.sessionTime = (airData?.sessionTime ?? 0.0).tofloat()
    uBlk.battleTime = (airData?.battleTime ?? 0.0).tofloat()
    writeWtoRewardCategories(uBlk, airData)
  }
  return blk
}

function scaleWtoPositiveField(tbl, key, mul) {
  if ((key in tbl) && is_numeric(tbl[key]) && tbl[key] > 0)
    tbl[key] = (tbl[key] * mul + 0.5).tointeger()
}

function scaleWtoStatContainer(tbl, slMul, rpMul) {
  if (!u.isTable(tbl))
    return
  if (slMul != 1.0) {
    foreach (cat in WTO_ADDITIVE_REWARD_CATS)
      scaleWtoPositiveField(tbl, $"wp{cat}", slMul)
    scaleWtoPositiveField(tbl, "wpScouting", slMul)
    scaleWtoPositiveField(tbl, "wpTotal", slMul)
  }
  if (rpMul != 1.0) {
    foreach (cat in WTO_ADDITIVE_REWARD_CATS)
      scaleWtoPositiveField(tbl, $"exp{cat}", rpMul)
    foreach (eKey in WTO_SCALABLE_EXTRA_EXP_KEYS)
      scaleWtoPositiveField(tbl, eKey, rpMul)
    foreach (k, _v in tbl)
      if (k.len() > 13 && k.slice(0, 13) == "expInvestUnit" && !k.endswith("Name"))
        scaleWtoPositiveField(tbl, k, rpMul)
  }
  foreach (k, val in tbl) {
    if (k.len() >= 4 && k.slice(0, 3) == "tbl" && !k.endswith("F") && u.isTable(val)) {
      foreach (subKey, _sv in val) {
        if (slMul != 1.0 && subKey.endswith("Wp"))
          scaleWtoPositiveField(val, subKey, slMul)
        else if (rpMul != 1.0 && subKey.endswith("Exp"))
          scaleWtoPositiveField(val, subKey, rpMul)
      }
    }
  }
}

function scaleWtoDebriefingMultipliers(cur, slMul, rpMul) {
  if (slMul == 1.0 && rpMul == 1.0)
    return
  scaleWtoStatContainer(cur.exp, slMul, rpMul)
  foreach (_u, airData in (cur.exp?.aircrafts ?? {}))
    scaleWtoStatContainer(airData, slMul, rpMul)
}

function applyWtoSettledDebriefing(wtoBattle) {
  let debrFull = require("%scripts/debriefing/debriefingFull.nut")
  let cur = getDebriefingResult()
  if (cur == null)
    return
  ensureWtoDebriefingTotals(cur)
  let evObj = events.getEvent(wtoBattle?.modeName ?? "")
  if (evObj != null && cur.roomEvent == null)
    cur.roomEvent = {
      name = evObj?.name
      economicName = evObj?.economicName
      difficulty = evObj?.difficulty
      chapter = evObj?.chapter
      gameModeId = evObj?.gameModeId
    }
  let sessionLogs = getUserLogsList({ show = [EULT_SESSION_RESULT], disableVisible = true })
  let matched = sessionLogs.findvalue(@(l) l?.wtoSessionId == wtoBattle.sessionId)
  if (matched == null)
    return
  let others = (cur?.roomUserlogs ?? []).filter(@(l) l?.type != EULT_SESSION_RESULT)
  cur.roomUserlogs = [matched].extend(others)
  let isWin = matched?.win ?? false
  cur.isSucceed = isWin
  if ((cur.exp?.result ?? STATS_RESULT_IN_PROGRESS) == STATS_RESULT_IN_PROGRESS)
    cur.exp.result <- isWin ? STATS_RESULT_SUCCESS : STATS_RESULT_FAIL
  scaleWtoDebriefingMultipliers(cur, (matched?.wtoSlMul ?? 1.0).tofloat(), (matched?.wtoRpMul ?? 1.0).tofloat())
  debrFull.recountDebriefingResult()
}

function settleWtoBattleAndOpen(wtoBattle, params) {
  let { charSendBlk } = require("chard")
  let { addTask } = require("%scripts/tasker.nut")
  if (getDebriefingResult() == null)
    gatherDebriefingResult()
  let blk = buildWtoFinishBattleBlk(wtoBattle, getDebriefingResult())
  let openModal = function() {
    updateGamercards()
    loadHandler(get_gui_handler("DebriefingModal"), params)
  }
  let onSuccess = function() {
    try {
      applyWtoSettledDebriefing(wtoBattle)
    } catch (e) {
      log($"[WTO] applyWtoSettledDebriefing error: {e}")
    }
    openModal()
  }
  let taskId = charSendBlk("cln_wto_finish_battle", blk)
  if (taskId < 0 || !addTask(taskId, { showProgressBox = true }, onSuccess, @(_) openModal()))
    openModal()
}

function guiStartDebriefingFull(params = {}) {
  let { ndbTryRead, ndbDelete } = require("nestdb")
  let wtoBattle = ndbTryRead(["wto", "activeBattle"])
  if (wtoBattle != null) {
    ndbDelete(["wto", "activeBattle"])
    if (getDebriefingResult() == null)
      gatherDebriefingResult()
    let curMis = getDebriefingResult()?.missionName ?? ""
    let expectedMis = wtoBattle?.missionName ?? ""
    if (get_game_mode() == GM_DOMINATION && (expectedMis == "" || curMis == expectedMis)) {
      settleWtoBattleAndOpen(wtoBattle, params)
      return
    }
  }
  loadHandler(get_gui_handler("DebriefingModal"), params)
}
