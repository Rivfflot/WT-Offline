/*
 * LocalMP SessionStatsNet & UnitSessionStat ledger, per-unit rate table,
 * and center-screen HUD reward banner.
 */
#include "hooks.h"
#include "hook_config.h"
#include "local_mp_internal.h"
#include "local_mp_offsets.h"

#include "MinHook.h"

#include <string.h>

typedef struct DagorSimpleStr {
    const char *ptr;
    void *alloc;
    uint64_t len_cap;
} DagorSimpleStr;

typedef void (__fastcall *SessionStatsResetFn)(void *stats_net);
typedef uint8_t *(__fastcall *SessionStatsGetUnitFn)(void *stats_net, const char *unit_name);
typedef void (__fastcall *StartActualizeClientFn)(void *econ_state, int32_t p2, uint8_t p3);
typedef void (__fastcall *HudAddScoreMessageFn)(
    void *hud, uint32_t event_id, uint32_t msg_type, int32_t xp, int32_t wp,
    uint32_t delay, void *target_unit, const DagorSimpleStr *str, int64_t a9, int64_t a10
);

static void **g_hud_ptr;
static SessionStatsResetFn fn_stats_reset;
static SessionStatsGetUnitFn fn_stats_get_unit;
static HudAddScoreMessageFn fn_hud_add_score_msg;
static StartActualizeClientFn orig_start_actualize;

static LocalMpUnitRateEntry g_unit_rates[LMP_MAX_UNIT_RATES];
static size_t g_unit_rate_count = 0;
static char g_last_spawned_unit[64];
static int g_finalized_this_match = 0;
static const LocalMpUnitRates k_empty_rates = { "", 0.0f, 0.0f, 0.0f, 0.0f, 0.0f };

static void sat_add_i32(int32_t *dst, int32_t delta)
{
    int64_t sum = (int64_t)(*dst) + (int64_t)delta;
    if (sum > 0x7fffffffLL) sum = 0x7fffffffLL;
    if (sum < 0) sum = 0;
    *dst = (int32_t)sum;
}

static void add_bucket_values(uint8_t *base, size_t bkt_off, int32_t count_inc, int32_t wp, int32_t exp)
{
    uint8_t *b = base + bkt_off;
    sat_add_i32((int32_t *)(b + LMP_BKT_OFF_COUNT), count_inc);
    sat_add_i32((int32_t *)(b + LMP_BKT_OFF_EXP), exp);
    sat_add_i32((int32_t *)(b + LMP_BKT_OFF_WP), wp);
    sat_add_i32((int32_t *)(b + LMP_BKT_OFF_RAW_EXP), exp);
    sat_add_i32((int32_t *)(b + LMP_BKT_OFF_RAW_WP), wp);
    sat_add_i32((int32_t *)(b + LMP_BKT_OFF_NO_BONUS_EXP), exp);
    sat_add_i32((int32_t *)(b + LMP_BKT_OFF_NO_BONUS_WP), wp);
}

static void record_on_unit(
    uint8_t *sstat, const char *unit_name, size_t bkt_off,
    int32_t count_inc, int32_t wp, int32_t exp, float score_delta
)
{
    int32_t total_inc = count_inc > 0 ? 1 : 0;
    uint8_t *ustat;

    add_bucket_values(sstat, bkt_off, count_inc, wp, exp);
    if (bkt_off != LMP_STAT_BKT_TOTAL)
        add_bucket_values(sstat, LMP_STAT_BKT_TOTAL, total_inc, wp, exp);
    sat_add_i32((int32_t *)(sstat + LMP_SSTAT_OFF_EXP_FREE), exp);
    if (unit_name == NULL || unit_name[0] == '\0' || fn_stats_get_unit == NULL)
        return;
    ustat = fn_stats_get_unit(sstat, unit_name);
    if (ustat == NULL)
        return;
    add_bucket_values(ustat, bkt_off, count_inc, wp, exp);
    if (bkt_off != LMP_STAT_BKT_TOTAL)
        add_bucket_values(ustat, LMP_STAT_BKT_TOTAL, total_inc, wp, exp);
    *(float *)(ustat + LMP_USTAT_OFF_SCORE) += score_delta;
    sat_add_i32((int32_t *)(ustat + LMP_USTAT_OFF_EXP_MOD), exp);
    sat_add_i32((int32_t *)(ustat + LMP_USTAT_OFF_EXP_MOD_TOTAL), exp);
    sat_add_i32((int32_t *)(ustat + LMP_USTAT_OFF_EXP_UNIT), exp);
    sat_add_i32((int32_t *)(ustat + LMP_USTAT_OFF_EXP_UNIT_TOTAL), exp);
}

