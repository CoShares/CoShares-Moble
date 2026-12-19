import {useLocalSearchParams} from "expo-router";
import {CommunityWorkspace} from "@/components/community/CommunityWorkspace";
import type {CommunityArea} from "@/features/community/navigation";
const supported:CommunityArea[]=["network","coach","more"];
export default function CommunityAreaScreen(){const {environmentId,area}=useLocalSearchParams<{environmentId:string;area:string}>();const active=supported.includes(area as CommunityArea)?area as CommunityArea:"home";return <CommunityWorkspace environmentId={environmentId||""} area={active}/>}
