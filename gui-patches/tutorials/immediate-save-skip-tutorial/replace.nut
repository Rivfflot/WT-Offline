    skipTutorial = stdMath.change_bit(skipTutorial, this.checkIdx, obj.getValue())
    saveLocalByAccount(skipTutorialBitmaskId, skipTutorial, @() save_profile(false))
  }