void local_mp_ledger_reset(void)
{
    uint8_t *econ = local_mp_econ_state();
    g_unit_rate_count = 0;
    g_finalized_this_match = 0;
    memset(g_unit_rates, 0, sizeof(g_unit_rates));
    memset(g_last_spawned_unit, 0, sizeof(g_last_spawned_unit));
    local_mp_events_reset();
    if (econ != NULL && fn_stats_reset != NULL)
        fn_stats_reset(econ + LMP_ECON_OFF_SESSION_STATS);
}

void local_mp_ledger_store_rates(const LocalMpUnitRates *rates)
{
    size_t i;
    if (rates == NULL || rates->unit_name[0] == '\0')
        return;
    for (i = 0; i < g_unit_rate_count; i++) {
        if (strcmp(g_unit_rates[i].rates.unit_name, rates->unit_name) == 0) {
            g_unit_rates[i].rates = *rates;
            return;
        }
    }
    if (g_unit_rate_count < LMP_MAX_UNIT_RATES) {
        g_unit_rates[g_unit_rate_count].rates = *rates;
        g_unit_rates[g_unit_rate_count].spawned = 0;
        g_unit_rate_count++;
    }
}

void local_mp_ledger_activate_unit(const char *unit_name)
{
    uint8_t *econ = local_mp_econ_state();
    size_t i;

    if (unit_name == NULL || unit_name[0] == '\0')
        return;
    g_finalized_this_match = 0;
    memset(g_last_spawned_unit, 0, sizeof(g_last_spawned_unit));
    strncpy(g_last_spawned_unit, unit_name, sizeof(g_last_spawned_unit) - 1);
    if (econ != NULL && fn_stats_get_unit != NULL)
        fn_stats_get_unit(econ + LMP_ECON_OFF_SESSION_STATS, unit_name);

    for (i = 0; i < g_unit_rate_count; i++) {
        if (strcmp(g_unit_rates[i].rates.unit_name, unit_name) == 0) {
            g_unit_rates[i].spawned = 1;
            return;
        }
    }
    if (g_unit_rate_count < LMP_MAX_UNIT_RATES) {
        memset(&g_unit_rates[g_unit_rate_count], 0, sizeof(g_unit_rates[0]));
        strncpy(g_unit_rates[g_unit_rate_count].rates.unit_name, unit_name,
            sizeof(g_unit_rates[0].rates.unit_name) - 1);
        g_unit_rates[g_unit_rate_count].spawned = 1;
        g_unit_rate_count++;
    }
}

const char *local_mp_active_player_unit_name(void)
{
    uint8_t *mplayer = g_local_mp_mplayer ? *g_local_mp_mplayer : NULL;
    const char *hero_name = (g_local_mp_hero && *g_local_mp_hero) ? local_mp_unit_name(*g_local_mp_hero) : NULL;

    if (hero_name != NULL && mplayer != NULL && mplayer[LMP_MP_OFF_GUI_STATE] == LMP_GUI_STATE_PILOT_CONTROL) {
        local_mp_ledger_activate_unit(hero_name);
        return hero_name;
    }
    return g_last_spawned_unit[0] != '\0' ? g_last_spawned_unit : hero_name;
}

const LocalMpUnitRates *local_mp_ledger_rates_for_unit(const char *unit_name)
{
    const char *target = (unit_name && unit_name[0] != '\0') ? unit_name : local_mp_active_player_unit_name();
    size_t i;

    if (target != NULL && target[0] != '\0') {
        for (i = 0; i < g_unit_rate_count; i++) {
            if (strcmp(g_unit_rates[i].rates.unit_name, target) == 0)
                return &g_unit_rates[i].rates;
        }
    }
    return &k_empty_rates;
}

