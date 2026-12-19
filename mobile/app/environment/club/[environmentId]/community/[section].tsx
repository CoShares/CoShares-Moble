import {useLocalSearchParams} from "expo-router";
import {EnvironmentCommunityScreen} from "@/components/circle/CircleCommunityScreen";
import {useClubEnvironment} from "@/features/club/useClubEnvironment";

export default function ClubCommunityRoute(){const {environmentId,section}=useLocalSearchParams<{environmentId:string;section:string}>(),club=useClubEnvironment(environmentId,"home"),selected=section==="tasks"||section==="meetings"?section:"feed";return <EnvironmentCommunityScreen environmentId={environmentId} environment="club" section={selected} name={club.dashboardClub?.displayName||club.membership?.name||"Club"} userId={club.identity.data?.id}/>}
