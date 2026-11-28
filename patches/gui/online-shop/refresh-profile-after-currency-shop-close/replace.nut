  function onDestroy() {
    this.popCloseFunc()
    addTask(updateEntitlementsLimited(true), null, @() updateGamercards())
  }
