local eulaVersion = -1

let localAgreedEulaVersion = hardPersistWatched("localAgreedEulaVersion", 0)

let shortLangToEulaLang = {
  en = ""
  cs = "cz"
  ja = "jp"
  zhhx = "zh"
}

function getEulaVersion() {
  if (eulaVersion == -1)
    eulaVersion = to_integer_safe(getCurCircuitOverride("eulaVersion") ?? loc("eula_version", "12"))
  return eulaVersion
}
