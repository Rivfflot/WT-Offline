// Official WTOffline Mod: Native DaGui Custom Map Pool Selector modal.
// Communicates with the local server's wto_mod.map_selector.get and wto_mod.map_selector.set
// matching RPC endpoints and reuses War Thunder's native map thumbnails and setMapPreview.

import "regexp2" as regexp2
from "%scripts/sqDagui/framework/gui_handlers.nut" import register_gui_handler
from "%scripts/baseGuiHandlerWT.nut" import BaseGuiHandlerWT
from "%scripts/sqDagui/framework/handlerType.nut" import handlerType
from "%sqStdLibs/helpers/handyman.nut" import handyman
from "%scripts/missions/mapPreview.nut" import setMapPreview, getMissionBriefingConfig
from "%scripts/missions/missionsText.nut" import getMissionLocName
from "%scripts/events/eventInfo.nut" import getEventEconomicName
from "%scripts/gameModes/gameModeManagerState.nut" import getCurrentGameMode, getGameModeEvent
from "%scripts/popups/popups.nut" import addPopup
from "%scripts/matching/api.nut" import matchingApiFunc
from "%sqstd/string.nut" import trim, utf8ToLower
from "guiMission" import get_meta_mission_info_by_name
from "%scripts/dagui_natives.nut" import get_level_texture, map_to_location
from "%scripts/dagui_library.nut" import *

let { handlersManager } = require("%scripts/baseGuiHandlerManagerWT.nut")

dagui_propid_add_name_id("wtoSelected")
dagui_propid_add_name_id("wtoFilterMode")
dagui_propid_add_name_id("wtoMapKey")

let FILTER_MODES = ["all", "include", "exclude"]
let GROUND_OR_NAVAL_LEVEL_RE = regexp2(@"^av(n|g)")

function resolveMapThumbnail(mapId, missionInfo) {
  let levelPath = missionInfo?.level ?? ""
  if (levelPath == "")
    return ""
  let isGroundOrNaval = GROUND_OR_NAVAL_LEVEL_RE.match(mapId)
  let rawTex = get_level_texture(levelPath, isGroundOrNaval)
  if (rawTex.len() > 1 && rawTex.endswith("*"))
    return $"{rawTex.slice(0, -1)}_thumb*"
  return rawTex
}

function resolveMapTitle(mapId, sampleMission, missionInfo) {
  let byDirectLoc = loc($"location/{mapId}", "")
  if (byDirectLoc != "")
    return byDirectLoc

  let levelPath = missionInfo?.level ?? ""
  if (levelPath != "") {
    let mappedLocId = map_to_location(levelPath)
    if ((mappedLocId ?? "") != "") {
      let byMappedLoc = loc($"location/{mappedLocId}", "")
      if (byMappedLoc != "")
        return byMappedLoc
    }
  }

  if (missionInfo != null) {
    let byMissionLoc = getMissionLocName(missionInfo, "locName")
    if ((byMissionLoc ?? "") != "")
      return byMissionLoc
  }

  let bySampleId = loc($"missions/{sampleMission}", "")
  if (bySampleId != "")
    return bySampleId

  return mapId
}

