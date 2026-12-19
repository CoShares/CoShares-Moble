import {useLocalSearchParams} from "expo-router";
import {CircleWorkspace} from "@/components/circle/CircleWorkspace";
export default function CircleHome(){const {environmentId}=useLocalSearchParams<{environmentId:string}>();return <CircleWorkspace environmentId={environmentId||""} area="home"/>;}
