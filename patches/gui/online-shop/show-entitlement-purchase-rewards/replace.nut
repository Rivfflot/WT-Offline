    else if (blk?.type == EULT_BUYENTITLEMENT) {
      let entitlement = blk?.body.name
      let granted = blk?.body.purchaseReceipt
      let logId = blk?.id
      if (entitlement != null && granted != null && logId != null)
        purchaseReceipts.append({ entitlement, granted, logId })
    }
    else if (blk?.type == EULT_BUYING_RESOURCE) {

