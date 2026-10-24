import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Menu, Moon, Sun } from 'lucide-react-native';
import { AvatarCircle } from '../ProfileModal';
import { Bar3D, IconBtn3D, T3D } from '../ui3d';
import { IllustratedEmblem } from '../ui3d/IllustratedEmblem';
import { t,useLanguage } from '../../i18n';
import { toggleSkinTheme, useSkinThemeName } from '../../theme/skinTheme';
import { xpIntoLevel, xpLevelPct, xpLevelSpan } from '../../data/properties';

export function TownHud({name,avatarId,title,level,xp,notifications,onProfile,onNotifications,onMenu}:{
  name:string;avatarId:string;title:string;level:number;xp:number;notifications:number;
  onProfile:()=>void;onNotifications:()=>void;onMenu:()=>void;
}) {
  useLanguage();
  const dark=useSkinThemeName()==='dark';
  return <View style={s.root} testID="town-hud">
    <View style={s.identityRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Open profile')} onPress={onProfile} style={s.avatar}>
        <AvatarCircle avatarId={avatarId} size={40} />
      </Pressable>
      <View style={s.identity}>
        <T3D variant="heading" color="#FFF6DD" size={17} stroke={0} style={s.name} numberOfLines={1}>{name}</T3D>
        <T3D localize variant="caption" color="#C3D4BB" size={11} stroke={0} style={s.rank} numberOfLines={1}>{title}</T3D>
      </View>
      <View style={s.actions}>
        <IconBtn3D size={34} material="steel" shape="squircle" style={s.action} accessibilityLabel="Toggle light/dark skin"
          icon={dark?<Sun size={18} color="#F3CF82" />:<Moon size={18} color="#E4ECDD" />} onPress={toggleSkinTheme} />
        <IconBtn3D size={34} material={notifications?'gold':'steel'} shape="squircle" style={s.action} accessibilityLabel="Notifications"
          badge={notifications>0?(notifications>9?'9+':notifications):undefined} icon={<IllustratedEmblem name="bell" size={27} />} onPress={onNotifications} />
        <IconBtn3D size={34} material="steel" shape="squircle" style={s.action} accessibilityLabel="Open menu"
          icon={<Menu size={19} color="#F2EACD" />} onPress={onMenu} />
      </View>
    </View>
    <View style={s.experience}>
      <T3D variant="caption" color="#F1D794" size={10} stroke={0} style={s.numeric}>{t('Level {{v1}}',{v1:level})}</T3D>
      <Bar3D value={xpLevelPct(xp)} height={6} material="gold" style={s.bar} />
      <T3D variant="caption" color="#C2D2BD" size={10} stroke={0} style={s.numeric}>{xpIntoLevel(xp)} / {xpLevelSpan(level)} XP</T3D>
    </View>
  </View>;
}
const s=StyleSheet.create({
  root:{paddingTop:10,paddingHorizontal:12,paddingBottom:6},
  identityRow:{flexDirection:'row',alignItems:'center',gap:8,width:'100%',maxWidth:960,alignSelf:'center'},
  avatar:{width:44,height:44,justifyContent:'center',alignItems:'center'},identity:{flex:1,minWidth:0,gap:2},
  name:{fontFamily:'Nunito_800ExtraBold',lineHeight:21,textShadowColor:'#10271F',textShadowOffset:{width:0,height:1},textShadowRadius:3},rank:{fontFamily:'Nunito_600SemiBold',lineHeight:16,textShadowColor:'#10271F',textShadowOffset:{width:0,height:1},textShadowRadius:3},
  actions:{flexDirection:'row',alignItems:'center',gap:2,flexShrink:0},action:{width:44,height:44,alignItems:'center',justifyContent:'center'},
  experience:{flexDirection:'row',alignItems:'center',gap:9,minHeight:22,width:'100%',maxWidth:960,alignSelf:'center'},
  bar:{flex:1},numeric:{fontFamily:'Nunito_700Bold',fontVariant:['tabular-nums'],letterSpacing:0,textShadowColor:'#10271F',textShadowOffset:{width:0,height:1},textShadowRadius:3},
});
