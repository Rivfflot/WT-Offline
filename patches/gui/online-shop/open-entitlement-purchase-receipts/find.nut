  entitlementRewards.each(
    @(_, entId) handler.doWhenActive(@() showEntitlement(entId, { ignoreAvailability = true })))
