/*
 * Centralized struct offsets, RIP-relative displacements, and .text signatures
 * for the War Thunder 2.61.0.37 LocalMP in-process host bridge.
 */
#pragma once

#define LMP_GUI_STATE_PILOT_CONTROL     2
#define LMP_GUI_STATE_CA_SELECT         6
#define LMP_GUI_STATE_CA_READY          8

#define LMP_MISSION_STATUS_RUNNING      1
#define LMP_MISSION_STATUS_SUCCESS      2
#define LMP_MISSION_STATUS_FAIL         3
#define LMP_STATS_RESULT_IN_PROGRESS    0
#define LMP_STATS_RESULT_SUCCESS        1
#define LMP_STATS_RESULT_FAIL           2

#define LMP_EXP_EVENT_CAPTURE_ZONE      2u
#define LMP_EXP_EVENT_KILL              5u
#define LMP_EXP_EVENT_KILL_GROUND       6u
#define LMP_EXP_EVENT_ASSIST            9u
#define LMP_EXP_EVENT_CRITICAL_HIT      10u
#define LMP_EXP_EVENT_HIT               13u
#define LMP_EXP_EVENT_UNIT_DAMAGE       24u
#define LMP_EXP_EVENT_SEVERE_DAMAGE     35u
#define LMP_EXP_EVENT_KILL_HUMAN        39u
#define LMP_EXP_EVENT_COUNT             45u

/*
 * @anchor "localMP"
 * @anchor "get_local_player_country"
 * @anchor "mpDom1"
 * @anchor "mpHadAlivePlayers"
 * @anchor "guiscriptutils::is_crew_slot_was_ready_at_host"
 * @anchor "customBots"
 * @anchor "botDeviationLimits"
 * @anchor "Reflection: invalid object 0x%p"
 */
#define LMP_MP_MGR_OFF_IS_HOST          0x0060u
#define LMP_MP_MGR_OFF_IS_LOCAL_MP      0x0061u
#define LMP_MP_MGR_OFF_TEAM1_COUNTRIES  0x0150u
#define LMP_MP_MGR_OFF_TEAM2_COUNTRIES  0x0170u
#define LMP_MP_MGR_OFF_MP_CHAT          0x01f0u
#define LMP_MP_MGR_OFF_CHAT_HOST        0x01f8u
#define LMP_TAB_OFF_DATA                0x0000u
#define LMP_TAB_OFF_ALLOC               0x0008u
#define LMP_TAB_OFF_COUNT               0x0010u
#define LMP_TAB_OFF_CAPACITY            0x0014u
#define LMP_APP_OFF_SCORE_RULES         0x03e0u
#define LMP_SCORE_RULES_OFF_MSTATUS     0x00f0u
#define LMP_APP_OFF_ECON_HOLDER         0x03f0u
#define LMP_ECON_HOLDER_OFF_STATE       0x09a8u
#define LMP_MIS_OFF_AXIS_COUNTRY        0x00c8u
#define LMP_MIS_OFF_ALLIES_COUNTRY      0x00d0u
#define LMP_MIS_OFF_ARCADE_COUNTRY      0x01d0u
#define LMP_MIS_OFF_CUSTOM_BOTS         0x0718u
/* MissionSettings copy of the mission block customScoreParams (2.61.0.37 loader 0x12657a0 copies it at
 * 0x126d762); the client never reads it, local_mp_scores.c reads the local service's score table there. */
#define LMP_MIS_OFF_CUSTOM_SCORE_PARAMS 0x06d8u
#define LMP_MATCH_INFO_OFF_TEAM         0x0004u

/*
 * @anchor "set_aircraft_accepted_cb"
 */
#define LMP_ECON_OFF_CHANGE_REQ         0xf578u
#define LMP_REQ_OFF_BULLETS_BEGIN       0x0090u
#define LMP_REQ_OFF_BULLETS_END         0x0098u
#define LMP_REQ_OFF_RESP_BASE_ID        0x00b8u
#define LMP_REQ_OFF_SPARE_TYPE          0x00c0u
#define LMP_REQ_OFF_SLOT_ID             0x00e4u

