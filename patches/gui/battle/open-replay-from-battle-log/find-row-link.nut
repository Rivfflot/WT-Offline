  function fillLog(logObj) {
    let rowName =$"row{logObj.idx}"
    let rowObj = this.listObj.findObject(rowName)
    let rowData = getUserlogViewData(logObj, this.ugcAllowed)
