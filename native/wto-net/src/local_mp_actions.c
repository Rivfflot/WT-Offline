/*
 * LocalMP multi-nation team country lists (`team1_countries` / `team2_countries`),
 * MPChat / MPChatHost initialization, UCAV recon drone bridge, and active-player count
 * bridge for CTA ticket bleed rules.
 */
#include "hooks.h"
#include "hook_config.h"
#include "local_mp_internal.h"
#include "local_mp_offsets.h"

#include "MinHook.h"

#include <string.h>

#define MAX_TEAM_COUNTRIES 16u

typedef uint8_t (__fastcall *MpConstructLocalFn)(uint8_t *mp, void *mis, void *chat_settings);
typedef void (__fastcall *MpInitChatFn)(uint8_t *mp, void *chat_settings);
typedef void *(__fastcall *DagmemAllocFn)(size_t size);
typedef int64_t (__fastcall *UcavLaunchFn)(void *a1, void *a2, void *a3, void *a4);
typedef int32_t (__fastcall *CountActivePlayersFn)(int32_t team, uint8_t include_connecting);

static MpConstructLocalFn orig_mp_construct_local;
static MpInitChatFn fn_mp_init_chat;
static DagmemAllocFn fn_dagmem_alloc;
static UcavLaunchFn orig_ucav_launch;
static CountActivePlayersFn orig_count_active_players;

static void clear_team_country_tab(uint8_t *tab)
{
    char **data = *(char ***)(tab + LMP_TAB_OFF_DATA);
    uint32_t count = *(uint32_t *)(tab + LMP_TAB_OFF_COUNT);
    uint32_t i;

    if (data != NULL) {
        for (i = 0; i < count; i++)
            local_mp_mem_free(data[i]);
        local_mp_mem_free(data);
    }
    *(char ***)(tab + LMP_TAB_OFF_DATA) = NULL;
    *(void **)(tab + LMP_TAB_OFF_ALLOC) = g_local_mp_stdmem ? *g_local_mp_stdmem : NULL;
    *(uint32_t *)(tab + LMP_TAB_OFF_COUNT) = 0;
    *(uint32_t *)(tab + LMP_TAB_OFF_CAPACITY) = 0;
}

static void populate_team_country_tab(uint8_t *tab, const char *csv)
{
    char tokens[MAX_TEAM_COUNTRIES][32];
    uint32_t count = 0;
    const char *p = csv;
    char **arr;
    uint32_t i;

    clear_team_country_tab(tab);
    if (p == NULL || *p == '\0' || g_local_mp_stdmem == NULL || *g_local_mp_stdmem == NULL)
        return;

    while (*p != '\0' && count < MAX_TEAM_COUNTRIES) {
        const char *sep = strchr(p, ';');
        size_t len = sep ? (size_t)(sep - p) : strlen(p);
        if (len > 0 && len < sizeof(tokens[0])) {
            memcpy(tokens[count], p, len);
            tokens[count][len] = '\0';
            count++;
        }
        if (sep == NULL)
            break;
        p = sep + 1;
    }
    if (count == 0)
        return;

    arr = (char **)local_mp_mem_alloc((size_t)count * sizeof(char *));
    if (arr == NULL)
        return;
    for (i = 0; i < count; i++)
        arr[i] = local_mp_strdup(tokens[i]);

    *(char ***)(tab + LMP_TAB_OFF_DATA) = arr;
    *(void **)(tab + LMP_TAB_OFF_ALLOC) = *g_local_mp_stdmem;
    *(uint32_t *)(tab + LMP_TAB_OFF_COUNT) = count;
    *(uint32_t *)(tab + LMP_TAB_OFF_CAPACITY) = count;
}

static void apply_custom_bot_team_countries(uint8_t *mp)
{
    const void *bots_blk;
    const char *team_a;
    const char *team_b;

    if (g_local_mp_mission_settings == NULL || g_lmp_datablock_get_str == NULL)
        return;
    bots_blk = g_local_mp_mission_settings + LMP_MIS_OFF_CUSTOM_BOTS;
    team_a = g_lmp_datablock_get_str(bots_blk, "wtoTeamACountries", "");
    team_b = g_lmp_datablock_get_str(bots_blk, "wtoTeamBCountries", "");
    if (team_a != NULL && team_a[0] != '\0')
        populate_team_country_tab(mp + LMP_MP_MGR_OFF_TEAM1_COUNTRIES, team_a);
    if (team_b != NULL && team_b[0] != '\0')
        populate_team_country_tab(mp + LMP_MP_MGR_OFF_TEAM2_COUNTRIES, team_b);
}

static uint8_t __fastcall hook_mp_construct_local(uint8_t *mp, void *mis, void *chat_settings)
{
    uint8_t ok = orig_mp_construct_local(mp, mis, chat_settings);
    if (!ok || mp == NULL)
        return ok;
    apply_custom_bot_team_countries(mp);
    if (chat_settings != NULL && fn_mp_init_chat != NULL &&
        *(void **)(mp + LMP_MP_MGR_OFF_MP_CHAT) == NULL) {
        fn_mp_init_chat(mp, chat_settings);
    }
    if (fn_dagmem_alloc != NULL && *(void **)(mp + LMP_MP_MGR_OFF_CHAT_HOST) == NULL) {
        void **chat_host = (void **)fn_dagmem_alloc(2u * sizeof(void *));
        if (chat_host != NULL) {
            chat_host[0] = mp;
            chat_host[1] = NULL;
            *(void **)(mp + LMP_MP_MGR_OFF_CHAT_HOST) = chat_host;
        }
    }
    log_line("local_mp: initialized multi-nation bot teams and MPChat for LocalMP");
    return ok;
}

