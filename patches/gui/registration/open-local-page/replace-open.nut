  let localRegistration = urlWithoutTags == "http://{{LOCAL_ENDPOINT}}/register"
  let useEmbeddedBrowser = localRegistration || (!useExternalBrowser && !canUseSteamBrowser && hasFeat)
  if (useEmbeddedBrowser && use_embedded_browser()) {