void local_mp_ledger_record_event(
    const char *unit_name, size_t bucket_off, int32_t count_inc, int32_t wp, int32_t exp, float score_delta
)
{
    uint8_t *econ = local_mp_econ_state();
    const char *active_name = (unit_name && unit_name[0] != '\0') ? unit_name : local_mp_active_player_unit_name();

    if (econ == NULL)
        return;
    if (active_name != NULL && active_name[0] != '\0')
        local_mp_ledger_activate_unit(active_name);
    record_on_unit(econ + LMP_ECON_OFF_SESSION_STATS, active_name,
        bucket_off, count_inc, wp > 0 ? wp : 0, exp > 0 ? exp : 0, score_delta);
}

void local_mp_ledger_banner(uint32_t event_id, uint32_t msg_type, int32_t xp, int32_t wp, void *target_unit)
{
    void *hud = g_hud_ptr ? *g_hud_ptr : NULL;
    DagorSimpleStr empty_str = { NULL, g_local_mp_stdmem ? *g_local_mp_stdmem : NULL, 0 };

    if (hud != NULL && fn_hud_add_score_msg != NULL)
        fn_hud_add_score_msg(hud, event_id, msg_type, xp, wp, 0, target_unit, &empty_str, 0, 0);
}

static size_t count_spawned_units(void)
{
    size_t i, spawned = 0;
    for (i = 0; i < g_unit_rate_count; i++) {
        if (g_unit_rates[i].spawned && g_unit_rates[i].rates.wp_per_kill > 0.0f)
            spawned++;
    }
    return spawned;
}

static void finalize_session_stats_before_exit(uint8_t *econ)
{
    uint8_t *sstat = econ + LMP_ECON_OFF_SESSION_STATS;
    uint8_t *app = g_local_mp_app ? *g_local_mp_app : NULL;
    uint8_t *rules = app ? *(uint8_t **)(app + LMP_APP_OFF_SCORE_RULES) : NULL;
    int32_t mstat = rules ? *(int32_t *)(rules + LMP_SCORE_RULES_OFF_MSTATUS) : 0;
    uint8_t *local_mp = g_local_mp_mplayer ? *g_local_mp_mplayer : NULL;
    float score = local_mp ? (float)(*(int32_t *)(local_mp + LMP_MP_OFF_SCORE)) : 0.0f;
    float total_bt = *(float *)(sstat + LMP_STAT_OFF_BATTLE_TIME);
    float total_st = *(float *)(sstat + LMP_STAT_OFF_SESSION_TIME);
    float active_sec = total_bt > 1.0f ? total_bt : (total_st * 0.65f);
    float activity = 0.0f;
    size_t spawned_count, i;

    if (g_finalized_this_match)
        return;
    g_finalized_this_match = 1;
    *(int32_t *)(sstat + LMP_SSTAT_OFF_RESULT) = (mstat == LMP_MISSION_STATUS_SUCCESS) ? LMP_STATS_RESULT_SUCCESS :
        ((mstat == LMP_MISSION_STATUS_FAIL) ? LMP_STATS_RESULT_FAIL : LMP_STATS_RESULT_IN_PROGRESS);

    if (score > 0.0f || active_sec > 3.0f) {
        activity = (score / 1200.0f) * 0.65f + (active_sec / 480.0f) * 0.35f;
        if (activity < 0.15f) activity = 0.15f;
        if (activity > 1.0f) activity = 1.0f;
    }
    *(float *)(sstat + LMP_SSTAT_OFF_ACTIVITY) = activity;
    if (total_bt < 1.0f && active_sec > 0.0f)
        *(float *)(sstat + LMP_STAT_OFF_BATTLE_TIME) = active_sec;

    spawned_count = count_spawned_units();
    if (spawned_count == 0)
        return;

    for (i = 0; i < g_unit_rate_count; i++) {
        const LocalMpUnitRates *r = &g_unit_rates[i].rates;
        uint8_t *ustat;
        float u_bt, u_st, share_st, eff_sec;
        if (!g_unit_rates[i].spawned || r->wp_per_kill <= 0.0f)
            continue;
        ustat = fn_stats_get_unit ? fn_stats_get_unit(sstat, r->unit_name) : NULL;
        u_bt = ustat ? *(float *)(ustat + LMP_STAT_OFF_BATTLE_TIME) : 0.0f;
        u_st = ustat ? *(float *)(ustat + LMP_STAT_OFF_SESSION_TIME) : 0.0f;
        share_st = total_st > 1.0f ? (total_st / (float)spawned_count) : active_sec;
        eff_sec = u_bt > 1.0f ? u_bt : (u_st > 1.0f ? u_st * 0.65f : (active_sec / (float)spawned_count));
        if (ustat != NULL && u_st < 1.0f && share_st > 0.5f)
            *(float *)(ustat + LMP_STAT_OFF_SESSION_TIME) = share_st;
        if (eff_sec > 2.0f && activity > 0.0f) {
            int32_t bt_wp = (int32_t)((eff_sec / 60.0f) * r->battle_time_award * activity + 0.5f);
            int32_t bt_rp = (int32_t)((eff_sec * 1.4f) * r->exp_mul * activity + 0.5f);
            if (ustat != NULL && u_bt < 1.0f)
                *(float *)(ustat + LMP_STAT_OFF_BATTLE_TIME) = eff_sec;
            record_on_unit(sstat, r->unit_name, LMP_STAT_BKT_BATTLE_TIME, 1, bt_wp, bt_rp, 0.0f);
            if (*(int32_t *)(sstat + LMP_SSTAT_OFF_RESULT) == LMP_STATS_RESULT_SUCCESS) {
                record_on_unit(sstat, r->unit_name, LMP_STAT_BKT_MISSION, 1,
                    (int32_t)((float)bt_wp * r->win_k + 0.5f), (int32_t)((float)bt_rp * r->win_k + 0.5f), 0.0f);
            }
        }
    }
}

