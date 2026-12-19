import {describe,expect,it} from "vitest";
import type {SocialContentItem} from "../src/models";
import {filterSocialContent,socialShareUrl,type SocialFilters} from "../src/features/social/presentation";
import {socialShareCardSvg} from "../src/features/social/share-card";

const item=(id:string,type:SocialContentItem["contentType"],date:string,title=id):SocialContentItem=>({id,contentType:type,categoryLabel:"",title,feedPreview:`Preview ${title}`,fullContent:"Body",sources:[],pollOptions:[],ticker:null,topicKey:null,publishedAt:date,generatedAt:date,eligibleForShareCard:true});
const filters=(change:Partial<SocialFilters>={}):SocialFilters=>({search:"",types:new Set(),dateFrom:"",dateTo:"",...change});
describe("native Social presentation",()=>{
 it("matches the web category and saved rules",()=>{const data=[item("brief","market_brief","2026-09-01"),item("learn","weekend_learning","2026-09-02"),item("poll","community_poll","2026-09-03")];expect(filterSocialContent(data,"markets",new Set(),filters()).map(x=>x.id)).toEqual(["brief"]);expect(filterSocialContent(data,"education",new Set(),filters()).map(x=>x.id)).toEqual(["learn"]);expect(filterSocialContent(data,"polls",new Set(),filters()).map(x=>x.id)).toEqual(["poll"]);expect(filterSocialContent(data,"saved",new Set(["learn"]),filters()).map(x=>x.id)).toEqual(["learn"]);});
 it("applies title/preview search, inclusive dates, and explicit type overrides",()=>{const data=[item("one","market_brief","2026-09-01T12:00:00Z","Morning markets"),item("two","weekend_learning","2026-09-02T12:00:00Z","Compounding")];expect(filterSocialContent(data,"for-you",new Set(),filters({search:"compound"})).map(x=>x.id)).toEqual(["two"]);expect(filterSocialContent(data,"for-you",new Set(),filters({dateFrom:"2026-09-01",dateTo:"2026-09-01"})).map(x=>x.id)).toEqual(["one"]);expect(filterSocialContent(data,"markets",new Set(),filters({types:new Set(["weekend_learning"])})).map(x=>x.id)).toEqual(["two"]);});
 it("creates a canonical encoded article URL and branded safe SVG",()=>{const article=item("id/with space","market_brief","2026-09-01","A&B <Markets>");expect(socialShareUrl(article.id)).toBe("https://www.co-shares.com/article/id%2Fwith%20space");const svg=socialShareCardSvg(article);expect(svg).toContain("COSHARES");expect(svg).toContain("A&amp;B &lt;Markets&gt;");expect(svg).not.toContain("A&B <Markets>");});
});
