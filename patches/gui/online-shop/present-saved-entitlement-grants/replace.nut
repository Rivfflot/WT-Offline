let { ENTITLEMENTS_PRICE } = require("%scripts/utils/configs.nut")

let queuedPurchaseReceipts = {}
local waitingForPurchasePrices = false

function showPurchaseReceipt(receipt) {
  let { getEntitlementConfig } = require("%scripts/onlineShop/entitlements.nut")
  if (getEntitlementConfig(receipt.entitlement) == null)
    return scene_msg_box("purchase_done", get_cur_gui_scene(),
      format(loc("userlog/buy_entitlement"), receipt.entitlement),
      [["ok", @() null]], "ok", { cancel_fn = @() null })

  let granted = receipt.granted
  let premiumDays = granted?.premiumDays ?? 0
  return showEntitlement(receipt.entitlement, { ignoreAvailability = true }, {
    goldIncome = granted?.goldIncome
    wpIncome = granted?.wpIncome
    aircraftGift = granted % "aircraftGift"
    entitlementGift = premiumDays > 0 ? [{ alias = "PremiumAccount", ttl = premiumDays }] : []
  })
}

