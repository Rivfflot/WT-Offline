  // WTOffline: the settled statistics replace the local SessionStatsNet, which no battle server
  // fills on a LocalMP host.
  let exp = wtoSettled != null ? u.copy(wtoSettled.exp) : (stat_get_exp() ?? {})
