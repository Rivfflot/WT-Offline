/**
 * Post-battle Modification RP and Vehicle RP investment with overflow banking:
 * - Modification RP completes at most the vehicle's active `investMode` modification, sets
 *   `investModePrev = <completedMod>`, clears `investMode = ""`, and banks remaining RP into
 *   `hangar/<unit>/excessExp:i64` (unless all modifications on the vehicle are researched).
 * - Vehicle RP aggregates per `(country, branchType)` before investing, completes at most the
 *   active `currUnit` once, sets `prevUnit = <completedUnit>`, clears `currUnit = ""`, and
 *   banks remaining RP into `researchUnits.<country>.exp<Branch>:i64`.
 */
import type { BlkBlock } from '@wto/blk';
import type { CrewSkillCatalogue } from '../crew/crew-skill-rules.ts';
import type { UnitClass } from '../game-modes/catalogue/game-mode-declaration.ts';
import { isResearchable, type EquipmentCatalogue } from '../modifications/equipment-catalogue.ts';
import { pickDefaultResearchableModule } from '../modifications/module-state.ts';
import { isModuleResearched, ModuleStatus, vehicleModuleState } from '../modifications/module-status.ts';
import { addExpertToAceRp, specializationOf } from '../profile/profile-crew-skills.ts';
import { crewForVehicleInCountry } from '../profile/profile-crews.ts';
import { readRedirectedResearchDomain, type VehicleDomain } from '../profile/profile-dest-rp.ts';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import { moduleResearchPoints, setModuleResearchPoints } from '../profile/profile-module-research.ts';
import {
  branchExcessRp,
  finishedResearch,
  researchTarget,
  setBranchExcessRp,
  setFinishedResearch,
  setResearchTarget,
} from '../profile/profile-research-targets.ts';
import { researchPointsOf } from '../profile/profile-vehicle-research.ts';
import {
  finishedModuleResearch,
  moduleResearchTarget,
  setFinishedModuleResearch,
  setModuleResearchTarget,
  setVehicleExcessRp,
  vehicleExcessRp,
} from '../profile/profile-vehicle-state.ts';
import { addResearchPoints } from '../research/research-progress.ts';
import type { ResearchRules } from '../research/research-rules.ts';
import { currentStatus, refreshResearchState } from '../research/research-state.ts';
import { VehicleStatus } from '../research/vehicle-status.ts';
import type { BattleReport } from './battle-report.ts';
import type { EarnedRpItem } from './battle-result-log.ts';
import type { BattleSession } from './battle-session-store.ts';

export interface BattleRpDeps {
  readonly research: ResearchRules;
  readonly equipment: EquipmentCatalogue;
  readonly crew: CrewSkillCatalogue;
}

export function collectEarnedBattleRp(
  profile: BlkBlock,
  report: BattleReport,
  session: BattleSession,
  deps: BattleRpDeps,
  rpMul: number,
  earnedTotalRp: number,
): EarnedRpItem[] {
  const rpItems: EarnedRpItem[] = [];
  const owned = ownedVehicles(profile);
  const branchTotals = new Map<string, { readonly country: string; readonly branchType: string; amount: number }>();

  refreshResearchState(profile, deps.research);
  for (const stat of report.vehicles) {
    const modRp = scaleRp(stat.expModsTotal > 0 ? stat.expModsTotal : stat.expTotal, rpMul);
    const unitRp = scaleRp(stat.expUnitTotal > 0 ? stat.expUnitTotal : stat.expTotal, rpMul);
    if (modRp > 0 && owned.has(stat.vehicle)) {
      const modItem = investModificationRp(profile, deps.equipment, stat.vehicle, modRp);
      if (modItem) rpItems.push(modItem);
    }
    if (unitRp > 0) {
      if (owned.has(stat.vehicle)) investAceCrewRp(profile, deps.crew, session.country, stat.vehicle, unitRp);
      accumulateBranchRp(branchTotals, profile, deps.research, stat.vehicle, session, unitRp);
    }
  }
  if (report.vehicles.length === 0 && earnedTotalRp > 0) {
    const fallbackBranch = resolveFallbackBranch(profile, session.country, session.requiredClass);
    if (fallbackBranch) addToBranchMap(branchTotals, session.country, fallbackBranch, earnedTotalRp);
  }
  for (const entry of branchTotals.values()) {
    const item = investIntoBranch(profile, deps.research, entry.country, entry.branchType, entry.amount);
    if (item) rpItems.push(item);
  }
  return rpItems;
}

