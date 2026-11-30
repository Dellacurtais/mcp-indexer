import type { SemanticProfile } from '../interfaces/types.js';

export const e5Profile: SemanticProfile = {
  model: 'Xenova/multilingual-e5-small',
  provider: 'local',
  revision: '761b726dd34fb83930e26aab4e9ac3899aa1fa78',
  dimensions: 384,
  protocol: 'e5',
};

export const graniteProfile: SemanticProfile = {
  model: 'onnx-community/granite-embedding-97m-multilingual-r2-ONNX',
  provider: 'local',
  revision: '536a9f241cb3f02a9c5995a1e708c784bd274859',
  dimensions: 384,
  protocol: 'granite',
};
