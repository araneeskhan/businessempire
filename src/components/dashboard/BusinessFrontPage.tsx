import React, { memo, useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions, type TextStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight, ChevronRight, Map as MapIcon } from 'lucide-react-native';
import { TOWN_BUILDINGS, TOWN_PURPOSES, type TownDestination } from '../../data/town';
import { getPropertyBaseNetPerSecond, PROPERTY_CATALOG } from '../../data/properties';
import { fmt } from '../../theme/tokens';
import { localizedFont, t, useLanguage } from '../../i18n';
import { useGameStore } from '../../store/gameStore';
import { useSkinThemeName } from '../../theme/skinTheme';

const apartments = require('../../../assets/town/dashboard-apartments.jpg');
const freight = require('../../../assets/town/dashboard-freight.jpg');
const foundry = require('../../../assets/town/dashboard-foundry.jpg');
const districtOrder: TownDestination[] = ['Markets', 'HQ', 'Army', 'Legal', 'Crime', 'Portfolio', 'Overview'];
const districts = districtOrder.map(id => TOWN_BUILDINGS.find(building => building.destination === id)!);

const paper = { page:'#F7F3E9', card:'#FFFDF5', ink:'#193C34', soft:'#4E6157', line:'#D4D6C5', tint:'#E6ECE0', warn:'#903E24' };
const night = { page:'#192E2B', card:'#233C35', ink:'#F5EDD5', soft:'#BDCEC0', line:'#426054', tint:'#2F4F43', warn:'#FFAE8C' };
export const businessPaper = (dark: boolean) => dark ? night : paper;

type Props = {
  onOpen: (destination: TownDestination) => void;
  onTown: () => void;
  propertyRef: React.RefObject<View | null>;
};

