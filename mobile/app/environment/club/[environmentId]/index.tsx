import { useLocalSearchParams } from "expo-router";
import { ClubWorkspace } from "@/components/club/ClubWorkspace";
export default function ClubHome(){const {environmentId} = useLocalSearchParams<{environmentId:string}>();return <ClubWorkspace environmentId={environmentId||""} area="home"/>;}
