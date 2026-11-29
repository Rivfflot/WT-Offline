    else if (eventType == BROWSER_EVENT_BROWSER_CRASHED) {
      if (this.isLocalRegistrationPage()) {
        this.goBack()
        showInfoMsgBox(loc("browser/error_load_url"), "error_load_url")
        return
      }
