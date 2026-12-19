import {useLocalSearchParams} from "expo-router";
import {OrganizationWorkspace} from "@/components/organization/OrganizationWorkspace";
import type {OrganizationArea} from "@/features/organization/navigation";
const supported:OrganizationArea[]=["network","coach","more"];
export default function OrganizationAreaScreen(){const {environmentId,area}=useLocalSearchParams<{environmentId:string;area:string}>();const active=supported.includes(area as OrganizationArea)?area as OrganizationArea:"home";return <OrganizationWorkspace environmentId={environmentId||""} area={active}/>}
