import { CONVEYOR_LAYOUTS } from './conveyor-layouts.js';

const MECHANISM_ROOT = '/assets/unity/mechanisms';
const CHRISTMAS_ROOT = '/assets/unity/christmas';

export const MECHANISM_TYPES = Object.freeze({
  ordinaryConveyor: 'ordinaryConveyor',
  entryBanner: 'entryBanner',
  spatialConveyor: 'spatialConveyor',
  luxuryVehicle: 'luxuryVehicle',
  ambulance: 'ambulance',
  firetruck: 'firetruck',
  police: 'police',
  christmas: 'christmas',
  turnVehicle: 'turnVehicle',
  hiddenVehicle: 'hiddenVehicle',
  garage: 'garage',
  vehicleTransportBelt: 'vehicleTransportBelt'
});

export const MECHANISM_TYPE_ORDER = Object.freeze([
  MECHANISM_TYPES.ordinaryConveyor,
  MECHANISM_TYPES.entryBanner,
  MECHANISM_TYPES.spatialConveyor,
  MECHANISM_TYPES.luxuryVehicle,
  MECHANISM_TYPES.ambulance,
  MECHANISM_TYPES.firetruck,
  MECHANISM_TYPES.police,
  MECHANISM_TYPES.christmas,
  MECHANISM_TYPES.turnVehicle,
  MECHANISM_TYPES.hiddenVehicle,
  MECHANISM_TYPES.garage,
  MECHANISM_TYPES.vehicleTransportBelt
]);

// Conveyor belt artwork, keyed by layout. A playable draws exactly one belt, so
// these cannot live in the type-keyed manifest below: listing them under
// `ordinaryConveyor` shipped all eleven images in every package even though the
// renderer only ever reads `conveyorLayout.assets.loopScene`. Derived from the
// layout catalog rather than hand-copied so a new layout cannot ship without its
// art.
export const CONVEYOR_LAYOUT_ART_PATHS = Object.freeze(Object.fromEntries(
  Object.entries(CONVEYOR_LAYOUTS)
    .map(([layoutId, layout]) => [layoutId, layout?.assets?.loopScene])
    .filter(([, artPath]) => typeof artPath === 'string' && artPath)
));

// Assets owned by one imported track. Registered per layout id (not per
// mechanism type) because a playable only ever shows its selected track, and a
// package that inlined all four would blow the 5 MB cap.
export const PLAYABLE_TRACK_RESOURCES = Object.freeze({
  footage8: Object.freeze([
    '/assets/unity/conveyors/tracks/footage8.ctk',
    '/assets/unity/conveyors/tracks/footage_track_surface.png',
    '/assets/unity/conveyors/tracks/footage8_shadow.png'
  ]),
  footage9: Object.freeze([
    '/assets/unity/conveyors/tracks/footage9.ctk',
    '/assets/unity/conveyors/tracks/footage_track_surface.png',
    '/assets/unity/conveyors/tracks/footage9_shadow.png'
  ]),
  footage10: Object.freeze([
    '/assets/unity/conveyors/tracks/footage10.ctk',
    '/assets/unity/conveyors/tracks/footage_track_surface.png',
    '/assets/unity/conveyors/tracks/footage10_shadow.png'
  ]),
  footage11: Object.freeze([
    '/assets/unity/conveyors/tracks/footage11_loop.png',
    '/assets/unity/conveyors/tracks/footage11_pit.webp'
  ]),
  footage12: Object.freeze([
    '/assets/unity/conveyors/tracks/footage12_loop.webp'
  ]),
  footage13: Object.freeze([
    '/assets/unity/conveyors/tracks/footage13.ctk',
    '/assets/unity/conveyors/tracks/footage13_surface.webp'
  ])
});