static int64_t __fastcall hook_ucav_launch(void *a1, void *a2, void *a3, void *a4)
{
    int64_t res;

    if (!local_mp_is_host())
        return orig_ucav_launch(a1, a2, a3, a4);

    (*g_local_mp_multiplayer)[LMP_MP_MGR_OFF_IS_HOST] = 0;
    res = orig_ucav_launch(a1, a2, a3, a4);
    if (*g_local_mp_multiplayer != NULL)
        (*g_local_mp_multiplayer)[LMP_MP_MGR_OFF_IS_HOST] = 1;
    return res;
}

static int is_unit_alive_for_tickets(uint32_t eid)
{
    uint8_t *unit;

    if (eid == 0 || g_lmp_get_unit_by_eid == NULL)
        return 0;
    unit = (uint8_t *)g_lmp_get_unit_by_eid(eid);
    if (unit == NULL || *(uint16_t *)(unit + LMP_UNIT_OFF_BAIL_STATE) != 0)
        return 0;
    if (*(uint32_t *)(unit + LMP_UNIT_OFF_ALIVE_STATE) == 0 &&
        *(uint16_t *)(unit + LMP_UNIT_OFF_TYPE) != LMP_UNIT_TYPE_HELICOPTER)
        return 0;
    return (*(uint32_t *)(unit + LMP_UNIT_OFF_DEAD_FLAGS) & LMP_UNIT_DEAD_FLAGS_MASK) == 0;
}

static int32_t __fastcall hook_count_active_players(int32_t team, uint8_t include_connecting)
{
    uint8_t **table;
    uint32_t count;
    uint32_t i;
    int32_t alive = 0;

    if (!local_mp_is_host())
        return orig_count_active_players(team, include_connecting);

    table = g_local_mp_player_table ? *g_local_mp_player_table : NULL;
    count = g_local_mp_player_count ? *g_local_mp_player_count : 0;
    if (table == NULL || count == 0)
        return orig_count_active_players(team, include_connecting);

    for (i = 0; i < count; i++) {
        uint8_t *mp = table[i];
        if (mp == NULL)
            continue;
        if ((*(uint32_t *)(mp + LMP_MP_OFF_FLAGS) & LMP_MP_FLAG_SPECTATOR_MASK) != 0)
            continue;
        if (team > 0 && mp[LMP_MP_OFF_TEAM] != (uint8_t)team)
            continue;
        if (is_unit_alive_for_tickets(*(uint32_t *)(mp + LMP_MP_OFF_UNIT_EID)) ||
            is_unit_alive_for_tickets(*(uint32_t *)(mp + LMP_MP_OFF_SUPPORT_UNIT_EID)))
            alive++;
    }
    return alive;
}

int install_local_mp_action_hooks(const uint8_t *text, size_t text_size)
{
    uint8_t *p_construct = local_mp_scan_unique(text, text_size, "Multiplayer::constructLocalMP", LMP_SIG_MP_CONSTRUCT_LOCAL);
    uint8_t *p_init_chat = local_mp_scan_unique(text, text_size, "Multiplayer::initMPChat", LMP_SIG_MP_INIT_CHAT);
    uint8_t *p_set_from = local_mp_scan_unique(text, text_size, "DataBlock::setFrom", LMP_SIG_DATABLOCK_SET_FROM);
    uint8_t *p_ucav = local_mp_scan_unique(text, text_size, "ucavLaunch", LMP_SIG_UCAV_LAUNCH);
    uint8_t *p_count_active = local_mp_scan_unique(text, text_size, "countActivePlayers", LMP_SIG_COUNT_ACTIVE_PLAYERS);

    if (!p_construct || !p_init_chat || !p_set_from || !p_ucav || !p_count_active)
        return 0;
    fn_mp_init_chat = (MpInitChatFn)p_init_chat;
    fn_dagmem_alloc = (DagmemAllocFn)local_mp_resolve_rip(p_set_from + 0x25, 1, 5);

    if (MH_CreateHook(p_construct, (void *)&hook_mp_construct_local, (void **)&orig_mp_construct_local) != MH_OK ||
        MH_EnableHook(p_construct) != MH_OK ||
        MH_CreateHook(p_ucav, (void *)&hook_ucav_launch, (void **)&orig_ucav_launch) != MH_OK ||
        MH_EnableHook(p_ucav) != MH_OK ||
        MH_CreateHook(p_count_active, (void *)&hook_count_active_players, (void **)&orig_count_active_players) != MH_OK ||
        MH_EnableHook(p_count_active) != MH_OK) {
        log_line("local_mp: failed to install action or active-player hooks");
        return 0;
    }
    return 1;
}
