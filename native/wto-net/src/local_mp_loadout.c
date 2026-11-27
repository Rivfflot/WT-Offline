/*
 * LocalMP vehicle loadout, modification map, decals, 3D attachables, and crew-skill bridge.
 *
 * Stores per-unit economic multipliers in `LocalMpUnitRateEntry[32]` without touching
 * `SessionStatsNet` during respawn-screen previews (`requestChangeUnitSilent`).
 */
#include "hooks.h"
#include "hook_config.h"
#include "local_mp_internal.h"
#include "local_mp_offsets.h"

#include "MinHook.h"

#include <string.h>

typedef void (__fastcall *SemChangeAircraftSendFn)(
    void *self, const char *unit_name, const char *weapon_name, const void *modifications_blk,
    const char *skin_name, const void *custom_preset_blk, uint8_t flags_byte,
    const void *serialized_bullets, int32_t crew_id, int32_t resp_base_id, float fuel,
    float gun_targeting_dist, uint8_t vertical_targeting, float bomb_activation_time,
    uint16_t extra_u16, uint8_t extra_b1, uint8_t extra_b2, const char *extra_str,
    const char *custom_skin, int32_t slot_id, const void *spare_data, int32_t spare_type
);
typedef void *(__fastcall *ReflCtorFn)(void *refl);
typedef void (__fastcall *ReflDtorFn)(void *refl);
typedef uint8_t (__fastcall *UnitChangeAircraftFn)(void *unit, void *refl, uint8_t async);
typedef void *(__fastcall *DataBlockSetFromFn)(void *dst_blk, const void *src_blk, const char *src_fname);
typedef void (__fastcall *DataBlockDtorFn)(void *blk);
typedef float (__fastcall *DataBlockGetRealFn)(const void *blk, const char *name, float def);
typedef void (__fastcall *BulletSetVecAssignFn)(void *dst_vec, const void *first, const void *last);
typedef void *(__fastcall *GetDecalsBlkFn)(
    void *econ, void *out_blk, const char *unit, const char *skin, const char *def_key, const char *cskin
);
typedef const void *(__fastcall *GetAttachablesBlkFn)(
    void *econ, const char *unit, const char *skin, const char *cskin
);
typedef uint64_t (__fastcall *StrHashFnv1Fn)(const char *str, size_t len);
typedef int32_t (__fastcall *NameMapAddNameIdFn)(void *map, const char *str, size_t len, uint64_t hash);
typedef void (__fastcall *CrewSkillsInitFn)(void *crew_skills, void *econ_state, const char *unit_name, float mult);

static SemChangeAircraftSendFn orig_sem_send;
static ReflCtorFn fn_refl_ctor;
static ReflDtorFn fn_refl_dtor;
static UnitChangeAircraftFn fn_unit_change_aircraft;
static DataBlockSetFromFn fn_datablock_set_from;
static DataBlockDtorFn fn_datablock_dtor;
static DataBlockGetRealFn fn_datablock_get_real;
static BulletSetVecAssignFn fn_bullet_vec_assign;
static GetDecalsBlkFn fn_get_decals_blk;
static GetAttachablesBlkFn fn_get_attachables_blk;
static StrHashFnv1Fn fn_str_hash;
static NameMapAddNameIdFn fn_namemap_add;
static CrewSkillsInitFn fn_crew_skills_init;

static void populate_namemap_csv(void *map, const char *csv)
{
    const char *p = csv;
    char tok[96];

    if (map == NULL || p == NULL || *p == '\0')
        return;
    while (*p != '\0') {
        const char *sep = strchr(p, ';');
        size_t len = sep ? (size_t)(sep - p) : strlen(p);
        if (len > 0 && len < sizeof(tok)) {
            memcpy(tok, p, len);
            tok[len] = '\0';
            fn_namemap_add(map, tok, len, fn_str_hash(tok, len));
        }
        if (sep == NULL)
            break;
        p = sep + 1;
    }
}

