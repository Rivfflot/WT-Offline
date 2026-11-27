/*
 * LocalMP non-fatal combat event dispatchers: deduplicated assists across air/ground/naval,
 * zone captures, hits/criticals, severe damage, and naval damage awards.
 *
 * `IGroundModel::onBecameDead` calls both `IGroundModel::awardAssists` (`0x465540`) and
 * `Unit::awardAssists` (`0xe5b200` -> `dispatchAssist` `0x35beb0`); deduplicating `(victim, mp)`
 * per unit death ensures every assist across air, ground, and naval is credited strictly once.
 */
#include "hooks.h"
#include "hook_config.h"
#include "local_mp_internal.h"
#include "local_mp_offsets.h"

#include "MinHook.h"

#include <string.h>

#define SCORE_SEVERE_DAMAGE     160.0f
#define SCORE_PVP_ASSIST        100.0f
#define SCORE_AI_UNIT_ASSIST     30.0f
#define SCORE_CAPTURE_ZONE      300.0f
#define SCORE_CRITICAL_HIT       50.0f
#define SCORE_HIT                10.0f
#define SCORE_NAVAL_DMG_FACTOR    0.08f
#define MAX_OFFENDER_SNAP        64u
#define MAX_ASSIST_DEDUP         64u

#define HUD_MSG_HIT_FEED          3u
#define HUD_MSG_CENTER_BANNER     4u

typedef struct AssistDedupRecord {
    const uint8_t *victim;
    const uint8_t *offender_mp;
} AssistDedupRecord;

typedef void (__fastcall *IGroundAwardAssistsFn)(uint8_t *victim);
typedef void (__fastcall *DispatchAssistFn)(int64_t uid, uint8_t *victim, uint8_t *offender, float share, int32_t extra);
typedef void (__fastcall *DispatchCaptureZoneFn)(int64_t uid, uint8_t *capturer_unit);
typedef void (__fastcall *DispatchHitCritFn)(int64_t uid, uint8_t *victim, uint8_t *offender, float dmg, uint8_t is_kill, uint8_t is_crit, uint8_t extra);
typedef void (__fastcall *DispatchSevereDamageFn)(int64_t uid, uint8_t *victim, uint8_t *offender);
typedef void (__fastcall *DispatchNavalDamageFn)(int64_t uid, uint8_t *victim, uint8_t *offender, float award_dmg);

static IGroundAwardAssistsFn orig_iground_award_assists;
static DispatchAssistFn orig_dispatch_assist;
static DispatchCaptureZoneFn orig_dispatch_capture_zone;
static DispatchHitCritFn orig_dispatch_hit_crit;
static DispatchSevereDamageFn orig_dispatch_severe_damage;
static DispatchNavalDamageFn orig_dispatch_naval_damage;

static AssistDedupRecord g_assist_dedup[MAX_ASSIST_DEDUP];
static size_t g_assist_dedup_cursor = 0;

void local_mp_events_reset(void)
{
    memset(g_assist_dedup, 0, sizeof(g_assist_dedup));
    g_assist_dedup_cursor = 0;
}

void local_mp_events_begin_death(const uint8_t *victim)
{
    size_t i;
    if (victim == NULL)
        return;
    for (i = 0; i < MAX_ASSIST_DEDUP; i++) {
        if (g_assist_dedup[i].victim == victim) {
            g_assist_dedup[i].victim = NULL;
            g_assist_dedup[i].offender_mp = NULL;
        }
    }
}

static int mark_assist_credited_once(const uint8_t *victim, const uint8_t *mp)
{
    size_t i;
    for (i = 0; i < MAX_ASSIST_DEDUP; i++) {
        if (g_assist_dedup[i].victim == victim && g_assist_dedup[i].offender_mp == mp)
            return 0;
    }
    g_assist_dedup[g_assist_dedup_cursor].victim = victim;
    g_assist_dedup[g_assist_dedup_cursor].offender_mp = mp;
    g_assist_dedup_cursor = (g_assist_dedup_cursor + 1u) % MAX_ASSIST_DEDUP;
    return 1;
}