/*
 * @anchor "get_mplayers_list"
 * @anchor "kills"
 * @anchor "teamKills"
 * @anchor "deaths"
 * @anchor "groundKills"
 * @anchor "humanKills"
 * @anchor "navalKills"
 * @anchor "aiKills"
 * @anchor "aiGroundKills"
 * @anchor "aiNavalKills"
 * @anchor "assists"
 * @anchor "captureZone"
 * @anchor "awardDamage"
 * @anchor "airSevereDamage"
 * @anchor "shipSevereDamage"
 */
#define LMP_MP_OFF_PID                  0x0008u
#define LMP_MP_OFF_USER_ID              0x00b8u
#define LMP_MP_OFF_FLAGS                0x01d8u
#define LMP_MP_OFF_TEAM                 0x0228u
#define LMP_MP_OFF_FALLBACK_SCORE       0x02d8u
#define LMP_MP_OFF_BROKEN_SLOTS_MASK    0x04d0u
#define LMP_MP_OFF_USED_SPARES_MASK     0x0520u
#define LMP_MP_OFF_GUI_STATE            0x0640u
#define LMP_MP_OFF_UNIT_EID             0x0850u
#define LMP_MP_OFF_SCORE                0x08f8u
#define LMP_MP_OFF_KILLS                0x09d8u
#define LMP_MP_OFF_TEAM_KILLS           0x09dau
#define LMP_MP_OFF_DEATHS               0x09dcu
#define LMP_MP_OFF_GROUND_KILLS         0x09deu
#define LMP_MP_OFF_HUMAN_KILLS          0x09e0u
#define LMP_MP_OFF_NAVAL_KILLS          0x09e2u
#define LMP_MP_OFF_AI_KILLS             0x09e4u
#define LMP_MP_OFF_AI_GROUND_KILLS      0x09e6u
#define LMP_MP_OFF_AI_NAVAL_KILLS       0x09e8u
#define LMP_MP_OFF_ASSISTS              0x09ecu
#define LMP_MP_OFF_CAPTURE_ZONE         0x09eeu
#define LMP_MP_OFF_AWARD_DAMAGE         0x0a00u
#define LMP_MP_OFF_AIR_SEVERE_DMG       0x0a06u
#define LMP_MP_OFF_SHIP_SEVERE_DMG      0x0a08u
#define LMP_MP_OFF_STAT_DIRTY           0x0a10u
#define LMP_MP_OFF_STAT_PAYLOAD         0x0a30u
/* missionSupportUnitRef: cached unit pointer and entity id (set 0x59da3c..0x59da47, ctor 0x5ad57b). */
#define LMP_MP_OFF_SUPPORT_UNIT_PTR     0x0b50u
#define LMP_MP_OFF_SUPPORT_UNIT_EID     0x0b58u
#define LMP_MP_OFF_RESP_BASE_ID         0x0bd8u
#define LMP_MP_OFF_SPAWN_DELAY_A        0x0bf4u
#define LMP_MP_OFF_SPAWN_DELAY_B        0x0bf8u
#define LMP_MP_OFF_SPAWN_POS_X          0x0bfcu
#define LMP_MP_OFF_SPAWN_POS_Y          0x0c00u
#define LMP_MP_OFF_SPAWN_POS_Z          0x0c04u

/*
 * @anchor "unit__playerId"
 * @anchor "setMyPlayer uid:%i eid:%08x ptr:%p pid:%d (saved pid:%d)"
 * @anchor "IGroundModel__onBecameDead"
 */
