declare module 'n8ao' {
  import type * as THREE from 'three';
  import { Pass } from 'postprocessing';

  export type N8AOQualityMode =
    | 'Performance'
    | 'Low'
    | 'Medium'
    | 'High'
    | 'Ultra'
    | 'Neural-Performance'
    | 'Neural-Low'
    | 'Neural-Medium'
    | 'Neural-High';

  export interface N8AOConfiguration {
    aoRadius: number;
    aoTones: number;
    distanceFalloff: number;
    intensity: number;
    color: THREE.Color;
    aoSamples: number;
    denoiseSamples: number;
    denoiseRadius: number;
    denoiseIterations: number;
    halfRes: boolean;
    gammaCorrection: boolean;
    transparencyAware: boolean;
    screenSpaceRadius: boolean;
    colorMultiply: boolean;
    accumulate: boolean;
    neuralDenoise: boolean;
  }

  export class N8AOPostPass extends Pass {
    configuration: N8AOConfiguration;
    constructor(
      scene?: THREE.Scene,
      camera?: THREE.Camera,
      width?: number,
      height?: number,
    );
    setQualityMode(mode: N8AOQualityMode): void;
    setDisplayMode(mode: 'Combined' | 'AO' | 'No AO' | 'Split' | 'Split AO'): void;
    enableDebugMode(): void;
    disableDebugMode(): void;
    override setSize(width: number, height: number): void;
    override dispose(): void;
  }
}
