// Presentation-only Markdown subset for saved Coach responses. Never changes
// stored content or interprets HTML. Unsupported syntax remains readable text.
export type Inline = {kind:"text";text:string}|{kind:"code";text:string}|{kind:"bold"|"italic"|"strike";children:Inline[]}|{kind:"link";url:string;children:Inline[]};
export type Block =
 |{kind:"paragraph"|"quote";text:string}
 |{kind:"heading";level:number;text:string}
 |{kind:"list";marker:string;indent:number;text:string}
 |{kind:"code";text:string;language:string}
 |{kind:"rule"}
 |{kind:"table";headers:string[];rows:string[][];align:("left"|"center"|"right")[]};

export function safeMarkdownUrl(value:string):string|null{
 try{const url=new URL(value);return ["https:","http:"].includes(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}
}

export function parseInline(text:string,depth=0):Inline[]{
 if(depth>6)return [{kind:"text",text}];
 const result:Inline[]=[];
 let plain="";
 const flush=()=>{if(plain){result.push({kind:"text",text:plain});plain="";}};
 for(let i=0;i<text.length;){
  if(text[i]==="\\"&&/[\\`*_{}\[\]()#+.!|>~-]/.test(text[i+1]||"")){plain+=text[i+1];i+=2;continue;}
  if(text[i]==="`"){
   const ticks=text.slice(i).match(/^`+/)![0];const end=text.indexOf(ticks,i+ticks.length);
   if(end>=0){flush();result.push({kind:"code",text:text.slice(i+ticks.length,end)});i=end+ticks.length;continue;}
  }
  const link=text.slice(i).match(/^(!?)\[([^\]\n]+)\]\(([^\s)]+)(?:\s+"[^"]*")?\)/);
  if(link){
   flush();const url=safeMarkdownUrl(link[3]);
   // Do not load remote images/tracking pixels inside private conversations.
   if(link[1])result.push({kind:"text",text:`[Image: ${link[2]}]`});
   else if(url)result.push({kind:"link",url,children:parseInline(link[2],depth+1)});
   else result.push({kind:"text",text:link[2]});
   i+=link[0].length;continue;
  }
  const token=["**","__","~~","*","_"].find(t=>text.startsWith(t,i));
  if(token&&!(token.includes("_")&&/\w/.test(text[i-1]||""))){
   const end=text.indexOf(token,i+token.length);
   if(end>i+token.length){flush();result.push({kind:token==="~~"?"strike":token.length===2?"bold":"italic",children:parseInline(text.slice(i+token.length,end),depth+1)});i=end+token.length;continue;}
  }
  plain+=text[i++];
 }
 flush();return result;
}

export function tableCells(line:string):string[]{
 const cells:string[]=[];let cell="",codeTicks=0;
 const value=line.trim();
 for(let i=0;i<value.length;i++){
  const char=value[i];
  if(char==="\\"&&i+1<value.length){cell+=char+value[++i];continue;}
  if(char==="`"){const ticks=value.slice(i).match(/^`+/)![0];codeTicks=codeTicks===ticks.length?0:codeTicks||ticks.length;cell+=ticks;i+=ticks.length-1;continue;}
  if(char==="|"&&!codeTicks){cells.push(cell.trim());cell="";}else cell+=char;
 }
 cells.push(cell.trim());
 if(value.startsWith("|")&&cells[0]==="")cells.shift();
 if(value.endsWith("|")&&cells[cells.length-1]==="")cells.pop();
 return cells;
}
const fence=(s:string)=>s.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
const heading=(s:string)=>s.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/);
const list=(s:string)=>s.match(/^(\s*)([-+*]|\d+[.)])\s+(.+)$/);
const rule=(s:string)=>/^\s{0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(s);
function tableHeader(lines:string[],i:number){
 if(!lines[i]?.includes("|")||!lines[i+1])return false;
 const headers=tableCells(lines[i]),delimiters=tableCells(lines[i+1]);
 return headers.length===delimiters.length&&delimiters.every(c=>/^:?-{3,}:?$/.test(c));
}
export function parseCoachMarkdown(source:string):Block[]{
 const lines=source.replace(/\r\n?/g,"\n").split("\n"),blocks:Block[]=[];
 for(let i=0;i<lines.length;){
  const line=lines[i];if(!line.trim()){i++;continue;}
  const f=fence(line);
  if(f){const content:string[]=[];i++;while(i<lines.length&&!new RegExp(`^\\s{0,3}${f[1][0]}{${f[1].length},}\\s*$`).test(lines[i]))content.push(lines[i++]);if(i<lines.length)i++;blocks.push({kind:"code",text:content.join("\n"),language:f[2].trim()});continue;}
  if(tableHeader(lines,i)){
   const headers=tableCells(line),align=tableCells(lines[i+1]).map(c=>c.endsWith(":")?(c.startsWith(":")?"center":"right"):"left") as ("left"|"center"|"right")[];
   const rows:string[][]=[];i+=2;
   while(i<lines.length&&lines[i].trim()&&lines[i].includes("|")){rows.push(tableCells(lines[i++]));}
   blocks.push({kind:"table",headers,rows,align});continue;
  }
  const h=heading(line);if(h){blocks.push({kind:"heading",level:h[1].length,text:h[2]});i++;continue;}
  if(rule(line)){blocks.push({kind:"rule"});i++;continue;}
  const l=list(line);if(l){blocks.push({kind:"list",marker:/\d/.test(l[2])?l[2]:"•",indent:Math.min(l[1].length,12),text:l[3]});i++;continue;}
  if(/^\s*>/.test(line)){const quote:string[]=[];while(i<lines.length&&/^\s*>/.test(lines[i]))quote.push(lines[i++].replace(/^\s*>\s?/,""));blocks.push({kind:"quote",text:quote.join("\n")});continue;}
  const paragraph=[line];i++;
  while(i<lines.length&&lines[i].trim()&&!fence(lines[i])&&!heading(lines[i])&&!rule(lines[i])&&!list(lines[i])&&!/^\s*>/.test(lines[i])&&!tableHeader(lines,i))paragraph.push(lines[i++]);
  blocks.push({kind:"paragraph",text:paragraph.join("\n")});
 }
 return blocks;
}
