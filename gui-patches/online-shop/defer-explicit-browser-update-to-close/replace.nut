  function browserCloseAndUpdateEntitlements() {
    if (this.isLocalCommercePage())
      return this.goBack()

    addTask(updateEntitlementsLimited(),