let WtoMapSelectorModal = class (BaseGuiHandlerWT) {
  wndType = handlerType.MODAL
  sceneTplName = "%gui/missions/wtomapselectormodal.tpl"

  gameMode = null
  modeName = ""
  economicName = ""
  modeDisplayName = ""

  filterMode = "all"
  mapsList = null
  mapByKey = null
  selectedSet = null
  focusedMapKey = ""
  isLoading = true
  isSaving = false

  function getSceneTplView() {
    let gm = this.gameMode ?? getCurrentGameMode()
    this.gameMode = gm
    let event = getGameModeEvent(gm)
    this.modeName = event?.name ?? gm?.id ?? ""
    this.economicName = event != null ? getEventEconomicName(event) : ""
    this.modeDisplayName = (gm?.getText != null) ? gm.getText() : this.modeName
    let title = this.modeDisplayName != ""
      ? loc("wto/mapSelector/titleWithMode", { mode = this.modeDisplayName })
      : loc("wto/mapSelector/title")
    return {
      wndTitle = title
    }
  }

  function initScreen() {
    this.mapsList = []
    this.mapByKey = {}
    this.selectedSet = {}
    this.focusedMapKey = ""
    this.isLoading = true
    this.isSaving = false

    this.updateActionButtonsState()
    this.updateFilterModeUi()
    this.updateCounterText()
    this.requestMapPool()
  }

  function requestMapPool() {
    if (this.modeName == "" && this.economicName == "") {
      this.isLoading = false
      this.showEmptyLabel(loc("wto/mapSelector/emptyMode"))
      this.updateActionButtonsState()
      return
    }

    this.showEmptyLabel(loc("wto/mapSelector/loading"))
    matchingApiFunc("wto_mod.map_selector.get",
      Callback(@(resp) this.onMapPoolLoaded(resp), this),
      {
        modeName = this.modeName
        economicName = this.economicName
      })
  }

  function onMapPoolLoaded(resp) {
    if (!this.isValid())
      return

    this.isLoading = false
    if ((resp?.error ?? 0) != 0 || !(resp?.ok ?? false)) {
      this.showEmptyLabel(loc("wto/mapSelector/loadFailed"))
      this.updateActionButtonsState()
      return
    }

    let resolvedMode = resp?.modeName ?? ""
    if (resolvedMode != "")
      this.modeName = resolvedMode

    let serverFilter = resp?.filterMode ?? "all"
    this.filterMode = FILTER_MODES.indexof(serverFilter) != null ? serverFilter : "all"

    this.selectedSet = {}
    foreach (mapId in (resp?.selectedMaps ?? []))
      this.selectedSet[mapId] <- true

    this.mapsList = []
    this.mapByKey = {}
    foreach (entry in (resp?.maps ?? [])) {
      let mapId = entry?.id ?? ""
      if (mapId == "")
        continue
      let sampleMission = entry?.sampleMission ?? ""
      let missionCount = entry?.missionCount ?? 1
      let missionInfo = sampleMission != "" ? get_meta_mission_info_by_name(sampleMission) : null
      let title = resolveMapTitle(mapId, sampleMission, missionInfo)
      let image = resolveMapThumbnail(mapId, missionInfo)
      let item = {
        idx = 0
        mapId = mapId
        sampleMission = sampleMission
        missionCount = missionCount
        title = title
        searchKey = utf8ToLower(title)
        image = image
        variantBadge = missionCount > 1 ? $"{missionCount}x" : ""
        isSelected = mapId in this.selectedSet
      }
      this.mapsList.append(item)
      this.mapByKey[mapId] <- item
    }

    this.mapsList.sort(@(a, b) a.searchKey <=> b.searchKey || a.mapId <=> b.mapId)
    foreach (idx, item in this.mapsList)
      item.idx = idx

    this.syncFilterTabsToState()
    this.renderMapCards()
    this.updateFilterModeUi()
    this.updateCounterText()
    this.updateActionButtonsState()

    if (this.mapsList.len() > 0)
      this.focusMapPreview(this.mapsList[0].mapId)
    else
      this.showEmptyLabel(loc("wto/mapSelector/emptyMode"))
  }

  function renderMapCards() {
    let listObj = this.scene.findObject("maps_list")
    if (!checkObj(listObj))
      return

    let markup = handyman.renderCached("%gui/missions/wtomapselectorcards.tpl", { cards = this.mapsList })
    this.guiScene.replaceContentFromText(listObj, markup, markup.len(), this)

    foreach (item in this.mapsList) {
      let cardObj = listObj.findObject($"card_{item.idx}")
      if (checkObj(cardObj)) {
        cardObj.findObject("card_title")?.setValue(item.title)
        cardObj.tooltip = item.title
      }
    }

    this.applySearchFilter()
  }

  function showEmptyLabel(text) {
    let labelObj = this.scene.findObject("empty_list_label")
    if (!checkObj(labelObj))
      return
    labelObj.setValue(text)
    labelObj.show(text != "")
  }

  function syncFilterTabsToState() {
    let tabsObj = this.scene.findObject("filter_mode_tabs")
    if (!checkObj(tabsObj))
      return
    let idx = FILTER_MODES.indexof(this.filterMode) ?? 0
    if (tabsObj.getValue() != idx)
      tabsObj.setValue(idx)
  }

  function onFilterModeChange(obj) {
    if (!checkObj(obj))
      return
    let idx = obj.getValue()
    if (idx < 0 || idx >= FILTER_MODES.len())
      return
    this.filterMode = FILTER_MODES[idx]
    this.updateFilterModeUi()
    this.updateCounterText()
    this.updatePreviewStatusText()
  }

  function updateFilterModeUi() {
    let listObj = this.scene.findObject("maps_list")
    if (checkObj(listObj))
      listObj.wtoFilterMode = this.filterMode

    let hintKey = this.filterMode == "include" ? "wto/mapSelector/hintInclude"
      : this.filterMode == "exclude" ? "wto/mapSelector/hintExclude"
      : "wto/mapSelector/hintAll"
    this.scene.findObject("filter_mode_hint")?.setValue(loc(hintKey))
  }

  function updateCounterText() {
    let selectedCount = this.selectedSet.len()
    let totalCount = this.mapsList.len()
    let text = loc("wto/mapSelector/counter", {
      selected = selectedCount
      total = totalCount
    })
    this.scene.findObject("selected_counter")?.setValue(text)
    this.scene.findObject("footer_summary")?.setValue(text)
  }

  function updateActionButtonsState() {
    let hasMaps = !this.isLoading && this.mapsList.len() > 0
    let canSave = hasMaps && !this.isSaving
    this.scene.findObject("btn_select_all")?.enable(hasMaps)
    this.scene.findObject("btn_clear_selection")?.enable(hasMaps)
    this.scene.findObject("btn_save")?.enable(canSave)
  }

  function onToggleMapCard(obj) {
    let mapId = obj?.wtoMapKey ?? ""
    if (mapId == "" || !(mapId in this.mapByKey))
      return

    let isNowSelected = !(mapId in this.selectedSet)
    if (isNowSelected)
      this.selectedSet[mapId] <- true
    else
      this.selectedSet.$rawdelete(mapId)

    let item = this.mapByKey[mapId]
    item.isSelected = isNowSelected
    obj.wtoSelected = isNowSelected ? "yes" : "no"

    // Selecting a map while in "all" mode smoothly switches to Whitelist if user hasn't picked one yet?
    // Keep the chosen mode explicit so users never lose track of which filter tab is active.
    this.updateCounterText()
    this.focusMapPreview(mapId)
  }

  function onHoverMapCard(obj) {
    let mapId = obj?.wtoMapKey ?? ""
    if (mapId != "" && mapId != this.focusedMapKey && (mapId in this.mapByKey))
      this.focusMapPreview(mapId)
  }

  function focusMapPreview(mapId) {
    let item = this.mapByKey?[mapId]
    if (item == null)
      return

    this.focusedMapKey = mapId
    let previewObj = this.scene.findObject("map_preview")
    if (!checkObj(previewObj))
      return

    previewObj.findObject("preview_title")?.setValue(item.title)
    previewObj.findObject("preview_variants")?.setValue(
      loc("wto/mapSelector/variantsCount", { count = item.missionCount }))
    this.updatePreviewStatusText()

    let curMission = item.sampleMission != ""
      ? get_meta_mission_info_by_name(item.sampleMission)
      : null
    let tacticalObj = previewObj.findObject("tactical-map")
    let imgObj = previewObj.findObject("img_preview")

    if (curMission != null && checkObj(tacticalObj)) {
      let config = getMissionBriefingConfig({ blk = curMission })
      setMapPreview(tacticalObj, config)
      tacticalObj.show(true)
      imgObj?.show(false)
    }
    else if (checkObj(imgObj)) {
      imgObj["background-image"] = item.image
      imgObj.show(item.image != "")
      tacticalObj?.show(false)
    }
  }

  function updatePreviewStatusText() {
    let statusObj = this.scene.findObject("preview_status")
    if (!checkObj(statusObj))
      return

    if (this.focusedMapKey == "" || !(this.focusedMapKey in this.mapByKey)) {
      statusObj.setValue(loc("wto/mapSelector/previewHint"))
      return
    }

    let isSelected = this.focusedMapKey in this.selectedSet
    let key = !isSelected || this.filterMode == "all"
      ? "wto/mapSelector/statusNormal"
      : this.filterMode == "include"
        ? "wto/mapSelector/statusIncluded"
        : "wto/mapSelector/statusExcluded"
    statusObj.setValue(loc(key))
  }

  function getSearchQuery() {
    let editObj = this.scene.findObject("filter_edit_box")
    return checkObj(editObj) ? utf8ToLower(trim(editObj.getValue())) : ""
  }

  function applySearchFilter() {
    let listObj = this.scene.findObject("maps_list")
    if (!checkObj(listObj))
      return

    let query = this.getSearchQuery()
    local visibleCount = 0
    foreach (item in this.mapsList) {
      let isVisible = query == "" || item.searchKey.indexof(query) != null || item.mapId.indexof(query) != null
      listObj.findObject($"card_{item.idx}")?.show(isVisible)
      if (isVisible)
        visibleCount++
    }

    if (this.mapsList.len() == 0)
      this.showEmptyLabel(loc("wto/mapSelector/emptyMode"))
    else if (visibleCount == 0)
      this.showEmptyLabel(loc("wto/mapSelector/noSearchResults"))
    else
      this.showEmptyLabel("")
  }

  function onFilterEditBoxChangeValue(obj) {
    let value = obj.getValue()
    this.scene.findObject("filter_edit_cancel_btn")?.show(value.len() != 0)
    this.applySearchFilter()
  }

  function onFilterEditBoxActivate() {
    this.applySearchFilter()
  }

  function onFilterEditBoxCancel() {
    let editObj = this.scene.findObject("filter_edit_box")
    if (checkObj(editObj) && editObj.getValue() != "") {
      editObj.setValue("")
      this.scene.findObject("filter_edit_cancel_btn")?.show(false)
      this.applySearchFilter()
    }
    else
      this.goBack()
  }

  function onSelectAllVisible(_obj) {
    let listObj = this.scene.findObject("maps_list")
    if (!checkObj(listObj))
      return

    let query = this.getSearchQuery()
    foreach (item in this.mapsList) {
      let isVisible = query == "" || item.searchKey.indexof(query) != null || item.mapId.indexof(query) != null
      if (!isVisible)
        continue
      this.selectedSet[item.mapId] <- true
      item.isSelected = true
      let cardObj = listObj.findObject($"card_{item.idx}")
      if (checkObj(cardObj))
        cardObj.wtoSelected = "yes"
    }
    this.updateCounterText()
    this.updatePreviewStatusText()
  }

  function onClearSelection(_obj) {
    let listObj = this.scene.findObject("maps_list")
    this.selectedSet.clear()
    foreach (item in this.mapsList) {
      item.isSelected = false
      if (checkObj(listObj)) {
        let cardObj = listObj.findObject($"card_{item.idx}")
        if (checkObj(cardObj))
          cardObj.wtoSelected = "no"
      }
    }
    this.updateCounterText()
    this.updatePreviewStatusText()
  }

  function onSave(_obj) {
    if (this.isSaving || this.isLoading || this.modeName == "")
      return

    this.isSaving = true
    this.updateActionButtonsState()

    let selectedMaps = []
    foreach (item in this.mapsList)
      if (item.mapId in this.selectedSet)
        selectedMaps.append(item.mapId)

    matchingApiFunc("wto_mod.map_selector.set",
      Callback(@(resp) this.onSaveComplete(resp, selectedMaps.len()), this),
      {
        modeName = this.modeName
        economicName = this.economicName
        filterMode = this.filterMode
        selectedMaps = selectedMaps
      })
  }

  function onSaveComplete(resp, selectedCount) {
    if (!this.isValid())
      return

    this.isSaving = false
    if ((resp?.error ?? 0) != 0 || !(resp?.ok ?? false)) {
      this.updateActionButtonsState()
      addPopup(loc("wto/mapSelector/title"), loc("wto/mapSelector/saveFailed"), null, null, null, "wto_map_selector_err")
      return
    }

    let modeLabel = this.modeDisplayName != "" ? this.modeDisplayName : this.modeName
    let notice = this.filterMode == "include" && selectedCount > 0
      ? loc("wto/mapSelector/savedInclude", { mode = modeLabel, count = selectedCount })
      : this.filterMode == "exclude" && selectedCount > 0
        ? loc("wto/mapSelector/savedExclude", { mode = modeLabel, count = selectedCount })
        : loc("wto/mapSelector/savedAll", { mode = modeLabel })

    addPopup(loc("wto/mapSelector/title"), notice, null, null, null, "wto_map_selector_saved")
    this.goBack()
  }
}

register_gui_handler("WtoMapSelectorModal", WtoMapSelectorModal)

return freeze({
  open = function(params = null) {
    handlersManager.loadHandler(WtoMapSelectorModal, params ?? {})
  }
})
