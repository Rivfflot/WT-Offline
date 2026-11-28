  let resPointsLogs = (wtoSettled != null
    ? debriefingResult.roomUserlogs.findvalue(@(l) l?.type == EULT_SESSION_RESULT)?.container?.researchPoints?.unit
    : getUserLogsList({ show = [EULT_SESSION_RESULT], currentRoomOnly = true })?[0].container.researchPoints.unit) ?? []
