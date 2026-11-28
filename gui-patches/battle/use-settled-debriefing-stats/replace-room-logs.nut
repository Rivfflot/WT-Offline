    // WTOffline: a settled LocalMP battle's logs carry its room id, but the client is not in a
    // matching room, so is_user_log_for_current_room cannot match them; select them by room id.
    roomUserlogs = wtoSettled != null
      ? getUserLogsList({ needStackItems = false, disableVisible = true }).filter(@(l) l?.roomId == wtoSettled.roomId)
      : getUserLogsList({
          currentRoomOnly = true
          needStackItems = false
          disableVisible = true
        })