export const BusinessFrontPage = memo(function BusinessFrontPage({ onOpen, onTown, propertyRef }: Props) {
  const { rtl, code } = useLanguage();
  const type = (style: TextStyle) => [style, localizedFont(code,style), rtl && s.rtlText];
  const colors = businessPaper(useSkinThemeName() === 'dark');
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 350 || fontScale > 1.3;
  const wide = width >= 740 && fontScale <= 1.3;
  const properties = useGameStore(state => state.ownedProperties);
  const enterprises = useGameStore(state => state.enterprises);
  const repairs = useGameStore(state => state.propertyRefurbishments);
  const building = useGameStore(state => Object.values(state.pendingPropertyPurchases ?? {}).some(Boolean));
  const {owned, baseIncome, worn} = useMemo(() => {
    let owned = 0, baseIncome = 0;
    let worn: {name:string;condition:number} | undefined;
    for (const definition of PROPERTY_CATALOG) {
      const property = properties?.[definition.id];
      if (!property || property.count <= 0) continue;
      owned += property.count;
      baseIncome += getPropertyBaseNetPerSecond(definition, property, !!enterprises?.includes(definition.id));
      const condition = property.condition ?? 100;
      if (condition < 50 && !repairs?.[definition.id] && (!worn || condition < worn.condition)) {
        worn = {name:definition.name, condition};
      }
    }
    return {owned, baseIncome, worn};
  }, [properties, enterprises, repairs]);
  const emptyTank = useGameStore(state => state.fuelReserve <= 0 && Object.entries(state.ownedFleets ?? {}).some(([id, fleet]) =>
    fleet?.count > 0 && !state.seizedFleets?.includes(id)));

  let headline = 'Earn your first rent';
  let description = t('Build an apartment to start earning rent.');
  if (worn) {
    headline = 'Needs refurbishment';
    description = t(worn.name) + ' · ' + t('Condition') + ' ' + Math.floor(worn.condition).toLocaleString(code) + '%';
  } else if (building && !owned) {
    headline = 'Under construction';
    description = t('Rent starts when construction finishes.');
  } else if (owned) {
    headline = 'Your rental income';
    description = t('Base income / sec') + ' · ' + fmt(baseIncome) + '\n' + t('Owned') + ' · ' + owned.toLocaleString(code);
  }

  const arrow = rtl ? { transform: [{ scaleX: -1 }] } : undefined;
  const sections = [
    { id: 'Transport' as const, art: freight, detail: emptyTank ? 'Out of fuel' : 'Run routes with your fleet.', color: emptyTank ? colors.warn : colors.soft },
    { id: 'Industry' as const, art: foundry, detail: 'Turn materials into goods.', color: colors.soft },
  ];

  return <View style={[s.page, wide && s.widePage]}>
    <View style={s.headingRow}>
      <Text accessibilityRole="header" style={[type(s.heading), compact && s.compactHeading, { color: colors.ink }]}>{t('Your businesses')}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Explore town')} onPress={onTown}
        testID="home-explore-town" style={({pressed}) => [s.explore, { backgroundColor: colors.tint }, pressed && s.pressed]}>
        <MapIcon size={15} color={colors.ink} />
        <Text style={[type(s.exploreLabel), { color: colors.ink }]}>{t('Explore town')}</Text>
      </Pressable>
    </View>

    <View style={[s.businessGroup, wide && s.wideGroup]}>
      <Pressable ref={propertyRef} accessibilityRole="button" accessibilityLabel={t('View properties')}
        accessibilityHint={[t(headline), description].join('. ')}
        testID="home-district-Empire" onPress={() => onOpen('Empire')}
        style={({pressed}) => [s.feature, wide && s.wideFeature, pressed && s.pressed]}>
        <Image accessibilityIgnoresInvertColors accessible={false} source={apartments} resizeMode="cover"
          style={[s.featureArt, rtl && s.flipped]} />
        <LinearGradient pointerEvents="none" start={{x: rtl ? 1 : 0, y: .5}} end={{x: rtl ? 0 : 1, y: .5}}
          colors={['rgba(12,39,33,.96)', 'rgba(12,39,33,.86)', 'rgba(12,39,33,.25)', 'rgba(12,39,33,0)']}
          locations={[0, .32, .68, 1]} style={StyleSheet.absoluteFill} />
        <View style={[s.featureCopy, compact && s.largeTextFeature]}>
          <Text style={type(s.featureLabel)}>{t('Properties')}</Text>
          <Text accessibilityRole="header" style={type(s.featureTitle)}>{t(headline)}</Text>
          <Text style={type(s.featureDetail)}>{description}</Text>
          <View style={s.featureAction}>
            <Text style={type(s.featureActionLabel)}>{t('View properties')}</Text>
            <ArrowRight color="#193A30" size={15} style={arrow}/>
          </View>
        </View>
      </Pressable>

      <View style={[s.lanes, compact && s.stackLanes, wide && s.wideLanes]}>
        {sections.map(section => <Pressable key={section.id} testID={'home-district-' + section.id}
          accessibilityRole="button" accessibilityLabel={t(section.id)} accessibilityHint={t(section.detail)}
          onPress={() => onOpen(section.id)}
          style={({pressed}) => [s.lane, {backgroundColor:colors.card, borderColor:colors.line}, compact && s.listLane, pressed && s.pressed]}>
          <Image accessible={false} accessibilityIgnoresInvertColors source={section.art} resizeMode="cover"
            style={compact ? s.thumb : [s.laneArt, wide && s.tallArt]} />
          <View style={s.laneCopy}>
            <View style={s.laneTitleRow}>
              <Text style={[type(s.laneTitle), {color:colors.ink}]}>{t(section.id)}</Text>
              <ChevronRight size={15} color={colors.soft} style={arrow}/>
            </View>
            <Text style={[type(s.detail), {color:section.color}]}>{t(section.detail)}</Text>
          </View>
        </Pressable>)}
      </View>
    </View>

    <Text accessibilityRole="header" style={[type(s.districtHeading), {color:colors.ink}]}>{t('Districts')}</Text>
    <View style={[s.directory, compact && s.stackDirectory, {borderColor:colors.line}]}>
      {districts.map(district => <Pressable key={district.destination} testID={'home-district-' + district.destination}
        accessibilityRole="button" accessibilityLabel={t(district.label)} accessibilityHint={t(TOWN_PURPOSES[district.destination])}
        onPress={() => onOpen(district.destination)}
        style={({pressed}) => [s.district, {borderColor:colors.line}, compact && s.fullDistrict, pressed && {backgroundColor:colors.tint}]}>
        <View style={s.districtCopy}>
          <Text style={[type(s.districtName),{color:colors.ink}]}>{t(district.label)}</Text>
          <Text style={[type(s.detail),{color:colors.soft}]}>{t(TOWN_PURPOSES[district.destination])}</Text>
        </View>
        <ChevronRight size={15} color={colors.soft} style={arrow}/>
      </Pressable>)}
    </View>
  </View>;
});

