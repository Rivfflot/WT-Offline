  function browserCloseAndUpdateEntitlements() {
    if (this.isLocalRegistrationPage())
      return this.goBack()