#define LMP_UNIT_OFF_TYPE               0x008cu
#define LMP_UNIT_OFF_SEVERE_IDX         0x06b0u
#define LMP_UNIT_OFF_SEVERE_PID         0x06d0u
#define LMP_UNIT_OFF_SEVERE_UID         0x0708u
#define LMP_UNIT_OFF_MPLAYER            0x0f98u
/* Unit type at +0x8c (the stock scoreboard counters split kills by it, see local_mp_kills.c). */
#define LMP_UNIT_TYPE_AIRCRAFT          0x0000u
#define LMP_UNIT_TYPE_SHIP              0x0005u
#define LMP_UNIT_TYPE_HELICOPTER        0x000du
#define LMP_UNIT_TYPE_HUMAN             0x000eu
#define LMP_UNIT_OFF_ARMY               0x1010u
#define LMP_UNIT_OFF_PID                0x1018u
#define LMP_UNIT_OFF_INFO               0x1020u
#define LMP_UNIT_INFO_OFF_NAME          0x0010u
/* Unit info expClass string; addScoreMessage reads it for the "expClass" field (2.61.0.37 0x189bb20). */
#define LMP_UNIT_INFO_OFF_EXP_CLASS     0x0038u
#define LMP_UNIT_OFF_CREW_SKILLS        0x10a8u
#define LMP_UNIT_VTF_CHOOSE_OFFENDER    0x0498u
#define LMP_UNIT_OFF_SKIP_KILL          0x3058u
#define LMP_IGM_OFF_OFFENDERS_PTR       0x17c0u
#define LMP_IGM_OFF_OFFENDERS_CNT       0x17d0u
#define LMP_IGM_OFF_KILLER_PID          0x1a08u
#define LMP_IGM_OFF_KILLER_ARMY         0x1a04u
#define LMP_IGM_OFF_KILLER_UID          0x1a40u
#define LMP_IGM_OFF_DEAD_SILENT         0x1c19u
#define LMP_IGM_OFF_ALREADY_DEAD        0x2101u
#define LMP_IGM_OFF_BAILOUT_DEAD        0x3888u
#define LMP_OFFENDER_STRIDE             0x0160u
#define LMP_OFFENDER_OFF_ARMY           0x001cu
#define LMP_OFFENDER_OFF_PID            0x0020u
#define LMP_OFFENDER_OFF_UID            0x0058u
#define LMP_OFFENDER_OFF_ASSIST_SENT    0x0148u

/*
 * @anchor "defaultDecals"
 * @anchor "slaveAttachables"
 * @anchor "bulletsWeapon%i"
 */
#define LMP_REFL_SIZE                   0x0200u
#define LMP_REFL_OFF_UNIT_NAME          0x0050u
#define LMP_REFL_OFF_WEAPON_NAME        0x0058u
#define LMP_REFL_OFF_SKIN_NAME          0x0060u
#define LMP_REFL_OFF_CUSTOM_SKIN        0x0068u
#define LMP_REFL_OFF_DECALS_BLK         0x0070u
#define LMP_REFL_OFF_ATTACHABLES_BLK    0x0090u
#define LMP_REFL_OFF_CUSTOM_PRESET_BLK  0x00b0u
#define LMP_REFL_OFF_FLAGS              0x00d0u
#define LMP_REFL_OFF_FUEL               0x00d8u
#define LMP_REFL_OFF_GUN_CONVERGENCE    0x00dcu
#define LMP_REFL_OFF_VERT_TARGETING     0x00e0u
#define LMP_REFL_OFF_BOMB_FUSE          0x00e4u
#define LMP_REFL_OFF_ENABLED_MODS       0x00f0u
#define LMP_REFL_OFF_DISABLED_MODS      0x0140u
#define LMP_REFL_OFF_BULLETS_VEC        0x0190u

/*
 * GameSaveData::addScoreMessage (2.61.0.37 0x189a8e0, LMP_SIG_HUD_ADD_SCORE_MSG) builds the
 * "InBattleReward" HUD script event. local_mp_awards.c resolves the DataBlock helpers and the
 * HUD event queue from these call sites in it instead of scanning each helper separately
 * (DataBlock::setStr and the queue function have byte-identical twins elsewhere in .text).
 *   +0x10bc call DataBlock::DataBlock          (0x3093000)
 *   +0x1154 call DataBlock set string          (0x3094950, name, const char *)
 *   +0x116f call DataBlock make-owned          (0x30998c0), called while +0x14 != -1
 *   +0x1188 call DataBlock set int             (0x3095130, name, const int *)
 *   +0x155b add rcx, imm32                     (GameSaveData HUD event queue offset, 0xae8)
 *   +0x1571 call HUD script event queue        (0x1804900, queue, event name, const DataBlock *)
 *   +0x15b0 call DataBlock::~DataBlock         (0x3093a60)
 * The DataBlock object is 0x20 bytes (constructor 0x3093000 writes +0x00..+0x1f).
 *
 * @anchor "GameSaveData::addScoreMessage - bad messageType received %d"
 * @anchor "InBattleReward"
 */