export const MECHANISM_RESOURCE_MANIFEST = Object.freeze({
  // Belt artwork is layout-owned (see CONVEYOR_LAYOUT_ART_PATHS above), so this
  // family carries no unconditional assets.
  [MECHANISM_TYPES.ordinaryConveyor]: Object.freeze([]),
  [MECHANISM_TYPES.spatialConveyor]: Object.freeze([]),
  [MECHANISM_TYPES.entryBanner]: Object.freeze([
    `${MECHANISM_ROOT}/entry-banner/sprites/Main_EntryBanner_PurpleArrows.png`,
    `${MECHANISM_ROOT}/entry-banner/sprites/Main_EntryBanner_RedArrows.png`,
    // Inventory includes both built-in plates. Exports select reachable styles.
    `${MECHANISM_ROOT}/entry-banner/sprites/Main_EntryBanner_Storm.webp`,
    `${MECHANISM_ROOT}/entry-banner/sprites/Main_EntryBanner_Rain.webp`,
    `${MECHANISM_ROOT}/entry-banner/sprites/Hard.png`,
    `${MECHANISM_ROOT}/entry-banner/sprites/HardBg.png`,
    `${MECHANISM_ROOT}/entry-banner/sprites/SuperHard.png`,
    `${MECHANISM_ROOT}/entry-banner/sprites/SuperHardBg.png`
  ]),
  [MECHANISM_TYPES.luxuryVehicle]: Object.freeze([
    `${MECHANISM_ROOT}/luxury-vehicle/models/Luxury_001.fbx.bin`,
    `${MECHANISM_ROOT}/luxury-vehicle/models/Idle_wealthy.fbx.bin`,
    `${MECHANISM_ROOT}/luxury-vehicle/models/Idle_wealthy_vatmesh.bin`,
    `${MECHANISM_ROOT}/luxury-vehicle/models/Idle_wealthy_anim_map.vatq`,
    `${MECHANISM_ROOT}/luxury-vehicle/animations/wealthy-passenger.json`,
    `${MECHANISM_ROOT}/luxury-vehicle/textures/Luxury.png`,
    `${MECHANISM_ROOT}/luxury-vehicle/textures/Luxury_metal.png`,
    `${MECHANISM_ROOT}/luxury-vehicle/textures/Idle_wealthy.png`,
    `${MECHANISM_ROOT}/luxury-vehicle/textures/Idle_wealthy_cloth.png`,
    `${MECHANISM_ROOT}/luxury-vehicle/textures/count_limousine.png`,
    `${MECHANISM_ROOT}/luxury-vehicle/textures/Car_seat_shadow_vip.png`
  ]),
  [MECHANISM_TYPES.ambulance]: Object.freeze([
    `${MECHANISM_ROOT}/ambulance/models/Ambulance_001.fbx`,
    `${MECHANISM_ROOT}/ambulance/models/Idle_girl_rescuer.fbx`,
    `${MECHANISM_ROOT}/ambulance/models/Idle_girl_rescuer_vatmesh.bin`,
    `${MECHANISM_ROOT}/ambulance/models/Idle_girl_rescuer_anim_map.vatq`,
    `${MECHANISM_ROOT}/ambulance/textures/Ambulance.png`,
    `${MECHANISM_ROOT}/ambulance/textures/Idle_girl_rescuer.png`,
    `${MECHANISM_ROOT}/ambulance/textures/Main_Gamepanel_BubbleLove.png`,
    `${MECHANISM_ROOT}/ambulance/audio/ambulance_countdown_V2.wav`
  ]),
  [MECHANISM_TYPES.firetruck]: Object.freeze([
    `${MECHANISM_ROOT}/firetruck/models/Fire_Engine.fbx`,
    `${MECHANISM_ROOT}/firetruck/models/Idle_boy_firefighter.fbx`,
    `${MECHANISM_ROOT}/firetruck/models/Idle_boy_firefighter_vatmesh.bin`,
    `${MECHANISM_ROOT}/firetruck/models/Idle_boy_firefighter_anim_map.vatq`,
    `${MECHANISM_ROOT}/firetruck/textures/Fire_Engine.png`,
    `${MECHANISM_ROOT}/firetruck/textures/Idle_boy_firefighter.png`,
    `${MECHANISM_ROOT}/firetruck/textures/Car_firetruck_shadow.png`,
    // MP3, not WAV: the two effects shipped as 44.1 kHz stereo WAVs (476 KB) plus
    // gzip copies (108 KB) of the same audio, and one single-file ad inlined all
    // four. Re-encoded at 80 kbps mono they are 47 KB with the same durations,
    // which puts ~700 KB of base64 back into the package budget.
    `${MECHANISM_ROOT}/firetruck/audio/firetruck_1.mp3`,
    `${MECHANISM_ROOT}/firetruck/audio/firetruck_3.mp3`
  ]),
  [MECHANISM_TYPES.police]: Object.freeze([
    `${MECHANISM_ROOT}/police/models/Police_Car_001.fbx`,
    `${MECHANISM_ROOT}/police/models/Idle_boy_police.fbx`,
    `${MECHANISM_ROOT}/police/models/Idle_boy_police_vatmesh.bin`,
    `${MECHANISM_ROOT}/police/models/Idle_boy_police_anim_map.vatq`,
    `${MECHANISM_ROOT}/police/textures/Police_Car.png`,
    `${MECHANISM_ROOT}/police/textures/Idle_boy_police.png`,
    `${MECHANISM_ROOT}/police/audio/police_siren.bin`
  ]),
  // Supplied Christmas set: one sled vehicle model, its dedicated arrow, a
  // vertex-animated Santa passenger, and the heart badge used when the sled is
  // step-limited (centre-rescue variants). All three materials in Sled_001.fbx
  // point at the same supplied atlas texture, so one PNG covers vehicle and
  // passenger. The heart is a copy of the ambulance badge, kept inside this
  // family so a sled-only package never inlines the ambulance model.
  [MECHANISM_TYPES.christmas]: Object.freeze([
    `${CHRISTMAS_ROOT}/models/Sled_001.fbx`,
    `${CHRISTMAS_ROOT}/models/Arrow_06.fbx`,
    `${CHRISTMAS_ROOT}/models/Idle_boy_Santa_vatmesh.bin`,
    `${CHRISTMAS_ROOT}/models/Idle_boy_Santa_anim_map.vatq`,
    `${CHRISTMAS_ROOT}/textures/Idle_boy_Santa.png`,
    `${CHRISTMAS_ROOT}/textures/step_heart.png`
  ]),
  [MECHANISM_TYPES.turnVehicle]: Object.freeze([
    `${MECHANISM_ROOT}/turn-vehicle/models/Arrow_02.fbx.bin`,
    `${MECHANISM_ROOT}/turn-vehicle/audio/guidemove.bin`
  ]),
  [MECHANISM_TYPES.hiddenVehicle]: Object.freeze([
    `${MECHANISM_ROOT}/hidden-vehicle/models/questionmark.fbx.bin`,
    `${MECHANISM_ROOT}/hidden-vehicle/models/car_01_c.fbx.bin`,
    `${MECHANISM_ROOT}/hidden-vehicle/models/van_01_c.fbx.bin`,
    `${MECHANISM_ROOT}/hidden-vehicle/models/bus_01_c.fbx.bin`,
    `${MECHANISM_ROOT}/hidden-vehicle/textures/question_mark.png`,
    `${MECHANISM_ROOT}/hidden-vehicle/audio/hidden_reveal.bin`
  ]),
  [MECHANISM_TYPES.garage]: Object.freeze([
    `${MECHANISM_ROOT}/garage/models/Garage_Truck_01.fbx`,
    `${MECHANISM_ROOT}/garage/models/Garage_Truck_01_FakeShadow.fbx`,
    `${MECHANISM_ROOT}/garage/textures/Garage_Truck_01.png`,
    `${MECHANISM_ROOT}/garage/textures/Garage_Truck_01_FakeShadow.png`,
    `${MECHANISM_ROOT}/garage/audio/garage_out.wav`,
    `${MECHANISM_ROOT}/garage/audio/garage_clear.wav`
  ]),
  [MECHANISM_TYPES.vehicleTransportBelt]: Object.freeze([
    `${MECHANISM_ROOT}/vehicle-transport-belt/models/plane_conveyor.fbx`,
    `${MECHANISM_ROOT}/vehicle-transport-belt/models/plane_conveyor_arrow.fbx`,
    `${MECHANISM_ROOT}/vehicle-transport-belt/textures/plane_conveyor_arrow.png`,
    `${MECHANISM_ROOT}/vehicle-transport-belt/textures/plane_conveyor_belt.png`,
    `${MECHANISM_ROOT}/vehicle-transport-belt/textures/plane_conveyor_build_DoorLeft.png`,
    `${MECHANISM_ROOT}/vehicle-transport-belt/textures/plane_conveyor_build_DoorRight.png`,
    `${MECHANISM_ROOT}/vehicle-transport-belt/textures/plane_conveyor_build_Leftside.png`,
    `${MECHANISM_ROOT}/vehicle-transport-belt/textures/plane_conveyor_build_Rightside.png`
  ])
});

