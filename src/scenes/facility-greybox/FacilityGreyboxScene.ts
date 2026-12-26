/**
 * Milestone 0.5 — Facility Greybox Scene.
 *
 * Orchestrates all facility builders, player controller, interaction system,
 * UI, zone/trigger polling, dev tools (F8 teleport, F9 facility debug) and
 * the test bridge extension.
 *
 * One continuous Babylon.js scene; no scene switches.
 * Zone triggers use AABB polling on onBeforeRenderObservable (not Havok).
 * No per-frame Zustand writes — all progression state lives in FacilityRuntimeState.
 */
import { Color4 } from '@babylonjs/core/Maths/math.color';
import type { Ray } from '@babylonjs/core/Culling/ray';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import type {
  SceneCreationContext,
  SceneDefinition,
  SceneHandle,
} from '../../core/scenes/SceneDefinition';
import { InputAction } from '../../core/input/InputAction';
import {
  installTestBridge,
  installInteractionBridge,
  installAccessBridge,
} from '../../game/dev/TestBridge';
import {
  DEFAULT_INTERACTION_CONFIG,
  validateInteractionConfig,
} from '../../game/interaction/InteractionConfig';
import { InteractionDebugView } from '../../game/interaction/InteractionDebugView';
import { InteractionRegistry } from '../../game/interaction/InteractionRegistry';
import { InteractionSystem } from '../../game/interaction/InteractionSystem';
import { DocumentController } from '../../game/interaction/documents/DocumentController';
import { DocumentRegistry } from '../../game/interaction/documents/DocumentRegistry';
import { InspectionController } from '../../game/interaction/inspection/InspectionController';
import { InventoryRegistry } from '../../game/inventory/InventoryRegistry';
import { InventoryService } from '../../game/inventory/InventoryService';
import { DoorRegistry } from '../../game/doors/DoorRegistry';
import { DoorDebugView } from '../../game/doors/DoorDebugView';
import { PickupRegistry } from '../../game/pickups/PickupRegistry';
import { FirstPersonController } from '../../game/player/FirstPersonController';
import { DEFAULT_PLAYER_CONFIG, validatePlayerConfig } from '../../game/player/PlayerConfig';
import { CheckpointRegistry } from '../../game/facility/Checkpoint';
import { FacilityRuntimeState } from '../../game/facility/FacilityRuntimeState';
import { TeleportRegistry } from '../../game/facility/TeleportRegistry';
import { TriggerVolumeSet } from '../../game/facility/TriggerVolume';
import { ZoneRegistry } from '../../game/facility/ZoneRegistry';
import { validateFacilityData } from '../../game/facility/FacilityValidator';
import { DocumentReaderView } from '../../ui/interaction/DocumentReaderView';
import { InspectionOverlay } from '../../ui/interaction/InspectionOverlay';
import { InteractionPromptView } from '../../ui/interaction/InteractionPromptView';
import { InventoryNotificationView } from '../../ui/inventory/InventoryNotificationView';
import { InventoryViewer } from '../../ui/inventory/InventoryViewer';
import { FacilityMaterials } from './FacilityMaterials';
import { FacilityGeometryHelper } from './FacilityGeometryHelper';
import type { FacilitySceneContext } from './FacilitySceneContext';
import { TeleportMenuOverlay } from './overlay/TeleportMenuOverlay';
import { FacilityDebugOverlay } from './overlay/FacilityDebugOverlay';
import { AtmosphereController } from '../../environment/sky/AtmosphereController';
import { HorizonBackdrop } from '../../environment/vista/HorizonBackdrop';
import type { SkyPhase } from '../../environment/types';
import { CourtyardWeather } from './atmosphere/CourtyardWeather';
import { FacilityArt } from './art/FacilityArt';
import { zoneAt } from './art/zones';
import { DrawerTarget } from '../../game/interaction/DrawerTarget';
import { FacilityLighting } from './atmosphere/FacilityLighting';
import { CrosshairReticleView } from '../../ui/reticle/CrosshairReticleView';
import { PowerDebugOverlay } from './overlay/PowerDebugOverlay';
import { FACILITY_ITEM_DEFS } from './facilityItemDefinitions';
import { FACILITY_DOCUMENTS } from './facilityDocumentDefinitions';
import { FACILITY_ZONES } from './facilityZoneDefinitions';
import { FACILITY_CHECKPOINTS } from './facilityCheckpointDefinitions';
import { FACILITY_TELEPORTS } from './facilityTeleportDefinitions';
import { ALL_DOOR_DEFS } from './facilityDoorDefinitions';
import { buildMountainApproach } from './builders/buildMountainApproach';
import { buildPerimeterGate } from './builders/buildPerimeterGate';
import { buildCourtyard } from './builders/buildCourtyard';
import { buildControlBuilding } from './builders/buildControlBuilding';
import { buildGeneratorBuilding } from './builders/buildGeneratorBuilding';
import { buildCableTunnel } from './builders/buildCableTunnel';
import { buildStaffQuarters } from './builders/buildStaffQuarters';
import { buildSupervisorOffice } from './builders/buildSupervisorOffice';
import { buildRooftopAntennaDeck } from './builders/buildRooftopAntennaDeck';
import type { AccessRequirement } from '../../game/access/AccessRequirement';
import type { PowerAccessQuery } from '../../game/access/PowerAccessQuery';
import { PowerNetwork } from '../../game/power/PowerNetwork';
import { validatePowerNetworkData } from '../../game/power/PowerValidation';
import { GeneratorController } from '../../game/generator/GeneratorController';
import { BreakerController } from '../../game/electrical/BreakerController';
import { DistributionPanelController } from '../../game/electrical/DistributionPanelController';
import { EmergencyPowerController } from '../../game/electrical/EmergencyPowerController';
import { PowerPanelSession } from '../../game/interaction/power/PowerPanelSession';
import { DistributionPanelView } from '../../ui/power/DistributionPanelView';
import { PowerStatusView } from '../../ui/power/PowerStatusView';
import { GeneratorStatusView } from '../../ui/power/GeneratorStatusView';
import {
  FACILITY_POWER_SOURCES,
  FACILITY_POWER_CIRCUITS,
  FACILITY_POWER_LOADS,
  GENERATOR_SOURCE_ID,
  BATTERY_SOURCE_ID,
  CIRCUIT_CONTROL_ROOM_ID,
  CIRCUIT_ROOFTOP_ANTENNA_ID,
} from './power/facilityPowerDefinitions';
import { buildDistributionPanel } from './power/buildDistributionPanel';
import { buildPoweredIndicators, INDICATORS } from './power/buildPoweredIndicators';
import type { PowerCircuitId } from '../../game/power/PowerCircuitId';
import type { PowerSourceId } from '../../game/power/PowerSourceId';
import { ReceiverController } from '../../game/receiver/ReceiverController';
import { ReceiverRuntimeState } from '../../game/receiver/ReceiverRuntimeState';
import { ReceiverPanelSession } from '../../game/interaction/receiver/ReceiverPanelSession';
import { ReceiverPanelView } from '../../ui/signal/ReceiverPanelView';
import { SignalDebugOverlay } from './overlay/SignalDebugOverlay';
import { formatReceiverCompactFields } from '../../game/receiver/ReceiverDebugView';
import { validateSignalDefinitions } from '../../game/signal/SignalValidation';
import { FACILITY_SIGNALS } from './signal/facilitySignalDefinitions';
import { buildReceiverConsole } from './signal/buildReceiverConsole';
import { bindFacilityReceiver } from './signal/facilityReceiverBindings';
import type { SignalId } from '../../game/signal/SignalId';
import { AntennaController } from '../../game/antenna/AntennaController';
import { AntennaRuntimeState } from '../../game/antenna/AntennaRuntimeState';
import { validateAntennaDefinitions } from '../../game/antenna/AntennaValidation';
import { WaveguideController } from '../../game/waveguide/WaveguideController';
import { validateWaveguideDefinitions } from '../../game/waveguide/WaveguideValidation';
import { SourceAnalysisController } from '../../game/source-analysis/SourceAnalysisController';
import { AntennaPanelSession } from '../../game/interaction/antenna/AntennaPanelSession';
import { AntennaPanelView } from '../../ui/antenna/AntennaPanelView';
import { AntennaDebugOverlay } from './overlay/AntennaDebugOverlay';
import { formatAntennaCompactFields } from '../../game/antenna/AntennaDebugView';
import {
  FACILITY_ANTENNA_ARRAYS,
  FACILITY_WAVEGUIDES,
  ANTENNA_NORTH_DISH_ID,
  ANTENNA_EAST_RELAY_ID,
  ANTENNA_TOWER_DIAGNOSTIC_ID,
} from './antenna/facilityAntennaDefinitions';
import { buildDishAssemblies, type DishAssemblyHandle } from './antenna/buildDishAssemblies';
import { buildAntennaControls } from './antenna/buildAntennaControls';
import { buildWaveguideNetwork } from './antenna/buildWaveguideNetwork';
import { bindFacilityAntenna } from './antenna/facilityAntennaBindings';
import { aabbContains } from '../../game/facility/FacilityZone';
import { ThreatController } from '../../game/threat/ThreatController';
import { ThreatRuntimeState } from '../../game/threat/ThreatRuntimeState';
import { validateThreatDefinition } from '../../game/threat/ThreatValidation';
import { ManifestationController } from '../../game/threat/manifestation/ManifestationController';
import { SoundStimulusRegistry } from '../../game/threat/perception/SoundStimulusRegistry';
import { HidingController } from '../../game/threat/stealth/HidingController';
import { HidingSpotRegistry } from '../../game/threat/stealth/HidingSpotRegistry';
import { SafeZoneRegistry } from '../../game/threat/stealth/SafeZoneRegistry';
import { validateEventDefinitions } from '../../game/event-director/EventValidation';
import { HidingSession } from '../../game/interaction/hiding/HidingSession';
import { HidingOverlay } from '../../ui/threat/HidingOverlay';
import { DetectionMeterView } from '../../ui/threat/DetectionMeterView';
import { EncounterStatusView } from '../../ui/threat/EncounterStatusView';
import { ThreatDebugOverlay } from './overlay/ThreatDebugOverlay';
import {
  FACILITY_THREAT_DEFINITION,
  FACILITY_THREAT_GRAPH,
  FACILITY_SAFE_ZONES,
  FACILITY_MANIFESTATIONS,
  FACILITY_HIDING_SPOTS,
  ENCOUNTER_FIRST_CONTACT_ID,
  LIGHT_CTRL_CORRIDOR,
  PHONE_DUTY_DESK,
} from './threat/facilityThreatDefinitions';
import { FACILITY_THREAT_EVENTS } from './threat/facilityEncounterDefinitions';
import { buildThreatProps } from './threat/buildThreatManifestation';
import { buildHidingSpots, type HidingPromptGate } from './threat/buildHidingSpots';
import { bindFacilityThreat } from './threat/buildThreatEventBindings';
import { GameFlowState } from '../../game/flow/GameFlowState';
import type { EndingPathway, GameChapterId } from '../../game/flow/GameChapter';
import { ObjectiveController } from '../../game/objectives/ObjectiveController';
import { ObjectiveHUDView } from '../../ui/objectives/ObjectiveHUDView';
import { HintController } from '../../game/hints/HintController';
import {
  NARRATIVE_FACT_DEFINITIONS,
  NarrativeFactRegistry,
} from '../../game/narrative/NarrativeFactRegistry';
import { GameError } from '../../core/errors/GameError';
import { CheckpointSnapshotManager } from '../../game/checkpoint/CheckpointSnapshotManager';
import { GameFlowCoordinator, isEarnedFact } from '../../game/flow/GameFlowCoordinator';
import { applyAtomically, type AtomicEffect } from '../../game/endings/AtomicEffects';
import { FinalDecisionController } from '../../game/decision/FinalDecisionController';
import { FinalDecisionView } from '../../ui/decision/FinalDecisionView';
import { EndingSequenceController } from '../../game/endings/EndingSequenceController';
import { EndingCinematicView } from '../../ui/endings/EndingCinematicView';
import { PostEndingView } from '../../ui/endings/PostEndingView';
import { RestartController } from '../../game/flow/RestartController';
import { StartMenu } from '../../ui/title/StartMenu';
import { keepGraphics } from '../../state/settingsStorage';
import { CHAPTER_DEFINITIONS, type GameChapter } from '../../game/flow/GameChapter';
import { TitleCamera } from './title/TitleCamera';
import { GameFlowDebugOverlay } from '../../ui/debug/GameFlowDebugOverlay';
import { buildCommandTerminal } from './decision/buildCommandTerminal';
import type { InputLockToken } from '../../game/player/InputLock';
import { AudioManager } from '../../systems/audio/AudioManager';
import { HandsAudioSystem } from '../../systems/audio/connectors/HandsAudioSystem';
import { createAudioBridge } from '../../systems/audio/hooks/useAudioBridge';
import { SaveRestoreService } from '../../systems/save/SaveRestoreService';
import { SaveManager } from '../../systems/save/SaveManager';
import { InvestigationStore } from '../../systems/investigation/InvestigationStore';
import { STRUCTURED_DOCUMENTS } from '../../systems/investigation/clueDefinitions';
import { usesTouch } from '../../core/input/touchDevice';
import { StationPresence } from './presence/StationPresence';
import { DutyPhone } from './presence/DutyPhone';
import { CaptionView } from '../../ui/interaction/CaptionView';
import { Flashlight } from '../../game/player/Flashlight';
import { TouchControls } from '../../ui/touch/TouchControls';
import { FieldNotesUI } from '../../systems/investigation/components/FieldNotesUI';

