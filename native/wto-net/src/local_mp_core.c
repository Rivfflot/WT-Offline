/*
 * Core signature scanner, RIP-relative address resolver, Dagor allocator helpers,
 * and engine global discovery for the LocalMP in-process host bridge.
 */
#include "hooks.h"
#include "hook_config.h"
#include "local_mp_internal.h"
#include "local_mp_offsets.h"

#include <string.h>

typedef void *(__fastcall *DagorMemAllocFn)(void *alloc_self, size_t size);
typedef void (__fastcall *DagorMemFreeFn)(void *alloc_self, void *ptr);

uint8_t **g_local_mp_multiplayer;
uint8_t **g_local_mp_app;
uint8_t **g_local_mp_mplayer;
uint8_t **g_local_mp_hero;
uint8_t *g_local_mp_mission_settings;
void ***g_local_mp_stdmem;
uint8_t ***g_local_mp_player_table;
uint32_t *g_local_mp_player_count;

LmpGetPlayerCountryFn g_lmp_get_player_country;
LmpSetPlayerGuiStateFn g_lmp_set_player_gui_state;
LmpAircraftChangeResultFn g_lmp_aircraft_change_result;
LmpGetUnitByEidFn g_lmp_get_unit_by_eid;
LmpSetOwningMPlayerFn g_lmp_set_owning_mplayer;
LmpDataBlockGetStrFn g_lmp_datablock_get_str;

