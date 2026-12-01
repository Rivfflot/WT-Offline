function getWtoSelectedSlot() {
  return require("nestdb").ndbTryRead(["wto", "activeBattle"])?.selectedSlot
}

function getDisabledSlotsMask() {
  let mask = getNativeDisabledSlotsMask()
  let selected = getWtoSelectedSlot()
  return selected == null ? mask : mask | ~(1 << selected.idInCountry)
}

let isSpareAircraftInSlot = @(idInCountry) is_bit_set(getSpareSlotsMask(), idInCountry)
