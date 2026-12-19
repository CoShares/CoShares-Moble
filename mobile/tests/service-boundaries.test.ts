import {describe,it,expect} from "vitest";
import {readdirSync,readFileSync} from "node:fs";
import {fileURLToPath,URL} from "node:url";
import {join} from "node:path";
import ts from "typescript";
function files(dir:string):string[]{return readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?files(join(dir,x.name)):/\.tsx?$/.test(x.name)?[join(dir,x.name)]:[]);}
const root=fileURLToPath(new URL("../",import.meta.url));
describe("CoShares provider boundaries",()=>{
 it("keeps provider, token, authentication transport and network calls out of UI/features",()=>{
  const problems:string[]=[];
  for(const path of ["app","src/components","src/features"].flatMap(p=>files(join(root,p)))){
   const source=readFileSync(path,"utf8"),ast=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true);
   function visit(node:ts.Node){
    if(ts.isStringLiteral(node)&&/(?:@base44\/sdk|adapters\/|(?:@\/|\.\.\/)api\/|auth\/session|expo-secure-store|expo-web-browser|^(?:axios|got|ky|node:https?)$)/.test(node.text))problems.push(`${path}: forbidden dependency ${node.text}`);
    if(ts.isCallExpression(node)&&(/\bfetch$|\.functions\.invoke$|\.auth\.me$|\.entities\./.test(node.expression.getText(ast))))problems.push(`${path}: direct network/provider access`);
    ts.forEachChild(node,visit);
   }visit(ast);
  }
  expect(problems).toEqual([]);
 });
 it("loads the SDK only inside the selected adapter",()=>{
  const violations=files(join(root,"src")).filter(path=>!path.includes("/adapters/")&&readFileSync(path,"utf8").includes('"@base44/sdk"'));
  expect(violations).toEqual([]);
 });
 it("has no provider functions or token transport in the public service port",()=>{
  const port=readFileSync(join(root,"src/services/ports.ts"),"utf8");
  expect(port).not.toMatch(/@base44|functions\.invoke|loadAccessToken|serviceToken|Record<string,unknown>/);
 });
});
