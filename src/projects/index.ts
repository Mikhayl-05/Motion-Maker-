import type {VideoProjectDefinition} from '../engine/types';
import {motionMakerReelProject} from './motion-maker-reel';

/**
 * Registry of all generated video projects in Motion Maker.
 * When Gemini creates a new video project under `src/projects/<slug>/`,
 * import and register it here so both the studio UI and Remotion CLI/Renderer discover it.
 */
export const VIDEO_PROJECTS: VideoProjectDefinition[] = [motionMakerReelProject];

export const DEFAULT_PROJECT_ID = motionMakerReelProject.id;

export function getVideoProjectById(id: string): VideoProjectDefinition {
  return VIDEO_PROJECTS.find((p) => p.id === id) ?? VIDEO_PROJECTS[0];
}
