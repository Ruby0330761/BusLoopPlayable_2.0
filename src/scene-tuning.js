import { DEPARTURE_STAR_DEFAULTS, DEPARTURE_TRAIL_DEFAULTS, SMOKE_TRAIL_DEFAULTS } from './vehicle-effect-assets.js';
import { DEFAULT_SPEED_TOGGLE_BOUNDS } from './speed-toggle.js';
import { UNITY_LOOP_LAYOUTS } from './unity-loop-layouts.js';
export const SCENE_TUNING = {
  "iq": {
    "enabled": 0,
    "initialScore": 110,
    "offsetX": 0,
    "offsetY": 0,
    "scale": 1
  },
  "combo": {
    "mode": "off",
    "goldSeconds": 0,
    "timedSeconds": 6
  },
  "progressHud": {
    "enabled": 0,
    "nodePercent": 50,
    "failPercent": 29,
    "anchors": 1,
    "offsetX": 0,
    "offsetY": -109,
    "scale": 0.8,
    "trackVisible": 1,
    "spectrumStart": 1230122,
    "spectrumEarly": 13821192,
    "spectrumLate": 16749824,
    "spectrumEnd": 15340056
  },
  "stamina": {
    "enabled": 0,
    "lives": 3,
    "collisionPenaltyEnabled": 1,
    "parkingRescueEnabled": 1,
    "introEnabled": 1,
    "horizontalAlign": "center",
    "offsetX": 0,
    "offsetY": 0,
    "scale": 1
  },
  "countdown": {
    "enabled": 0,
    "durationSeconds": 30,
    "warningEnabled": 1,
    "warningSeconds": 10,
    "sirenEnabled": 0,
    "sirenVolume": 0.35,
    "timeoutStore": 0,
    "iconEnabled": 0,
    "iconScale": 1,
    "iconOffsetX": 0,
    "iconOffsetY": 0,
    "offsetX": 0,
    "offsetY": 0,
    "scale": 1
  },
  "superBoost": {
    "enabled": 0,
    "multiplier": 4,
    "guideEnabled": 1,
    "guideText": "TAP TO BOOST!",
    "guideScale": 1,
    "guideSpeed": 1,
    "replayEndCard": 1,
    "promptFontSize": 64,
    "promptWidth": 850,
    "promptGap": 24,
    "promptButtonGap": 24,
    "flameEnabled": 1,
    "flameIntensity": 0.8,
    "flameHeight": 0.28
  },
  "level": {
    "selected": "level33"
  },
  "preview": {
    "enabled": 1,
    "width": 1080,
    "height": 2160
  },
  "visibility": {
    "vehicles": 1,
    "passengers": 1
  },
  "preRoll": {
    "enabled": 1,
    "asset": "/assets/preroll/TP1327.mp4",
    "soundEnabled": 0,
    "fadeDurationSeconds": 0.45
  },
  "storeLinks": {
    "android": "https://play.google.com/store/apps/details?id=gridplus.busjam.carpuzzle",
    "ios": "https://apps.apple.com/us/app/bus-fever-party/id6746743297"
  },
  "exportNaming": {
    "requirementCode": "BL",
    "materialCode": "Q1V1",
    "iterationCode": "N",
    "language": "EN",
    "format": "PL",
    "designer": "WXJ",
    "requester": "TJW",
    "channels": {
      "applovin": "AL",
      "google-ads": "GG",
      "meta": "FB",
      "mintegral": "MT",
      "moloco": "MO",
      "tiktok": "TT",
      "unityads": "UN"
    },
    "steps": "N",
    "version": "N"
  },
  "branding": {
    "icon": {
      "enabled": 1,
      "locked": 1,
      "asset": "/assets/icon-android.jpg",
      "deviceAssets": {
        "android": "/assets/icon-android.jpg",
        "ios": "/assets/icon-ios.png"
      },
      "x": 966,
      "y": 2018,
      "width": 180,
      "height": 123,
      "cornerRadius": 16,
      "stroke": { "enabled": 1, "color": 16777215, "width": 5.5, "opacity": 1 },
      "shadow": { "enabled": 1, "color": 0, "opacity": 0.35, "blur": 12, "offsetX": 0, "offsetY": 6 }
    },
    "logo": {
      "enabled": 1,
      "locked": 1,
      "asset": "/assets/main-loading-icon-small.png",
      "x": 0,
      "y": 2023,
      "width": 230,
      "height": 123,
      "cornerRadius": 0,
      "stroke": { "enabled": 0, "color": 16777215, "width": 4, "opacity": 1 },
      "shadow": { "enabled": 0, "color": 0, "opacity": 0.35, "blur": 12, "offsetX": 0, "offsetY": 6 }
    },
    "text": {
      "enabled": 1,
      "locked": 1,
      "content": "Bus Fever Party!",
      "x": 540,
      "y": 2114,
      "width": 800,
      "height": 100
    },
    "loading": {
      "icon": "",
      "title": "Bus Fever Party!"
    },
    "localization": {
      "enabled": 1,
      "previewLocale": "en",
      "storefrontPreview": "auto"
    },
    "storeTitles": {
      "google": "",
      "ios": ""
    }
  },
  "camera": {
    "azimuthDegrees": 0,
    "elevationDegrees": 61,
    "fovDegrees": 2.2,
    "targetX": 0,
    "targetY": 0,
    "targetZ": 1.85,
    "fitWidth": 14.5,
    "fitHeight": 16.4,
    "padding": 0.35
  },
  "sourceCrop": {
    "enabled": 1,
    "width": 1080,
    "height": 2160,
    "offsetX": 0,
    "offsetY": 211
  },
  "cta": {
    "enabled": 1,
    "text": "",
    "x": 540,
    "y": 2018,
    "height": 110,
    "stretchX": 3.18,
    "fontSize": 63,
    "fontHeight": 16,
    "strokeColor": 1665799,
    "strokeWidth": 4.4,
    "pulseScale": 1.05,
    "pulseSpeed": 0.21,
    "appearSpeed": 1.45
  },
  "speedToggle": {
    "enabled": 0,
    "style": "light",
    ...DEFAULT_SPEED_TOGGLE_BOUNDS,
    "multiplier": 2
  },
  "installGate": {
    "enabled": 0,
    "customThresholdEnabled": 0,
    "successfulOperationThreshold": 64
  },
  "collision": {
    "maxBumpDistance": 0
  },
  "audio": {
    "busHitDelay": 0,
    "busFullDelay": 0,
    "passengerUpDelay": 0,
    "vehicleTapDelay": 0,
    "vehicleTapVolume": 1,
    "bgm": {
      "enabled": 0,
      "asset": "/assets/unity/audio/christmas_bgm.mp3",
      "volume": 0.42,
      "fadeInSeconds": 0.8
    }
  },
  "gameOver": {
    "failureDelaySeconds": 2,
    "maskOpacity": 0.6,
    "titleFontSize": 96,
    "titlePopSpeed": 1.12,
    "titleFadeSpeed": 1.45,
    "logoX": 533,
    "logoY": 974,
    "logoWidth": 645,
    "logoHeight": 587,
    "logoRadius": 30,
    "logoAppearSpeed": 1.45,
    "retryEnabled": 0,
    // What the failure card's red button does. "restart" keeps the original
    // behaviour (rebuild the round); "store" turns it into a second CTA that
    // opens the store. Per-delivery, so every other package is unaffected.
    "retryAction": "restart",
    "retryX": 540,
    "retryY": 1360,
    "retryWidth": 420,
    "retryFontSize": 53,
    "retryAppearSpeed": 1.45
  },
  "facing": {
    "passengerYawDegrees": 180,
    "passengerModelYawDegrees": -90,
    "passengerShadowYawDegrees": 90,
    "vehicleYawOffsetDegrees": 0,
    "parkingSpotYawDegrees": 16,
    "arrowYawDegrees": 180
  },
  "path": {
    "scaleX": 2,
    "scaleZ": 2,
    "centerZ": 15.28,
    "offsetX": 0,
    "offsetZ": -2.2,
    "groundY": 0.025
  },
  "dragonMode": {
    "enabled": -1,
    "passengerSpeed": 0.25,
    "retreatSpeed": 0.9,
    "rowSpacing": 0.2,
    "initialHeadPercent": 42,
    "warningStartPercent": 52.2,
    "disableAcceleration": 1
  },
  "conveyorLayout": {
    "passengerSpeedMultiplier": 1,
    "selected": "dualQueue3"
  },
  "spatialConveyor": {
    "capacity": 128,
    "startFilled": 1,
    "normalSpeedMultiplier": 2.3,
    "longPressMultiplier": 5.4,
    "positionX": 0,
    "positionY": 0.42,
    "positionZ": -2.4,
    "scale": 1.45,
    "scaleY": 1.3,
    "scaleX": 1.178,
    "scaleZ": 1.05,
    "roadWidth": 1.1,
    "exitPositionX": -0.15,
    "exitPositionY": 0.15,
    "exitPositionZ": 0.6,
    "rotationXDegrees": 15,
    "rotationYDegrees": 180,
    "rotationZDegrees": 0,
    "mirrorZ": 1,
    "optimizations": {
      "enabled": 1,
      "instancedPassengers": 1,
      "instancedShadows": 1,
      "curveLookup": 1,
      "liveRenderState": 1,
      "skipUnusedQueues": 1,
      "cacheStaticVehicles": 1,
      "cacheBlockers": 1,
      "poolBoardingPassengers": 1,
      "frustumCulling": 1,
      "skipDisabledPathPreview": 1,
      "deduplicateBoardingUpdates": 1,
      "highPerformanceRenderer": 1
    }
  },
  "conveyorLayouts": {
    "dualQueue2": {
      "art": {
        "x": 0,
        "y": -0.045,
        "z": -4.15,
        "width": 13.55,
        "depth": 7.95,
        "opacity": 1
      },
      "curve": {
        "offsetX": 0,
        "offsetZ": 0.6,
        "scaleX": 0.75,
        "scaleZ": 0.8
      },
      "queueCurves": [
        {
          "offsetX": 0.6,
          "offsetZ": 0.9,
          "scaleX": 0.8,
          "scaleZ": 0.8
        },
        {
          "offsetX": -0.5,
          "offsetZ": 0.9,
          "scaleX": 0.7,
          "scaleZ": 0.7
        }
      ]
    },
    "dualQueue3": {
      "art": {
        "x": 0,
        "y": -0.045,
        "z": -4.15,
        "width": 13.55,
        "depth": 7.95,
        "opacity": 1
      },
      "curve": {
        "offsetX": 0,
        "offsetZ": 0.85,
        "scaleX": 0.75,
        "scaleZ": 0.8
      },
      "queueCurves": [
        {
          "offsetX": 0.6,
          "offsetZ": 0.95,
          "scaleX": 0.8,
          "scaleZ": 0.8
        },
        {
          "offsetX": -0.6,
          "offsetZ": 1,
          "scaleX": 0.7,
          "scaleZ": 0.7
        }
      ]
    },
    "dualQueue5": {
      "art": {
        "x": 0,
        "y": -0.045,
        "z": -4.15,
        "width": 13.55,
        "depth": 7.95,
        "opacity": 1
      },
      "curve": {
        "offsetX": 0,
        "offsetZ": 0.85,
        "scaleX": 0.75,
        "scaleZ": 0.8
      },
      "queueCurves": [
        {
          "offsetX": 0.6,
          "offsetZ": 0.95,
          "scaleX": 0.8,
          "scaleZ": 0.8
        },
        {
          "offsetX": -0.6,
          "offsetZ": 1,
          "scaleX": 0.7,
          "scaleZ": 0.7
        }
      ]
    },
    "dualQueue10": {
      "art": {
        "x": 0,
        "y": -0.045,
        "z": -4.15,
        "width": 13.55,
        "depth": 7.95,
        "opacity": 1
      },
      "curve": {
        "offsetX": 0,
        "offsetZ": 0.6,
        "scaleX": 0.75,
        "scaleZ": 0.8
      },
      "queueCurves": [
        {
          "offsetX": 0.6,
          "offsetZ": 0.9,
          "scaleX": 0.8,
          "scaleZ": 0.8
        },
        {
          "offsetX": -0.5,
          "offsetZ": 0.9,
          "scaleX": 0.7,
          "scaleZ": 0.7
        }
      ]
    },
    "starLoop": {
      "art": {
        "x": 0,
        "y": -0.045,
        "z": -5.3394,
        "width": 16.685,
        "depth": 10.3288,
        "opacity": 1
      },
      "curve": {
        "offsetX": 0,
        "offsetZ": 0,
        "scaleX": 1,
        "scaleZ": 1
      },
      "queueCurves": [
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        },
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        }
      ]
    },
    "heartLoop": {
      "art": {
        "x": 0,
        "y": -0.045,
        "z": -5.3394,
        "width": 16.685,
        "depth": 10.3288,
        "opacity": 1
      },
      "curve": {
        "offsetX": 0,
        "offsetZ": 0,
        "scaleX": 1,
        "scaleZ": 1
      },
      "queueCurves": [
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        },
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        }
      ]
    },
    "catLoop": {
      "art": {
        "x": 0,
        "y": -0.045,
        "z": -5.3394,
        "width": 16.685,
        "depth": 10.3288,
        "opacity": 1
      },
      "curve": {
        "offsetX": 0,
        "offsetZ": 0,
        "scaleX": 1,
        "scaleZ": 1
      },
      "queueCurves": [
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        },
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        }
      ]
    },
    "moonLoop": {
      "art": {
        "x": 0,
        "y": -0.045,
        "z": -5.3394,
        "width": 16.685,
        "depth": 10.3288,
        "opacity": 1
      },
      "curve": {
        "offsetX": 0,
        "offsetZ": 0,
        "scaleX": 1,
        "scaleZ": 1
      },
      "queueCurves": [
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        },
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        }
      ]
    },
    "dualLoop5": {
      "art": {
        "x": 0,
        "y": -0.045,
        "z": -5.3394,
        "width": 16.685,
        "depth": 10.3288,
        "opacity": 1
      },
      "curve": {
        "offsetX": 0,
        "offsetZ": 0,
        "scaleX": 1,
        "scaleZ": 1
      },
      "queueCurves": [
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        },
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        }
      ]
    },
    "hexLoop": {
      "art": {
        "x": 0,
        "y": -0.045,
        "z": -5.3394,
        "width": 16.685,
        "depth": 10.3288,
        "opacity": 1
      },
      "curve": {
        "offsetX": 0,
        "offsetZ": 0,
        "scaleX": 1,
        "scaleZ": 1
      },
      "queueCurves": [
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        },
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        }
      ]
    },
    "crossLoop": {
      "art": {
        "x": 0,
        "y": -0.045,
        "z": -5.3394,
        "width": 16.685,
        "depth": 10.3288,
        "opacity": 1
      },
      "curve": {
        "offsetX": 0,
        "offsetZ": 0,
        "scaleX": 1,
        "scaleZ": 1
      },
      "queueCurves": [
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        },
        {
          "offsetX": 0,
          "offsetZ": 0,
          "scaleX": 1,
          "scaleZ": 1
        }
      ]
    },
    "dualQueueShape": {
      "art": {
        "x": 0.05,
        "y": 0.15,
        "z": -2.1,
        "width": 4.8,
        "depth": 3.6,
        "opacity": 1
      },
      "curve": {
        "offsetX": 0.05,
        "offsetY": 4.65,
        "offsetZ": -0.3,
        "scaleX": 1.1,
        "scaleZ": 1
      },
      "queueCurves": [
        {
          "offsetX": -2.55,
          "offsetZ": 0.9,
          "scaleX": 0.8,
          "scaleZ": 0.8
        },
        {
          "offsetX": -0.5,
          "offsetZ": 0.9,
          "scaleX": 0.7,
          "scaleZ": 0.7
        }
      ]
    }
  },
  // Tuning for the tracks imported from shipped playables (footage8/9/10/11).
  // These are keyed by layout id and read through getSelectedConveyorTuning,
  // which falls back here when conveyorLayouts has no entry. The defaults are
  // the values the playable that actually selects each track authored, so a
  // fresh selection matches the reference. Do not copy these from a playable
  // that merely carries the track as an inactive preset -- those blocks hold
  // different, stale numbers (that mistake put footage10 at 0.25/65.4% instead
  // of its real 0.23/85%).
  "playableTracks": {
    "footage8": {
      "positionX": 0,
      "positionY": 0.025,
      "positionZ": -2.2,
      "scale": 2,
      "rotationYDegrees": 0,
      "rowSpacing": 0.2,
      "speed": 0.8,
      "initialFillSpeedMultiplier": 4,
      "passengerSizeMultiplier": 1.2,
      "roadJoinLanding": 0.14,
      "roadJoinSteps": 3,
      "roadJoinEnabled": 1,
      "roadJoinExtension": -0.18,
      "footClearance": 0.008,
      "boardingPositionPercent": 30,
      "boardingWidthPercent": 6,
      "showBoardingZone": 0
    },
    "footage9": {
      "positionX": 0,
      "positionY": 0.1,
      "positionZ": -2.2,
      "scale": 1.75,
      "rotationYDegrees": 0,
      "rowSpacing": 0.25,
      "speed": 0.8,
      "initialFillSpeedMultiplier": 4,
      "footClearance": 0.008,
      "boardingPositionPercent": 65.4,
      "boardingWidthPercent": 10,
      "showBoardingZone": 1
    },
    "footage10": {
      "positionX": -0.35,
      "positionY": 0.15,
      "positionZ": -2.35,
      "scale": 1.8,
      "rotationYDegrees": 0,
      "rowSpacing": 0.23,
      "speed": 0.8,
      "initialFillSpeedMultiplier": 4,
      "footClearance": 0.008,
      "boardingPositionPercent": 85,
      "boardingWidthPercent": 7.8,
      "showBoardingZone": 0,
      "showLeftQueue": 0
    },
    "footage11": {
      "positionX": 0.1,
      "positionY": 1.05,
      "positionZ": -2.15,
      "scale": 1.55,
      "rotationYDegrees": 0,
      "rowSpacing": 0.2,
      "speed": 0.8,
      "initialFillSpeedMultiplier": 4,
      "footClearance": 0.008,
      "boardingPositionPercent": 35.2,
      "boardingWidthPercent": 40,
      "showBoardingZone": 1,
      "queueEnabled": 1,
      "passengerSpeed": 0.25,
      "retreatSpeed": 0.9,
      "initialHeadPercent": 42,
      "disableAcceleration": 1,
      "warningStartPercent": 52.2
    },
    "footage12": {
      "positionX": 0,
      "positionY": 0.07,
      "positionZ": -2.15,
      "scale": 1.75,
      "rotationYDegrees": 0,
      "rowSpacing": 0.2,
      "speed": 0.8,
      "initialFillSpeedMultiplier": 4,
      "footClearance": 0.008,
      "boardingPositionPercent": 68.34573,
      "boardingWidthPercent": 17.39246,
      "showBoardingZone": 0
    },
    "footage13": {
      "positionX": 0,
      "positionY": 0.13,
      "positionZ": -2.5,
      "scale": 1.13,
      "rotationYDegrees": 0,
      "rowSpacing": 0.16,
      "speed": 0.8,
      "initialFillSpeedMultiplier": 4,
      "footClearance": 0.008,
      "boardingPositionPercent": 69.01008,
      "boardingWidthPercent": 13.15467,
      "showBoardingZone": 0
    }
  },
  "conveyorCurve": {
    "offsetX": 0,
    "offsetZ": 0.6,
    "scaleX": 0.75,
    "scaleZ": 0.8
  },
  "queueCurves": [
    {
      "offsetX": 0.6,
      "offsetZ": 0.9,
      "scaleX": 0.8,
      "scaleZ": 0.8
    },
    {
      "offsetX": -0.5,
      "offsetZ": 0.85,
      "scaleX": 0.7,
      "scaleZ": 0.7
    }
  ],
  "background": {
    "asset": "/assets/applovin/textures/BG01_split01_q60.jpg",
    "offsetX": 0,
    "offsetY": 0.11,
    "distanceOffset": 7,
    "width": 14.1,
    "height": 22.708,
    "scale": 1,
    "sourceWidth": 2100,
    "sourceHeight": 3382,
    "opacity": 1,
    "horizonTrim": 0,
    "horizon": 0
  },
  "lighting": {
    "hemisphere": {
      "skyColor": 16777215,
      "groundColor": 7832207,
      "intensity": 2.25
    },
    "directional": {
      "enabled": 1,
      "color": 16777215,
      "intensity": 1.9,
      "position": {
        "x": -3.75,
        "y": 11.7,
        "z": -16.4
      },
      "eulerDegrees": {
        "x": 101.5,
        "y": -9.5,
        "z": -99
      },
      "shadowType": 2,
      "shadowStrength": 0.46
    },
    "realtimeShadows": {
      "enabled": 0,
      "mapSize": 1024,
      "cameraSize": 18,
      "cameraNear": 0.1,
      "cameraFar": 40,
      "shadowLightDistance": 21,
      "bias": -0.0044,
      "normalBias": 0.057,
      "radius": 3.7,
      "shadowColor": 0,
      "receiverEnabled": 1,
      "receiverX": -3.9,
      "receiverY": -0.1,
      "receiverZ": -1.05,
      "receiverWidth": 40,
      "receiverDepth": 50,
      "receiverOpacity": 0.66,
      "receiverDepthTest": 1,
      "receiverDebugEnabled": 0,
      "receiverDebugColor": 3528703,
      "receiverDebugOpacity": 0.24,
      "debugCasterEnabled": 0,
      "debugCasterX": -2.45,
      "debugCasterY": 0.6,
      "debugCasterZ": 1.6,
      "debugCasterSize": 0.6,
      "debugCasterHeight": 1.2,
      "vehiclesCast": 0,
      "passengersCast": 0,
      "parkingSpotsReceive": 1
    }
  },
  "conveyorArt": {
    "x": 0,
    "y": -0.045,
    "z": -4.15,
    "width": 13.55,
    "depth": 7.95,
    "opacity": 1
  },
  "parkingSpots": {
    "count": 4,
    "autoCenter": 1,
    "startX": -1.5,
    "spacing": 0.95,
    "y": 0.035,
    "z": 0.55,
    "opacity": 1,
    "fillColor": 15264498,
    "fillOpacity": 0.18,
    "shadowDistance": 0.04,
    "shadowOpacity": 0.35,
    "modelWidth": 0.78,
    "modelDepth": 1.46,
    "scaleX": 0.7,
    "scaleZ": 0.65
  },
  "seatCountBoard": {
    "x": -0.17,
    "z": 1.37,
    "width": 0.52,
    "depth": 0.59,
    "textScale": 1
  },
  "vehiclePath": {
    "autoBounds": 1,
    "boundsPadding": 0.1,
    "enabled": 0,
    "showBlocked": 1,
    "color": 2160383,
    "opacity": 0.88,
    "lineWidth": 3,
    "turnRadius": 0.5,
    "turnInController": 0.1,
    "turnOutController": 0.25,
    "parkingBounds": {
      "minX": -2.6,
      "maxX": 2.6,
      "minZ": -3.22,
      "maxZ": 3.28
    }
  },
  "vehicleDeparturePath": {
    "enabled": 0,
    "color": 16762967,
    "opacity": 0.88,
    "lineWidth": 3,
    "fullLoadDelay": 0.65,
    "exitTurnOffsetX": -0.5,
    "exitDistance": 6,
    "backwardSpeed": 2.5,
    "forwardSpeed": 10,
    "turnRadius": 0.5,
    "turnInController": 0.25,
    "turnOutController": 0.25
  },
  "vehicleArea": {
    "unityToWorldScale": 2,
    "positionUnitScale": 0.7,
    "sourceRootX": 0,
    "sourceRootZ": -2.92,
    "positionPivotX": 0,
    "positionPivotZ": -0.45,
    "sourceCube": {
      "centerX": 0,
      "centerZ": -0.5,
      "width": 4,
      "depth": 4.36
    },
    "offsetX": 0,
    "offsetZ": -0.1,
    "y": 0.035,
    "mirrorZ": true,
    "rotationDegrees": 0,
    "pivotX": 0,
    "pivotZ": 0,
    "modelDepthBySeats": {
      "4": 1.05,
      "6": 1.23,
      "10": 1.48
    },
    "modelScale": 0.64,
    "sizeMultiplier": 1
  },
  "vehicleBoardingPulse": {
    "scale": 1.09,
    "speed": 11.7
  },
  "vehicleGuideHand": {
    "enabled": 0,
    "levelKey": "level36",
    "vehicleId": 1,
    "showAtStart": 1,
    "idleDelaySeconds": 5,
    "offsetX": 0.25,
    "offsetY": 0.38,
    "offsetZ": 0.46,
    "approachOffsetX": 0.62,
    "approachOffsetZ": -0.11,
    "size": 2.2,
    "width": 0.6,
    "height": 0.5,
    "nearScale": 1,
    "farScale": 1.14,
    "speed": 0.55,
    "opacity": 1
  },
  "firstClickGuide": {
    "enabled": 0,
    "vehicleId": 1,
    "durationSeconds": 3,
    "lockInput": 0,
    "maskEnabled": 1,
    "maskOpacity": 0.68,
    "holePadding": 30,
    "holeRadius": 5,
    "holeOffsetX": 0,
    "holeOffsetY": 0,
    "holeScaleX": 0.54,
    "holeScaleY": 0.4
  },
  "weatherEffect": {
    "enabled": 0,
    "mode": "rain",
    "sprite": "",
    "intensity": 1,
    "speed": 1,
    "size": 1,
    "opacity": 0.85,
    "windX": 0.18,
    "color": 16777215
  },
  "freeAssets": {
    "layers": []
  },
  "hiddenVehicleReveal": {
    "durationSeconds": 0.45,
    "questionMarkFadeSeconds": 0.1,
    "hiddenModelFadeStart": 0.6,
    "hiddenModelFadeEnd": 1,
    "normalBodyFadeStart": 0.56,
    "normalBodyFadeEnd": 0.78,
    "normalArrowFadeStart": 0.6,
    "normalArrowFadeEnd": 0.65,
    "root": {
      "position": {
        "x": {
          "start": 0,
          "hold": 0,
          "mid": -0.03,
          "end": -0.05
        },
        "y": {
          "start": 0,
          "hold": 0,
          "mid": 0.14,
          "end": 0.96
        },
        "z": {
          "start": 0,
          "hold": 0,
          "mid": 0,
          "end": -0.96
        }
      },
      "scale": {
        "x": {
          "start": 1,
          "mid": 1,
          "end": 1.2
        },
        "y": {
          "start": 1,
          "mid": 1,
          "end": 0.5
        },
        "z": {
          "start": 1,
          "mid": 1,
          "end": 0.7
        }
      },
      "rotation": {
        "x": {
          "start": 0,
          "mid": -20,
          "end": -45
        },
        "y": {
          "start": 0,
          "mid": 5,
          "end": 15
        },
        "z": {
          "start": 0,
          "mid": -5,
          "end": -10
        }
      }
    }
  },
  "entryBanner": {
    "enabled": 0,
    "style": "superhard",
    "customAsset": "",
    "positionX": 540,
    "positionY": 1080,
    "scale": 1,
    "durationSeconds": 2.2,
    "maskEnabled": true,
    "maskOpacity": 0.62,
    "components": {
      "banner": {
        "position": {
          "x": 0,
          "y": 0,
          "z": 0
        },
        "scale": {
          "x": 1.9,
          "y": 1.9,
          "z": 1
        },
        "rotation": {
          "x": 0,
          "y": 0,
          "z": 0
        }
      },
      "arrows": {
        "position": {
          "x": 0,
          "y": -20,
          "z": 0
        },
        "scale": {
          "x": 2,
          "y": 2,
          "z": 1
        },
        "rotation": {
          "x": 0,
          "y": 0,
          "z": 0
        }
      },
      "label": {
        "position": {
          "x": 0,
          "y": 0,
          "z": 0
        },
        "scale": {
          "x": 0.8,
          "y": 0.8,
          "z": 1
        },
        "rotation": {
          "x": 0,
          "y": 0,
          "z": 0
        }
      }
    }
  },
  "passengers": {
    "modelHeight": 0.48,
    "modelScale": 1.25,
    "heightAbovePath": 0.035,
    "groupSpacing": 0.16,
    "shadowScale": 0.168,
    "aboardInterval": 0.05,
    "aboardSpeed": 3.8,
    "aboardSoundOffset": -0.25,
    "boardingTargetOffsetX": 0,
    "boardingTargetOffsetY": 0,
    "boardingTargetOffsetZ": 0
  },
  "luxuryMaterial": {
    "vehicleBrightness": 2.55,
    "passengerBrightness": 1.9,
    "boardBrightness": 1.15
  },
  "passengerShadows": {
    "instanced": 1,
    "conveyor": {
      "offsetX": -0.05,
      "offsetZ": 0,
      "scaleX": 1,
      "scaleZ": 1
    },
    "leftQueue": {
      "offsetX": 0.01,
      "offsetZ": -0.03,
      "scaleX": 1,
      "scaleZ": 1
    },
    "rightQueue": {
      "offsetX": -0.01,
      "offsetZ": 0,
      "scaleX": 1,
      "scaleZ": 1
    }
  },
  "vehicleShadows": {
    "instanced": 1,
    "y": 0.004,
    "color": 16777215,
    "opacity": 0.72,
    "scaleX": 1,
    "scaleZ": 1,
    "depthBySeats": {
      "4": 1.05,
      "6": 1.23,
      "10": 2.05
    },
    "scaleBySeats": {
      "4": {
        "x": 1,
        "z": 1
      },
      "6": {
        "x": 1,
        "z": 1
      },
      "10": {
        "x": 0.8,
        "z": 0.8
      }
    }
  },
  "vehicleArrow": {
    "offsetX": 0,
    "offsetY": 0.04,
    "offsetZ": 0,
    "outlineColor": 3619397,
    "outlineScale": 1.05,
    "outlineDepthTest": 0
  },
  "effects": {
    "ribbon": {
      "moveRange": 1.1,
      "speedStart": 0.74,
      "speedMidTime": 0.38,
      "speedMid": 0.85,
      "speedEnd": 0.27
    },
    "ribbonSmoke": {
      "moveRange": 0.9,
      "speedStart": 1,
      "speedMidTime": 0.27,
      "speedMid": 0.59,
      "speedEnd": 0.72
    },
    "departureStars": { ...DEPARTURE_STAR_DEFAULTS, enabled: 0 },
    "departureTrail": { ...DEPARTURE_TRAIL_DEFAULTS },
    "smokeTrail": { ...SMOKE_TRAIL_DEFAULTS },
    "hit": {
      "sizeScale": 2,
      "particleHit2SizeScale": 1,
      "particleHit1SizeScale": 1,
      "particleHitSizeScale": 1
    }
  },
  "shadows": {
    "y": 0.006,
    "opacity": 0.55
  }
};

for (const layout of Object.values(UNITY_LOOP_LAYOUTS)) {
  SCENE_TUNING.conveyorLayouts[layout.id] ??= structuredClone(layout.defaultTuning);
}
