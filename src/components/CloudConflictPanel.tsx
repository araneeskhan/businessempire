import React from 'react';
import { Pressable, View } from 'react-native';
import { CloudOff, ChevronRight } from 'lucide-react-native';
import { useAuthStore } from '../store/authStore';
import { useSyncStore } from '../hooks/useCloudSync';
import { Btn3D, Caption, T3D, ValueSm } from './ui3d';
import { t } from '../i18n';


export function CloudConflictPanel({compact=false}:{compact?:boolean}) {
  const conflict = useSyncStore(s => s.conflict);
  const userId = useAuthStore(s => s.user?.id);
  if (!conflict || conflict.userId !== userId) return null;
  if (compact) return <Pressable testID="cloud-conflict-compact" accessibilityRole="button" accessibilityLabel={t('Compare saves')}
    accessibilityHint={t('Automatic cloud saving is paused until you choose.')}
    onPress={()=>useSyncStore.setState({choiceOpen:true})}
    style={{alignSelf:'center',maxWidth:'92%',minHeight:36,paddingHorizontal:12,borderRadius:18,flexDirection:'row',alignItems:'center',gap:7,backgroundColor:'rgba(55,44,25,.88)',borderWidth:1,borderColor:'rgba(238,199,120,.5)'}}>
    <CloudOff size={15} color="#F5D18C"/><T3D localize variant="buttonSm" size={11} stroke={0} color="#FFEDC8" numberOfLines={1}>Compare saves</T3D><ChevronRight size={14} color="#F5D18C" />
  </Pressable>;
  return <View style={{ gap: 10, paddingVertical: 12 }}><ValueSm localize ink="warn">Another save needs your decision</ValueSm>
    <Caption localize>Automatic cloud saving is paused until you choose.</Caption>
    <Btn3D label="Compare saves" material="blue" size="sm" onPress={() => useSyncStore.setState({ choiceOpen: true })} />
  </View>;
}
