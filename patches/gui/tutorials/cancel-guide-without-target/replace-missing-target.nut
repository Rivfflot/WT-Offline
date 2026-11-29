    if ((stepData?.cancelOnMissingTarget ?? false) && blocksList.len() == 0) {
      this.canceled = true
      return this.goBack()
    }

    let needArrow = (stepData?.haveArrow ?? true) && blocksList.len() > 0