static void credit_assist_to_mplayer(uint8_t *mp, uint8_t *victim)
{
    uint8_t *victim_mp = *(uint8_t **)(victim + LMP_UNIT_OFF_MPLAYER);
    float pts;

    if (mp == NULL || mp == victim_mp || !mark_assist_credited_once(victim, mp))
        return;
    pts = victim_mp ? SCORE_PVP_ASSIST : SCORE_AI_UNIT_ASSIST;
    local_mp_inc_mplayer_stat(mp, LMP_MP_OFF_ASSISTS);
    local_mp_add_mplayer_score(mp, pts, LMP_EXP_EVENT_ASSIST);
    local_mp_mark_mplayer_dirty(mp);
    if (local_mp_is_local_mplayer(mp)) {
        const char *uname = local_mp_active_player_unit_name();
        const LocalMpUnitRates *rates = local_mp_ledger_rates_for_unit(uname);
        float mul = victim_mp ? 0.45f : (0.45f * rates->ai_kill_k);
        int32_t wp = (int32_t)(rates->wp_per_kill * mul + 0.5f);
        int32_t rp = (int32_t)(180.0f * rates->exp_mul * mul + 0.5f);
        local_mp_ledger_record_event(uname, LMP_STAT_BKT_ASSIST, 1, wp, rp, pts);
        local_mp_ledger_banner(LMP_EXP_EVENT_ASSIST, HUD_MSG_CENTER_BANNER, rp, wp, victim);
    }
}

static void __fastcall hook_iground_award_assists(uint8_t *victim)
{
    uint8_t prev_sent[MAX_OFFENDER_SNAP];
    uint32_t count = 0;
    uint8_t *arr = NULL;
    uint32_t i;

    if (local_mp_is_host() && victim != NULL) {
        arr = *(uint8_t **)(victim + LMP_IGM_OFF_OFFENDERS_PTR);
        count = *(uint32_t *)(victim + LMP_IGM_OFF_OFFENDERS_CNT);
        if (count > MAX_OFFENDER_SNAP)
            count = MAX_OFFENDER_SNAP;
        for (i = 0; arr != NULL && i < count; i++)
            prev_sent[i] = arr[i * LMP_OFFENDER_STRIDE + LMP_OFFENDER_OFF_ASSIST_SENT];
    }

    orig_iground_award_assists(victim);

    if (local_mp_is_host() && victim != NULL && arr != NULL && count > 0) {
        arr = *(uint8_t **)(victim + LMP_IGM_OFF_OFFENDERS_PTR);
        for (i = 0; arr != NULL && i < count; i++) {
            uint8_t *off = arr + i * LMP_OFFENDER_STRIDE;
            if (prev_sent[i] == 0 && off[LMP_OFFENDER_OFF_ASSIST_SENT] != 0) {
                uint8_t *mp = local_mp_find_mplayer(
                    *(int64_t *)(off + LMP_OFFENDER_OFF_UID), off[LMP_OFFENDER_OFF_PID]);
                credit_assist_to_mplayer(mp, victim);
            }
        }
    }
}

static void __fastcall hook_dispatch_assist(int64_t uid, uint8_t *victim, uint8_t *offender, float share, int32_t extra)
{
    if (local_mp_is_host() && victim != NULL) {
        uint8_t *mp = local_mp_find_mplayer(uid, offender ? offender[LMP_OFFENDER_OFF_PID] : 0xffu);
        credit_assist_to_mplayer(mp, victim);
    }
    orig_dispatch_assist(uid, victim, offender, share, extra);
}

static void __fastcall hook_dispatch_capture_zone(int64_t uid, uint8_t *capturer_unit)
{
    if (local_mp_is_host()) {
        uint8_t *mp = local_mp_find_mplayer(uid, 0xffu);
        if (mp == NULL && capturer_unit != NULL)
            mp = *(uint8_t **)(capturer_unit + LMP_UNIT_OFF_MPLAYER);
        if (mp != NULL) {
            local_mp_inc_mplayer_stat(mp, LMP_MP_OFF_CAPTURE_ZONE);
            local_mp_add_mplayer_score(mp, SCORE_CAPTURE_ZONE, LMP_EXP_EVENT_CAPTURE_ZONE);
            local_mp_mark_mplayer_dirty(mp);
            if (local_mp_is_local_mplayer(mp)) {
                const char *uname = capturer_unit ? local_mp_unit_name(capturer_unit) : NULL;
                const LocalMpUnitRates *rates = local_mp_ledger_rates_for_unit(uname);
                int32_t wp = (int32_t)(rates->wp_per_kill + 0.5f);
                int32_t rp = (int32_t)(200.0f * rates->exp_mul + 0.5f);
                local_mp_ledger_record_event(uname, LMP_STAT_BKT_CAPTURES, 1, wp, rp, SCORE_CAPTURE_ZONE);
                local_mp_ledger_banner(LMP_EXP_EVENT_CAPTURE_ZONE, HUD_MSG_CENTER_BANNER, rp, wp, capturer_unit);
            }
        }
    }
    orig_dispatch_capture_zone(uid, capturer_unit);
}