static int parse_spawn_metadata_blk(const char *unit_name, const void *mods_blk, uint8_t *refl)
{
    LocalMpUnitRates rates;
    const char *enabled_csv = "";
    const char *disabled_csv = "";
    const char *silent_str = "0";

    memset(&rates, 0, sizeof(rates));
    if (unit_name != NULL)
        strncpy(rates.unit_name, unit_name, sizeof(rates.unit_name) - 1);

    if (mods_blk != NULL && g_lmp_datablock_get_str != NULL) {
        enabled_csv = g_lmp_datablock_get_str(mods_blk, "enabledMods", "");
        disabled_csv = g_lmp_datablock_get_str(mods_blk, "disabledMods", "");
        silent_str = g_lmp_datablock_get_str(mods_blk, "isSilentPreview", "0");
        rates.wp_per_kill = fn_datablock_get_real(mods_blk, "wpPerKill", 0.0f);
        rates.exp_mul = fn_datablock_get_real(mods_blk, "expMul", 0.0f);
        rates.battle_time_award = fn_datablock_get_real(mods_blk, "battleTimeAward", 0.0f);
        rates.ai_kill_k = fn_datablock_get_real(mods_blk, "aiKillK", 0.0f);
        rates.win_k = fn_datablock_get_real(mods_blk, "winK", 0.0f);
    }

    if (refl != NULL) {
        populate_namemap_csv(refl + LMP_REFL_OFF_ENABLED_MODS, enabled_csv);
        populate_namemap_csv(refl + LMP_REFL_OFF_DISABLED_MODS, disabled_csv);
    }
    if (rates.unit_name[0] != '\0' && rates.wp_per_kill > 0.0f)
        local_mp_ledger_store_rates(&rates);
    return silent_str != NULL && strcmp(silent_str, "1") == 0;
}

static void populate_cosmetics(
    uint8_t *refl, uint8_t *econ_state, const char *unit_name, const char *skin_name, const char *custom_skin
)
{
    __declspec(align(16)) uint8_t decals_tmp[64];
    const char *u = unit_name ? unit_name : "";
    const char *s = skin_name ? skin_name : "";
    const char *c = custom_skin ? custom_skin : "";
    const void *att_blk;

    memset(decals_tmp, 0, sizeof(decals_tmp));
    if (fn_get_decals_blk(econ_state, decals_tmp, u, s, "defaultDecals", c) != NULL) {
        fn_datablock_set_from(refl + LMP_REFL_OFF_DECALS_BLK, decals_tmp, NULL);
        fn_datablock_dtor(decals_tmp);
    }
    att_blk = fn_get_attachables_blk(econ_state, u, s, c);
    if (att_blk != NULL)
        fn_datablock_set_from(refl + LMP_REFL_OFF_ATTACHABLES_BLK, att_blk, NULL);
}

static void apply_mplayer_spawn_base(uint8_t *mplayer, int32_t req_base_id)
{
    *(int32_t *)(mplayer + LMP_MP_OFF_RESP_BASE_ID) = req_base_id;
    *(int32_t *)(mplayer + LMP_MP_OFF_SPAWN_DELAY_A) = -1;
    *(int32_t *)(mplayer + LMP_MP_OFF_SPAWN_DELAY_B) = -1;
    *(float *)(mplayer + LMP_MP_OFF_SPAWN_POS_X) = 0.0f;
    *(float *)(mplayer + LMP_MP_OFF_SPAWN_POS_Y) = 0.0f;
    *(float *)(mplayer + LMP_MP_OFF_SPAWN_POS_Z) = 0.0f;
}

