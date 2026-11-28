function showEntitlement(entitlementId, params = {}, granted = null) {
  let config = getEntitlementConfig(entitlementId)
  if (!config) {
    logerr($"Entitlement Reward: Could not find entitlement config {entitlementId}")
    return
  }

  return handlersManager.loadHandler(EntitlementRewardWnd, {
    entitlementConfig = granted == null ? config : config.__merge(granted)
    viewParams = params
  })
}
