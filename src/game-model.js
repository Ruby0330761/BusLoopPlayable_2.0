import { getBoardingRowTiming } from './passenger-boarding-motion.js';
import { LEVEL_1 } from './level-data.js';
import { SCENE_TUNING } from './scene-tuning.js';
import { resolveParkingSpots, resolveParkingStartX, resolvePassengerSpeedMultiplier } from './stage-scene.js';
import { createVehicleRouteTransform, resolveVehiclePathConfig } from './vehicle-path-config.js';
import { CONVEYOR_MECHANISM_TUNING } from './conveyor-mechanism-config.js';
import { normalizeStaminaConfig } from './stamina.js';
import { IqScore, normalizeIq } from './iq-hud.js';
import {
  UNITY_CURVES,
  UNITY_VEHICLE_MOTION,
  buildDepartureForwardPoints,
  buildOutStationPoints,
  buildRoundedPath,
  buildToStationPoints,
  evaluateUnityCurve,
  forwardFromYaw,
  getCollisionMotion,
  getHitDirection,
  getStationMotion,
  TURN_VEHICLE_MOTION
} from './vehicle-motion.js';
import {
  createVehicleCollisionContext,
  getVehicleCollisionScale,
  findCollisionContact
} from './vehicle-collision.js';
import {
  firstOccupiedLayer,
  gateQueuePath,
  gateVehicleLength,
  isElevatorType,
  isGateQueueType,
  layoutGateQueue,
  sortGateQueueVehicles
} from './mechanic-containers.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const wrap01 = (value) => ((value % 1) + 1) % 1;
const clampNumber = (value, min, max) => Math.max(min, Math.min(max, value));
const INITIAL_ENTRY_OFFSET_PERCENT = 0.0001;
const PASSENGER_READY_DISTANCE_THRESHOLD = 0.02;
// A "tail queue" track (Q37 / footage11) moves its passengers as one column
// instead of parking them in belt slots: the column creeps toward the pit while
// the run is calm, and the row spacing compresses when nobody boards. When the
// head reaches the pit the run fails, which is the whole point of that track.
const TAIL_QUEUE_DEFAULTS = Object.freeze({
  rowSpacing: 0.2,
  speed: 0.25,
  retreatSpeed: 0.9,
  initialHeadPercent: 0.42,
  warningPercent: 0.522,
  // The head reaching the hole is the failure, so danger saturates at 1.
  failurePercent: 1
});

function clampPercent(value, fallback, min = 0, max = 1) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

// Percent inputs arrive in either unit depending on the author (42 vs 0.42).
// Convert first, clamp second: clamping before the divide turned a 52.2 value
// into 1/100 and the pit could never be reached.
function readPercent(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  const fraction = number > 1 ? number / 100 : number;
  return Math.min(1, Math.max(0, fraction));
}

// Returns null when the track is an ordinary belt, so callers can branch on it.
function normalizeTailQueueConfig(config) {
  if (!config || !Number(config.enabled ?? 1)) return null;
  const toFraction = (value, fallback) => config.percentUnit === 'percent'
    ? clampPercent(value ?? fallback * 100, fallback * 100, 0, 99) / 100
    : readPercent(value ?? fallback, fallback);
  return {
    rowSpacing: clampPercent(config.rowSpacing ?? TAIL_QUEUE_DEFAULTS.rowSpacing, 0.2, 0.12, 0.8),
    speed: clampPercent(config.passengerSpeed ?? config.speed ?? TAIL_QUEUE_DEFAULTS.speed, 0.25, 0.01, 3),
    retreatSpeed: clampPercent(config.retreatSpeed ?? TAIL_QUEUE_DEFAULTS.retreatSpeed, 0.9, 0.01, 6),
    initialHeadPercent: toFraction(config.initialHeadPercent, TAIL_QUEUE_DEFAULTS.initialHeadPercent),
    warningPercent: toFraction(
      config.warningPercent ?? config.warningStartPercent,
      TAIL_QUEUE_DEFAULTS.warningPercent
    ),
    failurePercent: clampPercent(config.failurePercent ?? TAIL_QUEUE_DEFAULTS.failurePercent, 1, 0.01, 1)
  };
}
const HIDDEN_VEHICLE_REVEAL_DURATION = 1;
const getHiddenVehicleRevealDuration = () => Math.max(
  0.1,
  Number(SCENE_TUNING.hiddenVehicleReveal?.durationSeconds) || HIDDEN_VEHICLE_REVEAL_DURATION
);
const GARAGE_CONTAINER_TYPE = 2;
const CONVEYOR_BELT_CONTAINER_TYPE = 3;
// Smallest bump travel a blocked tap animates. `getCollisionMotion` divides the
// distance by the configured speed, so a geometric gap of zero collapses the
// whole bump into its 1 ms floor and the car looks frozen. 0.06 is about an
// eighth of a car length: enough to read as "it hit something", small enough to
// stay inside the gap a diagonal neighbour leaves.
const MIN_VISIBLE_BUMP_DISTANCE = 0.06;
// CONVEYOR_RIGHT_VISIBILITY_SCALE = 0.93
const CONVEYOR_RIGHT_VISIBILITY_SCALE = CONVEYOR_MECHANISM_TUNING.rightVehicleVisibilityScale;

/**
 * How much longer a rendered car is than its collision box, per side.
 *
 * The playable draws a normalized 3D model, and measured in the running scene
 * that body is **1.141x** its collision length (10-seater: 1.084 world units ÷
 * 1.401 world-per-level = 0.774, against a 0.679 collision box). A bump that
 * stops at the collision gap therefore leaves half that difference as a visible
 * hole between the two models, which the player reads as "it collided with
 * nothing".
 *
 * Do NOT derive this from `vehicleArea.modelDepthBySeats × modelScale`: that
 * product (0.947 for the same car) is 22% longer than what actually renders, so
 * using it overshoots and the bumper drives INTO the blocker.
 *
 * Returns the sum of both cars' overhang along the attacker's heading, so
 * `collisionGap + overhang` is where the rendered bodies touch.
 */
const RENDERED_OVER_COLLISION_RATIO = 1.141;

function collisionVisualOverhang(candidate, attacker, level) {
  const overhangFor = (vehicle) => {
    const seats = vehicle?.seats;
    const collisionLength = Number(
      level?.collision?.vehicleSizes?.[seats]?.length
        ?? level?.collision?.maxVehicleSize?.length
    );
    if (!(collisionLength > 0)) return 0;
    // `vehicleArea.sizeMultiplier` grows the car the same way on both sides of
    // the ratio, so the overhang it adds has to be multiplied with it. Without
    // this an enlarged board stops with a whole car-width of air between the
    // bumpers.
    const scaledLength = collisionLength * getVehicleCollisionScale(level, vehicle);
    return (RENDERED_OVER_COLLISION_RATIO - 1) * scaledLength / 2;
  };
  // Containers (garage bodies, conveyor walls) keep their authored footprint:
  // only cars carry the model-vs-collision overhang.
  const candidateVehicle = candidate?.vehicle;
  return overhangFor(attacker)
    + (candidateVehicle ? overhangFor(candidateVehicle) : 0);
}

function isGarageType(value) {
  return value === GARAGE_CONTAINER_TYPE
    || String(value ?? '').trim().toLowerCase() === 'garage';
}

function isConveyorType(value) {
  const normalized = String(value ?? '').trim().toLowerCase();
  return value === CONVEYOR_BELT_CONTAINER_TYPE
    || normalized === 'conveyorbelt'
    || normalized === 'conveyor-belt';
}

/**
 * Spread authored passenger queues across the queue lanes the belt actually shows.
 *
 * A level authored for a single-lane belt carries one queue, but the conveyor
 * catalog has no single-lane artwork, so the rendered belt still presents two
 * queue lanes. Keeping the authored one-queue shape left lane 0 holding everyone
 * while lane 1 stayed permanently empty: "one column crowded, one column bare" on
 * small levels, and a belt that only ever filled from one side.
 *
 * Passengers are dealt round-robin rather than split in halves so both lanes keep
 * receiving the authored colour progression instead of one lane taking all the
 * early colours. Totals are preserved exactly, so the seat/passenger parity the
 * importer enforces still holds; only the waiting lane changes.
 */
export function distributeQueuesAcrossLanes(queues, laneCount) {
  const lanes = Math.max(1, Math.floor(Number(laneCount) || 0));
  if (!Array.isArray(queues) || queues.length === 0) return [];
  if (lanes === 1) return [queues.flat()];
  if (queues.length === lanes) return queues;
  const passengers = queues.flat();
  const distributed = Array.from({ length: lanes }, () => []);
  passengers.forEach((passenger, index) => {
    distributed[index % lanes].push(passenger);
  });
  return distributed;
}

function getConveyorMechanicConfig(level, container) {
  const belt = (level.conveyorBelts ?? []).find((entry) => (
    Number(entry.vcId) === Number(container.id)
  ));
  return {
    width: Math.max(0.1, Number(belt?.width) || 3.8),
    speed: Math.max(0, Number(level.conveyorMechanic?.speed) || 0.4),
    extraWidth: Math.max(0, Number(level.conveyorMechanic?.extraWidth) || 1.2),
    vehicleWidth: Math.max(0.01, Number(level.conveyorMechanic?.vehicleWidth) || 0.27),
    minGap: Math.max(0, Number(level.conveyorMechanic?.minGap) || 0.27)
  };
}

function getGarageConfig(level) {
  const source = level.garage ?? {};
  return {
    parkOffset: Math.max(0, Number(source.parkOffset) || 0.7),
    outDelay: Math.max(0, Number(source.outDelay) || 0.3),
    outDuration: Math.max(0.001, Number(source.outDuration) || 0.6)
  };
}

function isTurnVehicleRotating(vehicle) {
  return Boolean(vehicle?.turnRotation?.active);
}

function vehicleForward(vehicle) {
  const yaw = vehicle.yaw * Math.PI / 180;
  return { x: Math.sin(yaw), z: Math.cos(yaw) };
}

function vehicleRight(forward) {
  return { x: forward.z, z: -forward.x };
}

function dot(a, b) {
  return a.x * b.x + a.z * b.z;
}

function makeVehicleBox(vehicle, dimensions, scanForward = false) {
  const forward = vehicleForward(vehicle);
  const right = vehicleRight(forward);
  const length = scanForward ? 500 : dimensions.length;
  const centerOffset = scanForward ? (length - dimensions.length) * 0.5 : 0;
  return {
    center: {
      x: vehicle.x + forward.x * centerOffset,
      z: vehicle.z + forward.z * centerOffset
    },
    forward,
    right,
    halfLength: length * 0.5,
    halfWidth: dimensions.width * 0.5
  };
}

function projectedRadius(box, axis) {
  return Math.abs(dot(box.forward, axis)) * box.halfLength
    + Math.abs(dot(box.right, axis)) * box.halfWidth;
}

function overlapsOnAxis(a, b, axis) {
  const delta = { x: b.center.x - a.center.x, z: b.center.z - a.center.z };
  return Math.abs(dot(delta, axis)) <= projectedRadius(a, axis) + projectedRadius(b, axis);
}

function blocksVehicleExit(attacker, candidate, dimensions) {
  const exitBox = makeVehicleBox(attacker, dimensions, true);
  const candidateBox = makeVehicleBox(candidate, dimensions);
  return [
    exitBox.right,
    exitBox.forward,
    candidateBox.right,
    candidateBox.forward
  ].every((axis) => overlapsOnAxis(exitBox, candidateBox, axis));
}

function projectedHalfWidth(vehicle, dimensions) {
  const forward = vehicleForward(vehicle);
  const right = vehicleRight(forward);
  return Math.abs(forward.x) * dimensions.length * 0.5
    + Math.abs(right.x) * dimensions.width * 0.5;
}