const s = StyleSheet.create({
  page:{width:'100%',maxWidth:960,alignSelf:'center',paddingHorizontal:16,paddingTop:13,paddingBottom:24},
  widePage:{paddingHorizontal:24,paddingTop:18},
  headingRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8,marginBottom:10},
  heading:{fontFamily:'Nunito_800ExtraBold',fontSize:23,flexShrink:1},
  compactHeading:{fontSize:20},explore:{minHeight:44,paddingVertical:6,paddingHorizontal:12,borderRadius:14,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},
  exploreLabel:{fontFamily:'Nunito_800ExtraBold',fontSize:12,flexShrink:1},
  businessGroup:{gap:10},wideGroup:{flexDirection:'row',alignItems:'stretch'},
  feature:{minHeight:186,overflow:'hidden',borderRadius:16,justifyContent:'center',backgroundColor:'#193E33'},
  wideFeature:{flex:1.2,minHeight:228},featureArt:{position:'absolute',width:'100%',height:'100%'},flipped:{transform:[{scaleX:-1}]},
  featureCopy:{width:'65%',paddingHorizontal:17,paddingVertical:17,alignItems:'flex-start'},largeTextFeature:{width:'79%'},
  featureLabel:{fontFamily:'Nunito_800ExtraBold',fontSize:12,color:'#F6D58B',marginBottom:4},
  featureTitle:{fontFamily:'Nunito_800ExtraBold',fontSize:26,lineHeight:30,color:'#FFFAE8'},
  featureDetail:{fontFamily:'Nunito_600SemiBold',fontSize:13,lineHeight:18,color:'#EFF2DD',marginTop:5},
  featureAction:{marginTop:12,maxWidth:'100%',minHeight:34,flexDirection:'row',alignItems:'center',gap:7,paddingVertical:6,paddingHorizontal:12,backgroundColor:'#F6D491',borderRadius:9},
  featureActionLabel:{fontFamily:'Nunito_800ExtraBold',fontSize:13,color:'#193A30',flexShrink:1},
  lanes:{flexDirection:'row',gap:10},stackLanes:{flexDirection:'column'},wideLanes:{flex:1},
  lane:{flex:1,overflow:'hidden',borderWidth:1,borderRadius:13},listLane:{flex:0,flexDirection:'row',alignItems:'center',minHeight:78},
  laneArt:{height:74,width:'100%'},tallArt:{height:119},thumb:{width:'29%',height:'100%',minHeight:78},
  laneCopy:{paddingHorizontal:11,paddingVertical:9,gap:2,flexGrow:1,flexShrink:1,minWidth:0},
  laneTitleRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:3},
  laneTitle:{fontFamily:'Nunito_800ExtraBold',fontSize:17,flexShrink:1},detail:{fontFamily:'Nunito_600SemiBold',fontSize:12,lineHeight:17},
  districtHeading:{fontFamily:'Nunito_800ExtraBold',fontSize:20,marginTop:19,marginBottom:4},
  directory:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',borderTopWidth:StyleSheet.hairlineWidth},
  stackDirectory:{flexDirection:'column'},district:{width:'48.5%',minHeight:55,borderBottomWidth:StyleSheet.hairlineWidth,alignItems:'center',flexDirection:'row',gap:4,paddingVertical:9,paddingEnd:3},
  fullDistrict:{width:'100%'},districtCopy:{flex:1,minWidth:0},districtName:{fontFamily:'Nunito_800ExtraBold',fontSize:15},
  rtlText:{textAlign:'right',writingDirection:'rtl'},pressed:{opacity:.85},
});