export const MECHANISM_ASSETS = Object.freeze({
  entryBanner: Object.freeze({
    hardTitle: `${MECHANISM_ROOT}/entry-banner/sprites/Hard.png`,
    hardBackground: `${MECHANISM_ROOT}/entry-banner/sprites/HardBg.png`,
    superHardTitle: `${MECHANISM_ROOT}/entry-banner/sprites/SuperHard.png`,
    superHardBackground: `${MECHANISM_ROOT}/entry-banner/sprites/SuperHardBg.png`,
    purpleArrows: `${MECHANISM_ROOT}/entry-banner/sprites/Main_EntryBanner_PurpleArrows.png`,
    redArrows: `${MECHANISM_ROOT}/entry-banner/sprites/Main_EntryBanner_RedArrows.png`,
    // Fallback for the `custom` style: an uploaded banner replaces it, but a
    // profile saved before any upload still has to render something.
    stormBanner: `${MECHANISM_ROOT}/entry-banner/sprites/Main_EntryBanner_Storm.webp`,
    rainBanner: `${MECHANISM_ROOT}/entry-banner/sprites/Main_EntryBanner_Rain.webp`
  }),
  luxuryVehicle: Object.freeze({
    vehicleModel: `${MECHANISM_ROOT}/luxury-vehicle/models/Luxury_001.fbx.bin`,
    passengerModel: `${MECHANISM_ROOT}/luxury-vehicle/models/Idle_wealthy.fbx.bin`,
    passengerVatMesh: `${MECHANISM_ROOT}/luxury-vehicle/models/Idle_wealthy_vatmesh.bin`,
    passengerVatTexture: `${MECHANISM_ROOT}/luxury-vehicle/models/Idle_wealthy_anim_map.vatq`,
    animation: `${MECHANISM_ROOT}/luxury-vehicle/animations/wealthy-passenger.json`,
    vehicleTexture: `${MECHANISM_ROOT}/luxury-vehicle/textures/Luxury.png`,
    vehicleMetalTexture: `${MECHANISM_ROOT}/luxury-vehicle/textures/Luxury_metal.png`,
    passengerTexture: `${MECHANISM_ROOT}/luxury-vehicle/textures/Idle_wealthy.png`,
    passengerClothTexture: `${MECHANISM_ROOT}/luxury-vehicle/textures/Idle_wealthy_cloth.png`,
    seatCountBoard: `${MECHANISM_ROOT}/luxury-vehicle/textures/count_limousine.png`
  }),
  ambulance: Object.freeze({
    vehicleModel: `${MECHANISM_ROOT}/ambulance/models/Ambulance_001.fbx`,
    passengerVatMesh: `${MECHANISM_ROOT}/ambulance/models/Idle_girl_rescuer_vatmesh.bin`,
    passengerVatTexture: `${MECHANISM_ROOT}/ambulance/models/Idle_girl_rescuer_anim_map.vatq`,
    vehicleTexture: `${MECHANISM_ROOT}/ambulance/textures/Ambulance.png`,
    passengerTexture: `${MECHANISM_ROOT}/ambulance/textures/Idle_girl_rescuer.png`,
    stepBubble: `${MECHANISM_ROOT}/ambulance/textures/Main_Gamepanel_BubbleLove.png`,
    audio: `${MECHANISM_ROOT}/ambulance/audio/ambulance_countdown_V2.wav`
  }),
  firetruck: Object.freeze({
    vehicleModel: `${MECHANISM_ROOT}/firetruck/models/Fire_Engine.fbx`,
    passengerModel: `${MECHANISM_ROOT}/firetruck/models/Idle_boy_firefighter.fbx`,
    passengerVatMesh: `${MECHANISM_ROOT}/firetruck/models/Idle_boy_firefighter_vatmesh.bin`,
    passengerVatTexture: `${MECHANISM_ROOT}/firetruck/models/Idle_boy_firefighter_anim_map.vatq`,
    vehicleTexture: `${MECHANISM_ROOT}/firetruck/textures/Fire_Engine.png`,
    passengerTexture: `${MECHANISM_ROOT}/firetruck/textures/Idle_boy_firefighter.png`,
    shadowTexture: `${MECHANISM_ROOT}/firetruck/textures/Car_firetruck_shadow.png`,
    audio: Object.freeze({
      alert: `${MECHANISM_ROOT}/firetruck/audio/firetruck_1.mp3`,
      clear: `${MECHANISM_ROOT}/firetruck/audio/firetruck_3.mp3`
    })
  }),
  police: Object.freeze({
    vehicleModel: `${MECHANISM_ROOT}/police/models/Police_Car_001.fbx`,
    passengerModel: `${MECHANISM_ROOT}/police/models/Idle_boy_police.fbx`,
    passengerVatMesh: `${MECHANISM_ROOT}/police/models/Idle_boy_police_vatmesh.bin`,
    passengerVatTexture: `${MECHANISM_ROOT}/police/models/Idle_boy_police_anim_map.vatq`,
    vehicleTexture: `${MECHANISM_ROOT}/police/textures/Police_Car.png`,
    passengerTexture: `${MECHANISM_ROOT}/police/textures/Idle_boy_police.png`,
    audio: `${MECHANISM_ROOT}/police/audio/police_siren.bin`
  }),
  christmas: Object.freeze({
    vehicleModel: `${CHRISTMAS_ROOT}/models/Sled_001.fbx`,
    arrowModel: `${CHRISTMAS_ROOT}/models/Arrow_06.fbx`,
    passengerVatMesh: `${CHRISTMAS_ROOT}/models/Idle_boy_Santa_vatmesh.bin`,
    passengerVatTexture: `${CHRISTMAS_ROOT}/models/Idle_boy_Santa_anim_map.vatq`,
    // Sled_001.fbx binds all three material slots to this one atlas.
    vehicleTexture: `${CHRISTMAS_ROOT}/textures/Idle_boy_Santa.png`,
    passengerTexture: `${CHRISTMAS_ROOT}/textures/Idle_boy_Santa.png`,
    // Step-limit centre-rescue variants show the remaining moves on this badge.
    stepBubble: `${CHRISTMAS_ROOT}/textures/step_heart.png`
  }),
  turnVehicle: Object.freeze({
    arrow: `${MECHANISM_ROOT}/turn-vehicle/models/Arrow_02.fbx.bin`,
    audio: `${MECHANISM_ROOT}/turn-vehicle/audio/guidemove.bin`
  }),
  hiddenVehicle: Object.freeze({
    questionMark: `${MECHANISM_ROOT}/hidden-vehicle/models/questionmark.fbx.bin`,
    questionTexture: `${MECHANISM_ROOT}/hidden-vehicle/textures/question_mark.png`,
    audio: `${MECHANISM_ROOT}/hidden-vehicle/audio/hidden_reveal.bin`,
    vehicleBySeats: Object.freeze({
      4: `${MECHANISM_ROOT}/hidden-vehicle/models/car_01_c.fbx.bin`,
      6: `${MECHANISM_ROOT}/hidden-vehicle/models/van_01_c.fbx.bin`,
      10: `${MECHANISM_ROOT}/hidden-vehicle/models/bus_01_c.fbx.bin`
    })
  }),
  garage: Object.freeze({
    model: `${MECHANISM_ROOT}/garage/models/Garage_Truck_01.fbx`,
    texture: `${MECHANISM_ROOT}/garage/textures/Garage_Truck_01.png`,
    shadowModel: `${MECHANISM_ROOT}/garage/models/Garage_Truck_01_FakeShadow.fbx`,
    shadowTexture: `${MECHANISM_ROOT}/garage/textures/Garage_Truck_01_FakeShadow.png`,
    outAudio: `${MECHANISM_ROOT}/garage/audio/garage_out.wav`,
    clearAudio: `${MECHANISM_ROOT}/garage/audio/garage_clear.wav`
  }),
  vehicleTransportBelt: Object.freeze({
    beltModel: `${MECHANISM_ROOT}/vehicle-transport-belt/models/plane_conveyor.fbx`,
    arrowModel: `${MECHANISM_ROOT}/vehicle-transport-belt/models/plane_conveyor_arrow.fbx`,
    beltTexture: `${MECHANISM_ROOT}/vehicle-transport-belt/textures/plane_conveyor_belt.png`,
    arrowTexture: `${MECHANISM_ROOT}/vehicle-transport-belt/textures/plane_conveyor_arrow.png`,
    doorLeftTexture: `${MECHANISM_ROOT}/vehicle-transport-belt/textures/plane_conveyor_build_DoorLeft.png`,
    doorRightTexture: `${MECHANISM_ROOT}/vehicle-transport-belt/textures/plane_conveyor_build_DoorRight.png`,
    leftSideTexture: `${MECHANISM_ROOT}/vehicle-transport-belt/textures/plane_conveyor_build_Leftside.png`,
    rightSideTexture: `${MECHANISM_ROOT}/vehicle-transport-belt/textures/plane_conveyor_build_Rightside.png`
  })
});