function overlapsScreenColumn(vehicle, candidate, dimensions) {
  return Math.abs(candidate.x - vehicle.x) <= (
    projectedHalfWidth(vehicle, dimensions) + projectedHalfWidth(candidate, dimensions)
  );
}

function getVisualDepth(vehicle) {
  const depthSign = SCENE_TUNING.vehicleArea?.mirrorZ ? -1 : 1;
  return vehicle.z * depthSign;
}

function hasParallelFootprint(vehicle, candidate) {
  return Math.abs(dot(vehicleForward(vehicle), vehicleForward(candidate))) >= 0.7;
}

function getDirectVisualBlocker(vehicle, candidates, dimensions) {
  const vehicleDepth = getVisualDepth(vehicle);
  const maxLocalDepth = Math.max(dimensions.length * 1.75, dimensions.width * 4);
  let target = null;
  for (const candidate of candidates) {
    const depthDelta = getVisualDepth(candidate) - vehicleDepth;
    if (depthDelta <= 1e-6 || depthDelta > maxLocalDepth) continue;
    if (!hasParallelFootprint(vehicle, candidate)) continue;
    if (!overlapsScreenColumn(vehicle, candidate, dimensions)) continue;
    const centerDistance = Math.hypot(candidate.x - vehicle.x, candidate.z - vehicle.z);
    if (
      !target
      || depthDelta > target.depthDelta + 1e-6
      || (Math.abs(depthDelta - target.depthDelta) <= 1e-6 && centerDistance < target.centerDistance)
    ) {
      target = { vehicle: candidate, depthDelta, centerDistance };
    }
  }
  return target?.vehicle ?? null;
}


export class BusLoopGame {
  constructor(level = LEVEL_1) {
    this.level = level;
    this.listeners = new Set();
    this.resetVersion = 0;
    this.reset();
  }

  reset() {
    this.iq = null;
    this.configureIq(SCENE_TUNING.iq);
    this.vehiclePathConfigKey = null;
    this.resetVersion += 1;
    this.time = 0;
    this.status = 'playing';
    const stamina = normalizeStaminaConfig(SCENE_TUNING.stamina);
    this.stamina = { enabled: Boolean(stamina.enabled), lives: stamina.lives, remaining: stamina.lives };
    this.pendingStaminaRescue = null;
    this.speedMultiplier = 1;
    this.nextBoardingRowAt = 0;
    this.boardingEventId = 0;
    this.turnVehicleEventId = 0;
    // A collision contact is a single moment, but the event stays as `lastEvent`
    // for several frames because the bump animation keeps running. The audio
    // layer needs a stable identity per contact or it replays the hit every
    // frame the event is still current.
    this.collisionContactEventId = 0;
    this.boardingEvents = [];
    // Sound-relevant events for the current frame. lastEvent keeps only the
    // final assignment, so a frame that both departs a vehicle and boards a
    // group would silently drop the departure sound. The audio layer reads
    // this list instead.
    this.frameAudioEvents = [];
    this.nextPassengerId = 1;
    this.initialFillActive = true;
    this.initialFilledSlotIndices = new Set();
    this.failureConditionStartedAt = null;
    this.conveyorPathLength = Math.max(0.0001, this.level.conveyorPathLength ?? 1);
    this.entryPercents = [...(this.entryPercents ?? this.level.entryPercents)];
    // One entry point per visible queue lane. A level authored for a single-lane
    // belt still renders against two-lane artwork, so distribute instead of
    // leaving the second lane permanently empty.
    const authoredQueues = distributeQueuesAcrossLanes(
      this.level.passengerQueues ?? [this.level.passengerSequence],
      this.queueLaneCount ?? Math.max(1, this.entryPercents.length)
    );
    this.conveyorCapacity = Math.max(1, Math.floor(this.conveyorCapacity ?? this.level.conveyorCapacity));
    this.queueCapacities = authoredQueues.map((_, index) => Math.max(
      0,
      Math.floor(this.queueCapacities?.[index] ?? this.level.queueCapacity)
    ));
    this.exitStart = this.exitStart ?? this.level.exitStart;
    this.exitEnd = this.exitEnd ?? this.level.exitEnd;
    this.queueSpacing = this.level.passengerQueue?.spacing ?? 0.4;
    this.queueAvailableLengths = authoredQueues.map((_, index) => Math.max(
      0,
      (this.queueCapacities[index] - 1) * this.queueSpacing
    ));
    this.queues = authoredQueues.map((queue, queueIndex) => (
      this.createQueueItems(queue.slice(0, this.queueCapacities[queueIndex]), queueIndex)
    ));
    this.sourceQueues = authoredQueues.map((queue, index) => queue.slice(this.queueCapacities[index]));
    const garageContainers = (this.level.containers ?? []).filter((container) => isGarageType(container.type));
    const conveyorContainers = (this.level.containers ?? []).filter((container) => isConveyorType(container.type));
    const gateContainers = (this.level.containers ?? []).filter((container) => isGateQueueType(container.type));
    const elevatorContainers = (this.level.containers ?? []).filter((container) => isElevatorType(container.type));
    const garageContainersById = new Map(garageContainers.map((container) => [Number(container.id), container]));
    const conveyorContainersById = new Map(conveyorContainers.map((container) => [Number(container.id), container]));
    const gateContainersById = new Map(gateContainers.map((container) => [Number(container.id), container]));
    const elevatorContainersById = new Map(elevatorContainers.map((container) => [Number(container.id), container]));
    // Gate queues own their lane order: the head sits on the container anchor
    // and every other car queues behind it along the authored path.
    const gateQueueIndices = new Map();
    const gateQueuePaths = new Map();
    for (const container of gateContainers) {
      const members = this.level.vehicles.filter((vehicle) => (
        isGateQueueType(vehicle.containerType) && Number(vehicle.containerId) === Number(container.id)
      ));
      const path = gateQueuePath(container, members);
      gateQueuePaths.set(Number(container.id), path);
      sortGateQueueVehicles(members, path).forEach((vehicle, index) => {
        gateQueueIndices.set(vehicle.id, index);
      });
    }
    // Elevators only expose one floor at a time: the lowest occupied floor is
    // the visible one, and cars on the other floor wait inside.
    const elevatorActiveLayers = new Map();
    for (const container of elevatorContainers) {
      const members = this.level.vehicles.filter((vehicle) => (
        isElevatorType(vehicle.containerType) && Number(vehicle.containerId) === Number(container.id)
      ));
      elevatorActiveLayers.set(Number(container.id), firstOccupiedLayer(members) ?? 0);
    }
    this.gateQueuePaths = gateQueuePaths;
    this.elevatorActiveLayers = elevatorActiveLayers;
    const conveyorIndices = new Map();
    for (const container of conveyorContainers) {
      const yaw = Number(container.yaw ?? container.yawDegrees ?? 0) * Math.PI / 180;
      // Conveyor slots advance along the container's local right axis. World-X
      // ordering only works for an unrotated belt and causes rotated belts to
      // choose a farther vehicle as the direct blocker.
      const axis = { x: Math.cos(yaw), z: -Math.sin(yaw) };
      const ids = this.level.vehicles
        .filter((vehicle) => isConveyorType(vehicle.containerType) && Number(vehicle.containerId) === Number(container.id))
        .map((vehicle, authoredIndex) => ({
          vehicle,
          authoredIndex,
          projection: (Number(vehicle.x) - Number(container.x ?? 0)) * axis.x
            + (Number(vehicle.z) - Number(container.z ?? 0)) * axis.z
        }))
        .sort((a, b) => a.projection - b.projection || a.authoredIndex - b.authoredIndex)
        .map(({ vehicle }) => vehicle.id);
      ids.forEach((id, index) => conveyorIndices.set(id, index));
    }
    this.vehicles = this.level.vehicles.map((vehicle) => {
      const garage = isGarageType(vehicle.containerType)
        ? garageContainersById.get(Number(vehicle.containerId))
        : null;
      const conveyor = isConveyorType(vehicle.containerType)
        ? conveyorContainersById.get(Number(vehicle.containerId))
        : null;
      const gate = isGateQueueType(vehicle.containerType)
        ? gateContainersById.get(Number(vehicle.containerId))
        : null;
      const elevator = isElevatorType(vehicle.containerType)
        ? elevatorContainersById.get(Number(vehicle.containerId))
        : null;
      const conveyorConfig = conveyor ? getConveyorMechanicConfig(this.level, conveyor) : null;
      // Only the head of a gate queue stands in the field; the cars behind it
      // are still in the lane and must not collide with anything yet.
      const gateIndex = gate ? (gateQueueIndices.get(vehicle.id) ?? 0) : null;
      // A car on the upper floor of a lift is only in the field once that
      // floor is the active one; the rest wait inside the shaft.
      const elevatorLayer = Number.isFinite(Number(vehicle.elevatorLayer))
        ? Number(vehicle.elevatorLayer)
        : 0;
      const elevatorActive = elevator
        ? elevatorActiveLayers.get(Number(elevator.id)) === elevatorLayer
        : true;
      // Gate queue cars stay in the field: each one faces the car ahead, so
      // the ordinary forward sweep already blocks everyone except the head.
      // Only the lift's inactive floor is taken out of play.
      const state = garage
        ? 'in-garage'
        : elevator && !elevatorActive
          ? 'in-elevator'
          : 'parked';
      return {
        ...vehicle,
        ...(garage ? { x: garage.x, z: garage.z, yaw: garage.yaw } : {}),
        ...(conveyor ? { x: conveyor.x, z: conveyor.z, yaw: conveyor.yaw } : {}),
        state,
        garageId: garage?.id ?? null,
        gateId: gate?.id ?? null,
        gateIndex,
        gatePath: gate ? (gateQueuePaths.get(Number(gate.id)) ?? null) : null,
        elevatorId: elevator?.id ?? null,
        elevatorLayer,
        elevatorActive,
        conveyorId: conveyor?.id ?? null,
        conveyorIndex: conveyor ? (conveyorIndices.get(vehicle.id) ?? 0) : null,
        conveyorWidth: conveyorConfig?.vehicleWidth ?? null,
        conveyorVisible: !conveyor,
        conveyorExitVisible: !conveyor,
        spotIndex: null,
        boardedGroups: 0,
        rescueDispatched: false,
        reviveFromStation: false,
        motion: 0,
        motionData: null,
        collision: null,
        hit: null,
        turnRotation: null,
        hiddenRevealed: !Boolean(vehicle.isHidden),
        hiddenReveal: null,
        // Set when this car's colour has no passengers left to board. Such a
        // car can never reach full load, so it is released once its exit is
        // clear instead of deadlocking the level.
        surplusReleased: false,
        ambulanceRemainingSteps: Number.isInteger(vehicle.ambulanceStepLimit)
          ? vehicle.ambulanceStepLimit
          : null,
        ambulanceActive: Number.isInteger(vehicle.ambulanceStepLimit) && vehicle.ambulanceStepLimit > 0
      };
    });
    this.mechanicState = {
      garages: garageContainers.map((container) => {
        const vehicleIds = this.level.vehicles
          .filter((vehicle) => (
            isGarageType(vehicle.containerType)
            && Number(vehicle.containerId) === Number(container.id)
          ))
          .map((vehicle) => vehicle.id);
        return {
          id: container.id,
          position: { x: container.x, z: container.z },
          yaw: container.yaw,
          vehicleIds,
          // A garage placed without any authored vehicle is a prop, not a
          // garage that already finished releasing them. Without this flag the
          // first frame reads its empty queue as "cleared": it disappears and
          // fires the clear sound before the player touches anything.
          authoredEmpty: vehicleIds.length === 0,
          exitingVehicleId: null,
          lastOutVehicleId: null,
          hidden: false
        };
      }),
      conveyors: conveyorContainers.map((container) => {
        const config = getConveyorMechanicConfig(this.level, container);
        const vehicleIds = this.level.vehicles
          .filter((vehicle) => isConveyorType(vehicle.containerType) && Number(vehicle.containerId) === Number(container.id))
          .sort((a, b) => (
            (conveyorIndices.get(a.id) ?? Number.MAX_SAFE_INTEGER)
            - (conveyorIndices.get(b.id) ?? Number.MAX_SAFE_INTEGER)
          ))
          .map((vehicle) => vehicle.id);
        const slotCount = Math.max(1, vehicleIds.length);
        const vehicleGap = Math.max(
          (config.width + config.extraWidth) / slotCount - config.vehicleWidth,
          config.minGap
        );
        return {
          id: container.id,
          position: { x: container.x, z: container.z },
          yaw: container.yaw,
          width: config.width,
          speed: config.speed,
          extraWidth: config.extraWidth,
          vehicleWidth: config.vehicleWidth,
          minGap: config.minGap,
          slotCount,
          vehicleGap,
          unitLength: config.vehicleWidth + vehicleGap,
          phase: 0,
          vehicleIds,
          hidden: vehicleIds.length === 0
        };
      }),
      gateQueues: gateContainers.map((container) => {
        const path = gateQueuePaths.get(Number(container.id)) ?? [];
        const vehicleIds = sortGateQueueVehicles(
          this.level.vehicles.filter((vehicle) => (
            isGateQueueType(vehicle.containerType) && Number(vehicle.containerId) === Number(container.id)
          )),
          path
        ).map((vehicle) => vehicle.id);
        return {
          id: container.id,
          position: { x: container.x, z: container.z },
          yaw: container.yaw,
          gap: Math.max(0, Number(container.gateQueueGap) || 0),
          path: path.map((entry) => ({ ...entry })),
          vehicleIds
        };
      }),
      elevators: elevatorContainers.map((container) => ({
        id: container.id,
        position: { x: container.x, z: container.z },
        yaw: container.yaw,
        width: Math.max(0.1, Number(container.elevatorSize?.x) || 1),
        length: Math.max(0.1, Number(container.elevatorSize?.y) || 2),
        activeLayer: elevatorActiveLayers.get(Number(container.id)) ?? 0,
        vehicleIds: this.level.vehicles
          .filter((vehicle) => isElevatorType(vehicle.containerType) && Number(vehicle.containerId) === Number(container.id))
          .map((vehicle) => vehicle.id)
      }))
    };
    this.garageRefreshPending = this.mechanicState.garages.length > 0;
    const spotCount = this.getVehiclePathConfig().spots.length;
    this.spots = Array.from({ length: spotCount }, (_, index) => ({
      index, vehicleId: null
    }));
    this.slots = Array.from({ length: this.conveyorCapacity }, (_, index) => ({
      index,
      progress: wrap01(index / this.conveyorCapacity),
      previousProgress: wrap01(index / this.conveyorCapacity),
      colorIndex: null,
      entryIndex: null,
      entryMotion: null
    }));
    // Match Unity's initial conveyor placement before the first animation tick.
    this.updateConveyors(0);
    this.layoutGateQueues();
    this.collisionContext = createVehicleCollisionContext(this.level);
    this.lastEvent = { type: 'reset' };
    this.emit();
  }

