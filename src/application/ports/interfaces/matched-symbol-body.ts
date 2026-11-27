import type { DBSymbol } from '../../../domain/code/interfaces/index.js';
import type { Neighbor } from '../../../domain/retrieval/profiles.js';

export interface MatchedSymbolBody {
  symbol: DBSymbol;
  neighbor: Neighbor;
}