const SPAWN_POSITION = new Vector3(-58, 0.1, 0);
const SPAWN_YAW = 0; // facing east (+X)

/**
 * Position caching threshold: skip zone/trigger update when the player has
 * moved less than this distance since the last update (metres).
 */
const POSITION_CHANGE_THRESHOLD = 0.1;

/** The panel's targets, by the name the generator gives each control. */
const GENERATOR_CONTROLS: Readonly<Record<string, string>> = {
  fuelValve: 'fuel-valve',
  starterBattery: 'battery',
  emergencyStop: 'estop',
  selector: 'selector',
  breaker: 'breaker',
};

/** What the scene reads from the player's motor every frame. */
interface PlayerMotorView {
  readonly footPosition: Vector3;
  readonly horizontalSpeed: number;
  readonly grounded: boolean;
}

export const facilityGreyboxSceneDefinition: SceneDefinition = {
  id: 'facility-greybox',

  async create(context: SceneCreationContext): Promise<SceneHandle> {
    // ----- Config validation ------------------------------------------------
    const playerProblems = validatePlayerConfig(DEFAULT_PLAYER_CONFIG);
    const interactionProblems = validateInteractionConfig(DEFAULT_INTERACTION_CONFIG);
    if (playerProblems.length > 0 || interactionProblems.length > 0) {
      throw new Error(`Invalid config: ${[...playerProblems, ...interactionProblems].join('; ')}`);
    }

    // ----- Scene setup -------------------------------------------------------
    const scene = new Scene(context.engine);
    scene.clearColor = new Color4(0.04, 0.06, 0.09, 1);

    // Visual Overhaul: Atmosphere Controller, Horizon Vista, Weather & Lighting
    const lighting = new FacilityLighting(scene);
    const atmosphere = new AtmosphereController(scene, {
      initialPhase: 'NightClear',
      moonLight: lighting.moon,
      hemiLight: lighting.hemi,
    });
    const horizonVista = new HorizonBackdrop(scene);
    const weather = new CourtyardWeather(scene);

    // The models download while the level is assembled.
    const art = new FacilityArt(scene, context.settings);
    const artReady = art
      .load((fraction) => context.onLoadProgress?.(fraction))
      .then(
        () => true,
        (error: unknown) => {
          // The station stays fully playable as plain blocks without its art.
          console.warn('[FacilityArt] Models could not be loaded.', error);
          return false;
        },
      );

    const physicsPlugin = await context.physics.enableForScene(scene);

    // ----- Registries -------------------------------------------------------
    const interactionRegistry = new InteractionRegistry();
    const documentRegistry = new DocumentRegistry();
    const itemRegistry = new InventoryRegistry();
    const doorRegistry = new DoorRegistry();
    const pickupRegistry = new PickupRegistry();
    const zoneRegistry = new ZoneRegistry();
    const triggerVolumes = new TriggerVolumeSet();
    const checkpointRegistry = new CheckpointRegistry();
    const teleportRegistry = new TeleportRegistry();

    // ----- Services ---------------------------------------------------------
    const inventory = new InventoryService(itemRegistry);
    const facilityState = new FacilityRuntimeState();

    // ----- Power domain (Milestone 0.6) --------------------------------------
    const powerNetwork = new PowerNetwork();
    const generatorController = new GeneratorController();
    const powerQuery: PowerAccessQuery = {
      isCircuitEnergized: (circuitId) => powerNetwork.isCircuitEnergized(circuitId),
    };

    // ----- Signal receiver domain (Milestone 0.7) ---------------------------
    const receiverController = new ReceiverController();
    for (const signal of FACILITY_SIGNALS) {
      receiverController.registerSignal(signal);
    }
    const receiverRuntimeState = new ReceiverRuntimeState();

    // ----- Antenna alignment / waveguide / source-analysis domain (Milestone 0.8) ---
    const antennaController = new AntennaController();
    for (const array of FACILITY_ANTENNA_ARRAYS) {
      antennaController.registerArray(array);
    }
    const waveguideController = new WaveguideController();
    for (const waveguide of FACILITY_WAVEGUIDES) {
      waveguideController.registerPath(waveguide);
    }
    const sourceAnalysisController = new SourceAnalysisController([
      ANTENNA_NORTH_DISH_ID,
      ANTENNA_EAST_RELAY_ID,
      ANTENNA_TOWER_DIAGNOSTIC_ID,
    ]);
    const antennaRuntimeState = new AntennaRuntimeState();

    // Hook sky phase transition to antenna progression
    const unsubscribeAntennaAtmosphere = antennaRuntimeState.subscribe((event) => {
      if (event.kind === 'completed') {
        atmosphere.transitionTo('SignalDistortion', 3.5);
      } else if (event.kind === 'reset') {
        atmosphere.setPhaseImmediate('NightClear');
      }
    });
    if (antennaRuntimeState.isRevealComplete) {
      atmosphere.setPhaseImmediate('SignalDistortion');
    }

    // ----- Threat / stealth / event-director domain (Milestone 0.9) ---------
    const threatRuntimeState = new ThreatRuntimeState();
    const stimulusRegistry = new SoundStimulusRegistry();
    const manifestationController = new ManifestationController();
    for (const manifestation of FACILITY_MANIFESTATIONS) {
      manifestationController.register(manifestation);
    }
    const hidingSpotRegistry = new HidingSpotRegistry();
    const hidingController = new HidingController(hidingSpotRegistry);
    const safeZoneRegistry = new SafeZoneRegistry();
    for (const safeZone of FACILITY_SAFE_ZONES) {
      safeZoneRegistry.register(safeZone);
    }
    const threatController = new ThreatController({
      definition: FACILITY_THREAT_DEFINITION,
      graph: FACILITY_THREAT_GRAPH,
      stimuli: stimulusRegistry,
      isDoorPassable: (doorId) => doorRegistry.get(doorId)?.isOpen ?? false,
      isPositionAllowed: (p) => {
        for (const zoneId of FACILITY_THREAT_DEFINITION.allowedZoneIds) {
          const zone = zoneRegistry.get(zoneId);
          if (zone !== undefined && aabbContains(zone.aabb, p)) return true;
        }
        return false;
      },
    });

    // ----- Milestone 1.0: Flow, narrative, objectives, hints, checkpoints, endings ---
    const gameFlowState = new GameFlowState();
    const narrativeRegistry = new NarrativeFactRegistry();
    const objectiveController = new ObjectiveController();
    const hintController = new HintController({
      devSpeedupMultiplier: context.environment.isDevelopment ? 5.0 : 1.0,
    });
    const checkpointSnapshotManager = new CheckpointSnapshotManager();
    const finalDecisionController = new FinalDecisionController(narrativeRegistry, {
      isRooftopCircuitEnergized: () => powerNetwork.isCircuitEnergized(CIRCUIT_ROOFTOP_ANTENNA_ID),
      isArchiveAreaDiscovered: () => zoneRegistry.isDiscovered('fg-zone-archive'),
    });
    const readDocumentIds = new Set<string>();
    const endingSequenceController = new EndingSequenceController();
    const restartController = new RestartController();
    let openFinalDecisionHandler: () => boolean = () => false;

    // ----- Register static definitions -------------------------------------
    for (const itemDef of FACILITY_ITEM_DEFS) {
      itemRegistry.register(itemDef);
    }
    for (const doc of FACILITY_DOCUMENTS) {
      documentRegistry.register(doc);
    }
    const investigationStore = new InvestigationStore();
    for (const sDoc of STRUCTURED_DOCUMENTS) {
      if (!documentRegistry.get(sDoc.id)) {
        documentRegistry.register({
          id: sDoc.id,
          title: sDoc.title,
          ...(sDoc.date !== undefined ? { date: sDoc.date } : {}),
          ...(sDoc.author !== undefined ? { author: sDoc.author } : {}),
          blocks: sDoc.pages.map((p) => ({ kind: 'paragraph' as const, text: p })),
        });
      }
    }

    investigationStore.subscribeEvents((event) => {
      const factId =
        event.kind === 'clue-discovered'
          ? event.clue.narrativeFactId
          : event.kind === 'chain-resolved'
            ? event.chain.resolvedFactId
            : undefined;
      // Reading about something is not doing it: earned facts stay with the
      // systems that observe the real event (see GameFlowCoordinator).
      if (factId !== undefined && !isEarnedFact(factId)) {
        narrativeRegistry.unlockFact(factId);
      }
    });
    for (const zone of FACILITY_ZONES) {
      zoneRegistry.register(zone);
    }
    for (const cp of FACILITY_CHECKPOINTS) {
      checkpointRegistry.register(cp);
    }
    for (const tp of FACILITY_TELEPORTS) {
      teleportRegistry.register(tp);
    }
    for (const source of FACILITY_POWER_SOURCES) {
      powerNetwork.registerSource(source);
    }
    for (const circuit of FACILITY_POWER_CIRCUITS) {
      powerNetwork.registerCircuit(circuit);
    }
    for (const load of FACILITY_POWER_LOADS) {
      powerNetwork.registerLoad(load);
    }

    if (context.environment.isDevelopment) {
      const powerProblems = validatePowerNetworkData({
        sources: FACILITY_POWER_SOURCES,
        circuits: FACILITY_POWER_CIRCUITS,
        loads: FACILITY_POWER_LOADS,
      });
      if (powerProblems.length > 0) {
        throw new Error(`[PowerValidator] ${powerProblems.join('; ')}`);
      }
      const signalProblems = validateSignalDefinitions(FACILITY_SIGNALS, {
        documentIds: FACILITY_DOCUMENTS.map((d) => d.id),
      });
      if (signalProblems.length > 0) {
        throw new Error(`[SignalValidator] ${signalProblems.join('; ')}`);
      }
      const waveguideProblems = validateWaveguideDefinitions(FACILITY_WAVEGUIDES);
      if (waveguideProblems.length > 0) {
        throw new Error(`[WaveguideValidator] ${waveguideProblems.join('; ')}`);
      }
      const antennaProblems = validateAntennaDefinitions(FACILITY_ANTENNA_ARRAYS, {
        powerCircuitIds: FACILITY_POWER_CIRCUITS.map((c) => c.id),
        waveguidePathIds: FACILITY_WAVEGUIDES.map((w) => w.id),
      });
      if (antennaProblems.length > 0) {
        throw new Error(`[AntennaValidator] ${antennaProblems.join('; ')}`);
      }
      // Milestone 0.9: threat/stealth/event authored-data validation.
      const threatProblems = [
        ...validateThreatDefinition(FACILITY_THREAT_DEFINITION, {
          graph: FACILITY_THREAT_GRAPH,
          zoneIds: FACILITY_ZONES.map((z) => z.id),
          safeZoneIds: FACILITY_SAFE_ZONES.map((z) => z.id),
          hidingSpotIds: FACILITY_HIDING_SPOTS.map((h) => h.id),
          checkpointIds: FACILITY_CHECKPOINTS.map((c) => c.id),
          doorIds: ALL_DOOR_DEFS.map((d) => d.id),
        }),
        ...safeZoneRegistry.validate(FACILITY_CHECKPOINTS.map((c) => c.id)),
        ...validateEventDefinitions(FACILITY_THREAT_EVENTS),
      ];
      if (threatProblems.length > 0) {
        throw new Error(`[ThreatValidator] ${threatProblems.join('; ')}`);
      }
    }

    // Per-circuit breakers (all sourced from the generator; the emergency
    // circuit is additionally pre-energized from the battery below,
    // independent of its breaker's own Open/Closed bookkeeping).
    const breakers = new Map<PowerCircuitId, BreakerController>();
    for (const circuit of FACILITY_POWER_CIRCUITS) {
      breakers.set(
        circuit.id,
        new BreakerController(
          {
            id: `brk-${circuit.id}`,
            circuitId: circuit.id,
            sourceId: GENERATOR_SOURCE_ID,
            displayName: circuit.displayName,
          },
          powerNetwork,
        ),
      );
    }
    const distributionPanel = new DistributionPanelController(
      powerNetwork,
      breakers,
      GENERATOR_SOURCE_ID,
      BATTERY_SOURCE_ID,
    );
    const emergencyPower = new EmergencyPowerController(
      powerNetwork,
      GENERATOR_SOURCE_ID,
      BATTERY_SOURCE_ID,
    );
    emergencyPower.initializeEmergencyPower();

    // ----- Shared resources -------------------------------------------------
    const materials = new FacilityMaterials(scene);
    const geo = new FacilityGeometryHelper(scene, materials.palette);

    // ----- Scene context ----------------------------------------------------
    const ctx: FacilitySceneContext = {
      scene,
      environment: context.environment,
      interactionRegistry,
      documentRegistry,
      itemRegistry,
      doorRegistry,
      pickupRegistry,
      zoneRegistry,
      triggerVolumes,
      checkpointRegistry,
      teleportRegistry,
      inventory,
      facilityState,
      powerNetwork,
      generatorController,
      distributionPanel,
      emergencyPower,
      powerQuery,
      receiverController,
      receiverRuntimeState,
      antennaController,
      waveguideController,
      sourceAnalysisController,
      antennaRuntimeState,
      threatController,
      threatRuntimeState,
      manifestationController,
      stimulusRegistry,
      hidingController,
      hidingSpotRegistry,
      safeZoneRegistry,
      materials,
      geo,
      devConfig: { isDevelopment: context.environment.isDevelopment },
    };

    // ----- Dev-time data validation (throws in dev if data is invalid) ------
    if (context.environment.isDevelopment) {
      // Collect required item ids from door lock requirements
      const doorRequiredItemIds: string[] = [];
      for (const doorDef of ALL_DOOR_DEFS) {
        if (doorDef.lock !== undefined) {
          collectRequiredItemIds(doorDef.lock.requirement, doorRequiredItemIds);
        }
      }
      const problems = validateFacilityData({
        zones: FACILITY_ZONES,
        checkpoints: FACILITY_CHECKPOINTS,
        teleports: FACILITY_TELEPORTS,
        registeredItemIds: FACILITY_ITEM_DEFS.map((d) => d.id),
        doorRequiredItemIds,
        // Pickup placements: we don't track zone membership statically, so pass empty.
        pickupPlacements: [],
        doorGrants: [],
      });
      if (problems.length > 0) {
        // Non-fatal: log to console so the scene still loads.
        console.warn(`[FacilityValidator]`, problems.join('; '));
      }
    }

    // ----- Build level geometry + interactions ------------------------------
    buildMountainApproach(ctx);
    buildPerimeterGate(ctx, scene);
    buildCourtyard(ctx);
    buildControlBuilding(ctx, scene);
    buildGeneratorBuilding(ctx, scene);
    buildCableTunnel(ctx);
    buildStaffQuarters(ctx, scene);
    buildSupervisorOffice(ctx, scene);
    buildRooftopAntennaDeck(ctx, scene);
    buildDistributionPanel(ctx, scene);
    buildReceiverConsole(ctx, scene);
    buildCommandTerminal(ctx, scene, {
      checkAccess: () => finalDecisionController.checkTerminalAccess(),
      onActivate: () => openFinalDecisionHandler(),
    });
    buildAntennaControls(ctx, scene);
    buildWaveguideNetwork(ctx, scene);
    const dishAssemblyPositions = new Map<string, Vector3>([
      [ANTENNA_NORTH_DISH_ID, new Vector3(-6, 6, 24)],
      [ANTENNA_EAST_RELAY_ID, new Vector3(6, 6, 24)],
      [ANTENNA_TOWER_DIAGNOSTIC_ID, new Vector3(0, 6, 20)],
    ]);
    const dishAssemblies: DishAssemblyHandle = buildDishAssemblies(
      ctx,
      scene,
      antennaController,
      FACILITY_ANTENNA_ARRAYS,
      dishAssemblyPositions,
    );
    const powerIndicatorBindings = buildPoweredIndicators(ctx, scene);
    const receiverBindings = bindFacilityReceiver(ctx);
    const antennaBindings = bindFacilityAntenna(ctx);

    // ----- Threat world integration (Milestone 0.9) -------------------------
    const threatProps = buildThreatProps(ctx, scene);
    const hidingPromptGate: HidingPromptGate = { enabled: false };
    const hidingSpotsHandle = buildHidingSpots(
      ctx,
      scene,
      hidingSpotRegistry,
      threatRuntimeState,
      hidingPromptGate,
    );
    if (context.environment.isDevelopment) {
      const hidingProblems = hidingSpotRegistry.validate(FACILITY_ZONES.map((z) => z.id));
      if (hidingProblems.length > 0) {
        throw new Error(`[ThreatValidator] ${hidingProblems.join('; ')}`);
      }
    }

    context.onPhysicsReady();

    // ----- Start screen -----------------------------------------------------
    // Development goes straight into the game unless asked for with ?title=on.
    const titled =
      !context.environment.isDevelopment ||
      new URLSearchParams(window.location.search).get('title') === 'on';
    let menu: StartMenu | null = null;

    // ----- Player -----------------------------------------------------------
    const controller = new FirstPersonController(
      scene,
      DEFAULT_PLAYER_CONFIG,
      { position: SPAWN_POSITION, yaw: SPAWN_YAW, pitch: 0 },
      {
        input: context.input,
        settings: context.settings,
        environment: context.environment,
        canvas: context.canvas,
        overlayParent: context.overlayParent,
        pointerLockPromptLabel: 'Click to enter Station Echo',
        ...(titled && { onMouseLetGo: () => openPause() }),
      },
    );

    const titleCamera = new TitleCamera(
      scene,
      controller.viewCamera,
      () => context.settings.getState().reducedMotion,
    );
    // The station is loaded round the view the player will see first.
    if (titled) titleCamera.place(0);

    // ----- Art --------------------------------------------------------------
    if (await artReady) {
      horizonVista.dispose();
      weather.dispose();
      await art.apply({
        ctx,
        scene,
        camera: controller.viewCamera,
        signalStrength: () => (atmosphere.currentPhase === 'SignalDistortion' ? 1 : 0),
        ...(titled && { sight: 20 }), // the checkpoint stands in the title's picture
      });
    }

    // ----- Audio System (Milestone 1.1) -------------------------------------
    const audioManager = new AudioManager(true);
    const audioBridge = createAudioBridge({
      audio: audioManager,
      storm: () => art.weather?.strength ?? 0.5,
      scene,
      controller,
      zoneRegistry,
      powerNetwork,
      generatorController,
      receiverController,
      threatController,
      settings: context.settings,
      isIndoors: () => {
        const { x, y, z } = controller.viewCamera.globalPosition;
        return zoneAt(x, y, z) !== undefined;
      },
    });

    // ----- UI views ---------------------------------------------------------
    const reticleView = new CrosshairReticleView(context.overlayParent);
    const promptView = new InteractionPromptView(context.overlayParent, (hovered) => {
      reticleView.setInteractableHover(hovered);
    });
    const inspectionOverlay = new InspectionOverlay(context.overlayParent);
    const readerView = new DocumentReaderView(context.overlayParent);
    const notificationView = new InventoryNotificationView(context.overlayParent);
    const inventoryViewer = new InventoryViewer(context.overlayParent, inventory, itemRegistry);
    const distributionPanelView = new DistributionPanelView(
      context.overlayParent,
      () => distributionPanel.getPanelData(),
      (circuitId) => distributionPanel.toggleCircuit(circuitId as PowerCircuitId),
    );
    const powerStatusView = new PowerStatusView(context.overlayParent, powerNetwork);
    const generatorStatusView = new GeneratorStatusView(context.overlayParent, generatorController);
    const powerPanelSession = new PowerPanelSession(
      distributionPanel,
      distributionPanelView,
      controller,
      context.canvas,
    );
    const receiverPanelView = new ReceiverPanelView(
      context.overlayParent,
      receiverController,
      () => {
        const id = receiverController.getSnapshot().activeSignalId;
        return id !== null ? receiverController.getSignalDefinition(id) : undefined;
      },
      (documentId: string) => documentRegistry.get(documentId),
    );
    const receiverPanelSession = new ReceiverPanelSession(
      receiverController,
      receiverPanelView,
      controller,
      context.canvas,
    );
    const antennaPanelView = new AntennaPanelView(
      context.overlayParent,
      antennaController,
      waveguideController,
      sourceAnalysisController,
      (id) => FACILITY_ANTENNA_ARRAYS.find((a) => a.id === id),
      () => receiverController.getSnapshot().metrics,
      () => antennaController.isPowered,
      () =>
        FACILITY_SIGNALS.filter((s) => s.requiredForProgression).every((s) =>
          receiverController.isDecoded(s.id),
        ),
    );
    const antennaPanelSession = new AntennaPanelSession(
      antennaController,
      antennaPanelView,
      controller,
      context.canvas,
    );

    // ----- Threat / hiding UI (Milestone 0.9) -------------------------------
    const hidingOverlayView = new HidingOverlay(context.overlayParent);
    const detectionMeterView = new DetectionMeterView(context.overlayParent);
    const encounterStatusView = new EncounterStatusView(context.overlayParent);
    const hidingSession = new HidingSession(scene, hidingController, controller, hidingOverlayView);

    // Inventory events → pickup notifications.
    const unsubInventory = inventory.subscribe((event) => {
      if (event.kind === 'item-added') {
        const def = itemRegistry.get(event.itemId);
        notificationView.notify(def?.displayName ?? event.itemId);
      }
    });

    // ----- Interaction controllers -----------------------------------------
    const inspection = new InspectionController(scene, controller, inspectionOverlay);
    const documentController = new DocumentController(
      documentRegistry,
      readerView,
      controller,
      context.canvas,
      context.errorReporter,
    );

    const fieldNotesUI = new FieldNotesUI(
      document.body,
      investigationStore,
      controller,
      context.canvas,
    );

    inspection.onClueDiscovered((clueId) => {
      investigationStore.discoverClue(clueId);
    });

    const debugView = context.environment.isDevelopment
      ? new InteractionDebugView(scene, DEFAULT_INTERACTION_CONFIG.probeDistance)
      : null;
    const doorDebugView = context.environment.isDevelopment
      ? new DoorDebugView(scene, doorRegistry)
      : null;

    const interaction = new InteractionSystem({
      scene,
      player: controller,
      input: context.input,
      registry: interactionRegistry,
      environment: context.environment,
      errorReporter: context.errorReporter,
      promptView,
      inspection,
      documents: documentController,
      config: DEFAULT_INTERACTION_CONFIG,
      debugView,
      inventoryViewer,
      powerPanel: powerPanelSession,
      receiverPanel: receiverPanelSession,
      antennaPanel: antennaPanelSession,
      hidingSession,
    });

    // ----- Threat / event-director bindings (Milestone 0.9) -----------------
    let torch: Flashlight | null = null;
    const threatBindings = bindFacilityThreat({
      torchOn: () => torch?.on ?? false,
      ctx,
      scene,
      player: controller,
      interaction,
      threatController,
      threatRuntimeState,
      manifestationController,
      stimuli: stimulusRegistry,
      hidingController,
      hidingSession,
      safeZones: safeZoneRegistry,
      props: threatProps,
      detectionMeter: detectionMeterView,
      encounterStatus: encounterStatusView,
      hidingPromptGate,
    });

    // ----- Milestone 1.0: Game Flow, Objectives, Hints & Endings ------------
    const objectiveHUDView = new ObjectiveHUDView(context.overlayParent, objectiveController);
    let activeFinalDecisionView: FinalDecisionView | null = null;
    let activeEndingCinematicView: EndingCinematicView | null = null;
    let activePostEndingView: PostEndingView | null = null;

    let decisionInputLock: InputLockToken | null = null;
    let endingInputLock: InputLockToken | null = null;

    const closeFinalDecision = () => {
      if (activeFinalDecisionView) {
        activeFinalDecisionView.dispose();
        activeFinalDecisionView = null;
      }
      if (decisionInputLock) {
        controller.releaseInputLock(decisionInputLock);
        decisionInputLock = null;
      }
      finalDecisionController.cancelSelection();
      interaction.leaveSceneMode();
      controller.setPointerLockPromptSuppressed(false);
      objectiveHUDView.setModalSuppressed(false);
    };

    /** Tears down the ending overlays and hands input back to the player. */
    const closeEnding = () => {
      activeEndingCinematicView?.dispose();
      activeEndingCinematicView = null;
      activePostEndingView?.dispose();
      activePostEndingView = null;
      if (endingInputLock) {
        controller.releaseInputLock(endingInputLock);
        endingInputLock = null;
      }
      interaction.leaveSceneMode();
      controller.setPointerLockPromptSuppressed(false);
      objectiveHUDView.setModalSuppressed(false);
    };

    const showPostEndingSummary = (pathway: EndingPathway) => {
      const stats = {
        pathway,
        elapsedSeconds: gameFlowState.elapsedPlaytimeSeconds,
        discoveredFactsCount: narrativeRegistry.getDiscoveredFacts().length,
        totalFactsCount: Object.keys(NARRATIVE_FACT_DEFINITIONS).length,
        readDocumentsCount: FACILITY_DOCUMENTS.filter((d) => readDocumentIds.has(d.id)).length,
        totalDocumentsCount: FACILITY_DOCUMENTS.length,
        checkpointsCount: checkpointRegistry.activatedCount,
        totalCheckpointsCount: checkpointRegistry.totalCount,
      };

      activePostEndingView = new PostEndingView(context.overlayParent, stats, {
        onRestart: () => restartController.restart(),
        // The outcome stays recorded: the terminal remains locked until restart.
        onContinueExploring: () => closeEnding(),
      });
    };

    const operateBreaker = (circuitId: PowerCircuitId, closed: boolean): AtomicEffect => ({
      label: `${closed ? 'close' : 'open'} breaker ${circuitId}`,
      apply: () => {
        const breaker = breakers.get(circuitId);
        if (breaker === undefined) throw new Error(`No breaker for ${circuitId}`);
        if (breaker.isClosed === closed) return () => {};
        const result = closed ? breaker.close() : breaker.open();
        if (!result.ok) throw new Error(result.reason ?? 'BREAKER REJECTED');
        return () => {
          if (closed) breaker.open();
          else breaker.close();
        };
      },
    });
    const isolateWaveguides = (): AtomicEffect[] =>
      waveguideController.getAllSnapshots().map(({ id, currentPortId }) => ({
        label: `isolate waveguide ${id}`,
        apply: () => {
          const { correctPortId } = waveguideController.getDefinition(id) ?? {};
          const idlePort = waveguideController
            .listPortOptions(id)
            .find((port) => port.id !== correctPortId);
          if (idlePort === undefined) throw new Error(`No idle port on ${id}`);
          waveguideController.setPort(id, idlePort.id);
          return () => waveguideController.setPort(id, currentPortId);
        },
      }));
    const disturbLight = (lightId: string): AtomicEffect => ({
      label: `disturb ${lightId}`,
      apply: () => {
        const light = threatProps.lights.get(lightId);
        if (light === undefined) throw new Error(`No fixture ${lightId}`);
        const previous = light.mode;
        light.setMode('blink');
        return () => light.setMode(previous);
      },
    });

    /** What each protocol does to the station, through the same controls the player uses. */
    const endingEffects = (pathway: EndingPathway): AtomicEffect[] => {
      switch (pathway) {
        case 'SILENCE': // receiver path cut, antennas dark, receiver unpowered
          return [
            ...isolateWaveguides(),
            operateBreaker(CIRCUIT_ROOFTOP_ANTENNA_ID, false),
            operateBreaker(CIRCUIT_CONTROL_ROOM_ID, false),
          ];
        case 'RESPONSE': // array keeps transmitting; something in the building answers
          return [
            operateBreaker(CIRCUIT_ROOFTOP_ANTENNA_ID, true),
            disturbLight(LIGHT_CTRL_CORRIDOR),
            disturbLight(PHONE_DUTY_DESK),
          ];
        case 'ARCHIVE': // recording preserved on site, no path left to transmit
          return [...isolateWaveguides(), operateBreaker(CIRCUIT_ROOFTOP_ANTENNA_ID, false)];
      }
    };
    /** Dev-only fault injection for the commit-failure path. */
    let failNextEndingCommit = false;

    /**
     * Confirms the selected protocol. World effects, flow state and the
     * recorded choice either all apply or none do; on failure the terminal
     * stays open, usable and reports the problem.
     */
    const confirmEnding = (): EndingPathway | null => {
      const pathway = finalDecisionController.confirmSelectedPathway();
      if (pathway === null) return null;
      try {
        const effects = endingEffects(pathway);
        if (failNextEndingCommit) {
          failNextEndingCommit = false;
          effects.push({
            label: 'injected fault',
            apply: () => {
              throw new Error('Injected ending fault');
            },
          });
        }
        effects.push({
          label: 'record ending',
          apply: () => {
            gameFlowState.chooseEnding(pathway);
            return () => gameFlowState.revokeEndingChoice();
          },
        });
        applyAtomically(effects);
      } catch (error) {
        finalDecisionController.revokeConfirmation();
        activeFinalDecisionView?.showFailure(
          'PROTOCOL FAILED — STATION STATE RESTORED. SELECT A DIRECTIVE TO RETRY.',
        );
        context.errorReporter.reportRecoverable(
          GameError.wrap('unexpected', error, `Ending '${pathway}' could not be carried out`),
        );
        return null;
      }
      gameFlowState.unlockEnding(pathway);
      flowCoordinator.onEndingCommitted();
      startEndingFlow(pathway);
      return pathway;
    };

    const startEndingFlow = (pathway: EndingPathway) => {
      endingInputLock = controller.acquireInputLock('ending');
      interaction.enterSceneMode('ending');
      activeFinalDecisionView?.dispose();
      activeFinalDecisionView = null;
      if (decisionInputLock) {
        controller.releaseInputLock(decisionInputLock);
        decisionInputLock = null;
      }

      // The view subscribes first, or the opening phase would never be shown.
      activeEndingCinematicView = new EndingCinematicView(
        context.overlayParent,
        endingSequenceController,
        {
          onComplete: () => {
            activeEndingCinematicView?.dispose();
            activeEndingCinematicView = null;
            gameFlowState.completeEnding();
            gameFlowState.enterPostCompletion();
            showPostEndingSummary(pathway);
            void saveRestoreService.saveGame('autosave').catch(() => {});
          },
        },
      );
      endingSequenceController.startEnding(pathway);
    };

    openFinalDecisionHandler = () => {
      if (!finalDecisionController.checkTerminalAccess().available) return false;
      // Refused while hiding, reading, inspecting, in the inventory or at a panel.
      if (!interaction.enterSceneMode('final-decision')) return false;
      decisionInputLock = controller.acquireInputLock('final-decision');
      controller.setPointerLockPromptSuppressed(true);
      if (document.pointerLockElement !== null) {
        document.exitPointerLock();
      }
      objectiveHUDView.setModalSuppressed(true);
      narrativeRegistry.unlockFact('FinalTerminalAccessed');
      hintController.notifyProgress();

      activeFinalDecisionView = new FinalDecisionView(
        context.overlayParent,
        finalDecisionController,
        { onClose: () => closeFinalDecision(), onConfirm: () => confirmEnding() },
      );
      return true;
    };

    const requiredSignalIds = FACILITY_SIGNALS.filter((s) => s.requiredForProgression).map(
      (s) => s.id,
    );
    const flowCoordinator = new GameFlowCoordinator({
      flow: gameFlowState,
      objectives: objectiveController,
      hints: hintController,
      narrative: narrativeRegistry,
      readMilestones: () => {
        const generator = generatorController.generatorState;
        const generatorRunning = generator === 'Running' || generator === 'RunningUnstable';
        const transmissionDecoded = requiredSignalIds.every((id) =>
          receiverController.isDecoded(id),
        );
        return {
          perimeterReached:
            zoneRegistry.isDiscovered('fg-zone-security-booth') ||
            zoneRegistry.isDiscovered('fg-zone-courtyard'),
          controlBuildingEntered: zoneRegistry.isDiscovered('fg-zone-control-lobby'),
          generatorAccessFound:
            generatorRunning ||
            inventory.has('fg-generator-key') ||
            zoneRegistry.isDiscovered('fg-zone-generator-hall'),
          generatorRunning,
          controlRoomPowered: powerNetwork.isCircuitEnergized(CIRCUIT_CONTROL_ROOM_ID),
          signalLocked:
            transmissionDecoded || receiverController.getSnapshot().lockState === 'Locked',
          transmissionDecoded,
          sourceAnalysisResolved: antennaRuntimeState.isRevealComplete,
          encounterSurvived: threatRuntimeState.hasCompletedEncounter(ENCOUNTER_FIRST_CONTACT_ID),
        };
      },
    });
    const syncFlow = (): void => flowCoordinator.sync();
    /** Every chapter entered since boot, for diagnostics and duplicate checks. */
    const chapterHistory: string[] = [];
    const flowUnsubscribers: Array<() => void> = [
      zoneRegistry.onZoneEvent(syncFlow),
      inventory.subscribe(syncFlow),
      generatorController.subscribe(syncFlow),
      powerNetwork.subscribe(syncFlow),
      antennaRuntimeState.subscribe(syncFlow),
      threatRuntimeState.subscribe(syncFlow),
      receiverController.subscribe((event) => {
        syncFlow();
        if (event.kind === 'DecodeCompleted' && event.signalId !== undefined) {
          // The receiver panel shows the transcript itself, timestamp included.
          const transcript = receiverController.getSignalDefinition(event.signalId);
          if (transcript !== undefined) readDocumentIds.add(transcript.transcriptDocumentId);
          narrativeRegistry.unlockFact('ImpossibleTimestampNoticed');
        }
      }),
      gameFlowState.subscribe((event) => {
        if (event.kind !== 'ChapterChanged') return;
        chapterHistory.push(event.chapter);
        reportSoftLocks(`entering ${event.chapter}`);
      }),
    ];
    const reportSoftLocks = (when: string): void => {
      for (const issue of checkpointSnapshotManager.validateCurrent().issues) {
        console.warn(`[ProgressionRecovery] ${when}: ${issue.code} — ${issue.message}`);
      }
    };

    const startGame = () => {
      gameFlowState.startGame();
      flowCoordinator.sync();
    };

    checkpointSnapshotManager.registerProvider(() => {
      const snap = controller.getDebugSnapshot();
      const rxSnap = receiverController.getSnapshot();
      const thSnap = threatController.getSnapshot();
      return {
        chapterId: gameFlowState.currentChapterId,
        player: {
          position: [snap.position.x, snap.position.y, snap.position.z],
          yaw: snap.yaw,
        },
        inventory: {
          itemIds: inventory.getSnapshot().entries.map((i) => i.itemId),
          activeSlot: null,
          inspectionHistory: [],
        },
        facility: {
          progressionPhase: facilityState.progressionPhase,
          openedDoorIds: [
            ...doorRegistry
              .getAll()
              .filter((d) => d.isOpen)
              .map((d) => d.id),
          ],
          collectedPickupIds: [
            ...pickupRegistry
              .getAll()
              .filter((p) => p.isCollected)
              .map((p) => p.id),
          ],
          discoveredZoneIds: [...facilityState.getSnapshot().discoveredZoneIds],
          activatedCheckpointIds: [
            ...checkpointRegistry
              .getAll()
              .filter((c) => checkpointRegistry.isActivated(c.id))
              .map((c) => c.id),
          ],
        },
        power: facilityState.getSnapshot().power,
        signal: {
          receiverState: rxSnap.mode,
          currentFrequency: rxSnap.controls.frequencyMHz,
          bandwidth: rxSnap.controls.filter,
          lockConfidence: rxSnap.metrics?.effectiveSignalStrength ?? 0,
          decodedTranscripts: [...rxSnap.decodedSignalIds],
        },
        antenna: {
          azimuth: antennaController.selectedArray
            ? (antennaController.getMechanicalState(antennaController.selectedArray)
                ?.currentAzimuthDeg ?? 0)
            : 0,
          elevation: antennaController.selectedArray
            ? (antennaController.getMechanicalState(antennaController.selectedArray)
                ?.currentElevationDeg ?? 0)
            : 0,
          alignmentScore: antennaController.selectedArray
            ? (antennaController.getMetrics(antennaController.selectedArray)?.alignmentQuality ?? 0)
            : 0,
          waveguideRoute: 'Direct',
          telemetryReport: sourceAnalysisController.analysisState === 'Resolved',
        },
        threat: {
          phase: threatRuntimeState.threatPhase,
          alertLevel: thSnap.detection > 0.6 ? 'High' : thSnap.detection > 0.2 ? 'Low' : 'None',
          detectionScore: thSnap.detection,
          encounterSurvivals: narrativeRegistry.hasFact('ThreatEncounterSurvived') ? 1 : 0,
        },
        narrative: narrativeRegistry.captureSnapshot(),
        objectives: objectiveController.captureSnapshot(),
        hints: hintController.captureSnapshot(),
      };
    });

    checkpointSnapshotManager.registerConsumer((snapshot) => {
      controller.teleportTo(
        new Vector3(
          snapshot.player.position[0],
          snapshot.player.position[1],
          snapshot.player.position[2],
        ),
        snapshot.player.yaw,
      );
      narrativeRegistry.restoreSnapshot(snapshot.narrative);
      objectiveController.restoreSnapshot(snapshot.objectives);
      hintController.restoreSnapshot(snapshot.hints);
      if (snapshot.threat.detectionScore >= 1.0) {
        threatBindings.resetAll();
      }
      // The world itself was never rolled back, so progress since is still real.
      flowCoordinator.sync();
      reportSoftLocks('checkpoint restore');
    });

    let touchControls: TouchControls | null = null;
    if (!titled) startGame();

    const handsAudio = new HandsAudioSystem(audioManager, {
      doors: doorRegistry,
      inventory,
      mode: () => interaction.currentMode,
      generator: generatorController,
      controlAt: (control) => {
        const id = GENERATOR_CONTROLS[control];
        const mesh = id && interactionRegistry.get(`fg-gen-ctrl-${id}`)?.meshes[0];
        return mesh ? mesh.getAbsolutePosition() : null;
      },
    });
    art.onLit = (place) => {
      // A relay drops in, then the tubes catch.
      const near = { refDistance: 3, maxDistance: 45 };
      audioManager.playSpatial('gate_shut', 'sfx', place, { ...near, volume: 0.5, rate: 0.9 });
      audioManager.playSpatial('electrical_spark', 'sfx', place, { ...near, volume: 0.25 });
    };
    for (const target of interactionRegistry.all()) {
      if (!(target instanceof DrawerTarget)) continue;
      target.onSound = (sound, at) => {
        const clip = sound === 'open' ? 'drawer_open' : 'drawer_shut';
        audioManager.playSpatial(clip, 'sfx', at, { volume: 0.7 });
      };
    }

    const flashlight = new Flashlight({
      scene,
      camera: controller.viewCamera,
      input: context.input,
      physical: art.tier.pbr,
      shadows: art.tier.preset === 'high',
      onSwitch: () => audioManager.play('torch_click', 'sfx', { volume: 0.5 }),
      usable: () => interaction.currentMode === 'gameplay' && controller.isGameplayViewActive,
    });

    torch = flashlight;

    const motorOf = (): PlayerMotorView | undefined =>
      (controller as unknown as { motor?: { motorState: PlayerMotorView } }).motor?.motorState;
    // A loaded or restarted game begins in its own weather.
    let settleWeather = true;
    const storyAct = (): 0 | 1 | 2 =>
      antennaRuntimeState.isRevealComplete
        ? 2
        : generatorController.snapshot.state === 'Running'
          ? 1
          : 0;
    // Automated checks need the station to themselves unless they ask for it.
    const asked = new URLSearchParams(window.location.search).get('presence');
    const haunted = asked === 'on' || (asked !== 'off' && !navigator.webdriver);
    const captions = new CaptionView(context.overlayParent);
    const phone =
      art.telephone === null
        ? null
        : new DutyPhone({
            model: art.telephone,
            camera: controller.viewCamera,
            audio: audioManager,
            say: (words, seconds) => captions.say(words, seconds),
          });
    if (phone !== null) interactionRegistry.register(phone);
    const presence =
      art.stage === null
        ? null
        : new StationPresence({
            camera: controller.viewCamera,
            audio: audioManager,
            doors: doorRegistry,
            stage: art.stage,
            feet: () => motorOf()?.footPosition ?? controller.viewCamera.globalPosition,
            act: storyAct,
            ring: () => phone?.ring() ?? false,
            inPlay: () =>
              menu?.isOpen !== true &&
              interaction.currentMode === 'gameplay' &&
              controller.isGameplayViewActive,
            danger: () => {
              const { threatState } = threatController;
              if (threatState === 'Dormant' || threatState === 'Inactive') return 0;
              return Math.max(0.5, threatController.getSnapshot().detection);
            },
          });

    if (usesTouch()) {
      /** The view under a finger; the engine scales screen pixels itself. */
      const rayAt = (x: number, y: number): Ray => {
        const bounds = context.canvas.getBoundingClientRect();
        return scene.createPickingRay(
          x - bounds.left,
          y - bounds.top,
          Matrix.Identity(),
          controller.viewCamera,
        );
      };
      touchControls = new TouchControls(context.overlayParent, {
        canvas: context.canvas,
        input: context.input,
        mode: () => interaction.currentMode,
        covered: () => menu?.isOpen === true || fieldNotesUI.isOpen,
        ...(titled && { onPause: () => openPause() }),
        grab: (x, y) => {
          const ray = rayAt(x, y);
          return interaction.grabAlong(ray.origin, ray.direction);
        },
        dragGrabbed: (dx, dy) => interaction.dragGrabbed(dx, dy),
        releaseGrabbed: (tapped) => interaction.releaseGrabbed(tapped),
        tap: (x, y) => {
          const ray = rayAt(x, y);
          interaction.tapAlong(ray.origin, ray.direction);
        },
      });
    }

    reportSoftLocks('boot');

    const saveManager = new SaveManager();
    const saveRestoreService = new SaveRestoreService(
      {
        scene,
        controller,
        facilityState,
        zoneRegistry,
        checkpointRegistry,
        powerNetwork,
        generatorController,
        inventory,
        pickupRegistry,
        doorRegistry,
        receiverController,
        antennaController,
        sourceAnalysisController,
        threatController,
        threatRuntimeState,
        narrativeRegistry,
        objectiveController,
        hintController,
        gameFlowState,
        investigationStore,
        waveguideController,
        receiverRuntimeState,
        antennaRuntimeState,
        readDocumentIds,
        hooks: {
          restoreCircuits: (activeCircuitIds) => {
            pushWaveguideQuality();
            for (const breaker of breakers.values()) breaker.reset();
            powerNetwork.reset();
            emergencyPower.initializeEmergencyPower();
            if (generatorController.snapshot.mainBreaker === 'Closed') {
              emergencyPower.onGeneratorMainBreakerClosed();
            }
            for (const id of activeCircuitIds) {
              const circuitId = id as PowerCircuitId;
              if (!powerNetwork.isCircuitEnergized(circuitId)) breakers.get(circuitId)?.close();
            }
            mirrorGenerator();
          },
          restoreThreat: (encounterResolved) => threatBindings.restore(encounterResolved),
          afterRestore: (snapshot) => {
            closeFinalDecision();
            endingSequenceController.reset();
            closeEnding();
            finalDecisionController.restoreConfirmed(snapshot.ending?.chosenEndingId ?? null);
            gameFlowState.startGame();
            flowCoordinator.sync();
            reportSoftLocks('save restore');
          },
        },
      },
      saveManager,
    );

    // ----- Start screen and pause -------------------------------------------
    let titleLock: InputLockToken | null = null;
    const holdStill = (): void => {
      titleLock ??= controller.acquireInputLock('menu');
      controller.setPointerLockPromptSuppressed(true);
      if (document.pointerLockElement !== null) document.exitPointerLock();
    };
    const openPause = (): void => {
      if (menu === null || menu.isOpen) return;
      holdStill();
      audioManager.setBusMuted('master', true);
      menu.openPause();
    };
    // Heard before any open page closes itself on the same key.
    const onEscape = (event: KeyboardEvent): void => {
      if (event.code !== 'Escape' || menu === null || menu.isOpen) return;
      if (interaction.currentMode !== 'gameplay' || fieldNotesUI.isOpen) return;
      event.stopPropagation();
      openPause();
    };
    if (titled) window.addEventListener('keydown', onEscape, true);
    const openTitle = (): void => {
      if (menu === null) return;
      holdStill();
      titleCamera.active = true;
      art.onTitle = true;
      audioManager.setBusMuted('master', false);
      void menu.openTitle();
    };
    const leaveTitle = (): void => {
      titleCamera.active = false;
      art.onTitle = false;
    };
    if (titled) {
      const phoneSized = usesTouch();
      menu = new StartMenu(context.overlayParent, {
        settings: context.settings,
        graphics: {
          now: art.tier.preset,
          ...(!phoneSized && {
            choose: (preset) => {
              keepGraphics(preset);
              window.location.reload();
            },
          }),
        },
        saved: async () => {
          const save = await saveManager.loadGame('autosave');
          if (save === null) return null;
          const { chapterId, playtimeSeconds } = save.metadata;
          const chapter = CHAPTER_DEFINITIONS[chapterId as GameChapter]?.displayName;
          if (chapter === undefined) return null;
          return { chapter, minutes: Math.round(playtimeSeconds / 60) };
        },
        onNew: () => {
          leaveTitle();
          if (gameFlowState.elapsedPlaytimeSeconds > 0) restartController.restart();
          else startGame();
          controller.setPointerLockPromptSuppressed(false); // while the click still counts
        },
        onContinue: async () => {
          if (!(await saveRestoreService.loadGame('autosave'))) return false;
          leaveTitle();
          return true;
        },
        onResume: () => audioManager.setBusMuted('master', false),
        onQuit: () => {
          restartController.restart();
          openTitle();
        },
        onPlay: () => {
          if (titleLock !== null) controller.releaseInputLock(titleLock);
          titleLock = null;
          controller.setPointerLockPromptSuppressed(false);
        },
      });
      openTitle();
    }

    let saveShortcutHandler: ((e: KeyboardEvent) => void) | null = null;
    if (context.environment.isDevelopment && typeof window !== 'undefined') {
      (
        window as unknown as { __TLS_TEST_INVESTIGATION_BRIDGE__?: unknown }
      ).__TLS_TEST_INVESTIGATION_BRIDGE__ = {
        discoverClue: (id: string) => investigationStore.discoverClue(id),
        discoverDocument: (id: string) => investigationStore.discoverDocument(id),
        getDiscoveredClues: () => investigationStore.getDiscoveredClues(),
        getCompletedChains: () => investigationStore.getCompletedChains(),
        openFieldNotes: () => fieldNotesUI.open(),
        closeFieldNotes: () => fieldNotesUI.close(),
        isFieldNotesOpen: () => fieldNotesUI.isOpen,
      };

      saveShortcutHandler = (e: KeyboardEvent) => {
        if (e.key === 'F5' || (e.ctrlKey && e.key.toLowerCase() === 's')) {
          e.preventDefault();
          void saveRestoreService.saveGame('quicksave').then((ok) => {
            if (ok) notificationView.notify('Game Saved (QuickSave)');
          });
        } else if (e.key === 'F9') {
          e.preventDefault();
          void saveRestoreService.loadGame('quicksave').then((ok) => {
            if (ok) notificationView.notify('Game Loaded (QuickLoad)');
          });
        }
      };
      window.addEventListener('keydown', saveShortcutHandler);
    }

    const unsubCheckpoint = checkpointRegistry.subscribe((checkpointId) => {
      checkpointSnapshotManager.captureCheckpoint(checkpointId);
      saveRestoreService.saveGame('autosave').catch(() => {});
    });

    const unsubDocs = documentController.subscribeOpened((docId) => {
      hintController.notifyProgress();
      readDocumentIds.add(docId);
      investigationStore.discoverDocument(docId);
      if (docId === 'doc-facility-entry-log') {
        narrativeRegistry.unlockFact('SecurityLogRead');
      } else if (docId === 'doc-archive-report') {
        narrativeRegistry.unlockFact('ArchiveEvidenceDiscovered');
      }
    });

    const unsubAntennaEvents = antennaController.subscribe((event) => {
      if (event.kind === 'Aligned') {
        narrativeRegistry.unlockFact('AntennaAligned');
        objectiveController.completeStep('obj-analyze-source', 'step-align-antenna');
        hintController.notifyProgress();
      }
    });

    const pushWaveguideQuality = (): void => {
      for (const array of FACILITY_ANTENNA_ARRAYS) {
        antennaController.setWaveguideQuality(
          array.id,
          waveguideController.getSnapshot(array.waveguidePathId)?.continuity ?? 0,
        );
      }
    };

    // Zone/trigger polling skips stationary frames by caching this position.
    const lastCheckedPosition = new Vector3(NaN, NaN, NaN);

    restartController.registerSystem({
      reset: () => {
        // Overlays first, so nothing is left holding input or a mode.
        inspection.close();
        documentController.close();
        inventoryViewer.close();
        fieldNotesUI.close();
        powerPanelSession.close();
        receiverPanelSession.close();
        antennaPanelSession.close();
        closeFinalDecision();
        endingSequenceController.reset();
        closeEnding();

        // Stops flow syncing until startGame() below.
        gameFlowState.reset();
        narrativeRegistry.reset();
        objectiveController.reset();
        hintController.reset();
        finalDecisionController.reset();
        investigationStore.reset();
        readDocumentIds.clear();
        checkpointSnapshotManager.clear();

        facilityState.reset();
        generatorController.reset();
        // Breakers before the network: opening them emits the power-loss
        // events that switch lights and equipment off.
        for (const breaker of breakers.values()) breaker.reset();
        powerNetwork.reset();
        receiverController.reset();
        receiverRuntimeState.reset();
        antennaController.reset();
        waveguideController.reset();
        sourceAnalysisController.reset();
        antennaRuntimeState.reset();
        pushWaveguideQuality();
        emergencyPower.initializeEmergencyPower();

        inventory.reset();
        for (const pickup of pickupRegistry.getAll()) pickup.setCollected(false);
        for (const door of doorRegistry.getAll()) door.resetToInitial();
        controller.teleportTo(SPAWN_POSITION, SPAWN_YAW);
        zoneRegistry.reset();
        checkpointRegistry.reset();
        triggerVolumes.reset();
        lastCheckedPosition.set(NaN, NaN, NaN);
        threatBindings.resetAll();
        presence?.reset();
        phone?.reset();
        settleWeather = true;
        startGame();
      },
    });

    let gameFlowDebugOverlay: GameFlowDebugOverlay | null = null;
    if (context.environment.isDevelopment) {
      gameFlowDebugOverlay = new GameFlowDebugOverlay(
        context.overlayParent,
        gameFlowState,
        objectiveController,
        hintController,
        narrativeRegistry,
        (targetChapter: GameChapterId) => {
          gameFlowState.transitionChapter(targetChapter);
        },
      );
    }

    // ----- Dev overlays (F7, F8, F9) ---------------------------------------
    let removeDoorDebugListener: (() => void) | null = null;
    if (doorDebugView !== null) {
      removeDoorDebugListener = context.input.onAction((action) => {
        if (action === InputAction.ToggleDoorDebug) {
          doorDebugView.toggle();
        }
      });
    }

    // F8 teleport menu (dev only)
    let teleportMenu: TeleportMenuOverlay | null = null;
    let removeTeleportListener: (() => void) | null = null;
    if (context.environment.isDevelopment) {
      teleportMenu = new TeleportMenuOverlay(context.overlayParent, FACILITY_TELEPORTS, controller);
      removeTeleportListener = context.input.onAction((action) => {
        if (action === InputAction.ToggleTeleport) {
          teleportMenu?.toggle();
        }
      });
    }

    // F9 facility debug overlay (dev only)
    let facilityDebugOverlay: FacilityDebugOverlay | null = null;
    let removeFacilityDebugListener: (() => void) | null = null;
    if (context.environment.isDevelopment) {
      facilityDebugOverlay = new FacilityDebugOverlay(
        context.overlayParent,
        facilityState,
        zoneRegistry,
        checkpointRegistry,
      );
      removeFacilityDebugListener = context.input.onAction((action) => {
        if (action === InputAction.ToggleFacilityDebug) {
          facilityDebugOverlay?.toggle();
        }
      });
    }

    // F10 power-network debug overlay (dev only)
    let powerDebugOverlay: PowerDebugOverlay | null = null;
    let removePowerDebugListener: (() => void) | null = null;
    if (context.environment.isDevelopment) {
      powerDebugOverlay = new PowerDebugOverlay(
        context.overlayParent,
        scene,
        powerNetwork,
        generatorController,
        INDICATORS.map((i) => ({ id: i.id, position: i.position, circuitId: i.circuitId })),
      );
      removePowerDebugListener = context.input.onAction((action) => {
        if (action === InputAction.TogglePowerDebug) {
          powerDebugOverlay?.toggle();
        }
      });
    }

    // F11 signal/receiver debug overlay (dev only)
    let signalDebugOverlay: SignalDebugOverlay | null = null;
    let removeSignalDebugListener: (() => void) | null = null;
    if (context.environment.isDevelopment) {
      signalDebugOverlay = new SignalDebugOverlay(context.overlayParent, receiverController);
      removeSignalDebugListener = context.input.onAction((action) => {
        if (action === InputAction.ToggleSignalDebug) {
          signalDebugOverlay?.toggle();
        }
      });
    }

    // F2 antenna/bearing debug overlay (dev only — not F12, which conflicts with browser devtools)
    let antennaDebugOverlay: AntennaDebugOverlay | null = null;
    let removeAntennaDebugListener: (() => void) | null = null;
    if (context.environment.isDevelopment) {
      antennaDebugOverlay = new AntennaDebugOverlay(
        context.overlayParent,
        antennaController,
        waveguideController,
        sourceAnalysisController,
        (id) => FACILITY_ANTENNA_ARRAYS.find((a) => a.id === id),
      );
      removeAntennaDebugListener = context.input.onAction((action) => {
        if (action === InputAction.ToggleAntennaDebug) {
          antennaDebugOverlay?.toggle();
        }
      });
    }

    // F1 threat/stealth debug overlay (dev only)
    let threatDebugOverlay: ThreatDebugOverlay | null = null;
    let removeThreatDebugListener: (() => void) | null = null;
    if (context.environment.isDevelopment) {
      threatDebugOverlay = new ThreatDebugOverlay(
        context.overlayParent,
        scene,
        threatController,
        FACILITY_THREAT_GRAPH,
        hidingSpotRegistry,
        safeZoneRegistry,
        stimulusRegistry,
        threatBindings,
      );
      removeThreatDebugListener = context.input.onAction((action) => {
        if (action === InputAction.ToggleThreatDebug) {
          threatDebugOverlay?.toggle();
        }
      });
    }

    // ----- Power/generator event wiring → facilityState mirror + progression -
    const mirrorGenerator = (): void => {
      const snap = generatorController.snapshot;
      facilityState.recordGeneratorState(snap.state);
      facilityState.recordFuelValve(snap.fuelValve);
      facilityState.recordStarterBattery(snap.starterBattery);
      facilityState.recordEmergencyStop(snap.emergencyStop);
      facilityState.recordControlSelector(snap.selector);
      facilityState.recordMainBreaker(snap.mainBreaker);
    };
    const unsubGeneratorEvents = generatorController.subscribe((event) => {
      const snap = generatorController.snapshot;
      mirrorGenerator();

      if (event.kind === 'GeneratorStarted') {
        facilityState.tryAdvancePhase('GeneratorStarted');
      } else if (event.kind === 'MainBreakerClosed') {
        emergencyPower.onGeneratorMainBreakerClosed();
        facilityState.tryAdvancePhase('MainPowerAvailable');
      } else if (
        event.kind === 'MainBreakerOpened' ||
        event.kind === 'GeneratorFaulted' ||
        (event.kind === 'GeneratorStopped' && snap.state === 'Offline')
      ) {
        emergencyPower.onGeneratorOffline();
      }
    });

    const unsubPowerEvents = powerNetwork.subscribe((event) => {
      if (event.circuitId !== undefined) {
        const state = powerNetwork.getCircuitState(event.circuitId);
        if (state !== undefined) {
          facilityState.recordCircuitState(event.circuitId, state.requested, state.effective);
        }
      }
      if (event.kind === 'source-state-changed' && event.sourceId !== undefined) {
        const state = powerNetwork.getSourceState(event.sourceId);
        if (state !== undefined) {
          facilityState.recordSourceAvailability(event.sourceId, state.availability);
        }
      }
    });

    // Signal-event counters — dev/test-only, used by the repetition/leak
    // e2e suite to prove lock/decode completion events never double-fire.
    const signalEventCounters = {
      lockAcquired: 0,
      lockLost: 0,
      decodeCompleted: 0,
      channelActivityDetected: 0,
    };
    const unsubSignalCounters = receiverController.subscribe((event) => {
      switch (event.kind) {
        case 'LockAcquired':
          signalEventCounters.lockAcquired++;
          break;
        case 'LockLost':
          signalEventCounters.lockLost++;
          break;
        case 'DecodeCompleted':
          signalEventCounters.decodeCompleted++;
          break;
        case 'ChannelActivityDetected':
          signalEventCounters.channelActivityDetected++;
          break;
        default:
          break;
      }
    });

    // ----- Test bridge ------------------------------------------------------
    const removeBridge = installTestBridge(controller, context.environment, context.settings);
    const removeInteractionBridge = installInteractionBridge(
      interaction,
      inspection,
      readerView,
      scene,
      context.environment,
    );
    const removeAccessBridge = installAccessBridge(
      inventory,
      pickupRegistry,
      doorRegistry,
      context.environment,
    );

    // Extend the test bridge with facility-specific surface.
    if (context.environment.isDevelopment) {
      const bridge = window.__TLS_TEST__;
      if (bridge !== undefined) {
        const b = bridge as unknown as Record<string, unknown>;
        b['getFacilityState'] = () => facilityState.getSnapshot();
        b['teleportTo'] = (id: string) => {
          const tp = teleportRegistry.get(id);
          if (tp === undefined) return false;
          controller.teleportTo(new Vector3(tp.position.x, tp.position.y, tp.position.z), tp.yaw);
          return true;
        };

        // ----- Milestone 0.6: power-network test surface -------------------
        b['getPowerSnapshot'] = () => powerNetwork.getSnapshot();
        b['getGeneratorSnapshot'] = () => generatorController.snapshot;
        b['getGeneratorReadiness'] = () => generatorController.readiness;
        b['generatorAction'] = (action: string) => {
          switch (action) {
            case 'openFuelValve':
              generatorController.openFuelValve();
              return true;
            case 'closeFuelValve':
              generatorController.closeFuelValve();
              return true;
            case 'connectBattery':
              generatorController.connectBattery();
              return true;
            case 'disconnectBattery':
              generatorController.disconnectBattery();
              return true;
            case 'releaseEmergencyStop':
              generatorController.releaseEmergencyStop();
              return true;
            case 'engageEmergencyStop':
              generatorController.engageEmergencyStop();
              return true;
            case 'setSelectorManual':
              generatorController.setSelectorManual();
              return true;
            case 'inspect':
              generatorController.inspect();
              return true;
            case 'closeMainBreaker':
              return generatorController.closeMainBreaker() === null;
            case 'stop':
              generatorController.stop();
              return true;
            default:
              return false;
          }
        };
        b['requestCircuit'] = (circuitId: string, sourceId: string, desired: 'on' | 'off') =>
          powerNetwork.requestCircuit(
            circuitId as PowerCircuitId,
            sourceId as PowerSourceId,
            desired,
          );
        b['toggleCircuit'] = (circuitId: string) =>
          distributionPanel.toggleCircuit(circuitId as PowerCircuitId);
        b['openDistributionPanel'] = () => interaction.devActivate('fg-distribution-panel');
        b['closeDistributionPanel'] = () => {
          powerPanelSession.close();
        };
        b['isDistributionPanelOpen'] = () => distributionPanelView.isOpen;
        b['activateReceiver'] = () => interaction.devActivate('fg-receiver');

        // ----- Milestone 0.7: signal/receiver test surface ------------------
        b['getReceiverSnapshot'] = () => receiverController.getSnapshot();
        b['getSignalRuntimeSnapshot'] = () => receiverRuntimeState.getSnapshot();
        b['openReceiverPanel'] = () => interaction.devActivate('fg-receiver');
        b['closeReceiverPanel'] = () => {
          receiverPanelSession.close();
        };
        b['isReceiverPanelOpen'] = () => receiverPanelView.isOpen;
        b['receiverAction'] = (action: string, value?: number) => {
          switch (action) {
            case 'setChannel':
              if (value !== undefined) receiverController.setChannel(value);
              return true;
            case 'setFrequency':
              if (value !== undefined) receiverController.setFrequency(value);
              return true;
            case 'setGain':
              if (value !== undefined) receiverController.setGain(value);
              return true;
            case 'setFilter':
              if (value !== undefined) receiverController.setFilter(value);
              return true;
            case 'setPhase':
              if (value !== undefined) receiverController.setPhase(value);
              return true;
            case 'startScan':
              return receiverController.startScan();
            case 'cancelScan':
              receiverController.cancelScan();
              return true;
            case 'resetControls':
              receiverController.resetControls();
              return true;
            default:
              return false;
          }
        };
        b['getSignalEventCounters'] = () => ({ ...signalEventCounters });
        b['getDecodedTranscript'] = (signalId: string) => {
          const def = receiverController.getSignalDefinition(signalId as SignalId);
          if (def === undefined || !receiverController.isDecoded(def.id)) return null;
          return documentRegistry.get(def.transcriptDocumentId) ?? null;
        };

        // ----- Milestone 0.8: antenna/waveguide/source-analysis test surface -
        b['getAntennaSnapshot'] = () => antennaController.getSnapshot();
        b['getAntennaRuntimeSnapshot'] = () => antennaRuntimeState.getSnapshot();
        b['getWaveguideSnapshot'] = (pathId: string) => waveguideController.getSnapshot(pathId);
        b['getSourceAnalysisSnapshot'] = () => sourceAnalysisController.getSnapshot();
        b['openAntennaPanel'] = () => interaction.devActivate('fg-antenna-cabinet');
        b['closeAntennaPanel'] = () => {
          antennaPanelSession.close();
        };
        b['isAntennaPanelOpen'] = () => antennaPanelView.isOpen;
        b['antennaAction'] = (action: string, value?: number) => {
          switch (action) {
            case 'selectArray':
              return value !== undefined
                ? antennaController.selectArray(
                    FACILITY_ANTENNA_ARRAYS[value]?.id ?? ANTENNA_NORTH_DISH_ID,
                  )
                : false;
            case 'setAzimuth':
              return value !== undefined ? antennaController.setAzimuth(value) : false;
            case 'setElevation':
              return value !== undefined ? antennaController.setElevation(value) : false;
            case 'setPolarization':
              return value !== undefined ? antennaController.setPolarization(value) : false;
            case 'park':
              return antennaController.park();
            case 'emergencyStop':
              antennaController.emergencyStop();
              return true;
            default:
              return false;
          }
        };
        b['selectAntennaArray'] = (arrayId: string) =>
          antennaController.selectArray(
            FACILITY_ANTENNA_ARRAYS.find((a) => a.id === arrayId)?.id ?? ANTENNA_NORTH_DISH_ID,
          );
        b['cycleWaveguidePort'] = (pathId: string) => waveguideController.cyclePort(pathId);
        b['collectSourceSample'] = () => {
          const id = antennaController.selectedArray;
          if (id === null) return null;
          const def = FACILITY_ANTENNA_ARRAYS.find((a) => a.id === id);
          const mech = antennaController.getMechanicalState(id);
          const metrics = antennaController.getMetrics(id);
          if (def === undefined || mech === undefined || metrics === null) return null;
          const wg = waveguideController.getSnapshot(def.waveguidePathId);
          return sourceAnalysisController.collectSample({
            arrayId: id,
            role: def.role,
            azimuthDeg: mech.currentAzimuthDeg,
            elevationDeg: mech.currentElevationDeg,
            polarizationDeg: mech.currentPolarizationDeg,
            alignmentQuality: metrics.alignmentQuality,
            receiverQuality: receiverController.getSnapshot().metrics?.overallQuality ?? 0,
            waveguideState: wg?.state ?? 'Disconnected',
            powered: antennaController.isPowered,
          });
        };
        b['runSourceAnalysisComparison'] = () => sourceAnalysisController.runComparison();

        // ----- Milestone 0.9: threat/stealth/event-director test surface ----
        // Read-only snapshots + movement/positioning assists ONLY — the
        // bridge can never set threat state, suspicion, detection, event
        // completion or encounter completion directly (real systems only).
        b['getThreatSnapshot'] = () => threatController.getSnapshot();
        b['getThreatRuntimeSnapshot'] = () => threatRuntimeState.getSnapshot();
        b['getManifestationSnapshot'] = () => manifestationController.getSnapshot();
        b['getEventDirectorSnapshot'] = () => threatBindings.director.getSnapshot();
        b['getHidingState'] = () => ({
          ...hidingController.getConcealment(),
          promptsEnabled: hidingPromptGate.enabled,
          occupiedSpotId: hidingSpotRegistry.occupiedSpotId,
        });
        b['listHidingSpots'] = () => hidingSpotRegistry.getAll().map((h) => h.id);
        b['getSafeZoneState'] = () => {
          const snap = controller.getDebugSnapshot();
          return {
            inside: safeZoneRegistry.isInsideAny(snap.position),
            zoneId: safeZoneRegistry.zoneContaining(snap.position)?.id ?? null,
          };
        };
        b['getStimulusCount'] = () => stimulusRegistry.activeCount;
        b['getThreatDevMessages'] = () => [...threatBindings.getDevMessages()];
        b['getAtmospherePhase'] = () => atmosphere.currentPhase;
        b['setAtmospherePhase'] = (p: SkyPhase, duration?: number) =>
          atmosphere.transitionTo(p, duration ?? 2.0);
        b['enterHidingSpot'] = (spotId: string) => interaction.devActivate(spotId);
        // Movement/positioning assist for headless CI (like teleportTo, but
        // to an arbitrary point — never sets any threat/perception state).
        b['teleportToPosition'] = (
          x: number,
          y: number,
          z: number,
          yaw: number,
          pitch?: number,
        ) => {
          controller.teleportTo(new Vector3(x, y, z), yaw, pitch);
          return true;
        };
        b['leaveHidingSpot'] = () => {
          hidingSession.close();
          return true;
        };
        b['resetThreat'] = () => {
          threatBindings.resetAll();
          return true;
        };

        b['resetFacility'] = () => {
          facilityState.reset();
          powerNetwork.reset();
          generatorController.reset();
          for (const breaker of breakers.values()) {
            breaker.reset();
          }
          // Close via the session (not distributionPanel.closePanel()
          // directly) so the DOM view and input lock are torn down too —
          // the domain controller's closePanel() alone only clears its own
          // isOpen flag.
          powerPanelSession.close();
          receiverPanelSession.close();
          receiverController.reset();
          receiverRuntimeState.reset();
          antennaPanelSession.close();
          antennaController.reset();
          waveguideController.reset();
          sourceAnalysisController.reset();
          antennaRuntimeState.reset();
          for (const array of FACILITY_ANTENNA_ARRAYS) {
            antennaController.setWaveguideQuality(
              array.id,
              waveguideController.getSnapshot(array.waveguidePathId)?.continuity ?? 0,
            );
          }
          emergencyPower.initializeEmergencyPower();
          threatBindings.resetAll();
          controller.teleportTo(SPAWN_POSITION, SPAWN_YAW);
        };

        // ----- Milestone 1.0: Test Bridge methods ---------------------------
        b['getGameFlowSnapshot'] = () => gameFlowState.captureSnapshot();
        b['getChapterHistory'] = () => [...chapterHistory];
        b['getObjectiveSnapshot'] = () => objectiveController.captureSnapshot();
        b['getHintSnapshot'] = () => hintController.captureSnapshot();
        b['getNarrativeSnapshot'] = () => narrativeRegistry.captureSnapshot();
        b['listDocuments'] = () => FACILITY_DOCUMENTS.map((d) => d.id);
        b['readDocument'] = (docId: string) => {
          return documentController.open(docId, () => {});
        };
        b['closeDocument'] = () => {
          documentController.close();
          return true;
        };
        b['captureCheckpointSnapshot'] = (cpId: string) =>
          checkpointSnapshotManager.captureCheckpoint(cpId) !== null;
        b['restoreCheckpointSnapshot'] = (cpId: string) =>
          checkpointSnapshotManager.restoreCheckpoint(cpId).success;
        b['saveGame'] = (slotId = 'quicksave') => saveRestoreService.saveGame(slotId);
        b['loadGame'] = (slotId = 'quicksave') => saveRestoreService.loadGame(slotId);
        b['listSaves'] = () => saveRestoreService.listSaves();
        b['deleteSave'] = (slotId: string) => saveRestoreService.deleteSave(slotId);
        b['captureSaveSnapshot'] = (slotId = 'quicksave') =>
          saveRestoreService.captureSaveSnapshot(slotId);
        b['restoreSaveSnapshot'] = (snap: unknown) => saveRestoreService.restoreSaveSnapshot(snap);
        b['openFinalDecision'] = () => openFinalDecisionHandler();
        b['selectFinalPathway'] = (pathway: EndingPathway) =>
          finalDecisionController.selectPathway(pathway);
        b['confirmFinalPathway'] = () => confirmEnding();
        b['failNextEndingCommit'] = () => {
          failNextEndingCommit = true;
        };
        b['getEndingAccess'] = () => ({
          terminal: finalDecisionController.checkTerminalAccess(),
          SILENCE: finalDecisionController.checkPrerequisites('SILENCE'),
          RESPONSE: finalDecisionController.checkPrerequisites('RESPONSE'),
          ARCHIVE: finalDecisionController.checkPrerequisites('ARCHIVE'),
        });
        b['skipEndingSequence'] = () => endingSequenceController.skipToCompletion();
        b['presence'] = (id: string) => presence?.force(id) ?? false;
        b['setStorm'] = (level: number) => {
          art.weather?.force(level);
        };
        b['getPresence'] = () => ({
          tension: presence?.director.tension ?? 0,
          watcher: art.stage?.watcher.visible ?? false,
          at: presence?.watcherPlace ?? null,
          prints: art.stage?.footprints.count ?? 0,
        });
        b['ringPhone'] = () => phone?.ring() ?? false;
        b['restartGame'] = () => restartController.restart();
      }
    }

    // ----- AABB polling — zone + trigger per-frame update ------------------

    let called = false;
    const zoneObserver = scene.onBeforeRenderObservable.add(() => {
      const dt = Math.min(scene.getEngine().getDeltaTime() / 1000, 0.05);
      gameFlowState.updatePlaytime(dt);
      hintController.update(dt);
      touchControls?.update();
      handsAudio.update();
      art.torchOn = flashlight.on;
      if (art.weather !== null) {
        art.weather.act = storyAct();
        if (settleWeather) art.weather.settle();
        settleWeather = false;
      }
      const walking = motorOf();
      if (walking !== undefined) {
        art.walk(walking.footPosition, walking.horizontalSpeed, walking.grounded);
      }
      if (haunted) presence?.update(dt);
      // The story's own calls ring the same bell.
      const calling = threatProps.lights.get(PHONE_DUTY_DESK)?.mode === 'blink';
      if (calling && !called) phone?.ring();
      called = calling;
      phone?.update(dt);

      // Tick the facility debug overlay (rate-limited internally).
      facilityDebugOverlay?.tick();
      powerDebugOverlay?.tick();
      signalDebugOverlay?.tick();
      antennaDebugOverlay?.tick();
      threatDebugOverlay?.tick();

      // Read motor's foot position without allocating.
      const motorState = motorOf();
      if (motorState === undefined) return;
      const fp = motorState.footPosition;

      const dx = fp.x - lastCheckedPosition.x;
      const dz = fp.z - lastCheckedPosition.z;
      const dy = fp.y - lastCheckedPosition.y;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (
        distSq < POSITION_CHANGE_THRESHOLD * POSITION_CHANGE_THRESHOLD &&
        !isNaN(lastCheckedPosition.x)
      ) {
        return;
      }
      lastCheckedPosition.copyFrom(fp);

      const pos = { x: fp.x, y: fp.y, z: fp.z };
      zoneRegistry.update(pos);
      triggerVolumes.update(pos);

      // Power/generator status widgets: sticky facility board once the
      // generator hall has been discovered; generator readout only while
      // actually inside the generator hall/electrical annex.
      if (
        !powerStatusView.isVisible &&
        (zoneRegistry.isDiscovered('fg-zone-generator-hall') ||
          zoneRegistry.isDiscovered('fg-zone-control-room'))
      ) {
        powerStatusView.show(powerNetwork);
      }
      const insideGeneratorArea =
        zoneRegistry.isCurrentlyInside('fg-zone-generator-hall') ||
        zoneRegistry.isCurrentlyInside('fg-zone-generator-electrical');
      if (insideGeneratorArea && !generatorStatusView.isVisible) {
        generatorStatusView.show();
      } else if (!insideGeneratorArea && generatorStatusView.isVisible) {
        generatorStatusView.hide();
      }

      // Checkpoint respawn: if the player falls out of bounds, warp to latest.
      if (fp.y < -15) {
        const cp = checkpointRegistry.latestCheckpoint;
        if (cp !== null) {
          controller.teleportTo(
            new Vector3(cp.spawnPosition.x, cp.spawnPosition.y, cp.spawnPosition.z),
            cp.spawnYaw,
          );
        } else {
          controller.teleportTo(SPAWN_POSITION, SPAWN_YAW);
        }
      }
    });

    return {
      scene,
      markerText: 'The Last Signal — Station Echo',
      get paused() {
        return menu?.isPaused === true;
      },
      getDebugFields: () => {
        const snap = facilityState.getSnapshot();
        const genSnap = generatorController.snapshot;
        const powerSnap = powerNetwork.getSnapshot();
        const generatorSource = powerSnap.sources.find((s) => s.id === GENERATOR_SOURCE_ID);
        const batterySource = powerSnap.sources.find((s) => s.id === BATTERY_SOURCE_ID);
        const activeCircuits = powerSnap.circuits.filter((c) => c.effective === 'energized').length;
        const requestedCircuits = powerSnap.circuits.filter((c) => c.requested === 'on').length;
        return [
          ...controller.getDebugFields(),
          ...interaction.getDebugFields(),
          ['Inventory', `${inventory.getSnapshot().itemTypeCount} type(s)`],
          ['Phase', snap.progressionPhase],
          ['Complete', snap.isComplete ? 'yes' : 'no'],
          ['Zones', `${zoneRegistry.discoveredCount}/${zoneRegistry.totalCount}`],
          ['Checkpoints', `${checkpointRegistry.activatedCount}/${checkpointRegistry.totalCount}`],
          ['Triggers', `${triggerVolumes.count} registered`],
          ['Gen state', genSnap.state],
          [
            'Fuel/Battery/E-stop',
            `${genSnap.fuelValve}/${genSnap.starterBattery}/${genSnap.emergencyStop}`,
          ],
          ['Selector/Breaker', `${genSnap.selector}/${genSnap.mainBreaker}`],
          [
            'Gen capacity',
            generatorSource !== undefined
              ? `${generatorSource.allocatedCapacity}/${generatorSource.maxCapacity} (${generatorSource.availability})`
              : '—',
          ],
          [
            'Batt capacity',
            batterySource !== undefined
              ? `${batterySource.allocatedCapacity}/${batterySource.maxCapacity} (${batterySource.availability})`
              : '—',
          ],
          [
            'Circuits',
            `${activeCircuits} energized / ${requestedCircuits} requested / ${powerSnap.circuits.length} total`,
          ],
          ['Panel', distributionPanel.isOpen ? 'open' : 'closed'],
          ['Receiver activated', snap.power.receiverActivated ? 'yes' : 'no'],
          ['Power milestone', snap.power.powerNetworkOperational ? 'OPERATIONAL' : 'pending'],
          ...formatReceiverCompactFields(receiverController.getSnapshot()),
          ['Signal phase', receiverRuntimeState.signalPhase],
          ...formatAntennaCompactFields(
            antennaController.getSnapshot(),
            sourceAnalysisController.getSnapshot(),
          ),
          ['Antenna phase', antennaRuntimeState.antennaPhase],
          ['Antenna reveal', antennaRuntimeState.isRevealComplete ? 'COMPLETE' : 'pending'],
          ...threatBindings.getDebugFields(),
        ];
      },
      dispose(): void {
        // Remove extended bridge fields.
        if (context.environment.isDevelopment) {
          const bridge = window.__TLS_TEST__;
          if (bridge !== undefined) {
            const b = bridge as unknown as Record<string, unknown>;
            delete b['getFacilityState'];
            delete b['teleportTo'];
            delete b['getPowerSnapshot'];
            delete b['getGeneratorSnapshot'];
            delete b['getGeneratorReadiness'];
            delete b['generatorAction'];
            delete b['requestCircuit'];
            delete b['toggleCircuit'];
            delete b['openDistributionPanel'];
            delete b['closeDistributionPanel'];
            delete b['isDistributionPanelOpen'];
            delete b['activateReceiver'];
            delete b['getReceiverSnapshot'];
            delete b['getSignalRuntimeSnapshot'];
            delete b['openReceiverPanel'];
            delete b['closeReceiverPanel'];
            delete b['isReceiverPanelOpen'];
            delete b['receiverAction'];
            delete b['getDecodedTranscript'];
            delete b['getSignalEventCounters'];
            delete b['getAntennaSnapshot'];
            delete b['getAntennaRuntimeSnapshot'];
            delete b['getWaveguideSnapshot'];
            delete b['getSourceAnalysisSnapshot'];
            delete b['openAntennaPanel'];
            delete b['closeAntennaPanel'];
            delete b['isAntennaPanelOpen'];
            delete b['antennaAction'];
            delete b['selectAntennaArray'];
            delete b['cycleWaveguidePort'];
            delete b['collectSourceSample'];
            delete b['runSourceAnalysisComparison'];
            delete b['resetFacility'];
            delete b['getThreatSnapshot'];
            delete b['getThreatRuntimeSnapshot'];
            delete b['getManifestationSnapshot'];
            delete b['getEventDirectorSnapshot'];
            delete b['getHidingState'];
            delete b['listHidingSpots'];
            delete b['getSafeZoneState'];
            delete b['getStimulusCount'];
            delete b['getThreatDevMessages'];
            delete b['enterHidingSpot'];
            delete b['teleportToPosition'];
            delete b['leaveHidingSpot'];
            delete b['resetThreat'];
            delete b['getAtmospherePhase'];
            delete b['setAtmospherePhase'];
            delete b['getGameFlowSnapshot'];
            delete b['getChapterHistory'];
            delete b['failNextEndingCommit'];
            delete b['getEndingAccess'];
            delete b['listDocuments'];
            delete b['readDocument'];
            delete b['closeDocument'];
            delete b['getObjectiveSnapshot'];
            delete b['getHintSnapshot'];
            delete b['getNarrativeSnapshot'];
            delete b['captureCheckpointSnapshot'];
            delete b['restoreCheckpointSnapshot'];
            delete b['saveGame'];
            delete b['loadGame'];
            delete b['listSaves'];
            delete b['deleteSave'];
            delete b['captureSaveSnapshot'];
            delete b['restoreSaveSnapshot'];
            delete b['openFinalDecision'];
            delete b['selectFinalPathway'];
            delete b['confirmFinalPathway'];
            delete b['skipEndingSequence'];
            delete b['restartGame'];
          }
        }

        if (saveShortcutHandler && typeof window !== 'undefined') {
          window.removeEventListener('keydown', saveShortcutHandler);
          delete (window as unknown as Record<string, unknown>)['quickSave'];
          delete (window as unknown as Record<string, unknown>)['quickLoad'];
        }

        removeAccessBridge();
        removeInteractionBridge();
        removeBridge();
        removeDoorDebugListener?.();
        removeTeleportListener?.();
        removeFacilityDebugListener?.();
        removePowerDebugListener?.();
        removeSignalDebugListener?.();
        removeAntennaDebugListener?.();
        removeThreatDebugListener?.();

        if (zoneObserver !== null) {
          scene.onBeforeRenderObservable.remove(zoneObserver);
        }

        unsubInventory();
        unsubGeneratorEvents();
        unsubPowerEvents();
        unsubSignalCounters();
        unsubCheckpoint();
        unsubDocs();
        unsubAntennaEvents();
        for (const unsubscribe of flowUnsubscribers) unsubscribe();
        receiverBindings.dispose();
        antennaBindings.dispose();
        threatBindings.dispose();
        dishAssemblies.dispose();
        for (const binding of powerIndicatorBindings) {
          binding.dispose();
        }

        window.removeEventListener('keydown', onEscape, true);
        menu?.dispose();
        objectiveHUDView.dispose();
        activeFinalDecisionView?.dispose();
        activeEndingCinematicView?.dispose();
        activePostEndingView?.dispose();
        gameFlowDebugOverlay?.dispose();
        facilityDebugOverlay?.dispose();
        powerDebugOverlay?.dispose();
        signalDebugOverlay?.dispose();
        antennaDebugOverlay?.dispose();
        threatDebugOverlay?.dispose();
        teleportMenu?.dispose();
        powerPanelSession.dispose();
        receiverPanelSession.dispose();
        antennaPanelSession.dispose();
        hidingSession.dispose();
        hidingSpotsHandle.dispose();
        threatProps.dispose();
        detectionMeterView.dispose();
        encounterStatusView.dispose();
        hidingOverlayView.dispose();
        distributionPanelView.dispose();
        receiverPanelView.dispose();
        antennaPanelView.dispose();
        powerStatusView.dispose();
        generatorStatusView.dispose();
        interaction.dispose();
        debugView?.dispose();
        doorDebugView?.dispose();
        documentController.dispose();
        inspection.dispose();
        readerView.dispose();
        inventoryViewer.dispose();
        notificationView.dispose();
        inspectionOverlay.dispose();
        reticleView.dispose();
        promptView.dispose();
        touchControls?.dispose();
        fieldNotesUI.dispose();
        audioBridge.dispose();
        controller.dispose();
        investigationStore.reset();

        interactionRegistry.dispose();
        documentRegistry.clear();
        doorRegistry.clear();
        pickupRegistry.clear();
        zoneRegistry.clear();
        triggerVolumes.clear();
        checkpointRegistry.clear();
        teleportRegistry.clear();
        itemRegistry.clear();
        generatorController.dispose();
        powerNetwork.dispose();
        receiverController.dispose();
        antennaController.dispose();
        waveguideController.dispose();
        sourceAnalysisController.dispose();
        threatController.dispose();
        manifestationController.dispose();
        stimulusRegistry.dispose();
        hidingController.dispose();
        hidingSpotRegistry.clear();
        safeZoneRegistry.clear();

        unsubscribeAntennaAtmosphere();
        captions.dispose();
        handsAudio.dispose();
        flashlight.dispose();
        art.dispose();
        geo.dispose();
        materials.dispose();
        weather.dispose();
        atmosphere.dispose();
        horizonVista.dispose();
        lighting.dispose();

        scene.dispose();
        physicsPlugin.dispose();
      },
    };
  },
};

// ---- helpers ---------------------------------------------------------------

/**
 * Recursively collect all item ids referenced in an AccessRequirement tree.
 * Supports ItemRequirement, AnyOfRequirement, AllOfRequirement.
 */
function collectRequiredItemIds(req: AccessRequirement, out: string[]): void {
  if (req.kind === 'item') {
    out.push(req.itemId);
  } else if (req.kind === 'any-of' || req.kind === 'all-of') {
    for (const child of req.children) {
      collectRequiredItemIds(child, out);
    }
  }
}