  /**
   * Place every gate queue along its authored lane, head first.
   *
   * Advancing one car shortens the line, so the remaining cars move up by the
   * departed car's footprint plus the authored gap — the same rule the editor
   * applies when a queue is refreshed.
   */
  layoutGateQueues() {
    let changed = false;
    for (const gate of this.mechanicState?.gateQueues ?? []) {
      const ordered = gate.vehicleIds
        .map((id) => this.getVehicle(id))
        .filter((vehicle) => vehicle && !['done', 'moving-to-spot', 'revive-boarding', 'revive-departing'].includes(vehicle.state))
        .sort((first, second) => first.gateIndex - second.gateIndex);
      const placements = layoutGateQueue(ordered, gate.path, gate.gap, gateVehicleLength);
      for (const vehicle of ordered) {
        const placement = placements.get(vehicle.id);
        if (!placement) continue;
        const moved = Math.abs(vehicle.x - placement.x) > 1e-6
          || Math.abs(vehicle.z - placement.z) > 1e-6
          || Math.abs(vehicle.yaw - placement.yaw) > 1e-6;
        if (moved) changed = true;
        vehicle.x = placement.x;
        vehicle.z = placement.z;
        vehicle.yaw = placement.yaw;
      }
    }
    return changed;
  }

  /**
   * Renumber a queue after its head left.
   *
   * Gate cars stay in the field so the ordinary forward sweep keeps blocking
   * them; shrinking the lane moves the rest up by one footprint.
   */
  refreshGateQueues() {
    let changed = false;
    for (const gate of this.mechanicState?.gateQueues ?? []) {
      const remaining = gate.vehicleIds.filter((id) => {
        const vehicle = this.getVehicle(id);
        return Boolean(vehicle && vehicle.state !== 'done');
      });
      gate.vehicleIds = remaining;
      remaining.forEach((id, index) => {
        const vehicle = this.getVehicle(id);
        if (!vehicle || vehicle.gateIndex === index) return;
        vehicle.gateIndex = index;
        changed = true;
      });
    }
    if (changed) this.layoutGateQueues();
    return changed;
  }

  /**
   * Expose the next floor of an elevator.
   *
   * Both floors share one footprint, so exactly one floor may stand in the
   * collision field at a time. Once the active floor is empty the next one is
   * promoted and its cars become clickable.
   */
  refreshElevators() {
    let changed = false;
    for (const elevator of this.mechanicState?.elevators ?? []) {
      const remaining = elevator.vehicleIds
        .map((id) => this.getVehicle(id))
        .filter((vehicle) => vehicle && vehicle.state !== 'done');
      elevator.vehicleIds = remaining.map((vehicle) => vehicle.id);
      const activeCars = remaining.filter((vehicle) => vehicle.elevatorLayer === elevator.activeLayer);
      if (activeCars.length > 0) continue;
      const nextLayer = firstOccupiedLayer(remaining);
      if (nextLayer == null || nextLayer === elevator.activeLayer) continue;
      elevator.activeLayer = nextLayer;
      this.elevatorActiveLayers.set(Number(elevator.id), nextLayer);
      for (const vehicle of remaining) {
        if (vehicle.elevatorLayer !== nextLayer) continue;
        vehicle.elevatorActive = true;
        vehicle.state = 'parked';
        changed = true;
      }
    }
    return changed;
  }

  /**
   * How many passengers of a colour are still waiting anywhere.
   *
   * The shipped level pack contains colour groups with more seats than
   * passengers, so a car of that colour can reach a spot and find that nobody
   * is left to board it. Counting every waiting queue (including passengers
   * still riding the belt) is what makes the surplus decision safe: a car only
   * leaves early when its colour is genuinely exhausted.
   */
  countPendingPassengers(colorIndex) {
    const target = Number(colorIndex);
    let pending = 0;
    for (const queue of this.queues) {
      for (const item of queue) {
        if (Number(item.colorIndex) === target) pending += 1;
      }
    }
    for (const queue of this.sourceQueues) {
      for (const value of queue) {
        if (Number(value) === target) pending += 1;
      }
    }
    for (const slot of this.slots) {
      if (slot.colorIndex != null && Number(slot.colorIndex) === target) pending += 1;
    }
    return pending;
  }

  /**
   * Colours whose authored cars outnumber their passengers.
   *
   * Only these colours can end up with a car that has nobody left to board.
   * Balanced colours (seats === passengers) are never released early, so the
   * normal levels keep their original "full load then depart" contract.
   */
  surplusColors() {
    if (this.surplusColorCache) return this.surplusColorCache;
    const seats = new Map();
    for (const vehicle of this.level.vehicles ?? []) {
      const key = Number(vehicle.colorIndex);
      seats.set(key, (seats.get(key) ?? 0) + (Number(vehicle.seats) || 0));
    }
    const passengers = new Map();
    for (const queue of this.level.passengerQueues ?? []) {
      for (const colorIndex of queue) {
        const key = Number(colorIndex);
        passengers.set(key, (passengers.get(key) ?? 0) + 1);
      }
    }
    const surplus = new Set();
    for (const [colorIndex, seatCount] of seats) {
      if (seatCount > (passengers.get(colorIndex) ?? 0)) surplus.add(colorIndex);
    }
    this.surplusColorCache = surplus;
    return surplus;
  }

  initializeQueues(
    queueCapacities = [],
    queueSpacing = this.queueSpacing,
    queueLengths = [],
    conveyorPathLength = this.conveyorPathLength,
    conveyorConfig = {}
  ) {
    const sourceQueues = this.level.passengerQueues ?? [this.level.passengerSequence];
    const directEntrance = Boolean(conveyorConfig.directEntrance);
    // The belt decides how many queue lanes are on screen; a level authored for a
    // single-lane belt still has to fill both lanes of the artwork we render.
    const requestedLaneCount = conveyorConfig.queueCapacities?.length
      ?? conveyorConfig.entryPercents?.length
      ?? sourceQueues.length;
    const laneCount = directEntrance ? 1 : Math.max(1, requestedLaneCount);
    const authoredQueues = directEntrance
      ? [sourceQueues.flat()]
      : distributeQueuesAcrossLanes(sourceQueues, laneCount);
    const canPreserveQueues = !conveyorConfig.resetSlots && this.directEntrance === directEntrance;
    const remainingQueues = authoredQueues.map((queue, index) => {
      if (!canPreserveQueues || !this.queues?.[index] || !this.sourceQueues?.[index]) {
        return queue;
      }
      return [...this.queues[index], ...this.sourceQueues[index]].map((passenger) => (
        typeof passenger === 'object' ? passenger.colorIndex : passenger
      ));
    });
    const nextConveyorCapacity = Math.max(1, Math.floor(conveyorConfig.capacity ?? this.conveyorCapacity));
    const conveyorCapacityChanged = nextConveyorCapacity !== this.conveyorCapacity;
    this.directEntrance = directEntrance;
    // Remembered so a later reset() keeps splitting passengers the same way.
    this.queueLaneCount = laneCount;
    this.conveyorCapacity = nextConveyorCapacity;
    this.entryPercents = [...(conveyorConfig.entryPercents ?? this.entryPercents)];
    this.exitStart = conveyorConfig.exitStart ?? this.exitStart;
    this.exitEnd = conveyorConfig.exitEnd ?? this.exitEnd;
    // The belt fills faster than it runs until every slot is occupied, which is
    // what makes a long track look full the moment play starts. Without it a
    // 79-slot track spends its whole opening minute trickling passengers in.
    this.initialFillSpeedMultiplier = Math.max(
      1,
      Number(conveyorConfig.initialFillSpeedMultiplier) || 1
    );
    // A tail-queue track pushes its whole column along instead of parking fixed
    // slots on a belt. That is what makes the pit lethal: nobody boards from a
    // slot ring, the column just advances until its head reaches the hole.
    this.tailQueue = normalizeTailQueueConfig(conveyorConfig.tailQueue);
    this.dragonQueue = Boolean(this.tailQueue && conveyorConfig.tailQueue.dragon);
    if (!this.dragonQueue) {
      this.tailHeadProgress = this.tailQueue?.initialHeadPercent ?? 0;
      this.q37Danger = 0;
    }
    this.queueSpacing = Math.max(0.01, queueSpacing ?? this.level.passengerQueue?.spacing ?? 0.4);
    this.conveyorPathLength = Math.max(0.0001, conveyorPathLength ?? this.conveyorPathLength ?? 1);
    this.queueAvailableLengths = authoredQueues.map((_, index) => Math.max(
      0,
      queueLengths[index] ?? ((this.level.queueCapacity - 1) * this.queueSpacing)
    ));
    this.queueCapacities = authoredQueues.map((_, index) => {
      if (directEntrance) return 0;
      const authoredCapacity = conveyorConfig.queueCapacities?.[index] ?? this.level.queueCapacity;
      return Math.max(0, Math.min(
        Math.floor(authoredCapacity),
        Math.floor(queueCapacities[index] ?? authoredCapacity)
      ));
    });
    this.queues = remainingQueues.map((queue, index) => {
      const capacity = Math.max(0, Math.min(
        this.queueCapacities[index],
        Math.floor(queueCapacities[index] ?? this.queueCapacities[index])
      ));
      return this.createQueueItems(queue.slice(0, capacity), index);
    });
    this.sourceQueues = remainingQueues.map((queue, index) => (
      queue.slice(this.queues[index]?.length ?? 0)
    ));
    const needsTailQueueSeed = this.dragonQueue && this.time === 0 && this.slots.every((slot) => slot.colorIndex === null);
    if (conveyorCapacityChanged || conveyorConfig.resetSlots || needsTailQueueSeed) {
      this.initialFillActive = true;
      this.initialFilledSlotIndices.clear();
      this.slots = Array.from({ length: this.conveyorCapacity }, (_, index) => ({
        index,
        progress: wrap01(index / this.conveyorCapacity),
        previousProgress: wrap01(index / this.conveyorCapacity),
        colorIndex: null,
        entryIndex: null,
        entryMotion: null
      }));
      this.tailQueueRetreat = null;
      this.q37Danger = 0;
      if (this.dragonQueue) {
        this.initialFillActive = false;
        this.seedTailQueue(remainingQueues[0]);
      } else if (directEntrance && conveyorConfig.initiallyFull) {
        this.initialFillActive = false;
        for (let index = this.slots.length - 1; index >= 0; index -= 1) {
          const slot = this.slots[index];
          const passenger = this.dequeuePassenger(0, true);
          if (!passenger) break;
          slot.colorIndex = passenger.colorIndex;
          slot.entryIndex = 0;
          this.initialFilledSlotIndices.add(slot.index);
        }
      }
    }
    this.failureConditionStartedAt = null;
    this.lastEvent = { type: 'queues-initialized' };
    this.emit();
  }