const MECHANISM_AUDIO_CONFIG = Object.freeze({
  [MECHANISM_TYPES.ambulance]: Object.freeze({
    ambulance_countdown: Object.freeze({
      clips: Object.freeze([MECHANISM_ASSETS.ambulance.audio]),
      volume: 0.72
    })
  }),
  [MECHANISM_TYPES.firetruck]: Object.freeze({
    firetruck_alert: Object.freeze({
      clips: Object.freeze([MECHANISM_ASSETS.firetruck.audio.alert]),
      volume: 0.72
    }),
    firetruck_clear: Object.freeze({
      clips: Object.freeze([MECHANISM_ASSETS.firetruck.audio.clear]),
      volume: 0.72
    })
  }),
  [MECHANISM_TYPES.police]: Object.freeze({
    police_siren: Object.freeze({
      clips: Object.freeze([MECHANISM_ASSETS.police.audio]),
      volume: 0.72
    })
  }),
  [MECHANISM_TYPES.turnVehicle]: Object.freeze({
    turn_vehicle_complete: Object.freeze({
      clips: Object.freeze([MECHANISM_ASSETS.turnVehicle.audio]),
      volume: 0.7
    })
  }),
  [MECHANISM_TYPES.hiddenVehicle]: Object.freeze({
    hidden_vehicle_reveal: Object.freeze({
      clips: Object.freeze([MECHANISM_ASSETS.hiddenVehicle.audio]),
      volume: 0.7933884
    })
  }),
  [MECHANISM_TYPES.garage]: Object.freeze({
    garage_out: Object.freeze({
      clips: Object.freeze([MECHANISM_ASSETS.garage.outAudio]),
      volume: 0.7979798
    }),
    garage_clear: Object.freeze({
      clips: Object.freeze([MECHANISM_ASSETS.garage.clearAudio]),
      volume: 1
    })
  })
});