static void __fastcall hook_dispatch_hit_crit(
    int64_t uid, uint8_t *victim, uint8_t *offender, float dmg, uint8_t is_kill, uint8_t is_crit, uint8_t extra
)
{
    if (local_mp_is_host() && !is_kill && victim != NULL) {
        uint8_t *mp = local_mp_find_mplayer(uid, offender ? offender[LMP_OFFENDER_OFF_PID] : 0xffu);
        if (mp != NULL && mp != *(uint8_t **)(victim + LMP_UNIT_OFF_MPLAYER)) {
            float pts = is_crit ? SCORE_CRITICAL_HIT : SCORE_HIT;
            uint32_t ev = is_crit ? LMP_EXP_EVENT_CRITICAL_HIT : LMP_EXP_EVENT_HIT;
            local_mp_add_mplayer_score(mp, pts, ev);
            local_mp_mark_mplayer_dirty(mp);
            if (local_mp_is_local_mplayer(mp)) {
                const char *uname = local_mp_active_player_unit_name();
                const LocalMpUnitRates *rates = local_mp_ledger_rates_for_unit(uname);
                float mul = is_crit ? 0.20f : 0.06f;
                int32_t wp = (int32_t)(rates->wp_per_kill * mul + 0.5f);
                int32_t rp = (int32_t)(180.0f * rates->exp_mul * mul + 0.5f);
                local_mp_ledger_record_event(uname, is_crit ? LMP_STAT_BKT_CRITICAL : LMP_STAT_BKT_HIT, 1, wp, rp, pts);
                local_mp_ledger_banner(ev, HUD_MSG_HIT_FEED, rp, wp, victim);
            }
        }
    }
    orig_dispatch_hit_crit(uid, victim, offender, dmg, is_kill, is_crit, extra);
}

static void __fastcall hook_dispatch_severe_damage(int64_t uid, uint8_t *victim, uint8_t *offender)
{
    if (local_mp_is_host() && victim != NULL && offender != NULL) {
        uint8_t victim_army = victim[LMP_UNIT_OFF_ARMY];
        if (victim_army == 0 || *(int32_t *)(offender + LMP_OFFENDER_OFF_ARMY) != (int32_t)victim_army) {
            uint8_t *mp = local_mp_find_mplayer(uid, offender[LMP_OFFENDER_OFF_PID]);
            uint8_t *victim_mp = *(uint8_t **)(victim + LMP_UNIT_OFF_MPLAYER);
            if (mp != NULL && mp != victim_mp && victim_mp != NULL) {
                uint16_t utype = *(uint16_t *)(victim + LMP_UNIT_OFF_TYPE);
                int is_air = (utype == 0u || utype == 0xdu);
                if (is_air) local_mp_inc_mplayer_stat(mp, LMP_MP_OFF_AIR_SEVERE_DMG);
                else if (utype == 5u) local_mp_inc_mplayer_stat(mp, LMP_MP_OFF_SHIP_SEVERE_DMG);
                local_mp_add_mplayer_score(mp, SCORE_SEVERE_DAMAGE, LMP_EXP_EVENT_SEVERE_DAMAGE);
                local_mp_mark_mplayer_dirty(mp);
                if (local_mp_is_local_mplayer(mp)) {
                    const char *uname = local_mp_active_player_unit_name();
                    const LocalMpUnitRates *rates = local_mp_ledger_rates_for_unit(uname);
                    int32_t wp = (int32_t)(rates->wp_per_kill * 0.8f + 0.5f);
                    int32_t rp = (int32_t)(144.0f * rates->exp_mul + 0.5f);
                    local_mp_ledger_record_event(uname, is_air ? LMP_STAT_BKT_AIR_SEVERE : LMP_STAT_BKT_SHIP_SEVERE, 1, wp, rp, SCORE_SEVERE_DAMAGE);
                    local_mp_ledger_banner(LMP_EXP_EVENT_SEVERE_DAMAGE, HUD_MSG_CENTER_BANNER, rp, wp, victim);
                }
            }
        }
    }
    orig_dispatch_severe_damage(uid, victim, offender);
}

