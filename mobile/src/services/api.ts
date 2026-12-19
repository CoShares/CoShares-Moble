import {base44Api} from "../adapters/base44/api";
import type {CoSharesApi} from "./ports";
// The composition root is the only place that selects the data provider.
// A future adapter implements this same port; screens do not change.
export function createApiService(adapter:CoSharesApi):CoSharesApi{return Object.freeze({...adapter});}
export const cosharesApi=createApiService(base44Api);
