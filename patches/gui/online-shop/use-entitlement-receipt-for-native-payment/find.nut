  update_entitlements()

  scene_msg_box("purchase_done", get_cur_gui_scene(),
    format(loc("userlog/buy_entitlement"), getEntitlementName(product)),
    [["ok", @() null]], "ok", { cancel_fn = @() null })