function accumulateBranchRp(
  branchTotals: Map<string, { readonly country: string; readonly branchType: string; amount: number }>,
  profile: BlkBlock,
  research: ResearchRules,
  playedVehicleName: string,
  session: BattleSession,
  amount: number,
): void {
  const played = research.techTree.vehicle(playedVehicleName);
  if (played) {
    const targetBranch = readRedirectedResearchDomain(profile, played.country, played.type);
    addToBranchMap(branchTotals, played.country, targetBranch, amount);
    return;
  }
  const fallbackBranch = resolveFallbackBranch(profile, session.country, session.requiredClass);
  if (fallbackBranch) {
    const targetBranch = readRedirectedResearchDomain(profile, session.country, fallbackBranch);
    addToBranchMap(branchTotals, session.country, targetBranch, amount);
  }
}

function addToBranchMap(
  map: Map<string, { readonly country: string; readonly branchType: string; amount: number }>,
  country: string,
  branchType: string,
  amount: number,
): void {
  const key = `${country}\0${branchType}`;
  const existing = map.get(key);
  if (existing) existing.amount += amount;
  else map.set(key, { country, branchType, amount });
}

function resolveFallbackBranch(profile: BlkBlock, country: string, requiredClass: UnitClass): VehicleDomain | undefined {
  const preferred: Readonly<Record<UnitClass, readonly VehicleDomain[]>> = {
    tank: ['Tank', 'Aircraft', 'Helicopter', 'Boat', 'Ship'],
    aircraft: ['Aircraft', 'Helicopter', 'Tank', 'Boat', 'Ship'],
    helicopter: ['Helicopter', 'Aircraft', 'Tank', 'Boat', 'Ship'],
    ship: ['Ship', 'Boat', 'Aircraft', 'Tank', 'Helicopter'],
  };
  return preferred[requiredClass].find((branch) => Boolean(researchTarget(profile, country, branch)))
    ?? preferred[requiredClass][0];
}

function investModificationRp(
  profile: BlkBlock,
  catalogue: EquipmentCatalogue,
  vehicleName: string,
  amount: number,
): EarnedRpItem | undefined {
  const equipment = catalogue.vehicle(vehicleName);
  if (!equipment || amount <= 0) return undefined;
  const state = vehicleModuleState(profile, equipment);
  let targetName = moduleResearchTarget(profile, vehicleName);
  if (targetName && state.statuses.get(targetName) !== ModuleStatus.CAN_RESEARCH) {
    targetName = '';
    setModuleResearchTarget(profile, vehicleName, '');
  }
  if (!targetName && finishedModuleResearch(profile, vehicleName) === '' && vehicleExcessRp(profile, vehicleName) === 0) {
    targetName = pickDefaultResearchableModule(equipment, state);
    if (targetName) setModuleResearchTarget(profile, vehicleName, targetName);
  }
  if (!targetName) {
    if (!hasUnresearchedModification(profile, vehicleName, equipment.modifications)) return undefined;
    setVehicleExcessRp(profile, vehicleName, vehicleExcessRp(profile, vehicleName) + amount);
    return { unit: vehicleName, rp: 0, excessRp: amount };
  }

  const modFacts = catalogue.modification(vehicleName, targetName);
  if (!modFacts || modFacts.researchPoints <= 0) return undefined;
  const before = moduleResearchPoints(profile, vehicleName, targetName);
  const invested = Math.min(amount, Math.max(0, modFacts.researchPoints - before));
  const leftover = amount - invested;
  if (invested > 0) setModuleResearchPoints(profile, vehicleName, targetName, before + invested);

  let bankedExcess = 0;
  if (before + invested >= modFacts.researchPoints) {
    setModuleResearchTarget(profile, vehicleName, '');
    setFinishedModuleResearch(profile, vehicleName, targetName);
    if (hasUnresearchedModification(profile, vehicleName, equipment.modifications)) {
      if (leftover > 0) {
        setVehicleExcessRp(profile, vehicleName, vehicleExcessRp(profile, vehicleName) + leftover);
        bankedExcess = leftover;
      }
    } else {
      setVehicleExcessRp(profile, vehicleName, 0);
    }
  }
  return {
    unit: vehicleName,
    modification: targetName,
    rp: invested,
    ...(bankedExcess > 0 ? { excessRp: bankedExcess } : {}),
  };
}

