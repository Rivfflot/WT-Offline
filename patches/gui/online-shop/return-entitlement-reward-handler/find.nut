function showEntitlement(entitlementId, params = {}) {
  let config = getEntitlementConfig(entitlementId)
  if (!config) {
    logerr($"Entitlement Reward: Could not find entitlement config {entitlementId}")
    return
  }

  handlersManager.loadHandler(EntitlementRewardWnd, {
    entitlementConfig = config
    viewParams = params
  })
}
