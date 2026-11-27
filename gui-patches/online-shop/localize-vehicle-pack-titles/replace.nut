function getEntitlementShortName(ent) {
  let catalogueTitle = ent?.wtoTitleEn
  if (catalogueTitle != null) {
    let { isChineseVersion, isChineseHarmonized } = require("%scripts/langUtils/language.nut")
    let isChinese = isChineseVersion() || isChineseHarmonized()
    return isChinese ? (ent?.wtoTitleZh ?? catalogueTitle) : catalogueTitle
  }

  local name = ""
