  UpdateGamercard = @(_p) checkNewNotificationUserlogs()
  EntitlementsPriceUpdated = function(_p) {
    if (!waitingForPurchasePrices)
      return

    waitingForPurchasePrices = false
    checkNewNotificationUserlogs()
  }
})