// Names the mechanism configs can play. Kept next to the config so a listener
// added to the audio controller can be checked against a real sound source.
export const MECHANISM_AUDIO_NAMES = Object.freeze(
  Object.values(MECHANISM_AUDIO_CONFIG).flatMap((config) => Object.keys(config))
);

export function getMechanismAudioConfig(types = []) {
  const enabledTypes = new Set(types);
  return Object.assign(
    {},
    ...MECHANISM_TYPE_ORDER
      .filter((type) => enabledTypes.has(type))
      .map((type) => MECHANISM_AUDIO_CONFIG[type] ?? {})
  );
}

export const GUIDE_HAND_ART = '/assets/applovin/main-guide-hand_q80.webp';
export const CTA_BUTTON_ART = '/assets/unity/ui/Main_Prop_GreenBtn.png';
export const RETRY_BUTTON_ASSET_PATH = '/assets/unity/ui/Main_Prop_RedBtn_blank_q90.webp';
export const BASE_RUNTIME_ASSET_PATHS = Object.freeze([GUIDE_HAND_ART, CTA_BUTTON_ART, RETRY_BUTTON_ASSET_PATH]);
export const SPEED_TOGGLE_BACKGROUND_ASSET_PATH = '/assets/applovin/speed-toggle-bg_q90.webp';

