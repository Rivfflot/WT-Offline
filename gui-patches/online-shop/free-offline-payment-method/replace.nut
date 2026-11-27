  let freePayName = "老福爷付过了"
  items.append({
    name = freePayName
    icon = ""
    callback = @() onYuplayPurchase(product, YU2_PAY_NONE, freePayName)
  })

  let name = "yuNetwork/payMethod/other"
  items.append({
