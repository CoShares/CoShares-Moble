export type ClubReportId=
 | "club_summary"
 | "contributions_withdrawals"
 | "member_capital_allocation"
 | "holdings_realized_results"
 | "member_annual_statements"
 | "cpa_prep_package";

export type ClubReportCategory="General Reports"|"Premium Advanced Reports";
export type ClubReportPeriod="month"|"quarter"|"year"|"all"|"custom";
export type ClubReportComparison="none"|"prior_period"|"prior_year";

export const CLUB_REPORTS:{id:ClubReportId;name:string;category:ClubReportCategory;description:string;premium:boolean;supportsMembers:boolean;annualOnly?:boolean}[]=[
 {id:"club_summary",name:"Club Summary",category:"General Reports",description:"Club value, capital, ownership, performance, and historical trends.",premium:false,supportsMembers:false},
 {id:"contributions_withdrawals",name:"Contributions & Withdrawals",category:"General Reports",description:"Verified member capital flows, contribution history, and withdrawal activity.",premium:false,supportsMembers:true},
 {id:"member_capital_allocation",name:"Member Capital & Allocation",category:"General Reports",description:"Member capital accounts, ownership allocations, and historical allocation changes.",premium:false,supportsMembers:true},
 {id:"holdings_realized_results",name:"Holdings & Realized Results",category:"Premium Advanced Reports",description:"Open holdings, realized results, income, and investment activity.",premium:true,supportsMembers:true},
 {id:"member_annual_statements",name:"Member Annual Statements",category:"Premium Advanced Reports",description:"Annual member statements prepared from verified Club Ledger records.",premium:true,supportsMembers:true,annualOnly:true},
 {id:"cpa_prep_package",name:"CPA Prep Package",category:"Premium Advanced Reports",description:"A consolidated annual package of available financial schedules and exports.",premium:true,supportsMembers:true,annualOnly:true},
];

export type ClubReportMetric={label:string;value:string|number|null};
export type ClubReportColumn={key:string;label:string};
export type ClubReportTable={title:string;columns:ClubReportColumn[];rows:Record<string,unknown>[]};
export type ClubReportChart={title:string;unit:"currency"|"percent"|"count";points:{label:string;value:number}[]};
export type ClubGeneratedReport={
 id?:string;reportId:ClubReportId;title:string;subtitle:string;category:ClubReportCategory;
 summary:ClubReportMetric[];tables:ClubReportTable[];charts:ClubReportChart[];
 observations:string[];limitations:string[];pdfUrl?:string;generatedAt?:string;sourceNote:string;
};

const object=(value:unknown):Record<string,unknown>=>value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
const array=(value:unknown):unknown[]=>Array.isArray(value)?value:[];
const text=(value:unknown)=>typeof value==="string"?value:typeof value==="number"?String(value):"";
const number=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)?value:typeof value==="string"&&value.trim()!==""&&Number.isFinite(Number(value))?Number(value):null;
const label=(key:string)=>key.replace(/_/g," ").replace(/\b\w/g,match=>match.toUpperCase());

function metrics(value:unknown):ClubReportMetric[]{
 if(Array.isArray(value))return value.map(item=>{const row=object(item);return {label:text(row.label||row.name||row.metric)||"Metric",value:(row.value??row.amount??row.total??null) as string|number|null};});
 const row=object(value);return Object.entries(row).map(([key,item])=>({label:label(key),value:typeof item==="string"||typeof item==="number"?item:item==null?null:JSON.stringify(item)}));
}
function rowsFrom(value:unknown):Record<string,unknown>[]{return array(value).map(object);}
function table(value:unknown,index:number):ClubReportTable|null{
 const row=object(value),rows=rowsFrom(row.rows??row.items??row.data??value);if(!rows.length&&!row.title)return null;
 const rawColumns=array(row.columns).map(object),keys=rawColumns.length?rawColumns.map(item=>text(item.key||item.id||item.field)).filter(Boolean):[...new Set(rows.flatMap(item=>Object.keys(item)))];
 return {title:text(row.title||row.name)||`Report section ${index+1}`,columns:keys.map((key,columnIndex)=>({key,label:text(rawColumns[columnIndex]?.label||rawColumns[columnIndex]?.name)||label(key)})),rows};
}
function charts(value:unknown):ClubReportChart[]{return array(value).map((item,index)=>{const row=object(item),points=array(row.points??row.data??row.series).map(point=>{const datum=object(point);return {label:text(datum.label||datum.date||datum.period||datum.name),value:number(datum.value??datum.amount??datum.total)??0};}).filter(point=>point.label);return {title:text(row.title||row.name)||`Trend ${index+1}`,unit:(row.unit==="percent"||row.unit==="count"?row.unit:"currency") as ClubReportChart["unit"],points};}).filter(item=>item.points.length>0);}

