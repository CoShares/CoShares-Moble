import {StyleSheet,View} from "react-native";
import {AppHeader} from "@/components/navigation/AppHeader";
import {SocialEditorialFeed} from "@/components/social/SocialEditorialFeed";
import {useActivityView} from "@/services/useActivityView";
import {colors} from "@/theme/tokens";

export default function Social(){useActivityView({action:"social_feed_viewed",environmentType:"social"});return <View style={s.root}><AppHeader/><SocialEditorialFeed/></View>}
const s=StyleSheet.create({root:{flex:1,backgroundColor:colors.cream}});
