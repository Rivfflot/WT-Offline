    let ent = getEntitlementConfig(logObj.name)
    if ("cost" in logObj)
      ent["goldCost"] <- logObj.cost
    local costText = getEntitlementPrice(ent)
    if (costText != "")
      costText = $" ({costText})"

    res.name = "".concat(format(loc($"userlog/{logName}"), getEntitlementName(ent)), costText)
