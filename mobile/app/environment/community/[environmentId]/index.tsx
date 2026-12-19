import {useLocalSearchParams} from "expo-router";
import {CommunityWorkspace} from "@/components/community/CommunityWorkspace";
export default function CommunityHome(){const {environmentId}=useLocalSearchParams<{environmentId:string}>();return <CommunityWorkspace environmentId={environmentId||""} area="home"/>}
