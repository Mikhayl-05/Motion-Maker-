import React from 'react';
import {Composition} from 'remotion';
import {VIDEO_PROJECTS} from './projects';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {VIDEO_PROJECTS.map((project) => (
        <Composition
          key={project.id}
          id={project.id}
          component={project.component}
          durationInFrames={project.durationInFrames}
          fps={project.fps}
          width={project.width}
          height={project.height}
          defaultProps={{
            audioSrc: project.defaultAudioSrc,
            audioVolume: project.defaultAudioVolume,
            enableAudio: true,
            fadeInFrames: project.defaultFadeInFrames,
            fadeOutFrames: project.defaultFadeOutFrames,
          }}
        />
      ))}
    </>
  );
};
