import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {URL} from "node:url";
import {parseCoachMarkdown,parseInline,safeMarkdownUrl,tableCells} from "../src/features/solo/coach-markdown";
describe("Coach Markdown presentation",()=>{
 it("parses a financial table without changing values or losing columns",()=>{
  const source="| **Security** | **Quantity** | **P&L** |\n|---|---:|---:|\n|**EXAMPLE**|3 sh @ $2.77|−$75.00|\n|OTHER|9 sh (multiple lots)|+$234.00|";
  expect(parseCoachMarkdown(source)).toEqual([{kind:"table",headers:["**Security**","**Quantity**","**P&L**"],align:["left","right","right"],rows:[["**EXAMPLE**","3 sh @ $2.77","−$75.00"],["OTHER","9 sh (multiple lots)","+$234.00"]]}]);
 });
 it("supports headings, bullets, numbered lists, quotes and separators",()=>{
  expect(parseCoachMarkdown("## Review\n\n- One\n  - Nested\n2. Two\n> Note\n\n---").map(x=>x.kind)).toEqual(["heading","list","list","list","quote","rule"]);
 });
 it("renders emphasis and code without Markdown markers",()=>{
  expect(parseInline("**Bold** and *italic* and ~~old~~ and `code`").filter(x=>x.kind!=="text").map(x=>x.kind)).toEqual(["bold","italic","strike","code"]);
  expect(parseInline("**bold with *italic* inside**")[0]).toMatchObject({kind:"bold",children:expect.arrayContaining([{kind:"italic",children:[{kind:"text",text:"italic"}]}])});
 });
 it("keeps code literal, including table and HTML syntax",()=>{
  expect(parseCoachMarkdown("```txt\n**literal** | <script>\n```" )).toEqual([{kind:"code",language:"txt",text:"**literal** | <script>"}]);
  expect(parseCoachMarkdown("```\nunfinished")).toEqual([{kind:"code",language:"",text:"unfinished"}]);
 });
 it("preserves escaped pipes and inline code in table cells",()=>{
  expect(tableCells("| A\\|B | `x|y` | 3 | ")).toEqual(["A\\|B","`x|y`","3"]);
  expect(parseInline("A\\|B")).toEqual([{kind:"text",text:"A|B"}]);
 });
 it("does not treat arbitrary pipe text as a table",()=>{
  expect(parseCoachMarkdown("A | B\nnot a delimiter")[0].kind).toBe("paragraph");
 });
 it("preserves unmatched formatting and identifiers",()=>{
  expect(parseInline("solo_profile_id **unfinished")).toEqual([{kind:"text",text:"solo_profile_id **unfinished"}]);
 });
 it("allows only explicit web links and never loads images",()=>{
  for(const url of ["javascript:alert(1)","file:///etc/passwd","coshares://admin","data:text/html,test","https://user:pass@example.com"])expect(safeMarkdownUrl(url)).toBeNull();
  expect(parseInline("[Research](https://example.com)")[0].kind).toBe("link");
  expect(parseInline("![Chart](https://example.com/tracker.png)")).toEqual([{kind:"text",text:"[Image: Chart]"}]);
 });
 it("keeps all table rows and extra cells without a preview truncation",()=>{
  const block=parseCoachMarkdown("A | B\n--- | ---\n"+Array.from({length:75},(_,i)=>`${i} | value | extra`).join("\n"))[0];
  expect(block.kind).toBe("table");if(block.kind==="table"){expect(block.rows).toHaveLength(75);expect(block.rows[74]).toEqual(["74","value","extra"]);}
 });
 it("wires assistant Markdown to the existing transcript and scrolls tables natively",()=>{
  const coach=readFileSync(new URL("../app/solo/coach.tsx",import.meta.url),"utf8");
  const renderer=readFileSync(new URL("../src/components/solo/CoachMarkdown.tsx",import.meta.url),"utf8");
  expect(coach).toContain('item.role==="assistant"?<CoachMarkdown content={item.content}/>');
  expect(renderer).toContain("ScrollView horizontal");expect(renderer).toContain("selectable");expect(renderer).not.toContain("WebView");
 });
});