#define LMP_SCORE_MSG_CALL_BLK_CTOR     0x10bcu
#define LMP_SCORE_MSG_CALL_BLK_SET_STR  0x1154u
#define LMP_SCORE_MSG_CALL_BLK_TO_OWNED 0x116fu
#define LMP_SCORE_MSG_CALL_BLK_SET_INT  0x1188u
#define LMP_SCORE_MSG_ADD_HUD_QUEUE     0x155bu
#define LMP_SCORE_MSG_CALL_HUD_NOTIFY   0x1571u
#define LMP_SCORE_MSG_CALL_BLK_DTOR     0x15b0u
#define LMP_BLK_SIZE                    0x0020u
#define LMP_BLK_OFF_OWNED_STATE         0x0014u

/* @rip_check LMP_SIG_DISABLED_SLOTS_MASK + 0x02 : 48 83 3d */
/* @rip_check LMP_SIG_DISABLED_SLOTS_MASK + 0x0c : 48 8b 0d */
/* @rip_check LMP_SIG_DISABLED_SLOTS_MASK + 0x1f : 48 8b 0d */
/* @rip_check LMP_SIG_DO_RESPAWN_PLAYER + 0x7d : 48 8b 15 */
/* @rip_check LMP_SIG_SQ_LOCAL_COUNTRY + 0x1c : 48 8d 0d */
/* @rip_check LMP_SIG_REFL_DTOR + 0x8b : 48 8b 0d */
/* @rip_check LMP_SIG_GET_PLAYER_COUNTRY + 0x2e : 44 3b 15 */
/* @rip_check LMP_SIG_GET_PLAYER_COUNTRY + 0x37 : 4c 8b 1d */
/* @rip_check LMP_SIG_IGROUND_ON_DEAD + 0xa19 : 48 8b 0d */
/* @rip_check LMP_SIG_DATABLOCK_SET_FROM + 0x25 : e8 */
/* @rip_check LMP_SIG_CALLER_CAPTURE_ZONE + 0x6b : e8 */
/* @rip_check LMP_SIG_CALLER_HIT_CRIT + 0x59 : e8 */
/* @rip_check LMP_SIG_CALLER_SEVERE_DMG + 0x2f : e8 */
/* @rip_check LMP_SIG_CALLER_NAVAL_DMG + 0x67 : e8 */
/* @rip_check LMP_SIG_HUD_ADD_SCORE_MSG + 0x10bc : e8 */
/* @rip_check LMP_SIG_HUD_ADD_SCORE_MSG + 0x1154 : e8 */
/* @rip_check LMP_SIG_HUD_ADD_SCORE_MSG + 0x116f : e8 */
/* @rip_check LMP_SIG_HUD_ADD_SCORE_MSG + 0x1188 : e8 */
/* @rip_check LMP_SIG_HUD_ADD_SCORE_MSG + 0x155b : 48 81 c1 */
/* @rip_check LMP_SIG_HUD_ADD_SCORE_MSG + 0x1571 : e8 */
/* @rip_check LMP_SIG_HUD_ADD_SCORE_MSG + 0x15b0 : e8 */

