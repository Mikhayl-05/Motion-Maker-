import React, {useEffect, useMemo} from 'react';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {createSeededRandom, seededRange} from '../../../utils/random';

const StudioEnvironment: React.FC = () => {
  const {gl, scene} = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = new RoomEnvironment();
    const renderTarget = pmrem.fromScene(env, 0.04);
    scene.environment = renderTarget.texture;

    return () => {
      scene.environment = null;
      renderTarget.dispose();
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  return null;
};

const CAMERA_CONFIG = {
  fov: 38,
  near: 0.1,
  far: 100,
  position: [0, 0, 8.2] as [number, number, number],
};

const GL_CONFIG = {
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance' as const,
  toneMapping: THREE.ACESFilmicToneMapping,
  toneMappingExposure: 1.1,
};

const SculptureRig: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {camera} = useThree();

  const coreGeo = useMemo(() => {
    const shape = new THREE.Shape();
    const sides = 6;
    const radius = 0.88;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / 6;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.35,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.12,
      bevelSegments: 4,
    });
    geo.center();
    return geo;
  }, []);

  const outerRingGeo = useMemo(() => new THREE.TorusGeometry(2.15, 0.036, 20, 140), []);
  const innerRingGeo = useMemo(() => new THREE.TorusGeometry(1.56, 0.026, 16, 110), []);
  const knotGeo = useMemo(() => new THREE.TorusKnotGeometry(1.18, 0.055, 160, 24, 2, 3), []);
  const satelliteGeo = useMemo(() => new THREE.OctahedronGeometry(0.11, 0), []);

  useEffect(() => {
    return () => {
      coreGeo.dispose();
      outerRingGeo.dispose();
      innerRingGeo.dispose();
      knotGeo.dispose();
      satelliteGeo.dispose();
    };
  }, [coreGeo, outerRingGeo, innerRingGeo, knotGeo, satelliteGeo]);

  const satellites = useMemo(() => {
    const rand = createSeededRandom(3104);
    return Array.from({length: 16}, (_, i) => ({
      radius: seededRange(rand, 2.5, 3.6),
      angleOffset: (i / 16) * Math.PI * 2 + seededRange(rand, -0.14, 0.14),
      yAmp: seededRange(rand, -0.75, 0.75),
      speed: seededRange(rand, 0.008, 0.02),
      scale: seededRange(rand, 0.6, 1.25),
    }));
  }, []);

  const camX = interpolate(
    frame,
    [0, 105, 225, 345, 450],
    [0.9, 0.15, -0.65, 0.35, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const camY = interpolate(
    frame,
    [0, 105, 225, 345, 450],
    [-0.3, 0.18, -0.05, 0.2, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const camZ = interpolate(
    frame,
    [0, 105, 225, 345, 450],
    [8.8, 6.9, 7.6, 6.4, 8.2],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  camera.position.set(camX, camY, camZ);
  camera.lookAt(0, 0, 0);

  const beat1 = spring({frame: Math.max(0, frame - 225), fps, config: {damping: 18, stiffness: 120}});
  const beat2 = spring({frame: Math.max(0, frame - 265), fps, config: {damping: 18, stiffness: 120}});
  const beat3 = spring({frame: Math.max(0, frame - 305), fps, config: {damping: 18, stiffness: 120}});

  const pulse =
    interpolate(beat1, [0, 1], [0, 0.32]) +
    interpolate(beat2, [0, 1], [0, 0.22]) -
    interpolate(beat3, [0, 1], [0, 0.2]);

  const masterScale = interpolate(
    frame,
    [0, 95, 115, 225, 345, 450],
    [0.82, 0.96, 1.05, 0.9, 0.78, 0.86],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  const knotScale = interpolate(
    frame,
    [215, 240, 335, 360],
    [0.001, 1.0, 1.0, 0.001],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  const rotY = frame * 0.012 + beat1 * 0.5 + beat2 * 0.7 + beat3 * 0.9;
  const rotX = Math.sin(frame * 0.015) * 0.24 + 0.28;

  return (
    <>
      <StudioEnvironment />
      <fogExp2 attach="fog" args={['#080808', 0.048]} />

      <hemisphereLight args={['#e4e4e7', '#18181b', 0.85]} />
      <directionalLight position={[6, 7, 5]} intensity={2.2} color="#ffffff" />
      <pointLight position={[-5, 2.5, 4]} intensity={16} distance={18} color="#8b5cf6" />
      <pointLight position={[5, -3, -3]} intensity={14} distance={16} color="#a78bfa" />

      <group scale={masterScale}>
        <mesh geometry={coreGeo} rotation={[rotX, rotY, frame * 0.004]}>
          <meshPhysicalMaterial
            color="#121216"
            emissive="#1e1b2e"
            emissiveIntensity={0.25}
            metalness={0.92}
            roughness={0.14}
            clearcoat={1}
            clearcoatRoughness={0.08}
          />
        </mesh>

        <mesh
          geometry={outerRingGeo}
          rotation={[Math.PI * 0.34 + frame * 0.008, frame * 0.011, 0.18]}
          scale={1 + pulse * 0.22}
        >
          <meshStandardMaterial
            color="#e4e4e7"
            emissive="#8b5cf6"
            emissiveIntensity={0.16}
            metalness={0.95}
            roughness={0.1}
          />
        </mesh>

        <mesh
          geometry={innerRingGeo}
          rotation={[-Math.PI * 0.28 - frame * 0.01, -frame * 0.014, 0.6]}
          scale={1 + pulse * 0.15}
        >
          <meshStandardMaterial
            color="#8b5cf6"
            emissive="#7c3aed"
            emissiveIntensity={0.35}
            metalness={0.85}
            roughness={0.22}
          />
        </mesh>

        {knotScale > 0.01 && (
          <mesh
            geometry={knotGeo}
            scale={knotScale * (1 + pulse * 0.18)}
            rotation={[frame * 0.016, frame * 0.022, frame * 0.008]}
          >
            <meshPhysicalMaterial
              color="#c4b5fd"
              emissive="#6d28d9"
              emissiveIntensity={0.38}
              metalness={0.9}
              roughness={0.14}
              clearcoat={0.9}
            />
          </mesh>
        )}

        {satellites.map((sat, idx) => {
          const theta = sat.angleOffset + frame * sat.speed;
          const r = sat.radius + pulse * 0.6;
          return (
            <mesh
              key={idx}
              geometry={satelliteGeo}
              position={[Math.cos(theta) * r, Math.sin(theta * 2 + idx) * sat.yAmp, Math.sin(theta) * r]}
              rotation={[frame * 0.02 + idx, frame * 0.014, 0]}
              scale={sat.scale}
            >
              <meshStandardMaterial
                color={idx % 3 === 0 ? '#8b5cf6' : '#f4f4f5'}
                emissive="#6d28d9"
                emissiveIntensity={0.25}
                metalness={0.9}
                roughness={0.18}
              />
            </mesh>
          );
        })}
      </group>
    </>
  );
};

const MemoizedCanvas: React.FC<{width: number; height: number}> = React.memo(({width, height}) => (
  <ThreeCanvas width={width} height={height} dpr={1} camera={CAMERA_CONFIG} gl={GL_CONFIG}>
    <SculptureRig />
  </ThreeCanvas>
));

export const StudioStage3D: React.FC<{opacity?: number}> = ({opacity = 1}) => {
  const {width, height} = useVideoConfig();
  return (
    <div style={{position: 'absolute', inset: 0, opacity, pointerEvents: 'none'}}>
      <MemoizedCanvas width={width} height={height} />
    </div>
  );
};
