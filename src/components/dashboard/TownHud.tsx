import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Moon, Sun } from 'lucide-react-native';
import { AvatarCircle } from '../ProfileModal';
import { IconBtn3D, T3D } from '../ui3d';
import { IllustratedEmblem } from '../ui3d/IllustratedEmblem';
import { t,useLanguage } from '../../i18n';
import { HQHeaderButton } from '../EmpireHQCard';
import { toggleSkinTheme, useSkinThemeName } from '../../theme/skinTheme';

/**
 * The header shows the EMPIRE HQ level and title — the one progression spine.
 * It used to lead with the XP level ("Level 35 · Tycoon Legend") beside an
 * HQ order saying "HQ 6": two numbers, and the bigger one unlocked nothing.
 * XP rank stays on the Profile as a cosmetic title.
 */
export function TownHud({name,avatarId,hqLevel,hqTitle,notifications,onProfile,onNotifications,onMenu,onHQ,onWorld,onInbox,inbox=0,pinned}:{
  name:string;avatarId:string;hqLevel:number;hqTitle:string;notifications:number;
  onProfile:()=>void;onNotifications:()=>void;onMenu:()=>void;
  /** Opens Empire HQ — the spine lives under Home and gets its own header button. */
  onHQ?:()=>void;
  /** Opens the shared World map. */
  onWorld?:()=>void;
  /** Opens the inbox (reports, messages, system mail); `inbox` is its unread count. */
  onInbox?:()=>void;inbox?:number;
  /** The pinned Boss's Order banner — always one next action under the identity row. */
  pinned?:React.ReactNode;
}) {
  useLanguage();
  const dark=useSkinThemeName()==='dark';
  const {width,fontScale}=useWindowDimensions();
  const compact=width < 365 || fontScale > 1.3;
  return <View style={s.root} testID="town-hud">
    <View style={s.identityRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Open profile')}
        accessibilityHint={hqTitle} onPress={onProfile} style={({pressed})=>[s.profile,compact && s.compactProfile,pressed && {opacity:.8}]}>
        <View style={[s.avatar,compact && s.smallAvatar]}><AvatarCircle avatarId={avatarId} size={compact ? 32 : 42}/></View>
        <View style={s.identity}>
          <T3D variant="heading" color="#FFF6DD" size={compact ? 17 : 20} stroke={0} style={s.name} numberOfLines={1}>{name}</T3D>
          <View style={s.rankLine}>
            <T3D variant="caption" size={11} color="#F6D899" stroke={0} numberOfLines={1} style={s.numeric}>{t('HQ {{v1}}',{v1:hqLevel})}</T3D>
            {!compact && <T3D variant="caption" size={11} color="#D6E4D3" stroke={0} style={s.rank} numberOfLines={1}>{hqTitle}</T3D>}
          </View>
        </View>
      </Pressable>
      <View style={s.actions}>
        {__DEV__ && <IconBtn3D size={34} material="steel" shape="squircle" style={s.action} accessibilityLabel="Toggle light/dark skin"
          icon={dark?<Sun size={18} color="#F3CF82" />:<Moon size={18} color="#E4ECDD" />} onPress={toggleSkinTheme} />}
        {onWorld && <IconBtn3D size={34} material="steel" shape="squircle" style={s.action} accessibilityLabel={t('World map')}
          icon={<IllustratedEmblem name="map" size={28} />} onPress={onWorld} testID="town-world-map" />}
        {onHQ && <HQHeaderButton onPress={onHQ} />}
        {onInbox && <IconBtn3D size={34} material="steel" shape="squircle" style={s.action} accessibilityLabel={t('Inbox')}
          badge={inbox>0?(inbox>9?'9+':inbox):undefined} icon={<IllustratedEmblem name="mail" size={27} />} onPress={onInbox} testID="town-inbox" />}
        <IconBtn3D size={34} material={notifications?'gold':'steel'} shape="squircle" style={s.action} accessibilityLabel="Notifications"
          badge={notifications>0?(notifications>9?'9+':notifications):undefined} icon={<IllustratedEmblem name="bell" size={27} />} onPress={onNotifications} />
        <IconBtn3D size={34} material="steel" shape="squircle" style={s.action} accessibilityLabel="Open menu"
          icon={<IllustratedEmblem name="gear" size={26} />} onPress={onMenu} />
      </View>
    </View>
    {pinned}
  </View>;
}
const s=StyleSheet.create({
  root:{paddingTop:6,paddingHorizontal:12,paddingBottom:2},
  identityRow:{flexDirection:'row',alignItems:'center',gap:8,width:'100%',maxWidth:960,alignSelf:'center'},
  profile:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:10,minHeight:48},
  compactProfile:{gap:6},smallAvatar:{width:38,height:38},
  rankLine:{flexDirection:'row',alignItems:'center',gap:6},
  avatar:{width:48,height:48,justifyContent:'center',alignItems:'center',borderRadius:24,borderWidth:2,borderColor:'#D5B277',backgroundColor:'#2F5144'},identity:{flex:1,minWidth:0,gap:2},
  name:{fontFamily:'Nunito_800ExtraBold',lineHeight:24,textShadowColor:'#10271F',textShadowOffset:{width:0,height:1},textShadowRadius:3},rank:{flexShrink:1,fontFamily:'Nunito_600SemiBold',lineHeight:16,textShadowColor:'#10271F',textShadowOffset:{width:0,height:1},textShadowRadius:3},
  actions:{flexDirection:'row',alignItems:'center',gap:2,flexShrink:0},action:{width:38,height:44,alignItems:'center',justifyContent:'center'},
  bar:{maxWidth:165,width:'100%',paddingTop:2},numeric:{fontFamily:'Nunito_700Bold',fontVariant:['tabular-nums'],letterSpacing:0,textShadowColor:'#10271F',textShadowOffset:{width:0,height:1},textShadowRadius:3},
});
