function isWeaponVisible(unit, weapon, onlySelectable = true, weaponTags = null) {
  if (weapon?.hideInGui || isWeaponAux(weapon))
    return false