#define LMP_SIG_DISABLED_SLOTS_MASK "31 c0 48 83 3d ?? ?? ?? ?? 00 74 ?? 48 8b 0d ?? ?? ?? ?? 0f b6 89 f3 00 00 00 f6 c1 01 74 ?? 48 8b 0d ?? ?? ?? ?? 48 85 c9 74 ?? 8b 81 a0 04 00 00 0b 81 d0 04 00 00 c3"
#define LMP_SIG_DO_RESPAWN_PLAYER "56 57 53 48 81 ec 40 01 00 00 44 0f 29 84 24 30 01 00 00 0f 29 bc 24 20 01 00 00 0f 29 b4 24 10 01 00 00 48 8b 91 e0 03 00 00 48 c7 c0 ff ff ff ff 48 85 d2 0f 84 ?? ?? ?? ?? 8b 92 f0 00 00 00 83 fa 01 0f 85 ?? ?? ?? ?? f3 0f 10 81 e4 06 00 00 0f 57 c9 0f 2e c1 0f 83 ?? ?? ?? ?? 4c 8b 05 ?? ?? ?? ?? 40 b6 01 4d 85 c0 0f 84 ?? ?? ?? ?? f6 05 ?? ?? ?? ?? 04 0f 84 ?? ?? ?? ?? 48 8b 15 ?? ?? ?? ?? 48 85 d2 0f 84 ?? ?? ?? ??"
#define LMP_SIG_SEM_CHANGE_AIRCRAFT_SEND "41 57 41 56 41 55 41 54 56 57 55 53 48 81 ec f8 01 00 00 44 0f 29 84 24 e0 01 00 00 0f 29 bc 24 d0 01 00 00 0f 29 b4 24 c0 01 00 00 4c 89 cf 4c 89 c3 49 89 d7 48 89 ce 8b 05 ?? ?? ?? ?? 65 48 8b 0c 25 58 00 00 00"
#define LMP_SIG_GUI_STATE_UPDATE "56 57 48 83 ec 48 48 89 ce f3 0f 10 41 08 f3 0f 58 c1 f3 0f 11 41 08 f3 0f 10 51 10 0f 57 c0 0f 2e c2 73 ?? f3 0f 5c d1 f3 0f 11 56 10 48 8b 0d ?? ?? ?? ?? b0 01 0f 2e 81 e4 06 00 00 76 ??"
#define LMP_SIG_MPLAYER_INIT_MATCHING "41 56 56 57 55 53 48 81 ec e0 00 00 00 48 89 d7 48 89 ce 48 89 91 90 0c 00 00 48 8d 8c 24 88 00 00 00 0f 57 c0 0f 11 84 24 b8 00 00 00 0f 11 84 24 a8 00 00 00 0f 11 84 24 98 00 00 00"
#define LMP_SIG_GET_PLAYER_COUNTRY "56 48 83 ec 40 4c 89 c0 4c 8b 05 ?? ?? ?? ?? 4d 85 c0 0f 84 ?? ?? ?? ?? 45 31 d2 41 80 78 61 00 44 0f 44 d2 81 fa fa 00 00 00 44 0f 45 d2 44 3b 15 ?? ?? ?? ?? 73 ?? 4c 8b 1d ?? ?? ?? ??"
#define LMP_SIG_SQ_LOCAL_COUNTRY "41 56 56 57 53 48 83 ec 68 48 89 ce 48 8b 05 ?? ?? ?? ?? 48 85 c0 74 ?? 0f b6 50 08 48 8d 0d ?? ?? ?? ?? 4c 8d 44 24 20 41 b9 40 00 00 00 e8 ?? ?? ?? ?? 48 89 c7"
#define LMP_SIG_REFL_CTOR "56 48 83 ec 50 0f 29 74 24 40 48 89 ce 66 c7 41 08 ff ff c7 41 0c ff ff ff ff 0f 57 f6 0f 11 71 10 c7 41 20 44 4e 45 54 0f 11 71 28 0f 11 71 38"
#define LMP_SIG_REFL_DTOR "56 57 53 48 83 ec 40 48 89 ce 48 8d 05 ?? ?? ?? ?? 48 89 01 48 8b 89 b0 01 00 00 48 85 c9 74 ?? e8 ?? ?? ?? ?? 48 8b be 90 01 00 00 48 8b 9e 98 01 00 00 48 39 df"
#define LMP_SIG_UNIT_CHANGE_AIRCRAFT "41 57 41 56 56 57 55 53 48 81 ec 88 00 00 00 48 89 ce 8b 81 90 00 00 00 a8 10 75 ?? 80 be 1a 0f 00 00 00 75 ?? 48 8b 05 ?? ?? ?? ?? 0f b6 80 f3 00 00 00 0f b6 0d ?? ?? ?? ?? 08 c8 a8 01 74 ??"
#define LMP_SIG_AIRCRAFT_CHANGE_RESULT "41 57 41 56 56 57 53 48 83 ec 50 41 89 d0 48 89 ce 48 81 c1 78 f5 00 00 48 89 f2 e8 ?? ?? ?? ?? 84 c0 0f 84 ?? ?? ?? ?? 48 8b 9e 78 f5 00 00 48 85 db 48 8d 3d ?? ?? ?? ?? 48 0f 44 df"
#define LMP_SIG_DATABLOCK_SET_FROM "41 57 41 56 41 55 41 54 56 57 55 53 48 83 ec 48 48 89 d7 48 89 ce 66 2e 0f 1f 84 00 00 00 00 00 b9 90 00 00 00 e8 ?? ?? ?? ?? 48 85 c0 75 ?? 48 8b 05 ?? ?? ?? ??"
#define LMP_SIG_DATABLOCK_DTOR "41 57 41 56 41 54 56 57 53 48 83 ec 38 0f 29 74 24 20 48 8b 41 18"
#define LMP_SIG_DATABLOCK_GET_STR "48 83 ec 28 4c 89 44 24 20 4c 8d 44 24 20 e8 ?? ?? ?? ?? 90 48 83 c4 28 c3 cc cc cc cc cc cc cc 41 57"
/* float getReal(const DataBlock *, const char *name, float def): 2.61.0.37 wrapper 0x5445270 around
 * DataBlock::getReal 0x30961a0 (the call MPlayer::addScore 0x59f2d0 uses for spawnScoreMultiplier). */
