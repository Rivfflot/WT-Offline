  if (localRegistration) {
    showInfoMsgBox(loc("browser/error_load_url"), "error_load_url")
    return
  }

  defer(function() {