export function isPremiumClub(tier:unknown){return /premium|paid|pro|advanced/i.test(text(tier));}

export function normalizeGeneratedClubReport(raw:unknown,reportId:ClubReportId):ClubGeneratedReport{
 const envelope=object(raw),candidate=object(envelope.report??envelope.generatedReport??envelope.generated_report??envelope.data??envelope.result),definition=CLUB_REPORTS.find(item=>item.id===reportId)!;
 const rawTables=array(candidate.tables??candidate.sections).map(table).filter((item):item is ClubReportTable=>!!item);
 const fallbackTables:ClubReportTable[]=[];
 for(const [key,value] of Object.entries(candidate))if(Array.isArray(value)&&!["summary","metrics","charts","observations","limitations","warnings"].includes(key)){const normalized=table({title:label(key),rows:value},fallbackTables.length);if(normalized)fallbackTables.push(normalized);}
 const pdfUrl=text(candidate.pdfUrl??candidate.pdf_url??candidate.pdfFileUrl??candidate.pdf_file_url??envelope.pdfUrl??envelope.pdf_file_url??"");
 const rawCharts=candidate.charts??(candidate.chart?[candidate.chart]:[]);
 return {id:text(candidate.id??candidate.reportId??candidate.report_id)||undefined,reportId,title:text(candidate.title??candidate.reportName??candidate.report_name)||definition.name,subtitle:text(candidate.subtitle??candidate.reportingPeriod??candidate.reporting_period??candidate.period)||"On-demand Club report",category:definition.category,summary:metrics(candidate.summary??candidate.metrics),tables:rawTables.length?rawTables:fallbackTables,charts:charts(rawCharts),observations:array(candidate.observations??candidate.insights).map(text).filter(Boolean),limitations:array(candidate.limitations??candidate.warnings??envelope.warnings).map(text).filter(Boolean),pdfUrl:pdfUrl||undefined,generatedAt:text(candidate.generatedAt??candidate.generated_at??envelope.generatedAt??envelope.updatedAt)||undefined,sourceNote:text(candidate.sourceNote??candidate.source_note)||"Financial figures are returned by the existing Base44 Club reporting service from authorized Club Ledger records. Mobile does not recalculate or fill missing values."};
}

export function clubReportRequest(input:{reportId:ClubReportId;period:ClubReportPeriod;comparison:ClubReportComparison;year:number;month?:number;quarter?:number;startDate?:string;endDate?:string;memberIds:string[]}){
 return {action:"generateReport",reportId:input.reportId,reportType:input.reportId,report_id:input.reportId,periodType:input.period,period_type:input.period,comparison:input.comparison,year:input.year,month:input.period==="month"?input.month:undefined,quarter:input.period==="quarter"?input.quarter:undefined,startDate:input.period==="custom"?input.startDate:undefined,endDate:input.period==="custom"?input.endDate:undefined,start_date:input.period==="custom"?input.startDate:undefined,end_date:input.period==="custom"?input.endDate:undefined,memberIds:input.memberIds,member_ids:input.memberIds,delivery:"preview",format:"pdf"};
}