// Speed switch artwork. The switch is off by default (the progress bar owns that
// corner), so five unconditional bitmaps were ~58 KB in every delivery for a
// button that stayed `hidden`. The packager selects the configured skin.
//
// `speed-toggle-bg_q90.webp` is the default skin's pill and is addressed from
// styles.css, not from JS. It is listed here so the packager inlines it when the
// switch is on; a build with the switch off drops it from the CSS pass too
// (see `stripSpeedToggleArt` in the packager).
export const SPEED_TOGGLE_ASSET_PATHS = Object.freeze([
  SPEED_TOGGLE_BACKGROUND_ASSET_PATH,
  '/assets/applovin/speed-toggle-icon-normal.png',
  '/assets/applovin/speed-toggle-icon-boost.png',
  // The light capsule's round badge; both are the `SPEED_TOGGLE_ICON_PATHS` pair
  // in speed-toggle.js, kept byte-identical here because the packager inlines by
  // exact URL.
  '/assets/applovin/speed-toggle-icon-light-normal.png',
  '/assets/applovin/speed-toggle-icon-light-boost.png'
]);

// Progress HUD markers. The track, bubble and pills are drawn in CSS, but the
// bus, skull node and pointer are cut from the approved artwork — a package that
// enables the HUD must inline them or the markers ship as broken images.
//
// Kept out of BASE_RUNTIME_ASSET_PATHS on purpose: three unconditional bitmaps
// are ~92 KB in every ad, including deliveries that never turn the HUD on. The
// packager adds this list only when `SCENE_TUNING.progressHud.enabled` is 1.
//
// These must stay byte-identical to `MARKER_SRC` in `progress-hud.js`: the
// packager inlines by exact URL, so a PNG here and a WebP in the runtime ships
// the PNG weight for an image nothing displays.
export const PROGRESS_HUD_ASSET_PATHS = Object.freeze([
  '/assets/applovin/progress/bus_q88.webp',
  '/assets/applovin/progress/node-skull_q88.webp',
  '/assets/applovin/progress/bus-pointer_q88.webp'
]);

