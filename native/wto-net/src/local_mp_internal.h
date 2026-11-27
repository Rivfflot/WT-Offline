/*
 * Shared internal state, resolved engine pointers, and subsystem interfaces
 * for the LocalMP in-process host bridge.
 *
 * All addresses are resolved dynamically from masked .text signatures in
 * local_mp_offsets.h and every detour is gated on local_mp_is_host().
 */
#pragma once

#include <stddef.h>
#include <stdint.h>

#define LMP_MAX_UNIT_RATES 32u

typedef char *(__fastcall *LmpGetPlayerCountryFn)(uint8_t *mis, int32_t pid, char *buf, int32_t buf_size);
typedef void (__fastcall *LmpSetPlayerGuiStateFn)(int32_t player_id, int32_t state);
typedef void (__fastcall *LmpAircraftChangeResultFn)(void *econ_state, int32_t err_code);
typedef void *(__fastcall *LmpGetUnitByEidFn)(uint32_t eid);
typedef void (__fastcall *LmpSetOwningMPlayerFn)(void *unit, void *mplayer, uint8_t f1, uint8_t set_pid);
typedef const char *(__fastcall *LmpDataBlockGetStrFn)(const void *blk, const char *name, const char *def);

typedef struct LocalMpUnitRates {
    char unit_name[64];
    float wp_per_kill;
    float exp_mul;
    float battle_time_award;
    float ai_kill_k;
    float win_k;
} LocalMpUnitRates;

typedef struct LocalMpUnitRateEntry {
    LocalMpUnitRates rates;
    uint8_t spawned;
} LocalMpUnitRateEntry;

extern uint8_t **g_local_mp_multiplayer;
extern uint8_t **g_local_mp_app;
extern uint8_t **g_local_mp_mplayer;
extern uint8_t **g_local_mp_hero;
extern uint8_t *g_local_mp_mission_settings;
extern void ***g_local_mp_stdmem;
extern uint8_t ***g_local_mp_player_table;
extern uint32_t *g_local_mp_player_count;

extern LmpGetPlayerCountryFn g_lmp_get_player_country;
extern LmpSetPlayerGuiStateFn g_lmp_set_player_gui_state;
extern LmpAircraftChangeResultFn g_lmp_aircraft_change_result;
extern LmpGetUnitByEidFn g_lmp_get_unit_by_eid;
extern LmpSetOwningMPlayerFn g_lmp_set_owning_mplayer;
extern LmpDataBlockGetStrFn g_lmp_datablock_get_str;

uint8_t *local_mp_scan_unique(const uint8_t *base, size_t size, const char *name, const char *spec);
void *local_mp_resolve_rip(const uint8_t *insn, size_t disp_off, size_t insn_len);
int local_mp_is_host(void);
int local_mp_is_local_mplayer(const uint8_t *mp);
uint8_t *local_mp_econ_state(void);
uint8_t *local_mp_find_mplayer(int64_t user_id, uint8_t pid);
void *local_mp_mem_alloc(size_t size);
void local_mp_mem_free(void *ptr);
char *local_mp_strdup(const char *s);
const char *local_mp_unit_name(const uint8_t *unit);
const char *local_mp_active_player_unit_name(void);

/* Player state & slot tracking notifications shared with loadout module. */
void local_mp_players_queue_spawn(int32_t slot_id, int32_t spare_type, int is_silent);

/* SessionStatsNet ledger & HUD center-screen reward banner API. */
void local_mp_ledger_reset(void);
void local_mp_ledger_store_rates(const LocalMpUnitRates *rates);
void local_mp_ledger_activate_unit(const char *unit_name);
const LocalMpUnitRates *local_mp_ledger_rates_for_unit(const char *unit_name);
void local_mp_ledger_record_event(
    const char *unit_name,
    size_t bucket_off,
    int32_t count_inc,
    int32_t wp,
    int32_t exp,
    float score_delta
);
void local_mp_ledger_banner(
    uint32_t event_id,
    uint32_t msg_type,
    int32_t xp,
    int32_t wp,
    void *target_unit
);

/* Assist deduplication lifecycle shared between kill and event hooks. */
void local_mp_events_reset(void);
void local_mp_events_begin_death(const uint8_t *victim);

/* Shared MPlayer scoreboard helpers exposed by local_mp_kills.c. */
void local_mp_add_mplayer_score(uint8_t *mp, float delta, uint32_t event_id);
void local_mp_mark_mplayer_dirty(uint8_t *mp);
void local_mp_inc_mplayer_stat(uint8_t *mp, size_t off);

/* Subsystem hook installers invoked once from install_local_mp_hooks(). */
int install_local_mp_player_hooks(const uint8_t *text, size_t text_size, uint8_t *p_do_respawn);
int install_local_mp_loadout_hooks(const uint8_t *text, size_t text_size);
int install_local_mp_action_hooks(const uint8_t *text, size_t text_size);
int install_local_mp_ledger_hooks(const uint8_t *text, size_t text_size, uint8_t *p_ground_dead);
int install_local_mp_kill_hooks(const uint8_t *text, size_t text_size, uint8_t *p_ground_dead);
int install_local_mp_event_hooks(const uint8_t *text, size_t text_size);
