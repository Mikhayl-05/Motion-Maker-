import {Config} from '@remotion/cli/config';

type GlBackend = 'swangle' | 'angle' | 'egl' | 'swiftshader' | 'vulkan' | 'angle-egl';
type HwAccel = 'disable' | 'if-possible' | 'required';

const ALLOWED_GL: readonly GlBackend[] = [
  'swangle',
  'angle',
  'egl',
  'swiftshader',
  'vulkan',
  'angle-egl',
];
const ALLOWED_HW: readonly HwAccel[] = ['disable', 'if-possible', 'required'];

const requestedGl = process.env.MOTION_MAKER_GL as GlBackend | undefined;
const requestedHw = process.env.MOTION_MAKER_HW_ACCEL as HwAccel | undefined;

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer(
  requestedGl && ALLOWED_GL.includes(requestedGl) ? requestedGl : 'swangle',
);
Config.setHardwareAcceleration(
  requestedHw && ALLOWED_HW.includes(requestedHw) ? requestedHw : 'if-possible',
);