export const PRE_ROLL_ASSET_PATHS = Object.freeze([
  '/assets/preroll/TP1327.mp4',
  '/assets/preroll/TP1333.mp4',
  '/assets/preroll/TP1334.mp4'
]);

function addType(types, type) {
  if (!types.includes(type)) types.push(type);
}

function isGarageContainer(container) {
  return container?.type === 2
    || String(container?.type ?? '').trim().toLowerCase() === 'garage';
}

function isVehicleTransportContainer(container) {
  const type = String(container?.type ?? '').trim().toLowerCase();
  return container?.type === 3 || type === 'conveyorbelt' || type === 'conveyor-belt';
}

export function deriveLevelMechanics(level = {}) {
  const vehicles = Array.isArray(level.vehicles) ? level.vehicles : [];
  const containers = Array.isArray(level.containers) ? level.containers : [];
  const vehicleAmbulances = Array.isArray(level.vehicleAmbulances) ? level.vehicleAmbulances : [];
  const conveyorBelts = Array.isArray(level.conveyorBelts) ? level.conveyorBelts : [];
  const counts = {
    luxuryVehicle: vehicles.filter((vehicle) => vehicle?.isLuxury || vehicle?.colorIndex === 15).length,
    // The ambulance family is a visual family, not a step limit. A timed level
    // may ship an ambulance with `mechanism.stepLimited: false` (no heart
    // badge); counting step limits here would then drop its model, rescuer
    // passengers and siren clip out of the package while the scene still
    // renders an ambulance — which fails at runtime with an FBXLoader error.
    // An explicit `mechanism.type` always wins, so the Christmas sled keeps its
    // heart without ever being counted as an ambulance.
    ambulance: vehicles.filter((vehicle) => {
      const type = vehicle?.mechanism?.type;
      if (type) return type === 'ambulance';
      return Number.isInteger(vehicle?.ambulanceStepLimit) || vehicle?.colorIndex === 13;
    }).length || vehicleAmbulances.length,
    turnVehicle: vehicles.filter((vehicle) => vehicle?.isTurnVehicle).length,
    hiddenVehicle: vehicles.filter((vehicle) => vehicle?.isHidden).length,
    garage: containers.filter(isGarageContainer).length,
    vehicleTransportBelt: containers.filter(isVehicleTransportContainer).length
      || conveyorBelts.length
  };
  const firetruckCount = vehicles.filter((vehicle) => vehicle?.mechanism?.type === 'firetruck' || Number.isInteger(vehicle?.firetruckTimeLimit)).length
    || (Array.isArray(level.vehicleFiretrucks) ? level.vehicleFiretrucks.length : 0);
  const policeCount = vehicles.filter((vehicle) => vehicle?.mechanism?.type === 'police' || vehicle?.colorIndex === 11).length;
  const christmasCount = vehicles.filter((vehicle) => vehicle?.mechanism?.type === 'christmas' || vehicle?.colorIndex === 16).length;
  // Keep the legacy metadata shape byte-for-byte for levels that do not use the
  // newly imported vehicle families.
  if (firetruckCount > 0) counts.firetruck = firetruckCount;
  if (policeCount > 0) counts.police = policeCount;
  if (christmasCount > 0) counts.christmas = christmasCount;
  const specialTypes = [];
  if (counts.luxuryVehicle > 0) addType(specialTypes, MECHANISM_TYPES.luxuryVehicle);
  if (counts.ambulance > 0) addType(specialTypes, MECHANISM_TYPES.ambulance);
  if (counts.firetruck > 0) addType(specialTypes, MECHANISM_TYPES.firetruck);
  if (counts.police > 0) addType(specialTypes, MECHANISM_TYPES.police);
  if (counts.christmas > 0) addType(specialTypes, MECHANISM_TYPES.christmas);
  if (counts.turnVehicle > 0) addType(specialTypes, MECHANISM_TYPES.turnVehicle);
  if (counts.hiddenVehicle > 0) addType(specialTypes, MECHANISM_TYPES.hiddenVehicle);
  if (counts.garage > 0) addType(specialTypes, MECHANISM_TYPES.garage);
  if (counts.vehicleTransportBelt > 0) addType(specialTypes, MECHANISM_TYPES.vehicleTransportBelt);
  return {
    isMechanicLevel: specialTypes.length > 0,
    types: Object.freeze([MECHANISM_TYPES.ordinaryConveyor, ...specialTypes]),
    counts: Object.freeze(counts)
  };
}

