import {describe,expect,it} from "vitest";
import {preserveVerifiedSnapshot} from "../src/query/snapshots";

describe("last verified daily snapshots",()=>{
 it("does not replace a populated dashboard with a transient zero shell",()=>{
  const previous={soloPortfolioValue:47049.88,clubIndividualValue:0,totalValue:47049.88,activeClubs:3,activeCircles:5,networkSize:4,dashboard:{clubs:[{id:"club"}],circles:[{id:"circle"}]}};
  const next={soloPortfolioValue:0,clubIndividualValue:0,totalValue:0,activeClubs:0,activeCircles:0,networkSize:0,dashboard:{clubs:[],circles:[]}};
  expect(preserveVerifiedSnapshot(previous,next)).toBe(previous);
 });

 it("does not replace a populated Solo portfolio with an empty zero response",()=>{
  const previous={balances:[{id:"balance"}],holdings:{total:4},performance:{portfolioValue:47049.88,totalCost:40000,totalGain:7049.88}};
  const next={balances:[],holdings:{total:0},performance:{portfolioValue:0,totalCost:0,totalGain:0}};
  expect(preserveVerifiedSnapshot(previous,next)).toBe(previous);
 });

 it("allows legitimate populated changes and ordinary empty list queries",()=>{
  const previous={balances:[{id:"balance"}],holdings:{total:4},performance:{portfolioValue:47049.88,totalCost:40000,totalGain:7049.88}};
  const next={balances:[{id:"balance"}],holdings:{total:4},performance:{portfolioValue:48000,totalCost:40000,totalGain:8000}};
  expect(preserveVerifiedSnapshot(previous,next)).toBe(next);
  expect(preserveVerifiedSnapshot({items:[1]},{items:[]})).toEqual({items:[]});
 });
});
