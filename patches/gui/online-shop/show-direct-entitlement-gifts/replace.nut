let getEntitlementGiftConfig = @(gift) type(gift) == "table" ? gift : getEntitlementConfig(gift)

let getEntitlementGiftView = @(entitlement) (entitlement?.entitlementGift ?? []).map(function(gift) {
  let config = getEntitlementGiftConfig(gift)