export function getMechanismTypesForLevels(
  levels = [],
  { spatialSelection = null, entryBannerEnabled = false } = {}
) {
  const types = [];
  if (entryBannerEnabled) addType(types, MECHANISM_TYPES.entryBanner);
  for (const level of levels) {
    const metadata = Array.isArray(level?.vehicles) ? deriveLevelMechanics(level) : level?.mechanics ?? deriveLevelMechanics(level);
    for (const type of metadata.types ?? []) addType(types, type);
  }
  if (typeof spatialSelection === 'string' && spatialSelection.startsWith('spatial:')) {
    addType(types, MECHANISM_TYPES.spatialConveyor);
  }
  return MECHANISM_TYPE_ORDER.filter((type) => types.includes(type));
}

export function getEntryBannerArt(tuning = {}) {
  const assets = MECHANISM_ASSETS.entryBanner;
  switch (String(tuning.style).toLowerCase()) {
    case 'custom': return { card: tuning.customAsset || assets.stormBanner };
    case 'superhard': return { card: assets.superHardBackground, arrows: assets.purpleArrows, label: assets.superHardTitle };
    default: return { card: assets.hardBackground, arrows: assets.redArrows, label: assets.hardTitle };
  }
}

export function getMechanismResourcePaths(types = [], { conveyorLayout = null, conveyorLayouts = null, entryBanners = null } = {}) {
  const paths = types.flatMap((type) => {
    if (type === MECHANISM_TYPES.entryBanner && entryBanners !== null) {
      return entryBanners.flatMap((banner) => Object.values(getEntryBannerArt(banner)));
    }
    return MECHANISM_RESOURCE_MANIFEST[type] ?? [];
  });
  // Imported tracks ship as a mesh/art pair per track, and each pair is well
  // over 100 KB once base64'd. Only the tracks a session can actually reach may
  // enter a package, or a single playable would carry every track it can never
  // show. A stitched session can name more than one, so both a single layout and
  // a collection are accepted.
  const requested = conveyorLayouts ?? (conveyorLayout ? [conveyorLayout] : []);
  for (const layoutId of requested) {
    // The belt image is the single largest thing a conveyor layout owns, and a
    // package only draws the layout it can reach. Both it and the imported track
    // pairs are therefore selected by layout id, never by mechanism type.
    const artPath = CONVEYOR_LAYOUT_ART_PATHS[layoutId];
    if (artPath) paths.push(artPath);
    const trackPaths = PLAYABLE_TRACK_RESOURCES[layoutId];
    if (trackPaths) paths.push(...trackPaths);
  }
  return [...new Set(paths)];
}
