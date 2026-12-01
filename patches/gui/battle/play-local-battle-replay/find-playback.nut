      setBackFromReplaysFn(backToReplays, true)
      reqUnlockByClient("view_replay")
      currentReplay.path = this.replays[index].path
      on_view_replay(currentReplay.path)
