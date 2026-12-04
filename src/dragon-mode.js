import { isSpatialConveyorSelection } from './spatial-conveyor-runtime.js';

export const DRAGON_TRACK_ID = 'footage11';

export function isDragonModeEnabled(tuning) {
  return Number(tuning.dragonMode?.enabled) === 1;
}

export function usesLegacyDragonQueue(tuning, layout) {
  return Number(tuning.dragonMode?.enabled ?? -1) < 0 && Number(layout.defaults?.queueEnabled) === 1;
}

export function resolveDragonTrack(tuning, trackId = tuning.conveyorLayout?.selected) {
  if (isSpatialConveyorSelection(trackId)) return trackId;
  return isDragonModeEnabled(tuning) ? DRAGON_TRACK_ID : trackId;
}

export function resolveDragonEntrance(packageData) {
  const percent = Number(packageData.entrances?.[0]?.percent);
  return percent >= 0 && percent < 1 ? percent : 0;
}

export function isDragonAccelerationLocked(tuning) {
  return isDragonModeEnabled(tuning) && Number(tuning.dragonMode?.disableAcceleration ?? 1) === 1;
}
