function isCrewAvailableInSession(crew, unit = null, needDebug = false) {
  let { idInCountry } = crew
  let selected = getWtoSelectedSlot()
  if (selected != null)
    return idInCountry == selected.idInCountry && (unit?.name ?? crew?.aircraft) == selected.unitName
      && !is_bit_set(getNativeDisabledSlotsMask(), idInCountry)