#define LMP_SIG_DATABLOCK_GET_REAL "48 83 ec 28 f3 0f 11 54 24 24 4c 8d 44 24 24 e8 ?? ?? ?? ?? 90 48 83 c4 28 c3 cc cc cc cc cc cc 56 57 53 48 83 ec 30 48 89 d7 48 89 ce 48 8d 15"
#define LMP_SIG_MP_CONSTRUCT_LOCAL "56 57 53 48 83 ec 60 48 89 ce 48 81 c1 f8 00 00 00 e8 ?? ?? ?? ?? 66 c7 46 60 01 01"
#define LMP_SIG_MP_INIT_CHAT "41 57 41 56 41 54 56 57 53 48 83 ec 48 48 89 d7 48 89 ce 48 8b 05 ?? ?? ?? ?? 48 85 c0 74 ?? c6 00 01 48 8b 9e 00 02 00 00"
#define LMP_SIG_IGROUND_AWARD_ASSISTS "41 57 41 56 41 55 41 54 56 57 55 53 48 81 ec a8 01 00 00 44 0f 29 94 24 90 01 00 00 44 0f 29 8c 24 80 01 00 00 44 0f 29 84 24 70 01 00 00 0f 29 bc 24 60 01 00 00 0f 29 b4 24 50 01 00 00 48 89 ce 48 8b 01 48 8d 54 24 28 41 b0 01 ff 90 98 04 00 00"
#define LMP_SIG_BULLET_VEC_ASSIGN "41 57 41 56 41 55 41 54 56 57 55 53 48 83 ec 58 4c 89 c5 49 89 d7 48 89 ce 4c 89 c3 48 29 d3 4c 8b 01 48 8b 41 10 4c 29 c0 48 39 c3 0f 86 ?? ?? ?? ?? 48 89 d9"
#define LMP_SIG_SET_PLAYER_GUI_STATE "41 57 41 56 41 54 56 57 55 53 48 83 ec 40 89 d6 48 8b 15 ?? ?? ?? ?? 48 85 d2 74 ?? 80 7a 60 00 0f 84 ?? ?? ?? ?? 85 c9 78 ?? 31 c0 80 7a 61 00 0f 44 c1 81 f9 fa 00 00 00 0f 45 c1 eb ?? 89 c8"
#define LMP_SIG_GET_UNIT_BY_EID "39 0d ?? ?? ?? ?? 74 2f 89 ca c1 ea 0a 3b 15 ?? ?? ?? ??"
#define LMP_SIG_SET_OWNING_MPLAYER "41 57 41 56 41 55 41 54 56 57 55 53 48 81 ec 98 00 00 00 44 89 c3 48 89 d7 48 89 ce 48 85 d2"
#define LMP_SIG_GET_DECALS_BLK "41 57 41 56 41 55 41 54 56 57 55 53 48 81 ec 88 00 00 00 44 0f 29 44 24 70 0f 29 7c 24 60 0f 29 74 24 50 4d 89 cf"
#define LMP_SIG_GET_ATTACHABLES_BLK "41 57 41 56 41 55 41 54 56 57 55 53 48 83 ec 38 48 89 d7 4d 85 c0"
#define LMP_SIG_STR_HASH_FNV1 "41 56 56 57 53 49 89 d0 49 ba db 28 b4 a0 d1 7e 03 e7 48 83 fa 10 77 76"
#define LMP_SIG_NAMEMAP_ADD_NAME_ID "41 57 41 56 41 55 41 54 56 57 55 53 48 83 ec 38 44 89 cf 48 89 ce 80 79 4b 00"
#define LMP_SIG_CREW_SKILLS_INIT "41 56 56 57 55 53 48 81 ec 90 00 00 00 0f 29 b4 24 80 00 00 00 0f 28 f3"
#define LMP_SIG_IGROUND_ON_DEAD "41 57 41 56 41 55 41 54 56 57 55 53 48 81 ec a8 01 00 00 44 0f 29 8c 24 90 01 00 00 44 0f 29 84 24 80 01 00 00 0f 29 bc 24 70 01 00 00 0f 29 b4 24 60 01 00 00 89 d3"
#define LMP_SIG_ON_UNIT_DEAD_ONCE "41 57 41 56 41 55 41 54 56 57 55 53 48 81 ec 98 01 00 00 44 0f 29 84 24 80 01 00 00 0f 29 bc 24 70 01 00 00 0f 29 b4 24 60 01 00 00 80 b9 58 30 00 00 00 0f 85 ?? ?? ?? ?? 48 89 ce 48 8d 54 24 38 e8 ?? ?? ?? ?? 66 83 7c 24 38 ff"
#define LMP_SIG_MPLAYER_ADD_SCORE "41 57 41 56 56 57 55 53 48 81 ec 88 00 00 00 0f 29 7c 24 70 0f 29 74 24 60 48 89 ce 44 89 c0 f3 0f 2a 84 81 fc 08 00 00 0f 28 f9 f3 0f 58 c1 f3 0f 2c c8 89 8c 86 fc 08 00 00"
#define LMP_SIG_NET_MARK_DIRTY "56 57 53 48 83 ec 40 81 7a 20 44 4e 45 54 0f 85 ?? ?? ?? ?? 48 89 ce 0f b7 41 02 a8 02 75 ?? f6 42 48 02 75 ?? a8 01 75 ?? 4c 89 c7 83 c8 01 66 89 46 02"
#define LMP_SIG_HUD_ADD_SCORE_MSG "41 57 41 56 41 55 41 54 56 57 55 53 48 81 ec 38 01 00 00 45 89 c5 41 8d 45 fd"
#define LMP_SIG_DISPATCH_ASSIST "41 57 41 56 41 55 41 54 56 57 55 53 48 83 ec 78 0f 29 7c 24 60 0f 29 74 24 50 0f 28 f3 4c 89 c6 48 89 d7 48 89 cb 48 8b 05 ?? ?? ?? ?? 48 85 c9 7e ?? 48 85 c0"
#define LMP_SIG_CALLER_CAPTURE_ZONE "41 57 41 56 41 55 41 54 56 57 55 53 48 83 ec 38 44 0f b7 72 02 44 8b 7a 04 4c 8b 62 08 4c 8b 6a 18 49 8d 85 88 06 00 00 48 89 44 24 30 49 8d 85 50 06 00 00 48 89 44 24 28 eb ?? 48 8b 90 08 0e 00 00 89 d1 83 e1 01 0b 0d ?? ?? ?? ?? 3b 88 14 0e 00 00 0f 85 ?? ?? ?? ?? 48 83 e2 fe 48 8b 82 98 0f 00 00 48 8b 88 b8 00 00 00 e8 ?? ?? ?? ??"
#define LMP_SIG_CALLER_HIT_CRIT "8b 0d ?? ?? ?? ?? f7 c1 00 00 08 00 75 ?? f7 c1 00 00 00 01 75 ?? 0f b6 8f 10 10 00 00 39 4e 1c 74 ?? 41 20 c0 0f b6 86 49 01 00 00 0f 57 db f3 0f 5f 9e 30 01 00 00 48 8b 4e 58 85 ed f3 0f 5d 1d ?? ?? ?? ?? 88 44 24 30 0f 9f 44 24 28 44 88 44 24 20 48 89 fa 49 89 f0 e8 ?? ?? ?? ??"
#define LMP_SIG_CALLER_SEVERE_DMG "66 83 be b0 06 00 00 ff 0f 85 ?? ?? ?? ?? 48 89 f1 e8 ?? ?? ?? ?? 84 c0 0f 84 ?? ?? ?? ?? 48 8d 9e b0 06 00 00 48 8b 4f 58 48 89 f2 49 89 f8 e8 ?? ?? ?? ?? 48 89 f1 48 89 fa e8 ?? ?? ?? ?? 0f b6 ae d4 06 00 00"
#define LMP_SIG_CALLER_NAVAL_DMG "66 83 b9 90 0f 00 00 01 77 ?? 66 83 ff ff 74 ?? 0f b7 c7 0f 57 d2 f3 0f 2a d0 f3 0f 59 15 ?? ?? ?? ?? eb ?? f3 0f 10 15 ?? ?? ?? ?? 48 8b 94 24 c0 03 00 00 0f b6 7c 24 5b 41 89 f9 e8 ?? ?? ?? ?? 0f 57 c0 0f 2e f0 0f 96 c0 40 08 f8 a8 01 75 ?? 48 8b 96 e8 0a 00 00 4c 8b 84 24 c0 03 00 00 49 8b 48 58 0f 28 de e8 ?? ?? ?? ??"
/*
 * Nuclear instant win (local_mp_nuke.c, 2.61.0.37):
 *   bomb launch 0x1431c10: launch[3] is the launch record, record+0x70 its instant-win flag
 *     (set at 0x143330d / 0x143337d from the bomb property isInstantWinOnExplode);
 *   shell explosion 0xbe7c00: 8th argument = the launch record's instant-win flag (passed from
 *     record+0x70 at 0x2fd778 / 0x2fd7c3);
 *   cta_logic_action 0x11bc400: its context holds the mission variables at +0x40 (data) and
 *     +0x50 (count), 0x20 bytes each, name pointer at +0 and int value at +0x10 (0x11bd164 walks
 *     r15 = entry+8, compares [r15-8] and takes the value at r15+8, 0x11bd1a6).
 *
 * @anchor "isInstantWinOnExplode"
 * @anchor "onBombMiss"
 * @anchor "cta_logic_action"
 * @anchor "mpTi1"
 */