static void __fastcall hook_start_actualize_client(void *econ_state, int32_t p2, uint8_t p3)
{
    if (local_mp_is_host() && econ_state != NULL)
        finalize_session_stats_before_exit((uint8_t *)econ_state);
    orig_start_actualize(econ_state, p2, p3);
}

int install_local_mp_ledger_hooks(const uint8_t *text, size_t text_size, uint8_t *p_ground_dead)
{
    uint8_t *p_hud_msg = local_mp_scan_unique(text, text_size, "Hud::addScoreMessage", LMP_SIG_HUD_ADD_SCORE_MSG);
    uint8_t *p_reset = local_mp_scan_unique(text, text_size, "SessionStatsNet::reset", LMP_SIG_SESSION_STATS_RESET);
    uint8_t *p_get_u = local_mp_scan_unique(text, text_size, "SessionStatsNet::getOrCreateUnitStat", LMP_SIG_SESSION_STATS_GET_UNIT);
    uint8_t *p_actualize = local_mp_scan_unique(text, text_size, "GameSaveData::startActualizeClient", LMP_SIG_START_ACTUALIZE_CLIENT);

    if (!p_ground_dead || !p_hud_msg || !p_reset || !p_get_u || !p_actualize)
        return 0;
    if (p_ground_dead[0xa19] != 0x48 || p_ground_dead[0xa1a] != 0x8b || p_ground_dead[0xa1b] != 0x0d)
        return 0;

    g_hud_ptr = (void **)local_mp_resolve_rip(p_ground_dead + 0xa19, 3, 7);
    fn_hud_add_score_msg = (HudAddScoreMessageFn)p_hud_msg;
    fn_stats_reset = (SessionStatsResetFn)p_reset;
    fn_stats_get_unit = (SessionStatsGetUnitFn)p_get_u;

    if (MH_CreateHook(p_actualize, (void *)&hook_start_actualize_client, (void **)&orig_start_actualize) != MH_OK ||
        MH_EnableHook(p_actualize) != MH_OK) {
        log_line("local_mp: failed to install startActualizeClient hook");
        return 0;
    }
    return 1;
}