static void __fastcall hook_dispatch_naval_damage(int64_t uid, uint8_t *victim, uint8_t *offender, float award_dmg)
{
    if (local_mp_is_host() && victim != NULL && offender != NULL && award_dmg > 0.0f) {
        uint8_t victim_army = victim[LMP_UNIT_OFF_ARMY];
        if (victim_army == 0 || *(int32_t *)(offender + LMP_OFFENDER_OFF_ARMY) != (int32_t)victim_army) {
            uint8_t *mp = local_mp_find_mplayer(uid, offender[LMP_OFFENDER_OFF_PID]);
            if (mp != NULL) {
                int32_t add_dmg = (int32_t)(award_dmg + 0.5f);
                float pts = award_dmg * SCORE_NAVAL_DMG_FACTOR;
                if (add_dmg > 0) *(int32_t *)(mp + LMP_MP_OFF_AWARD_DAMAGE) += add_dmg;
                if (pts >= 1.0f) local_mp_add_mplayer_score(mp, pts, LMP_EXP_EVENT_UNIT_DAMAGE);
                local_mp_mark_mplayer_dirty(mp);
                if (local_mp_is_local_mplayer(mp) && add_dmg > 0) {
                    const char *uname = local_mp_active_player_unit_name();
                    const LocalMpUnitRates *rates = local_mp_ledger_rates_for_unit(uname);
                    int32_t wp = (int32_t)(rates->wp_per_kill * (award_dmg / 1500.0f) + 0.5f);
                    int32_t rp = (int32_t)(rates->exp_mul * (award_dmg * 0.10f) + 0.5f);
                    local_mp_ledger_record_event(uname, LMP_STAT_BKT_AWARD_DAMAGE, add_dmg, wp, rp, pts >= 1.0f ? pts : 0.0f);
                }
            }
        }
    }
    orig_dispatch_naval_damage(uid, victim, offender, award_dmg);
}

int install_local_mp_event_hooks(const uint8_t *text, size_t text_size)
{
    uint8_t *p_igm_ass = local_mp_scan_unique(text, text_size, "IGroundModel::awardAssists", LMP_SIG_IGROUND_AWARD_ASSISTS);
    uint8_t *p_assist = local_mp_scan_unique(text, text_size, "dispatchAssist", LMP_SIG_DISPATCH_ASSIST);
    uint8_t *p_cap_c = local_mp_scan_unique(text, text_size, "caller_captureZone", LMP_SIG_CALLER_CAPTURE_ZONE);
    uint8_t *p_hit_c = local_mp_scan_unique(text, text_size, "caller_hitCrit", LMP_SIG_CALLER_HIT_CRIT);
    uint8_t *p_sev_c = local_mp_scan_unique(text, text_size, "caller_severeDmg", LMP_SIG_CALLER_SEVERE_DMG);
    uint8_t *p_nav_c = local_mp_scan_unique(text, text_size, "caller_navalDmg", LMP_SIG_CALLER_NAVAL_DMG);
    uint8_t *p_cap, *p_hit, *p_sev, *p_nav;

    if (!p_igm_ass || !p_assist || !p_cap_c || !p_hit_c || !p_sev_c || !p_nav_c)
        return 0;
    if (p_cap_c[0x6b] != 0xe8 || p_hit_c[0x59] != 0xe8 || p_sev_c[0x2f] != 0xe8 || p_nav_c[0x67] != 0xe8)
        return 0;

    p_cap = (uint8_t *)local_mp_resolve_rip(p_cap_c + 0x6b, 1, 5);
    p_hit = (uint8_t *)local_mp_resolve_rip(p_hit_c + 0x59, 1, 5);
    p_sev = (uint8_t *)local_mp_resolve_rip(p_sev_c + 0x2f, 1, 5);
    p_nav = (uint8_t *)local_mp_resolve_rip(p_nav_c + 0x67, 1, 5);

    if (MH_CreateHook(p_igm_ass, (void *)&hook_iground_award_assists, (void **)&orig_iground_award_assists) != MH_OK ||
        MH_EnableHook(p_igm_ass) != MH_OK ||
        MH_CreateHook(p_assist, (void *)&hook_dispatch_assist, (void **)&orig_dispatch_assist) != MH_OK ||
        MH_EnableHook(p_assist) != MH_OK ||
        MH_CreateHook(p_cap, (void *)&hook_dispatch_capture_zone, (void **)&orig_dispatch_capture_zone) != MH_OK ||
        MH_EnableHook(p_cap) != MH_OK ||
        MH_CreateHook(p_hit, (void *)&hook_dispatch_hit_crit, (void **)&orig_dispatch_hit_crit) != MH_OK ||
        MH_EnableHook(p_hit) != MH_OK ||
        MH_CreateHook(p_sev, (void *)&hook_dispatch_severe_damage, (void **)&orig_dispatch_severe_damage) != MH_OK ||
        MH_EnableHook(p_sev) != MH_OK ||
        MH_CreateHook(p_nav, (void *)&hook_dispatch_naval_damage, (void **)&orig_dispatch_naval_damage) != MH_OK ||
        MH_EnableHook(p_nav) != MH_OK) {
        log_line("local_mp: failed to install combat event hooks");
        return 0;
    }
    return 1;
}
