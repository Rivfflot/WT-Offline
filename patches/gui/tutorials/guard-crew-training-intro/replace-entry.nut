  function checkUpgradeCrewTutorial() {
    if (!isLoggedIn.get() || this.guiScene.hasModalObject())
      return

    if (loadLocalByAccount("tutor/upgradeCrewSkills", false) || !isAllCrewsMinLevel())
