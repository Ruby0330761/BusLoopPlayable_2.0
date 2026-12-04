import { isSpatialConveyorSelection } from './spatial-conveyor-runtime.js';

export const DRAGON_TRACK_ID = 'footage11';

export function isDragonModeEnabled(tuning, trackId = tuning.conveyorLayout?.selected) {
  const enabled = Number(tuning.dragonMode?.enabled ?? -1);
  if (enabled >= 0) return enabled === 1;
  return trackId === DRAGON_TRACK_ID && Number(tuning.playableTracks?.[DRAGON_TRACK_ID]?.queueEnabled ?? 1) === 1;
}

export function resolveDragonTrack(tuning, trackId = tuning.conveyorLayout?.selected) {
  if (isSpatialConveyorSelection(trackId)) return trackId;
  return isDragonModeEnabled(tuning, trackId) ? DRAGON_TRACK_ID : trackId;
}

export function resolveDragonEntrance(packageData) {
  const percent = Number(packageData.entrances?.[0]?.percent);
  return percent >= 0 && percent < 1 ? percent : 0;
}

export function isDragonAccelerationLocked(tuning, trackId) {
  return isDragonModeEnabled(tuning, trackId) && Number(tuning.dragonMode?.disableAcceleration ?? 1) === 1;
}