static int hex_nibble(char c)
{
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

static size_t parse_pattern(const char *spec, uint8_t *bytes, uint8_t *mask, size_t cap)
{
    size_t n = 0;
    const char *p = spec;
    while (*p != '\0') {
        while (*p == ' ') p++;
        if (*p == '\0') break;
        if (n >= cap) return 0;
        if (p[0] == '?' && p[1] == '?') {
            bytes[n] = 0;
            mask[n] = 0;
            p += 2;
        } else {
            int hi = hex_nibble(p[0]);
            int lo = hex_nibble(p[1]);
            if (hi < 0 || lo < 0) return 0;
            bytes[n] = (uint8_t)((hi << 4) | lo);
            mask[n] = 1;
            p += 2;
        }
        n++;
    }
    return n;
}

uint8_t *local_mp_scan_unique(const uint8_t *base, size_t size, const char *name, const char *spec)
{
    uint8_t pat[192];
    uint8_t mask[192];
    size_t len = parse_pattern(spec, pat, mask, sizeof(pat));
    uint8_t *hit = NULL;
    size_t i, j;

    if (len == 0 || size < len) {
        log_line("local_mp: invalid pattern for %s", name);
        return NULL;
    }
    for (i = 0; i <= size - len; i++) {
        for (j = 0; j < len; j++) {
            if (mask[j] && base[i + j] != pat[j])
                break;
        }
        if (j == len) {
            if (hit != NULL) {
                log_line("local_mp: ambiguous signature for %s", name);
                return NULL;
            }
            hit = (uint8_t *)(base + i);
        }
    }
    if (hit == NULL)
        log_line("local_mp: signature not found for %s", name);
    return hit;
}

void *local_mp_resolve_rip(const uint8_t *insn, size_t disp_off, size_t insn_len)
{
    int32_t disp = 0;
    memcpy(&disp, insn + disp_off, sizeof(disp));
    return (void *)(insn + insn_len + (intptr_t)disp);
}

int local_mp_is_host(void)
{
    uint8_t *mp = g_local_mp_multiplayer ? *g_local_mp_multiplayer : NULL;
    return mp != NULL &&
           mp[LMP_MP_MGR_OFF_IS_HOST] == 1 &&
           mp[LMP_MP_MGR_OFF_IS_LOCAL_MP] == 1;
}

int local_mp_is_local_mplayer(const uint8_t *mp)
{
    uint8_t *local_mp = g_local_mp_mplayer ? *g_local_mp_mplayer : NULL;
    if (mp == NULL)
        return 0;
    return mp == local_mp || mp[LMP_MP_OFF_PID] == 0;
}

uint8_t *local_mp_econ_state(void)
{
    uint8_t *app = g_local_mp_app ? *g_local_mp_app : NULL;
    uint8_t *holder = app ? *(uint8_t **)(app + LMP_APP_OFF_ECON_HOLDER) : NULL;
    return holder ? *(uint8_t **)(holder + LMP_ECON_HOLDER_OFF_STATE) : NULL;
}

uint8_t *local_mp_find_mplayer(int64_t user_id, uint8_t pid)
{
    uint8_t **table = g_local_mp_player_table ? *g_local_mp_player_table : NULL;
    uint32_t count = g_local_mp_player_count ? *g_local_mp_player_count : 0;
    uint32_t i;

    if (table == NULL || count == 0)
        return NULL;
    if (user_id != -1 && user_id != 0) {
        for (i = 0; i < count; i++) {
            uint8_t *mp = table[i];
            if (mp != NULL && *(int64_t *)(mp + LMP_MP_OFF_USER_ID) == user_id)
                return mp;
        }
    }
    if (pid != 0xffu) {
        uint32_t slot = (pid == 0xfau) ? 0u : (uint32_t)pid;
        if (slot < count && table[slot] != NULL)
            return table[slot];
    }
    return NULL;
}

void *local_mp_mem_alloc(size_t size)
{
    void **mem = g_local_mp_stdmem ? *g_local_mp_stdmem : NULL;
    void **vtable;

    if (size == 0 || mem == NULL || *mem == NULL)
        return NULL;
    vtable = (void **)(*mem);
    return ((DagorMemAllocFn)vtable[3])(mem, size);
}

void local_mp_mem_free(void *ptr)
{
    void **mem = g_local_mp_stdmem ? *g_local_mp_stdmem : NULL;
    void **vtable;

    if (ptr == NULL || mem == NULL || *mem == NULL)
        return;
    vtable = (void **)(*mem);
    ((DagorMemFreeFn)vtable[8])(mem, ptr);
}

char *local_mp_strdup(const char *s)
{
    size_t len;
    char *copy;

    if (s == NULL || s[0] == '\0')
        return NULL;
    len = strlen(s) + 1;
    copy = (char *)local_mp_mem_alloc(len);
    if (copy != NULL)
        memcpy(copy, s, len);
    return copy;
}

const char *local_mp_unit_name(const uint8_t *unit)
{
    const uint8_t *uinfo;
    const char *name;

    if (unit == NULL)
        return NULL;
    uinfo = *(const uint8_t *const *)(unit + LMP_UNIT_OFF_INFO);
    if (uinfo == NULL)
        return NULL;
    name = *(const char *const *)(uinfo + LMP_UNIT_INFO_OFF_NAME);
    return (name != NULL && name[0] != '\0') ? name : NULL;
}

static int find_exe_text_section(const uint8_t **out_base, size_t *out_size)
{
    const uint8_t *mod = (const uint8_t *)GetModuleHandleW(NULL);
    const IMAGE_DOS_HEADER *dos;
    const IMAGE_NT_HEADERS64 *nt;
    const IMAGE_SECTION_HEADER *sec;
    WORD i;

    if (mod == NULL) return 0;
    dos = (const IMAGE_DOS_HEADER *)mod;
    if (dos->e_magic != IMAGE_DOS_SIGNATURE) return 0;
    nt = (const IMAGE_NT_HEADERS64 *)(mod + dos->e_lfanew);
    if (nt->Signature != IMAGE_NT_SIGNATURE) return 0;
    sec = IMAGE_FIRST_SECTION(nt);
    for (i = 0; i < nt->FileHeader.NumberOfSections; i++, sec++) {
        if (memcmp(sec->Name, ".text\0\0\0", 8) == 0) {
            *out_base = mod + sec->VirtualAddress;
            *out_size = sec->Misc.VirtualSize;
            return 1;
        }
    }
    return 0;
}

static int verify_core_rip_opcodes(
    const uint8_t *p_refl_dtor,
    const uint8_t *p_sq_country,
    const uint8_t *p_get_country
)
{
    return p_refl_dtor[0x8b] == 0x48 && p_refl_dtor[0x8c] == 0x8b && p_refl_dtor[0x8d] == 0x0d &&
           p_sq_country[0x1c] == 0x48 && p_sq_country[0x1d] == 0x8d && p_sq_country[0x1e] == 0x0d &&
           p_get_country[0x2e] == 0x44 && p_get_country[0x2f] == 0x3b && p_get_country[0x30] == 0x15 &&
           p_get_country[0x37] == 0x4c && p_get_country[0x38] == 0x8b && p_get_country[0x39] == 0x1d;
}

void install_local_mp_hooks(void)
{
    const uint8_t *text = NULL;
    size_t text_size = 0;
    uint8_t *p_disabled_mask, *p_do_respawn, *p_get_country, *p_sq_country, *p_blk_str;
    uint8_t *p_refl_dtor, *p_change_res, *p_set_gui, *p_unit_eid, *p_set_owner, *p_ground_dead;

    if (!find_exe_text_section(&text, &text_size)) {
        log_line("local_mp: executable .text section not found, skipping");
        return;
    }

    p_disabled_mask = local_mp_scan_unique(text, text_size, "getDisabledSlotsMask", LMP_SIG_DISABLED_SLOTS_MASK);
    p_do_respawn = local_mp_scan_unique(text, text_size, "doRespawnPlayer", LMP_SIG_DO_RESPAWN_PLAYER);
    p_get_country = local_mp_scan_unique(text, text_size, "MissionSettings::getPlayerCountry", LMP_SIG_GET_PLAYER_COUNTRY);
    p_sq_country = local_mp_scan_unique(text, text_size, "sq_get_local_player_country", LMP_SIG_SQ_LOCAL_COUNTRY);
    p_refl_dtor = local_mp_scan_unique(text, text_size, "ChangeUnitReflection::dtor", LMP_SIG_REFL_DTOR);
    p_change_res = local_mp_scan_unique(text, text_size, "aircraftChangeResultFromHost", LMP_SIG_AIRCRAFT_CHANGE_RESULT);
    p_set_gui = local_mp_scan_unique(text, text_size, "setPlayerGuiState", LMP_SIG_SET_PLAYER_GUI_STATE);
    p_unit_eid = local_mp_scan_unique(text, text_size, "getUnitByEid", LMP_SIG_GET_UNIT_BY_EID);
    p_set_owner = local_mp_scan_unique(text, text_size, "Unit::setOwningMPlayer", LMP_SIG_SET_OWNING_MPLAYER);
    p_ground_dead = local_mp_scan_unique(text, text_size, "IGroundModel::onBecameDead", LMP_SIG_IGROUND_ON_DEAD);
    p_blk_str = local_mp_scan_unique(text, text_size, "DataBlock::getStr", LMP_SIG_DATABLOCK_GET_STR);

    if (!p_disabled_mask || !p_do_respawn || !p_get_country || !p_sq_country || !p_refl_dtor ||
        !p_change_res || !p_set_gui || !p_unit_eid || !p_set_owner || !p_ground_dead || !p_blk_str ||
        !verify_core_rip_opcodes(p_refl_dtor, p_sq_country, p_get_country)) {
        log_line("local_mp: core signatures or RIP layout unavailable, LocalMP bridge disabled");
        return;
    }

    g_local_mp_multiplayer = (uint8_t **)local_mp_resolve_rip(p_disabled_mask + 0x02, 3, 8);
    g_local_mp_app = (uint8_t **)local_mp_resolve_rip(p_disabled_mask + 0x0c, 3, 7);
    g_local_mp_mplayer = (uint8_t **)local_mp_resolve_rip(p_disabled_mask + 0x1f, 3, 7);
    g_local_mp_hero = (uint8_t **)local_mp_resolve_rip(p_do_respawn + 0x7d, 3, 7);
    g_local_mp_mission_settings = (uint8_t *)local_mp_resolve_rip(p_sq_country + 0x1c, 3, 7);
    g_local_mp_stdmem = (void ***)local_mp_resolve_rip(p_refl_dtor + 0x8b, 3, 7);
    g_local_mp_player_count = (uint32_t *)local_mp_resolve_rip(p_get_country + 0x2e, 3, 7);
    g_local_mp_player_table = (uint8_t ***)local_mp_resolve_rip(p_get_country + 0x37, 3, 7);

    g_lmp_get_player_country = (LmpGetPlayerCountryFn)p_get_country;
    g_lmp_set_player_gui_state = (LmpSetPlayerGuiStateFn)p_set_gui;
    g_lmp_aircraft_change_result = (LmpAircraftChangeResultFn)p_change_res;
    g_lmp_get_unit_by_eid = (LmpGetUnitByEidFn)p_unit_eid;
    g_lmp_set_owning_mplayer = (LmpSetOwningMPlayerFn)p_set_owner;
    g_lmp_datablock_get_str = (LmpDataBlockGetStrFn)p_blk_str;

    if (!install_local_mp_player_hooks(text, text_size, p_do_respawn) ||
        !install_local_mp_loadout_hooks(text, text_size) ||
        !install_local_mp_action_hooks(text, text_size) ||
        !install_local_mp_award_hooks(text, text_size, p_ground_dead) ||
        !install_local_mp_kill_hooks(text, text_size, p_ground_dead) ||
        !install_local_mp_event_hooks(text, text_size) ||
        !install_local_mp_score_reader(text, text_size) ||
        !install_local_mp_nuke_hooks(text, text_size) ||
        !install_local_mp_support_hooks(text, text_size)) {
        log_line("local_mp: one or more LocalMP subsystem hooks failed to initialize");
        return;
    }
    log_line("local_mp: all LocalMP host subsystems installed");
}