static void __fastcall hook_sem_change_aircraft_send(
    void *self, const char *unit_name, const char *weapon_name, const void *modifications_blk,
    const char *skin_name, const void *custom_preset_blk, uint8_t flags_byte,
    const void *serialized_bullets, int32_t crew_id, int32_t resp_base_id, float fuel,
    float gun_targeting_dist, uint8_t vertical_targeting, float bomb_activation_time,
    uint16_t extra_u16, uint8_t extra_b1, uint8_t extra_b2, const char *extra_str,
    const char *custom_skin, int32_t slot_id, const void *spare_data, int32_t spare_type
)
{
    uint8_t *hero, *mplayer, *econ_state, *req;
    const void *bullets_begin, *bullets_end;
    void *crew_skills;
    int32_t req_slot_id, req_base_id, req_spare_type;
    int is_silent;
    __declspec(align(16)) uint8_t refl[LMP_REFL_SIZE];

    if (!local_mp_is_host()) {
        orig_sem_send(self, unit_name, weapon_name, modifications_blk, skin_name, custom_preset_blk,
            flags_byte, serialized_bullets, crew_id, resp_base_id, fuel, gun_targeting_dist,
            vertical_targeting, bomb_activation_time, extra_u16, extra_b1, extra_b2,
            extra_str, custom_skin, slot_id, spare_data, spare_type);
        return;
    }

    hero = g_local_mp_hero ? *g_local_mp_hero : NULL;
    mplayer = g_local_mp_mplayer ? *g_local_mp_mplayer : (hero ? *(uint8_t **)(hero + LMP_UNIT_OFF_MPLAYER) : NULL);
    econ_state = local_mp_econ_state();
    if (hero == NULL || mplayer == NULL || econ_state == NULL)
        return;

    if (mplayer[LMP_MP_OFF_GUI_STATE] == LMP_GUI_STATE_PILOT_CONTROL &&
        parse_spawn_metadata_blk(unit_name, modifications_blk, NULL)) {
        g_lmp_aircraft_change_result(econ_state, 0);
        return;
    }

    req = econ_state + LMP_ECON_OFF_CHANGE_REQ;
    bullets_begin = *(const void **)(req + LMP_REQ_OFF_BULLETS_BEGIN);
    bullets_end = *(const void **)(req + LMP_REQ_OFF_BULLETS_END);
    req_slot_id = *(int32_t *)(req + LMP_REQ_OFF_SLOT_ID);
    req_base_id = *(int32_t *)(req + LMP_REQ_OFF_RESP_BASE_ID);
    req_spare_type = *(int32_t *)(req + LMP_REQ_OFF_SPARE_TYPE);
    apply_mplayer_spawn_base(mplayer, req_base_id);

    memset(refl, 0, sizeof(refl));
    fn_refl_ctor(refl);
    *(char **)(refl + LMP_REFL_OFF_UNIT_NAME) = local_mp_strdup(unit_name);
    *(char **)(refl + LMP_REFL_OFF_WEAPON_NAME) = local_mp_strdup(weapon_name);
    *(char **)(refl + LMP_REFL_OFF_SKIN_NAME) = local_mp_strdup(skin_name);
    *(char **)(refl + LMP_REFL_OFF_CUSTOM_SKIN) = local_mp_strdup(custom_skin);
    populate_cosmetics(refl, econ_state, unit_name, skin_name, custom_skin);
    is_silent = parse_spawn_metadata_blk(unit_name, modifications_blk, refl);
    if (custom_preset_blk != NULL)
        fn_datablock_set_from(refl + LMP_REFL_OFF_CUSTOM_PRESET_BLK, custom_preset_blk, NULL);
    if (bullets_begin != NULL && bullets_end != NULL && bullets_end > bullets_begin)
        fn_bullet_vec_assign(refl + LMP_REFL_OFF_BULLETS_VEC, bullets_begin, bullets_end);

    *(uint32_t *)(refl + LMP_REFL_OFF_FLAGS) |= 0x50u;
    *(float *)(refl + LMP_REFL_OFF_FUEL) = fuel;
    *(float *)(refl + LMP_REFL_OFF_GUN_CONVERGENCE) = gun_targeting_dist;
    refl[LMP_REFL_OFF_VERT_TARGETING] = vertical_targeting ? 1u : 0u;
    *(float *)(refl + LMP_REFL_OFF_BOMB_FUSE) = bomb_activation_time;

    fn_unit_change_aircraft(hero, refl, 1);
    fn_refl_dtor(refl);

    crew_skills = *(void **)(hero + LMP_UNIT_OFF_CREW_SKILLS);
    if (crew_skills != NULL && unit_name != NULL && unit_name[0] != '\0')
        fn_crew_skills_init(crew_skills, econ_state, unit_name, 1.0f);
    if (mplayer[LMP_MP_OFF_GUI_STATE] != LMP_GUI_STATE_PILOT_CONTROL &&
        mplayer[LMP_MP_OFF_GUI_STATE] != LMP_GUI_STATE_CA_READY)
        g_lmp_set_player_gui_state((int32_t)mplayer[LMP_MP_OFF_PID], LMP_GUI_STATE_CA_READY);

    local_mp_players_queue_spawn(req_slot_id, req_spare_type, is_silent);
    log_line("local_mp: configured unit='%s' weapon='%s' slot=%d silent=%d",
        unit_name ? unit_name : "", weapon_name ? weapon_name : "", (int)req_slot_id, is_silent);
}

