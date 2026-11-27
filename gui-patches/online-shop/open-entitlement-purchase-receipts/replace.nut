  entitlementRewards.each(
    @(_, entId) handler.doWhenActive(@() showEntitlement(entId, { ignoreAvailability = true })))

  if (purchaseReceipts.len() > 0 && !ENTITLEMENTS_PRICE.isActual()) {
    waitingForPurchasePrices = true
    ENTITLEMENTS_PRICE.checkUpdate()
  }

  foreach (logId, owner in clone queuedPurchaseReceipts)
    if (!handlersManager.isHandlerValid(owner))
      queuedPurchaseReceipts.$rawdelete(logId)

  foreach (entry in purchaseReceipts) {
    let receipt = entry
    if (receipt.logId in queuedPurchaseReceipts)
      continue

    queuedPurchaseReceipts[receipt.logId] <- handler.weakref()
    handler.doWhenActive(function() {
      if (!shownUserlogNotifications.get().contains(receipt.logId)
          && ENTITLEMENTS_PRICE.isActual()
          && showPurchaseReceipt(receipt) != null)
        disableSeenUserlogs([receipt.logId])

      queuedPurchaseReceipts.$rawdelete(receipt.logId)
    })
  }
