    let taskCallback = function() {
      let item = findItemByUid(uid)
      
      
      if (item && item.amountByUids[uid] == itemAmountByUid) {
        item.amountByUids[uid] -= consumeAmount
        item.amount -= consumeAmount
        if (item.amountByUids[uid] <= 0) {
          inventoryClient.removeItem(uid)
          if (item.uids?[0] == uid)
            item.uids.remove(0)
        }
      }
      if (cb)
        cb({ success = true })
    }
    let itemId = this.id
    let taskId = char_send_blk("cln_consume_inventory_item", blk)
