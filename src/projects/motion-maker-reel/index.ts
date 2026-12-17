import type {VideoProjectDefinition} from '../../engine/types';
import {MOTION_MAKER_REEL_META} from './meta';
import {MotionMakerReelVideo} from './Video';

export const motionMakerReelProject: VideoProjectDefinition = {
  ...MOTION_MAKER_REEL_META,
  component: MotionMakerReelVideo,
};