function investIntoBranch(
  profile: BlkBlock,
  research: ResearchRules,
  country: string,
  branchType: string,
  amount: number,
): EarnedRpItem | undefined {
  if (amount <= 0) return undefined;
  const targetName = researchTarget(profile, country, branchType);
  const target = targetName ? research.techTree.vehicle(targetName) : undefined;
  if (!target || target.researchPoints <= 0 || currentStatus(profile, research, target.name) !== VehicleStatus.CAN_RESEARCH) {
    if (!hasUnresearchedBranchVehicle(profile, research, country, branchType)) return undefined;
    setBranchExcessRp(profile, country, branchType, branchExcessRp(profile, country, branchType) + amount);
    const labelUnit = finishedResearch(profile, country, branchType);
    return labelUnit ? { unit: labelUnit, rp: 0, excessRp: amount } : undefined;
  }

  const before = researchPointsOf(profile, target.name);
  const invested = Math.min(amount, Math.max(0, target.researchPoints - before));
  const remaining = amount - invested;
  if (invested > 0) addResearchPoints(profile, target, invested);

  let bankedExcess = 0;
  if (before + invested >= target.researchPoints) {
    setResearchTarget(profile, country, branchType, '');
    setFinishedResearch(profile, country, branchType, target.name);
    if (hasUnresearchedBranchVehicle(profile, research, country, branchType)) {
      if (remaining > 0) {
        setBranchExcessRp(profile, country, branchType, branchExcessRp(profile, country, branchType) + remaining);
        bankedExcess = remaining;
      }
    } else {
      setBranchExcessRp(profile, country, branchType, 0);
    }
  }
  return {
    unit: target.name,
    rp: invested,
    ...(bankedExcess > 0 ? { excessRp: bankedExcess } : {}),
  };
}

function hasUnresearchedModification(
  profile: BlkBlock,
  vehicle: string,
  modifications: readonly Parameters<typeof isModuleResearched>[2][],
): boolean {
  return modifications.some((mod) => isResearchable(mod) && !isModuleResearched(profile, vehicle, mod));
}

function hasUnresearchedBranchVehicle(
  profile: BlkBlock,
  research: ResearchRules,
  country: string,
  branchType: string,
): boolean {
  const owned = ownedVehicles(profile);
  for (const vehicle of research.techTree.all()) {
    if (vehicle.kind !== 'research' || vehicle.country !== country || vehicle.type !== branchType) continue;
    if (!owned.has(vehicle.name) && researchPointsOf(profile, vehicle.name) < vehicle.researchPoints) return true;
  }
  return false;
}

function investAceCrewRp(
  profile: BlkBlock,
  catalogue: CrewSkillCatalogue,
  country: string,
  vehicleName: string,
  amount: number,
): void {
  const targetRp = catalogue.training(vehicleName)?.aceResearchPoints ?? 0;
  if (targetRp <= 0) return;
  const crew = crewForVehicleInCountry(profile, country, vehicleName);
  if (crew && specializationOf(crew, vehicleName) === 1) {
    addExpertToAceRp(crew, vehicleName, amount, targetRp);
  }
}

function scaleRp(base: number, multiplier: number): number {
  if (!Number.isFinite(base) || base <= 0) return 0;
  return Math.min(0x7fffffff, Math.max(0, Math.round(base * multiplier)));
}