#define LMP_SHELL_LAUNCH_IDX_RECORD     3u
#define LMP_SHELL_REC_OFF_INSTANT_WIN   0x0070u
#define LMP_MISSION_VARS_OFF_DATA       0x0040u
#define LMP_MISSION_VARS_OFF_COUNT      0x0050u
#define LMP_MISSION_VAR_STRIDE          0x0020u
#define LMP_MISSION_VAR_OFF_NAME        0x0000u
#define LMP_MISSION_VAR_OFF_VALUE       0x0010u
#define LMP_SIG_SHELL_LAUNCH "41 57 41 56 41 54 56 57 55 53 48 81 ec 30 02 00 00 44 0f 29 bc 24 20 02 00 00"
#define LMP_SIG_SHELL_EXPLODE "41 57 41 56 41 55 41 54 56 57 55 53 48 81 ec a8 02 00 00 44 0f 29 bc 24 90 02 00 00 44 0f 29 b4 24 80 02 00 00 44 0f 29 ac 24 70 02 00 00 44 0f 29 a4 24 60 02 00 00 44 0f 29 9c 24 50 02 00 00 44 0f 29 94 24 40 02 00 00 44 0f 29 8c 24 30 02 00 00 44 0f 29 84 24 20 02 00 00 0f 29 bc 24 10 02 00 00 0f 29 b4 24 00 02 00 00 41 89 d3"
#define LMP_SIG_CTA_LOGIC_ACTION "41 57 41 56 41 55 41 54 56 57 55 53 48 81 ec a8 02 00 00 44 0f 29 bc 24 90 02 00 00 44 0f 29 b4 24 80 02 00 00 44 0f 29 ac 24 70 02 00 00 44 0f 29 a4 24 60 02 00 00 44 0f 29 9c 24 50 02 00 00 44 0f 29 94 24 40 02 00 00 44 0f 29 8c 24 30 02 00 00 44 0f 29 84 24 20 02 00 00 0f 29 bc 24 10 02 00 00 0f 29 b4 24 00 02 00 00 48 89 cf"

/*
 * Mission support unit reference (local_mp_support.c), 2.61.0.37:
 *   setControlledUnit 0x598a70 (MPlayer *mp, uint32 eid), log "setControlledUnit() called with
 *     eid:%08x"; the unit update gives a player back the vehicle with eid 0 when the player's
 *     support unit is gone (0xfd1450, 0xfd25c3).
 *
 * @anchor "setControlledUnit() called with eid:%08x"
 */
#define LMP_SIG_SET_CONTROLLED_UNIT "56 57 53 48 83 ec 40 89 d7 48 89 ce 89 d0 48 89 44 24 28 c7 44 24 20 03 00 00 00"
#define LMP_SIG_IS_SLOT_READY_AT_HOST "41 56 56 57 55 53 48 81 ec a0 00 00 00 0f 29 b4 24 90 00 00 00 44 89 c3 48 89 d6 48 83 3d"