  configureIq(input) {
    const { enabled, initialScore } = normalizeIq(input);
    if (!enabled) this.iq = null;
    else if (this.iq?.initial !== initialScore) this.iq = new IqScore(initialScore);
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  emit() {
    const snapshot = this.snapshot();
    for (const listener of this.listeners) listener(snapshot);
  }

  // Sound-relevant events are also collected per frame: lastEvent only keeps
  // the final assignment, so a frame that both departs a vehicle and boards a
  // group would otherwise drop the departure sound.
  recordEvent(event) {
    this.lastEvent = event;
    this.frameAudioEvents.push(event);
    return event;
  }

  snapshot() {
    return {
      stamina: { ...this.stamina, busy: this.isStaminaBusy() },
      time: this.time,
      resetVersion: this.resetVersion,
      status: this.status,
      speedMultiplier: this.speedMultiplier,
      passengerSpeedMultiplier: this.getPassengerSpeedMultiplier(),
      initialFillActive: this.initialFillActive,
      // How close the tail-queue head is to the pit (0 calm, 1 failed). The
      // renderer drives the warning beacons from this.
      danger: this.q37Danger ?? 0,
      sourceRemaining: this.sourceQueues.reduce((sum, queue) => sum + queue.length, 0),
      queues: this.queues.map((queue) => queue.map((item) => item.colorIndex)),
      queueItems: this.queues.map((queue) => queue.map((item) => ({ ...item }))),
      queueRemaining: this.queues.map((queue) => queue.length),
      vehicles: this.vehicles.map((vehicle) => ({
        ...vehicle,
        motionData: vehicle.motionData ? { ...vehicle.motionData } : null,
        collision: vehicle.collision ? { ...vehicle.collision } : null,
        hit: vehicle.hit ? { ...vehicle.hit } : null
      })),
      mechanicState: {
        garages: this.mechanicState.garages.map((garage) => ({
          ...garage,
          position: { ...garage.position },
          vehicleIds: [...garage.vehicleIds]
        })),
        conveyors: this.mechanicState.conveyors.map((conveyor) => ({
          ...conveyor,
          position: { ...conveyor.position },
          vehicleIds: [...conveyor.vehicleIds]
        })),
        gateQueues: (this.mechanicState.gateQueues ?? []).map((gate) => ({
          ...gate,
          position: { ...gate.position },
          path: gate.path.map((entry) => ({ ...entry })),
          vehicleIds: [...gate.vehicleIds]
        })),
        elevators: (this.mechanicState.elevators ?? []).map((elevator) => ({
          ...elevator,
          position: { ...elevator.position },
          vehicleIds: [...elevator.vehicleIds]
        }))
      },
      spots: this.spots.map((spot) => ({ ...spot })),
      slots: this.slots.map((slot) => ({
        ...slot,
        entryMotion: slot.entryMotion ? { ...slot.entryMotion } : null
      })),
      boardingEvents: this.boardingEvents.map((event) => ({ ...event })),
      lastEvent: { ...this.lastEvent },
      frameAudioEvents: this.frameAudioEvents.map((event) => ({ ...event })),
      remainingGroups: this.getRemainingGroups(),
      remainingByColor: this.getRemainingByColor()
    };
  }

  renderState() {
    const state = this.renderStateCache ??= {};
    state.stamina = { ...this.stamina, busy: this.isStaminaBusy() };
    state.time = this.time;
    state.resetVersion = this.resetVersion;
    state.status = this.status;
    state.speedMultiplier = this.speedMultiplier;
    state.passengerSpeedMultiplier = this.getPassengerSpeedMultiplier();
    state.initialFillActive = this.initialFillActive;
    state.danger = this.q37Danger ?? 0;
    state.queueItems = this.queues;
    state.queues = this.queues;
    state.vehicles = this.vehicles;
    state.mechanicState = this.mechanicState;
    state.spots = this.spots;
    state.slots = this.slots;
    state.boardingEvents = this.boardingEvents;
    state.lastEvent = this.lastEvent;
    return state;
  }

  getPassengerSpeedMultiplier() {
    return this.speedMultiplier * resolvePassengerSpeedMultiplier();
  }

  setSpeedMultiplier(multiplier) {
    const value = Number(multiplier);
    const next = Number.isFinite(value) ? Math.max(0.1, value) : 1;
    if (next === this.speedMultiplier) return;
    this.speedMultiplier = next;
    this.lastEvent = { type: 'speed', multiplier: next };
    this.emit();
  }

  getVehicle(id) {
    return this.vehicles.find((vehicle) => vehicle.id === id);
  }

  getGarage(id) {
    return this.mechanicState.garages.find((garage) => Number(garage.id) === Number(id)) ?? null;
  }

  refreshGarages() {
    const releasedVehicleIds = [];
    const clearedGarageIds = [];
    const config = getGarageConfig(this.level);
    for (const garage of this.mechanicState.garages) {
      if (garage.hidden || garage.exitingVehicleId != null) continue;
      // Never authored with vehicles: there is nothing to release and nothing
      // was cleared, so leave it standing instead of hiding it on frame one.
      if (garage.authoredEmpty) continue;
      if (garage.vehicleIds.length === 0) {
        garage.hidden = true;
        clearedGarageIds.push(garage.id);
        continue;
      }
      const vehicle = this.getVehicle(garage.vehicleIds[0]);
      if (!vehicle || !this.collisionContext.isGarageDoorClear(this, garage.id, vehicle.id)) continue;
      const forward = forwardFromYaw(garage.yaw);
      const from = { x: garage.position.x, z: garage.position.z, yaw: garage.yaw };
      const to = {
        x: from.x + forward.x * config.parkOffset,
        z: from.z + forward.z * config.parkOffset,
        yaw: garage.yaw
      };
      garage.exitingVehicleId = vehicle.id;
      garage.lastOutVehicleId = vehicle.id;
      Object.assign(vehicle, {
        state: 'leaving-garage',
        x: from.x,
        z: from.z,
        yaw: from.yaw,
        motion: 0,
        motionData: {
          from,
          to,
          delay: config.outDelay,
          duration: config.outDuration,
          elapsed: 0
        },
        collision: null,
        hit: null,
        turnRotation: null
      });
      releasedVehicleIds.push(vehicle.id);
    }
    return {
      changed: releasedVehicleIds.length > 0 || clearedGarageIds.length > 0,
      releasedVehicleIds,
      clearedGarageIds
    };
  }

  updateConveyors(delta) {
    let changed = false;
    for (const conveyor of this.mechanicState.conveyors ?? []) {
      const vehicleIds = conveyor.vehicleIds;
      if (vehicleIds.length === 0) {
        conveyor.hidden = true;
        continue;
      }
      // Keep the authored slot count and spacing after a vehicle leaves. The
      // empty slot remains part of the moving belt, so the visible queue does
      // not collapse toward the centre.
      const slotCount = Math.max(vehicleIds.length, Number(conveyor.slotCount) || 1);
      const unitLength = Math.max(
        0.01,
        Number(conveyor.unitLength)
          || conveyor.vehicleWidth + Math.max(Number(conveyor.vehicleGap) || 0, conveyor.minGap)
      );
      const contentLength = Math.max(unitLength, slotCount * unitLength);
      conveyor.phase = wrap01((conveyor.phase ?? 0) + (delta * conveyor.speed) / contentLength);
      const right = { x: Math.cos((conveyor.yaw ?? 0) * Math.PI / 180), z: -Math.sin((conveyor.yaw ?? 0) * Math.PI / 180) };
      const viewHalfWidth = (conveyor.width + conveyor.extraWidth) * 0.5;
      const rightViewHalfWidth = viewHalfWidth * CONVEYOR_RIGHT_VISIBILITY_SCALE;
      const exitHalfWidth = Math.max(0, (conveyor.width - conveyor.vehicleWidth) * 0.5);
      for (let index = 0; index < vehicleIds.length; index += 1) {
        const vehicle = this.getVehicle(vehicleIds[index]);
        if (!vehicle || ['revive-boarding', 'revive-departing'].includes(vehicle.state)) continue;
        const slotIndex = Number.isInteger(vehicle.conveyorIndex) ? vehicle.conveyorIndex : index;
        const centeredDistance = ((slotIndex * unitLength + conveyor.phase * contentLength) % contentLength)
          - contentLength * 0.5 + unitLength * 0.5;
        vehicle.x = conveyor.position.x + right.x * centeredDistance;
        vehicle.z = conveyor.position.z + right.z * centeredDistance;
        vehicle.yaw = conveyor.yaw;
        const vehicleHalfWidth = vehicle.conveyorWidth * 0.5;
        vehicle.conveyorVisible = centeredDistance < 0
          ? -centeredDistance <= viewHalfWidth + vehicleHalfWidth
          : centeredDistance <= rightViewHalfWidth + vehicleHalfWidth;
        vehicle.conveyorExitVisible = Math.abs(centeredDistance) <= exitHalfWidth;
        changed = true;
      }
      conveyor.hidden = false;
    }
    return changed;
  }

  attachGarageEvents(event, result) {
    if (!result?.changed) return event;
    return {
      ...event,
      ...(result.releasedVehicleIds.length > 0
        ? { garageReleasedVehicleIds: result.releasedVehicleIds }
        : {}),
      ...(result.clearedGarageIds.length > 0
        ? { garageClearedIds: result.clearedGarageIds }
        : {})
    };
  }

  canMoveToStation(vehicle) {
    return Boolean(
      vehicle
      && vehicle.state === 'parked'
      && !isTurnVehicleRotating(vehicle)
      && !vehicle.hiddenReveal
    );
  }

  startHiddenVehicleReveal(vehicle) {
    if (!vehicle?.isHidden || vehicle.hiddenRevealed || vehicle.hiddenReveal) return false;
    vehicle.hiddenReveal = {
      elapsed: 0,
      duration: getHiddenVehicleRevealDuration()
    };
    this.lastEvent = { type: 'hidden-vehicle-reveal-started', vehicleId: vehicle.id };
    return true;
  }

  isVehicleBlocking(candidate) {
    return Boolean(candidate && ['parked', 'colliding'].includes(candidate.state));
  }

  getBlockers(id) {
    const vehicle = this.getVehicle(id);
    if (!this.canMoveToStation(vehicle)) return [];
    return this.collisionContext.getCollisionCandidates(this, id).map((candidate) => (
      candidate.type === 'vehicle'
        ? candidate.id
        : `container:${candidate.id}:${candidate.role}`
    ));
  }
  consumeAmbulanceStep(dispatchedVehicle) {
    if (dispatchedVehicle.ambulanceActive) dispatchedVehicle.ambulanceActive = false;
    const updates = [];
    let failed = false;
    for (const vehicle of this.vehicles) {
      if (!vehicle.ambulanceActive || vehicle.state !== 'parked') continue;
      vehicle.ambulanceRemainingSteps -= 1;
      updates.push({ vehicleId: vehicle.id, remainingSteps: vehicle.ambulanceRemainingSteps });
      if (vehicle.ambulanceRemainingSteps === 0) failed = true;
    }
    return { updates, failed };
  }

  startTurnVehicleRotation(dispatchedVehicle) {
    const duration = Number(this.level.turnVehicleRotateDuration);
    const rotateDuration = Number.isFinite(duration) && duration >= 0
      ? duration
      : TURN_VEHICLE_MOTION.rotateDuration;
    const completedVehicleIds = [];
    for (const vehicle of this.vehicles) {
      if (!vehicle.isTurnVehicle || vehicle.id === dispatchedVehicle.id || vehicle.state !== 'parked') continue;
      const rotation = vehicle.turnRotation;
      const startYaw = vehicle.yaw;
      const targetYaw = (rotation?.active ? rotation.targetYaw : startYaw) + 180;
      vehicle.turnRotation = {
        active: rotateDuration > 0,
        elapsed: 0,
        duration: rotateDuration,
        startYaw,
        targetYaw
      };
      if (rotateDuration <= 0) {
        vehicle.yaw = targetYaw;
        completedVehicleIds.push(vehicle.id);
      }
    }
    return completedVehicleIds;
  }

  clickVehicle(id) {
    if (this.status !== 'playing') return { ok: false, reason: 'finished' };
    if (this.isStaminaBusy()) return { ok: false, reason: 'stamina-rescue-in-progress' };
    const vehicle = this.getVehicle(id);
    if (!this.canMoveToStation(vehicle)) return { ok: false, reason: 'unavailable' };
    const spot = this.spots.find((candidate) => candidate.vehicleId === null);
    if (!spot && !this.stamina.enabled) {
      this.lastEvent = { type: 'spots-full', vehicleId: id };
      this.checkEndState();
      this.emit();
      return { ok: false, reason: 'spots-full' };
    }

    if (!this.collisionContext.canVehicleDriveOut(this, id)) {
      const candidates = this.collisionContext.getCollisionCandidates(this, id);
      const blockers = candidates.map((candidate) => (
        candidate.type === 'vehicle'
          ? candidate.id
          : `container:${candidate.id}:${candidate.role}`
      ));
      const contact = findCollisionContact(this.level, vehicle, candidates);
      if (!contact) {
        this.lastEvent = { type: 'blocked', vehicleId: id, blockers, targetId: null };
        this.emit();
        return { ok: false, reason: 'blocked', blockers };
      }
      const target = contact.candidate.vehicle ?? null;
      // The bump has to end where the two RENDERED bodies touch, not where the
      // collision boxes touch: the 3D model is 1.4–1.6x longer than the
      // footprint (`modelDepthBySeats` × `modelScale`), so a bump measured
      // against the collision gap stops with a visible hole in front of the car.
      //
      // The travel is NOT capped. `collision.maxBumpDistance` used to bound the
      // animation so a distant blocker would not read as "the hit happened
      // across the board", but any cap below the touch distance strands the car
      // in mid-air — the blocker the game itself says is blocking you is never
      // reached, which players report as "distant cars never touch" (E-21 v#57
      // needs 1.40 and was cut to 0.5). Reaching the blocker wins; the contact
      // target is always the nearest one, so the travel is bounded by the board.
      const visualOverhang = collisionVisualOverhang(contact.candidate, vehicle, this.level);
      const bumpDistance = Math.max(MIN_VISIBLE_BUMP_DISTANCE, contact.distance + visualOverhang);
      const motion = getCollisionMotion(bumpDistance);
      Object.assign(vehicle, {
        state: 'colliding', motion: 0,
        collision: {
          ...motion,
          targetType: contact.candidate.type,
          targetId: target?.id ?? null,
          targetContainerId: contact.candidate.type === 'container' ? contact.candidate.id : null,
          targetContainerRole: contact.candidate.role ?? null,
          contactPosition: { ...contact.position },
          // Keep the real gap for diagnostics; the animation uses the clamp.
          actualDistance: contact.distance,
          elapsed: 0,
          offset: 0,
          contactTriggered: false,
          hitDirection: target ? getHitDirection(vehicle, target) : null
        }
      });
      this.lastEvent = {
        type: 'blocked',
        vehicleId: id,
        blockers,
        targetId: target?.id ?? null,
        targetContainerId: contact.candidate.type === 'container' ? contact.candidate.id : null
      };
      this.emit();
      return { ok: false, reason: 'blocked', blockers };
    }
    if (!spot) {
      this.lastEvent = { type: 'spots-full', vehicleId: id };
      this.checkEndState();
      this.emit();
      return { ok: false, reason: 'spots-full' };
    }
    if (vehicle.isHidden && !vehicle.hiddenRevealed) {
      this.startHiddenVehicleReveal(vehicle);
      this.emit();
      return { ok: true, reason: 'hidden-reveal' };
    }
    spot.vehicleId = id;
    if (vehicle.conveyorId != null) {
      const conveyor = (this.mechanicState.conveyors ?? []).find((item) => Number(item.id) === Number(vehicle.conveyorId));
      if (conveyor) {
        conveyor.vehicleIds = conveyor.vehicleIds.filter((vehicleId) => vehicleId !== vehicle.id);
        conveyor.hidden = conveyor.vehicleIds.length === 0;
      }
      vehicle.conveyorId = null;
      vehicle.conveyorVisible = true;
      vehicle.conveyorExitVisible = false;
    }
    // The head leaving opens the gate for the car behind it. Dropping it from
    // the lane list is what lets the queue compact by one footprint.
    if (vehicle.gateId != null) {
      const gate = (this.mechanicState.gateQueues ?? [])
        .find((item) => Number(item.id) === Number(vehicle.gateId));
      if (gate) gate.vehicleIds = gate.vehicleIds.filter((vehicleId) => vehicleId !== vehicle.id);
      vehicle.gateIndex = null;
      vehicle.gatePath = null;
    }
    // A lift car leaving frees its floor; the next floor is promoted once the
    // current one is empty.
    if (vehicle.elevatorId != null) {
      const elevator = (this.mechanicState.elevators ?? [])
        .find((item) => Number(item.id) === Number(vehicle.elevatorId));
      if (elevator) elevator.vehicleIds = elevator.vehicleIds.filter((vehicleId) => vehicleId !== vehicle.id);
      vehicle.elevatorActive = false;
    }
    const target = this.getSpotPosition(spot.index);
    const routeConfig = this.getVehiclePathConfig();
    const path = buildRoundedPath(buildToStationPoints(vehicle, target, routeConfig.station), routeConfig.station);
    const stationMotion = getStationMotion(path.length);
    Object.assign(vehicle, {
      state: 'moving-to-spot', spotIndex: spot.index, motion: 0,
      motionData: { path, duration: stationMotion.duration, curve: stationMotion.curve, routeConfig }
    });
    const ambulanceResult = this.consumeAmbulanceStep(vehicle);
    const completedTurnVehicleIds = this.startTurnVehicleRotation(vehicle);
    const turnEvent = completedTurnVehicleIds.length > 0
      ? {
        turnVehicleIds: completedTurnVehicleIds,
        turnVehicleEventId: ++this.turnVehicleEventId
      }
      : {};
    if (ambulanceResult.failed) {
      this.status = 'lost';
      this.lastEvent = {
        type: 'lose',
        reason: 'ambulance-exceed-step',
        vehicleId: id,
        spotIndex: spot.index,
        ambulanceUpdates: ambulanceResult.updates,
        ...turnEvent
      };
    } else {
      const garageResult = this.refreshGarages();
      // Dispatching the head of a gate advances the queue, and emptying a
      // lift floor promotes the next one.
      this.refreshGateQueues();
      this.refreshElevators();
      this.lastEvent = this.attachGarageEvents({
        type: 'vehicle-dispatched',
        dispatchedAt: this.time,
        vehicleId: id,
        spotIndex: spot.index,
        ambulanceUpdates: ambulanceResult.updates,
        ...turnEvent
      }, garageResult);
    }
    this.emit();
    return { ok: true, spotIndex: spot.index };
  }

  failCountdown() {
    if (this.status !== 'playing') return false;
    this.status = 'lost';
    this.recordEvent({ type: 'lose', reason: 'challenge-timeout' });
    this.emit();
    return true;
  }

  isStaminaBusy() {
    return Boolean(this.pendingStaminaRescue);
  }

  startStaminaRescue(vehicle, source = 'collision') {
    if (this.status !== 'playing' || !this.stamina.enabled || this.stamina.remaining <= 0 || !vehicle) return false;
    const pending = this.pendingStaminaRescue;
    if (pending && (pending.phase !== 'contact' || pending.targetId !== vehicle.id)) return false;
    if (['done', 'in-garage', 'in-elevator', 'revive-boarding', 'revive-departing'].includes(vehicle.state)) return false;
    const fromStation = Number.isInteger(vehicle.spotIndex) && this.spots[vehicle.spotIndex]?.vehicleId === vehicle.id;
    const position = fromStation ? this.getSpotPosition(vehicle.spotIndex) : vehicle;
    this.pendingStaminaRescue = { phase: 'boarding', source: pending?.source ?? source, targetId: vehicle.id };
    this.stamina.remaining -= 1;
    this.failureConditionStartedAt = null;
    Object.assign(vehicle, {
      state: 'revive-boarding', rescueDispatched: true, reviveFromStation: fromStation,
      motion: 0, collision: null, hit: null, turnRotation: null,
      hiddenRevealed: true, hiddenReveal: null, ambulanceActive: false
    });
    const sources = [];
    const needed = Math.max(0, vehicle.seats - vehicle.boardedGroups);
    for (const slot of this.slots) {
      if (sources.length >= needed) break;
      if (slot.colorIndex !== vehicle.colorIndex) continue;
      sources.push({ progress: slot.progress, slotIndex: slot.index });
      slot.colorIndex = null;
      slot.entryIndex = null;
      slot.entryMotion = null;
    }
    for (let index = 0; index < this.queues.length && sources.length < needed; index += 1) {
      const queue = this.queues[index];
      for (let itemIndex = 0; itemIndex < queue.length && sources.length < needed;) {
        if (queue[itemIndex].colorIndex !== vehicle.colorIndex) { itemIndex += 1; continue; }
        const item = queue.splice(itemIndex, 1)[0];
        sources.push({ queueIndex: index, queueDistance: item.distanceFromHead, progress: this.entryPercents[index] ?? 0 });
      }
    }
    for (let index = 0; index < this.sourceQueues.length && sources.length < needed; index += 1) {
      const sourceQueue = this.sourceQueues[index];
      for (let itemIndex = 0; itemIndex < sourceQueue.length && sources.length < needed;) {
        if (sourceQueue[itemIndex] !== vehicle.colorIndex) { itemIndex += 1; continue; }
        sourceQueue.splice(itemIndex, 1);
        sources.push({ queueIndex: index, queueDistance: this.queueAvailableLengths[index] ?? 0, progress: this.entryPercents[index] ?? 0 });
      }
    }
    for (let index = 0; index < this.queues.length; index += 1) {
      const queue = this.queues[index];
      const sourceQueue = this.sourceQueues[index];
      while (queue.length < this.queueCapacities[index] && sourceQueue.length > 0) {
        const distance = (queue.at(-1)?.distanceFromHead ?? -this.queueSpacing) + this.queueSpacing;
        queue.push({
          id: this.nextPassengerId++, colorIndex: sourceQueue.shift(), createdAt: this.time,
          distanceFromHead: Math.min(distance, this.queueAvailableLengths[index] ?? distance)
        });
      }
    }
    const duration = 0.65;
    for (const [index, sourcePosition] of sources.entries()) {
      this.boardingEvents.push({
        id: ++this.boardingEventId, vehicleId: vehicle.id, spotIndex: fromStation ? vehicle.spotIndex : null,
        colorIndex: vehicle.colorIndex, ...sourcePosition, startedAt: this.time + index * 0.055,
        duration, rescue: true, targetPosition: { x: position.x, z: position.z }
      });
    }
    const eventLimit = Math.max(24, sources.length);
    if (this.boardingEvents.length > eventLimit) this.boardingEvents.splice(0, this.boardingEvents.length - eventLimit);
    vehicle.boardedGroups += sources.length;
    const passengerStagger = Math.max(0, (this.level.groupSize ?? LEVEL_1.groupSize) - 1)
      * Math.max(0, Number(SCENE_TUNING.passengers?.aboardInterval) || 0);
    vehicle.motionData = {
      elapsed: 0, duration: Math.max(0.75, Math.max(0, sources.length - 1) * 0.055 + duration + passengerStagger + 0.12)
    };
    this.recordEvent({ type: 'stamina-rescue-started', vehicleId: vehicle.id, source: this.pendingStaminaRescue.source, remaining: this.stamina.remaining });
    return true;
  }

  updateStaminaRescue(vehicle, delta) {
    if (this.pendingStaminaRescue?.targetId !== vehicle.id) return;
    const data = vehicle.motionData;
    data.elapsed += delta;
    vehicle.motion = clamp01(data.elapsed / data.duration);
    if (vehicle.motion < 1) return;
    if (vehicle.state === 'revive-boarding') {
      let departure;
      if (vehicle.reviveFromStation) {
        const config = this.getVehiclePathConfig().departure;
        const backwardPath = buildRoundedPath(buildOutStationPoints(this.getSpotPosition(vehicle.spotIndex), config), config);
        const corner = backwardPath.segments.at(-1)?.p1 ?? this.getSpotPosition(vehicle.spotIndex);
        const forwardPath = buildRoundedPath(buildDepartureForwardPoints(corner, config), config);
        const backwardDuration = backwardPath.length / Math.max(0.001, config.backwardSpeed ?? 2.5);
        const forwardDuration = forwardPath.length / Math.max(0.001, config.forwardSpeed ?? 10);
        departure = { backwardPath, forwardPath, backwardDuration, forwardDuration, duration: Math.max(0.001, backwardDuration + forwardDuration) };
      } else {
        const spots = resolveParkingSpots();
        const laneZ = spots.z + 1.65;
        const config = this.getVehiclePathConfig();
        const transform = createVehicleRouteTransform(this.level, config.vehicleArea);
        const lane = { ...transform.unproject(resolveParkingStartX(spots), laneZ), yaw: transform.sourceYaw(90) };
        const points = buildToStationPoints(vehicle, lane, config.station);
        points.push(transform.unproject(8.5, laneZ));
        const path = buildRoundedPath(points, config.station);
        departure = { path, duration: Math.max(0.9, path.length / 7) };
      }
      Object.assign(vehicle, { state: 'revive-departing', motion: 0, motionData: { ...departure, elapsed: 0, routeConfig: this.getVehiclePathConfig() } });
      this.pendingStaminaRescue.phase = 'departing';
      return;
    }
    for (const spot of this.spots) if (spot.vehicleId === vehicle.id) spot.vehicleId = null;
    for (const conveyor of this.mechanicState.conveyors) {
      conveyor.vehicleIds = conveyor.vehicleIds.filter((id) => id !== vehicle.id);
      conveyor.hidden = conveyor.vehicleIds.length === 0;
    }
    for (const garage of this.mechanicState.garages) {
      garage.vehicleIds = garage.vehicleIds.filter((id) => id !== vehicle.id);
      if (garage.exitingVehicleId === vehicle.id) garage.exitingVehicleId = null;
    }
    for (const container of [...(this.mechanicState.gateQueues ?? []), ...(this.mechanicState.elevators ?? [])]) {
      container.vehicleIds = container.vehicleIds.filter((id) => id !== vehicle.id);
    }
    Object.assign(vehicle, {
      state: 'done', motion: 0, motionData: null, spotIndex: null, conveyorId: null,
      gateIndex: null, gatePath: null, elevatorActive: false
    });
    this.pendingStaminaRescue = null;
    this.failureConditionStartedAt = null;
    this.garageRefreshPending = true;
    this.refreshGateQueues();
    this.refreshElevators();
    if (this.stamina.remaining === 0 && this.status === 'playing') {
      this.status = 'lost';
      this.recordEvent({ type: 'lose', reason: 'stamina-exhausted', vehicleId: vehicle.id });
    } else this.recordEvent({ type: 'stamina-rescue-finished', vehicleId: vehicle.id, remaining: this.stamina.remaining });
  }

  update(deltaSeconds) {
    if (this.status !== 'playing') return;
    const delta = Math.max(0, Math.min(deltaSeconds, 0.1));
    // The speed button already scales delta in the frame loop. Cars and
    // passengers share the additional movement rate from tuning and long press.
    const movementDelta = delta * this.getPassengerSpeedMultiplier();
    this.time += delta;
    this.frameAudioEvents.length = 0;
    let changed = false;
    const completedTurnVehicleIds = [];
    const garageEvents = {
      changed: false,
      releasedVehicleIds: [],
      clearedGarageIds: []
    };
    const collectGarageEvents = (result) => {
      if (!result?.changed) return;
      garageEvents.changed = true;
      garageEvents.releasedVehicleIds.push(...result.releasedVehicleIds);
      garageEvents.clearedGarageIds.push(...result.clearedGarageIds);
      changed = true;
    };
    if (this.garageRefreshPending) {
      this.garageRefreshPending = false;
      collectGarageEvents(this.refreshGarages());
    }
    changed = this.updateConveyors(movementDelta) || changed;
    changed = this.layoutGateQueues() || changed;
    changed = this.refreshGateQueues() || changed;
    changed = this.refreshElevators() || changed;

    for (const vehicle of this.vehicles) {
      if (vehicle.hit && this.time - vehicle.hit.startedAt >= UNITY_VEHICLE_MOTION.hitDuration) {
        vehicle.hit = null;
      }
    }

    for (const vehicle of this.vehicles) {
      const rotation = vehicle.turnRotation;
      if (!rotation?.active) continue;
      rotation.elapsed += movementDelta;
      const progress = rotation.duration <= 0
        ? 1
        : clamp01(rotation.elapsed / rotation.duration);
      vehicle.yaw = rotation.startYaw + (rotation.targetYaw - rotation.startYaw)
        * evaluateUnityCurve(TURN_VEHICLE_MOTION.rotateCurve, progress);
      if (progress >= 1) {
        rotation.active = false;
        completedTurnVehicleIds.push(vehicle.id);
      }
      changed = true;
    }

    for (const vehicle of this.vehicles) {
      if (!vehicle.isHidden || vehicle.hiddenRevealed || vehicle.hiddenReveal || vehicle.state !== 'parked') {
        continue;
      }
      if (this.collisionContext.canVehicleDriveOut(this, vehicle.id)) {
        this.startHiddenVehicleReveal(vehicle);
        changed = true;
      }
    }

    for (const vehicle of this.vehicles) {
      if (!vehicle.hiddenReveal) continue;
      vehicle.hiddenReveal.elapsed += delta;
      if (vehicle.hiddenReveal.elapsed >= vehicle.hiddenReveal.duration) {
        vehicle.hiddenReveal = null;
        vehicle.hiddenRevealed = true;
        this.lastEvent = { type: 'hidden-vehicle-revealed', vehicleId: vehicle.id };
      }
      changed = true;
    }

    let garageVehicleCompleted = false;
    for (const vehicle of this.vehicles) {
      if (vehicle.state === 'revive-boarding' || vehicle.state === 'revive-departing') {
        this.updateStaminaRescue(vehicle, vehicle.state === 'revive-departing' ? movementDelta : delta);
        changed = true;
        if (this.status !== 'playing') break;
      } else if (vehicle.state === 'leaving-garage') {
        const data = vehicle.motionData;
        data.elapsed += movementDelta;
        const movingElapsed = Math.max(0, data.elapsed - data.delay);
        vehicle.motion = clamp01(movingElapsed / data.duration);
        if (vehicle.motion >= 1) {
          const garage = this.getGarage(vehicle.garageId);
          Object.assign(vehicle, {
            state: 'parked',
            x: data.to.x,
            z: data.to.z,
            yaw: data.to.yaw,
            motion: 0,
            motionData: null
          });
          if (garage?.exitingVehicleId === vehicle.id) {
            garage.vehicleIds = garage.vehicleIds.filter((vehicleId) => vehicleId !== vehicle.id);
            garage.exitingVehicleId = null;
            garage.lastOutVehicleId = vehicle.id;
          }
          this.lastEvent = {
            type: 'garage-vehicle-ready',
            vehicleId: vehicle.id,
            garageId: garage?.id ?? vehicle.garageId
          };
          garageVehicleCompleted = true;
        }
        changed = true;
      } else if (vehicle.state === 'moving-to-spot') {
        vehicle.motion = clamp01(vehicle.motion + movementDelta / vehicle.motionData.duration);
        if (vehicle.motion >= 1) {
          // A car whose colour has more seats than passengers can reach a spot
          // with nobody left to board. It cannot fill up, so it leaves through
          // the ordinary departure path instead of blocking the spot forever.
          const surplus = vehicle.boardedGroups < vehicle.seats
            && this.surplusColors().has(Number(vehicle.colorIndex))
            && this.countPendingPassengers(vehicle.colorIndex) === 0;
          Object.assign(vehicle, {
            state: surplus ? 'boarding-final' : 'at-spot',
            motion: 0,
            motionData: null,
            ...(surplus ? { surplusReleased: true } : {})
          });
          this.lastEvent = { type: 'vehicle-arrived', vehicleId: vehicle.id, spotIndex: vehicle.spotIndex };
          this.iq?.change(10, this.time);
          changed = true;
        }
      } else if (vehicle.state === 'colliding') {
        const collision = vehicle.collision;
        collision.elapsed += movementDelta;
        const contactTime = collision.forwardDuration;
        const returnStart = contactTime + collision.delay;
        const finishTime = returnStart + collision.backwardDuration;
        if (collision.elapsed < contactTime) {
          const t = clamp01(collision.elapsed / collision.forwardDuration);
          collision.offset = collision.distance * evaluateUnityCurve(collision.forwardCurve, t);
        } else if (collision.elapsed < returnStart) {
          collision.offset = collision.distance;
        } else {
          const t = clamp01((collision.elapsed - returnStart) / collision.backwardDuration);
          collision.offset = collision.distance * (1 - evaluateUnityCurve(collision.backwardCurve, t));
        }
        vehicle.motion = collision.distance > 0 ? collision.offset / collision.distance : 0;
        if (!collision.contactTriggered && collision.elapsed >= contactTime) {
          collision.contactTriggered = true;
          this.iq?.change(-5, this.time);
          const target = this.getVehicle(collision.targetId);
          if (target) target.hit = { startedAt: this.time, ...collision.hitDirection };
          this.recordEvent({
            type: 'vehicle-collision-contact',
            collisionEventId: ++this.collisionContactEventId,
            vehicleId: vehicle.id,
            targetId: collision.targetId,
            targetContainerId: collision.targetContainerId,
            targetContainerRole: collision.targetContainerRole ?? null,
            contactPosition: collision.contactPosition ? { ...collision.contactPosition } : null,
            contactDistance: collision.distance
          });
          if (this.stamina.enabled && this.stamina.remaining > 0
            && normalizeStaminaConfig(SCENE_TUNING.stamina).collisionPenaltyEnabled) {
            this.stamina.remaining -= 1;
          }
          changed = true;
        }
        if (collision.elapsed >= finishTime) {
          Object.assign(vehicle, { state: 'parked', motion: 0, collision: null });
          this.lastEvent = { type: 'vehicle-collision-finished', vehicleId: vehicle.id };
          changed = true;
        }
      } else if (vehicle.state === 'boarding-final') {
        const fullLoadDelay = this.getVehiclePathConfig().departure.fullLoadDelay ?? this.level.boardingDepartureDelay;
        vehicle.motion = fullLoadDelay <= 0 ? 1 : clamp01(vehicle.motion + delta / fullLoadDelay);
        if (vehicle.motion >= 1) {
          const spot = this.spots[vehicle.spotIndex];
          if (spot?.vehicleId === vehicle.id) spot.vehicleId = null;
          const target = this.getSpotPosition(vehicle.spotIndex);
          const routeConfig = this.getVehiclePathConfig();
          const departure = routeConfig.departure;
          const backwardPath = buildRoundedPath(buildOutStationPoints(target, departure), departure);
          const forwardStart = backwardPath.segments.at(-1)?.p1 ?? target;
          const forwardPath = buildRoundedPath(
            buildDepartureForwardPoints(forwardStart, departure),
            departure
          );
          Object.assign(vehicle, {
            state: 'departing', motion: 0,
            motionData: {
              backwardPath,
              forwardPath,
              routeConfig,
              backwardDuration: backwardPath.length / Math.max(0.001, departure.backwardSpeed ?? 2.5),
              forwardDuration: forwardPath.length / Math.max(0.001, departure.forwardSpeed ?? 10)
            }
          });
          this.recordEvent({ type: 'vehicle-full', vehicleId: vehicle.id });
          changed = true;
        }
      } else if (vehicle.state === 'departing') {
        const totalDuration = vehicle.motionData.backwardDuration + vehicle.motionData.forwardDuration;
        vehicle.motion = clamp01(vehicle.motion + movementDelta / totalDuration);
        if (vehicle.motion >= 1) {
          Object.assign(vehicle, { state: 'done', motion: 0, motionData: null });
          this.lastEvent = { type: 'vehicle-finished', vehicleId: vehicle.id };
          changed = true;
        }
      }
    }

    if (this.status !== 'playing') {
      this.emit();
      return;
    }
    if (garageVehicleCompleted) collectGarageEvents(this.refreshGarages());

    this.updateQueues(delta);

    if (this.dragonQueue) changed = this.updateTailQueue(movementDelta) || changed;
    else changed = this.updateConveyorSlots(movementDelta, delta) || changed;

    const boardingSlots = this.slots
      .filter((slot) => slot.colorIndex !== null && (this.dragonQueue
        ? !this.tailQueueRetreat && !slot.entryMotion
        : this.inExitRange(slot.progress)))
      .sort((a, b) => this.dragonQueue
        ? b.progress - a.progress
        : wrap01(b.progress - this.exitStart) - wrap01(a.progress - this.exitStart));
    for (const slot of boardingSlots) {
      if (this.time + 1e-9 < this.nextBoardingRowAt) break;
      const vehicle = this.findBoardableVehicle(slot.colorIndex);
      if (!vehicle) continue;
      const colorIndex = slot.colorIndex;
      const timing = getBoardingRowTiming(SCENE_TUNING.passengers, this.level.groupSize);
      this.boardingEvents.push({
        id: ++this.boardingEventId,
        vehicleId: vehicle.id,
        spotIndex: vehicle.spotIndex,
        colorIndex,
        slotIndex: slot.index,
        progress: slot.progress,
        startedAt: this.time,
        passengerInterval: timing.passengerInterval
      });
      this.nextBoardingRowAt = this.time + timing.rowInterval;
      if (this.boardingEvents.length > 24) this.boardingEvents.shift();
      slot.colorIndex = null;
      slot.entryIndex = null;
      slot.entryMotion = null;
      vehicle.boardedGroups += 1;
      this.lastEvent = {
        type: 'group-boarded', vehicleId: vehicle.id, colorIndex,
        boardedGroups: vehicle.boardedGroups
      };
      changed = true;
      if (vehicle.boardedGroups >= vehicle.seats) {
        Object.assign(vehicle, { state: 'boarding-final', motion: 0 });
        this.lastEvent = { type: 'vehicle-boarding-final', vehicleId: vehicle.id };
      }
      if (this.dragonQueue && this.slots.some((other) => other.colorIndex !== null && other.progress > slot.progress)) {
        this.tailQueueRetreat = { from: slot.progress, remaining: this.tailQueue.rowSpacing / this.conveyorPathLength };
        break;
      }
    }
    if (this.dragonQueue) this.updateTailQueueDanger();

    const previousStatus = this.status;
    this.checkEndState();
    if (completedTurnVehicleIds.length > 0) {
      this.lastEvent = {
        ...this.lastEvent,
        turnVehicleIds: completedTurnVehicleIds,
        turnVehicleEventId: ++this.turnVehicleEventId
      };
    }
    if (garageEvents.changed) {
      const fallbackEvent = garageEvents.releasedVehicleIds.length > 0
        ? { type: 'garage-release-started' }
        : { type: 'garage-cleared' };
      this.lastEvent = this.attachGarageEvents(
        this.lastEvent?.type === 'reset' ? fallbackEvent : this.lastEvent,
        garageEvents
      );
    }
    if (changed || this.status !== previousStatus) this.emit();
  }

  updateConveyorSlots(movementDelta, delta) {
    let changed = false;
    const entryMotion = this.level.passengerEntryMotion ?? {};
    const activeConveyorSpeed = this.initialFillActive
      ? (entryMotion.passengerSpeed ?? this.level.conveyorSpeed)
        * Math.max(1, Number(this.initialFillSpeedMultiplier) || 1)
      : this.level.conveyorSpeed;
    const progressDelta0 = movementDelta * activeConveyorSpeed / this.conveyorPathLength;
    // The belt is a rigid loop: all slots keep their spacing, so it can only stop
    // or start as one piece. When an empty slot is about to reach an entrance
    // that has nobody ready to board, the loop must stop just short of it --
    // otherwise the slot slides past and cannot be fed until it comes all the way
    // round, which is what left the track looking bare. Limiting the advance up
    // front is what makes that a pause; moving first and reversing afterwards
    // made the whole belt rock back and forth every frame.
    const progressDelta = this.limitAdvanceToWaitingEntrance(progressDelta0);
    for (const slot of this.slots) {
      slot.previousProgress = slot.progress;
      slot.progress = wrap01(slot.progress + progressDelta);
      if (slot.colorIndex === null) {
        const entry = this.getFirstPassedEntry(slot.previousProgress, slot.progress);
        if (!entry) continue;
        const passenger = this.dequeuePassenger(entry.index, true);
        if (passenger === null) {
          continue;
        }
        slot.colorIndex = passenger.colorIndex;
        slot.entryIndex = entry.index;
        slot.entryMotion = this.createEntryMotion(entry.index, passenger);
        if (this.initialFillActive) this.initialFilledSlotIndices.add(slot.index);
        this.lastEvent = { type: 'group-entered-belt', colorIndex: passenger.colorIndex, entryIndex: entry.index };
        changed = true;
      }
    }

    if (this.tailQueue) this.updateLegacyTailQueue(delta);

    const sourcesExhausted = !this.queues.some((queue) => queue.length)
      && !this.sourceQueues.some((queue) => queue.length);
    if (
      this.initialFillActive
      && (this.initialFilledSlotIndices.size >= this.conveyorCapacity || sourcesExhausted)
      && !this.hasEnteringSlots()
    ) {
      this.initialFillActive = false;
    }

    return changed;
  }

  // Q37 / footage11 motion. The passengers are one column on a matte: the column
  // creeps toward the pit at `speed`, and whenever a row is taken the gap behind
  // it closes at `retreatSpeed` so the column keeps its spacing. `q37Danger` is
  // how far the head is into the pit approach, which is what checkEndState reads.
  updateLegacyTailQueue(delta) {
    const config = this.tailQueue;
    if (!config || this.slots.length === 0) return;
    const occupied = this.slots
      .filter((slot) => slot.colorIndex !== null)
      .sort((a, b) => a.progress - b.progress);
    if (occupied.length === 0) {
      this.q37Danger = 0;
      return;
    }
    const seconds = Math.max(0, delta) * resolvePassengerSpeedMultiplier() / Math.max(1, this.speedMultiplier);
    // The head creeps forward at `passengerSpeed`, while a row that was just taken
    // lets the column behind it close up at `retreatSpeed`. Progress is measured
    // on the belt curve, so world units convert through the path length.
    const forward = (config.speed / Math.max(0.0001, this.conveyorPathLength)) * seconds;
    const retreat = (config.retreatSpeed / Math.max(0.0001, this.conveyorPathLength)) * seconds;
    const rowStep = config.rowSpacing / Math.max(0.0001, this.conveyorPathLength);
    const previousHead = occupied[0].progress;
    // The column only moves forward while it is unblocked; the head is what enters
    // the pit, so it is tracked separately from the slots' own placement.
    const head = Math.max(previousHead, this.tailHeadProgress ?? config.initialHeadPercent) + forward;
    this.tailHeadProgress = head;
    occupied.forEach((slot, index) => {
      slot.previousProgress = slot.progress;
      const target = Math.min(1, head + index * rowStep);
      slot.progress = slot.progress > target ? Math.max(target, slot.progress - retreat) : target;
    });
    this.q37Danger = Math.min(1, Math.max(0,
      (head - config.warningPercent) / Math.max(0.0001, 1 - config.warningPercent)
    ));
  }

  seedTailQueue(colors) {
    const { initialHeadPercent, rowSpacing } = this.tailQueue;
    const step = rowSpacing / this.conveyorPathLength;
    const count = Math.min(this.slots.length, colors.length, Math.floor(initialHeadPercent / step) + 1);
    for (let index = 0; index < count; index += 1) {
      const progress = Math.max(0, initialHeadPercent - index * step);
      Object.assign(this.slots[index], { progress, previousProgress: progress, colorIndex: colors[index], entryIndex: 0 });
    }
    const queuedEnd = count + this.queueCapacities[0];
    this.queues[0] = this.createQueueItems(colors.slice(count, queuedEnd), 0);
    this.sourceQueues[0] = colors.slice(queuedEnd);
  }

  updateTailQueue(movementDelta) {
    const { speed, retreatSpeed, rowSpacing } = this.tailQueue;
    const secondsPerLength = movementDelta / this.conveyorPathLength;
    const retreat = this.tailQueueRetreat;
    const retreatStep = retreat ? Math.min(retreat.remaining, retreatSpeed * secondsPerLength) : 0;
    const forward = speed * secondsPerLength;
    const entryDuration = Math.max(0.28, this.level.passengerEntryMotion?.initialFillCatchUpDuration ?? 0.2)
      / Math.max(0.1, this.getPassengerSpeedMultiplier());
    let tailProgress = Infinity;
    let emptySlot;
    for (const slot of this.slots) {
      if (slot.colorIndex === null) {
        emptySlot ??= slot;
        continue;
      }
      slot.previousProgress = slot.progress;
      if (retreat) {
        if (slot.progress > retreat.from) slot.progress = Math.max(retreat.from, slot.progress - retreatStep);
      } else {
        slot.progress = Math.min(1, slot.progress + forward);
      }
      if (slot.entryMotion && this.time - slot.entryMotion.startedAt >= entryDuration) slot.entryMotion = null;
      tailProgress = Math.min(tailProgress, slot.progress);
    }
    if (retreat) {
      retreat.remaining -= retreatStep;
      if (retreat.remaining <= 1e-9) this.tailQueueRetreat = null;
      return false;
    }
    if (!emptySlot || tailProgress < rowSpacing / this.conveyorPathLength) return false;
    const passenger = this.dequeuePassenger(0, true);
    if (!passenger) return false;
    Object.assign(emptySlot, {
      progress: 0, previousProgress: 0, colorIndex: passenger.colorIndex, entryIndex: 0,
      entryMotion: this.createEntryMotion(0, passenger)
    });
    this.lastEvent = { type: 'group-entered-belt', colorIndex: passenger.colorIndex, entryIndex: 0 };
    return true;
  }

  updateTailQueueDanger() {
    const head = this.slots.reduce((progress, slot) => (
      slot.colorIndex === null ? progress : Math.max(progress, slot.progress)
    ), 0);
    const { warningPercent } = this.tailQueue;
    this.q37Danger = Math.min(1, Math.max(0,
      (head - warningPercent) / Math.max(0.0001, 1 - warningPercent)
    ));
  }

  crossedPoint(previous, current, point) {
    if (previous <= current) return point > previous && point <= current;
    return point > previous || point <= current;
  }

  // Caps this frame's belt advance so no empty slot crosses an entrance that has
  // nobody ready to board. The belt is rigid, so the cap applies to every slot
  // at once: the loop simply pauses short of the entrance instead of stepping
  // past it and being yanked back.
  limitAdvanceToWaitingEntrance(progressDelta) {
    if (!this.initialFillActive || progressDelta <= 0) return progressDelta;
    let limit = progressDelta;
    for (const slot of this.slots) {
      if (slot.colorIndex !== null) continue;
      const target = wrap01(slot.progress + progressDelta);
      const entry = this.getFirstPassedEntry(slot.progress, target);
      if (!entry) continue;
      // Is there anyone to board at that entrance this frame?
      const queue = this.queues[entry.index];
      const ready = Boolean(queue?.length)
        && !(queue[0].distanceFromHead > PASSENGER_READY_DISTANCE_THRESHOLD);
      if (ready) continue;
      // Stop this slot just before the entrance. That distance is the cap for
      // the whole rigid loop.
      const allowed = wrap01(entry.percent - INITIAL_ENTRY_OFFSET_PERCENT - slot.progress);
      limit = Math.min(limit, allowed);
    }
    return Math.max(0, limit);
  }

  getFirstPassedEntry(previous, current) {
    let best = null;
    for (let index = 0; index < this.entryPercents.length; index += 1) {
      const percent = this.entryPercents[index];
      if (!this.crossedPoint(previous, current, percent)) continue;
      const distance = wrap01(percent - previous);
      if (!best || distance < best.distance) best = { index, percent, distance };
    }
    return best;
  }

  hasEnteringSlots() {
    const duration = Math.max(0.1, this.level.passengerEntryMotion?.initialFillCatchUpDuration ?? 0.2);
    return this.slots.some((slot) => (
      slot.entryMotion && this.time - slot.entryMotion.startedAt < duration
    ));
  }

  getVehiclePathConfig() {
    const spots = resolveParkingSpots();
    // Geometry is cached until tuning/stage/level inputs change. The snapshot
    // is immutable and captured by dispatch, so previews can inspect that route.
    const key = JSON.stringify([spots, SCENE_TUNING.vehicleArea, SCENE_TUNING.facing?.parkingSpotYawDegrees,
      SCENE_TUNING.vehiclePath, SCENE_TUNING.vehicleDeparturePath]);
    if (this.vehiclePathConfigKey !== key || this.vehiclePathLevel !== this.level) {
      this.vehiclePathConfig = resolveVehiclePathConfig(this.level, SCENE_TUNING, spots);
      this.vehiclePathConfigKey = key;
      this.vehiclePathLevel = this.level;
    }
    return this.vehiclePathConfig;
  }

  getSpotPosition(index) {
    return this.getVehiclePathConfig().spots[index];
  }

  dequeuePassenger(queueIndex, includeDetails = false) {
    const queue = this.queues[queueIndex];
    if (this.directEntrance && !queue?.length) {
      const source = this.sourceQueues[queueIndex];
      if (!source?.length) return null;
      const passenger = {
        id: this.nextPassengerId++,
        colorIndex: source.shift(),
        createdAt: this.time,
        distanceFromHead: 0
      };
      return includeDetails ? passenger : passenger.colorIndex;
    }
    if (!queue?.length) return null;
    if (queue[0].distanceFromHead > PASSENGER_READY_DISTANCE_THRESHOLD) return null;
    const passenger = queue.shift();
    const source = this.sourceQueues[queueIndex];
    if (source?.length) {
      const lastDistance = queue.at(-1)?.distanceFromHead;
      const spawnDistance = Number.isFinite(lastDistance)
        ? lastDistance + this.queueSpacing
        : this.queueAvailableLengths[queueIndex] ?? 0;
      queue.push({
        id: this.nextPassengerId++,
        colorIndex: source.shift(),
        createdAt: this.time,
        distanceFromHead: clampNumber(
          spawnDistance,
          0,
          this.queueAvailableLengths[queueIndex] ?? spawnDistance
        )
      });
    }
    return includeDetails ? { ...passenger } : passenger.colorIndex;
  }

  createQueueItems(colors, queueIndex) {
    const availableLength = this.queueAvailableLengths?.[queueIndex]
      ?? Math.max(0, ((this.queueCapacities?.[queueIndex] ?? this.level.queueCapacity) - 1) * (this.queueSpacing ?? 0.4));
    return colors.map((colorIndex, index) => ({
      id: this.nextPassengerId++,
      colorIndex,
      createdAt: this.time,
      distanceFromHead: Math.min(index * (this.queueSpacing ?? 0.4), availableLength)
    }));
  }

  updateQueues(delta) {
    const speed = Math.max(0.01, this.level.passengerEntryMotion?.passengerSpeed ?? this.level.conveyorSpeed);
    const step = speed * Math.max(0, delta) * this.getPassengerSpeedMultiplier();
    for (let queueIndex = 0; queueIndex < this.queues.length; queueIndex += 1) {
      const queue = this.queues[queueIndex];
      const availableLength = this.queueAvailableLengths?.[queueIndex] ?? Infinity;
      for (let index = 0; index < queue.length; index += 1) {
        const item = queue[index];
        const target = Math.min(index * this.queueSpacing, availableLength);
        if (item.distanceFromHead > target) {
          item.distanceFromHead = Math.max(target, item.distanceFromHead - step);
        } else if (item.distanceFromHead < target) {
          item.distanceFromHead = Math.min(target, item.distanceFromHead + step);
        }
      }
    }
  }

  createEntryMotion(entryIndex, passenger = null) {
    return {
      entryIndex,
      passengerId: passenger?.id ?? null,
      fromQueueDistance: passenger?.distanceFromHead ?? 0,
      fromQueueProgress: 0,
      startedAt: this.time,
      initialFill: this.initialFillActive
    };
  }

  inExitRange(progress) {
    const { exitStart, exitEnd } = this;
    return exitStart <= exitEnd
      ? progress >= exitStart && progress <= exitEnd
      : progress >= exitStart || progress <= exitEnd;
  }

  findBoardableVehicle(colorIndex) {
    for (const spot of this.spots) {
      if (spot.vehicleId === null) continue;
      const vehicle = this.getVehicle(spot.vehicleId);
      if (
        vehicle?.state === 'at-spot' &&
        (!vehicle.isHidden || vehicle.hiddenRevealed) &&
        vehicle.colorIndex === colorIndex &&
        vehicle.boardedGroups < vehicle.seats
      ) return vehicle;
    }
    return null;
  }

  hasBoardablePassenger() {
    return this.slots.some((slot) => (
      slot.colorIndex !== null && this.findBoardableVehicle(slot.colorIndex) !== null
    ));
  }

  getFailureDelaySeconds() {
    const delay = Number(SCENE_TUNING.gameOver?.failureDelaySeconds);
    return Number.isFinite(delay) ? Math.max(0, delay) : 2;
  }

  areParkingSpotsFullAndSettled() {
    return this.spots.every((spot) => {
      if (spot.vehicleId === null) return false;
      const vehicle = this.getVehicle(spot.vehicleId);
      return vehicle?.state === 'at-spot';
    });
  }

  checkEndState() {
    if (this.status !== 'playing' || this.isStaminaBusy()) return;
    if (this.stamina.enabled && this.stamina.remaining === 0) {
      // Finish the ordinary bump/return before showing the exhaustion result.
      if (this.vehicles.some((vehicle) => vehicle.state === 'colliding')) return;
      this.status = 'lost';
      this.recordEvent({ type: 'lose', reason: 'stamina-exhausted' });
      return;
    }
    // Every car has to leave, including the ones still queued at a gate or
    // waiting on the other floor of a lift: those are authored rides, not
    // scenery, and a level is only cleared when they are gone too.
    if (this.vehicles.every((vehicle) => vehicle.state === 'done') && this.getRemainingGroups() === 0) {
      this.status = 'won';
      this.lastEvent = { type: 'win' };
      return;
    }
    // A tail-queue track (Q37) fails by its own rule: the passengers are pushed
    // along the matte as one column, and when the head of that column reaches the
    // pit the run is over. It is not the generic "everything is stuck" check --
    // that one would never fire here, because the column is always moving.
    if (this.tailQueue && this.q37Danger >= this.tailQueue.failurePercent) {
      this.status = 'lost';
      this.lastEvent = { type: 'lose', reason: 'q37-pit' };
      return;
    }
    if (this.dragonQueue) return;
    const spotsFullAndSettled = this.areParkingSpotsFullAndSettled();
    const beltFull = this.slots.every((slot) => slot.colorIndex !== null);
    const failureCondition = spotsFullAndSettled && beltFull && !this.hasBoardablePassenger();
    if (!failureCondition) {
      this.failureConditionStartedAt = null;
      return;
    }
    if (this.failureConditionStartedAt === null) this.failureConditionStartedAt = this.time;
    if (this.time - this.failureConditionStartedAt >= this.getFailureDelaySeconds()) {
      if (this.stamina.enabled && this.stamina.remaining > 0
        && normalizeStaminaConfig(SCENE_TUNING.stamina).parkingRescueEnabled) {
        const target = this.spots.map((spot) => this.getVehicle(spot.vehicleId)).find((vehicle) => vehicle?.state === 'at-spot');
        if (this.startStaminaRescue(target, 'station')) return;
      }
      this.status = 'lost';
      this.lastEvent = { type: 'lose', reason: 'exceed-parking-spot' };
    }
  }

  getRemainingGroups() {
    const queued = this.queues.reduce((sum, queue) => sum + queue.length, 0);
    const sourced = this.sourceQueues.reduce((sum, queue) => sum + queue.length, 0);
    return sourced + queued + this.slots.filter((slot) => slot.colorIndex !== null).length;
  }

  getRemainingByColor() {
    const counts = { 0: 0, 4: 0, 5: 0 };
    for (const queue of [...this.sourceQueues, ...this.queues]) {
      for (const value of queue) {
        const colorIndex = typeof value === 'object' ? value.colorIndex : value;
        counts[colorIndex] = (counts[colorIndex] ?? 0) + 1;
      }
    }
    for (const slot of this.slots) {
      if (slot.colorIndex !== null) {
        counts[slot.colorIndex] = (counts[slot.colorIndex] ?? 0) + 1;
      }
    }
    return counts;
  }
}
