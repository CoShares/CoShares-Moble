import {useLocalSearchParams} from "expo-router";
import {OrganizationWorkspace} from "@/components/organization/OrganizationWorkspace";
export default function OrganizationHome(){const {environmentId}=useLocalSearchParams<{environmentId:string}>();return <OrganizationWorkspace environmentId={environmentId||""} area="home"/>}
