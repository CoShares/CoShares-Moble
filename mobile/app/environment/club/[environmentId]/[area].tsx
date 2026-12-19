import { useLocalSearchParams } from "expo-router";
import { ClubWorkspace } from "@/components/club/ClubWorkspace";
import type { ClubArea } from "@/features/club/navigation";
const supported:ClubArea[]=["invest","coach","more"];
export default function ClubAreaScreen(){const {environmentId,area}=useLocalSearchParams<{environmentId:string;area:string}>();const active=supported.includes(area as ClubArea)?area as ClubArea:"home";return <ClubWorkspace environmentId={environmentId||""} area={active}/>;}
