import {StyleSheet,View} from "react-native";
import {AppHeader} from "@/components/navigation/AppHeader";
import {SocialEditorialFeed} from "@/components/social/SocialEditorialFeed";
import {colors} from "@/theme/tokens";

export default function Social(){return <View style={s.root}><AppHeader/><SocialEditorialFeed/></View>}
const s=StyleSheet.create({root:{flex:1,backgroundColor:colors.cream}});
