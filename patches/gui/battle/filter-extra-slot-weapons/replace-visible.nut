function isWeaponVisible(unit, weapon, onlySelectable = true, weaponTags = null) {
  if (weapon?.hideInGui || isWeaponAux(weapon))
    return false

  // WTOffline: restrict extra battle slots (e.g. Nuclear Escalation carriers) to their mode presets.
  if (isInFlight() && unit != null && weapon != null) {
    let wtoExtraSlots = require("nestdb").ndbTryRead(["wto", "activeBattle"])?.extraBattleSlots
    if (wtoExtraSlots != null) {
      foreach (wtoSlot in wtoExtraSlots) {
        let wtoAllowed = wtoSlot?.allowedWeapons
        if (wtoSlot?.unitName == unit.name && wtoAllowed != null && wtoAllowed.len() > 0) {
          if (wtoAllowed.indexof(weapon.name) == null)
            return false
          break
        }
      }
    }
  }
