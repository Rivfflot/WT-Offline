  function updateButtons() {
    let wikiLinkBtn = showObjById("wiki_link", hasFeature("AllowExternalLink"), this.scene)
    wikiLinkBtn.link = getCurCircuitOverride("wikiMatchmakerURL", loc("url/wiki_matchmaker"))
  }
