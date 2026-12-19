import {useLocalSearchParams} from "expo-router";
import {CircleWorkspace} from "@/components/circle/CircleWorkspace";
import type {CircleArea} from "@/features/circle/navigation";
const supported:CircleArea[]=["invest","coach","more"];
export default function CircleAreaScreen(){const {environmentId,area}=useLocalSearchParams<{environmentId:string;area:string}>();const active=supported.includes(area as CircleArea)?area as CircleArea:"home";return <CircleWorkspace environmentId={environmentId||""} area={active}/>;}
