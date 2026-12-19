import {useLocalSearchParams} from "expo-router";
import {EnvironmentCommunityScreen} from "@/components/circle/CircleCommunityScreen";
import {useCircleEnvironment} from "@/features/circle/useCircleEnvironment";

export default function CircleCommunityRoute(){
 const {environmentId,section}=useLocalSearchParams<{environmentId:string;section:string}>();
 const circle=useCircleEnvironment(environmentId);
 const selected=section==="tasks"||section==="meetings"?section:"feed";
 return <EnvironmentCommunityScreen environmentId={environmentId} environment="circle" section={selected} name={circle.overview.data?.circle?.display_name||circle.membership?.name||"Circle"} userId={circle.identity.data?.id}/>;
}
