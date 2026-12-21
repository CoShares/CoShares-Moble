import * as adapter from "../adapters/base44/hosted-flows";
import {normalizeServiceError} from "./errors";
import type {HostedFlowService} from "./ports";
import {recordActivity} from "./activity";

export const hostedFlowService:HostedFlowService={
 async openSoloBrokerage(soloProfileId){
  try{return await adapter.openSoloBrokerage(soloProfileId);}catch(error){throw normalizeServiceError(error);}
 },
 async openBrokerageRedirect(url){try{return await adapter.openBrokerageRedirect(url);}catch(error){throw normalizeServiceError(error);}},
 async openSoloBilling(soloProfileId){recordActivity({action:"checkout_started",environmentType:"account"});try{return await adapter.openSoloBilling(soloProfileId);}catch(error){throw normalizeServiceError(error);}},
 async openCircleSettings(circleId,section){try{return await adapter.openCircleSettings(circleId,section);}catch(error){throw normalizeServiceError(error);}},
 async openContributionCheckout(url){recordActivity({action:"contribution_started",environmentType:"club"});try{return await adapter.openContributionCheckout(url);}catch(error){throw normalizeServiceError(error);}},
};
