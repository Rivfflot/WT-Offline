  if (is_multiplayer() && !require("multiplayer").is_mplayer_host())
    return leave_mp_session()
