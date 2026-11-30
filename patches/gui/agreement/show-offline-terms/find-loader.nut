function loadAndProcessText(){
  let shortLang = getCurLangShortName()
  local langPostfix = shortLangToEulaLang?[shortLang] ?? shortLang
  langPostfix = langPostfix == "" ? "" : $"_{langPostfix}"
  let eulaPrefixForCircuit = getCurCircuitOverride("eulaPrefix", "")
  let text = readEula(eulaPrefixForCircuit, langPostfix) ?? readEula("", langPostfix)
  if (text == null)
    logerr($"EulaWnd: %langTxt/{eulaPrefixForCircuit}eula{langPostfix}.txt is missing")
  return text == null ? null : wordHyphenation(text)
}