int install_local_mp_loadout_hooks(const uint8_t *text, size_t text_size)
{
    uint8_t *p_sem_send = local_mp_scan_unique(text, text_size, "SemChangeAircraftRequest::send", LMP_SIG_SEM_CHANGE_AIRCRAFT_SEND);
    uint8_t *p_refl_ctor = local_mp_scan_unique(text, text_size, "ChangeUnitReflection::ctor", LMP_SIG_REFL_CTOR);
    uint8_t *p_refl_dtor = local_mp_scan_unique(text, text_size, "ChangeUnitReflection::dtor", LMP_SIG_REFL_DTOR);
    uint8_t *p_change_air = local_mp_scan_unique(text, text_size, "Unit::changeAircraft", LMP_SIG_UNIT_CHANGE_AIRCRAFT);
    uint8_t *p_blk_set = local_mp_scan_unique(text, text_size, "DataBlock::setFrom", LMP_SIG_DATABLOCK_SET_FROM);
    uint8_t *p_blk_dtor = local_mp_scan_unique(text, text_size, "DataBlock::~DataBlock", LMP_SIG_DATABLOCK_DTOR);
    uint8_t *p_blk_real = local_mp_scan_unique(text, text_size, "DataBlock::getReal", LMP_SIG_DATABLOCK_GET_REAL);
    uint8_t *p_bullets = local_mp_scan_unique(text, text_size, "BulletSetVec::assign", LMP_SIG_BULLET_VEC_ASSIGN);
    uint8_t *p_decals = local_mp_scan_unique(text, text_size, "GameSaveData::getDecalsBlk", LMP_SIG_GET_DECALS_BLK);
    uint8_t *p_attach = local_mp_scan_unique(text, text_size, "GameSaveData::getAttachablesBlk", LMP_SIG_GET_ATTACHABLES_BLK);
    uint8_t *p_hash = local_mp_scan_unique(text, text_size, "str_hash_fnv1", LMP_SIG_STR_HASH_FNV1);
    uint8_t *p_nm_add = local_mp_scan_unique(text, text_size, "OAHashNameMap::addNameId", LMP_SIG_NAMEMAP_ADD_NAME_ID);
    uint8_t *p_crew = local_mp_scan_unique(text, text_size, "UnitCrewSkills::initFromSave", LMP_SIG_CREW_SKILLS_INIT);

    if (!p_sem_send || !p_refl_ctor || !p_refl_dtor || !p_change_air || !p_blk_set || !p_blk_dtor ||
        !p_blk_real || !p_bullets || !p_decals || !p_attach || !p_hash || !p_nm_add || !p_crew)
        return 0;

    fn_refl_ctor = (ReflCtorFn)p_refl_ctor;
    fn_refl_dtor = (ReflDtorFn)p_refl_dtor;
    fn_unit_change_aircraft = (UnitChangeAircraftFn)p_change_air;
    fn_datablock_set_from = (DataBlockSetFromFn)p_blk_set;
    fn_datablock_dtor = (DataBlockDtorFn)p_blk_dtor;
    fn_datablock_get_real = (DataBlockGetRealFn)p_blk_real;
    fn_bullet_vec_assign = (BulletSetVecAssignFn)p_bullets;
    fn_get_decals_blk = (GetDecalsBlkFn)p_decals;
    fn_get_attachables_blk = (GetAttachablesBlkFn)p_attach;
    fn_str_hash = (StrHashFnv1Fn)p_hash;
    fn_namemap_add = (NameMapAddNameIdFn)p_nm_add;
    fn_crew_skills_init = (CrewSkillsInitFn)p_crew;

    if (MH_CreateHook(p_sem_send, (void *)&hook_sem_change_aircraft_send, (void **)&orig_sem_send) != MH_OK ||
        MH_EnableHook(p_sem_send) != MH_OK) {
        log_line("local_mp: failed to install SemChangeAircraftRequest::send hook");
        return 0;
    }
    return 1;
}
