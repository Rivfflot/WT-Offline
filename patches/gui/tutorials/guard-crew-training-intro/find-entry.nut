  function checkUpgradeCrewTutorial() {
    if (!isLoggedIn.get())
      return

    if (!isAllCrewsMinLevel())
