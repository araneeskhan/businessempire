/**
 * The Army tab — ONE army (owner decision, Dec 2026). It is the World army on
 * the server: training, healing, research, generals, raids on players and the
 * World map's camps, ruins, mines and convoys. The old home ("offline") army
 * screens are no longer reachable; the whole game needs an account.
 */
import { useState, useEffect } from 'react';
import { OnlineArmyDistrict } from '../components/districts/DistrictBriefs';
import { useFacilityBack, useFacilityRoute } from '../components/districts/FacilityDistrict';
import { useDirectEntryBack } from '../hooks/useDirectEntryBack';
import { useFocusSection } from '../lib/navFocus';
import { CommsModal } from '../components/CommsModal';
import { WorldModal, WorldCommand } from '../components/world/WorldModal';
import { useAuthStore } from '../store/authStore';
import { ARMY_HOME, armyDestination, type ArmyDestination } from '../lib/armyNavigation';
import { ProfileModal } from '../components/ProfileModal';

export default function ArmyScreen() {
  const [districtOpen, setDistrictOpen] = useState(false), [mapOpen, setMapOpen] = useState(false);
  useFacilityRoute(districtOpen);
  const exitSection = useDirectEntryBack(() => setDistrictOpen(true));
  useFacilityBack(!districtOpen, exitSection);
  const userId = useAuthStore(s => s.user?.id);
  const [destination, setDestination] = useState<ArmyDestination>(ARMY_HOME);
  const [sequence, setSequence] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const [contact, setContact] = useState<string | null>(null);
  const [targetCode, setTargetCode] = useState('');
  useEffect(() => {
    setDistrictOpen(false); setMapOpen(false); setDestination(ARMY_HOME);
    setTargetCode(''); setContact(null); setProfileOpen(false);
  }, [userId]);
  useFocusSection('Army', focus => {
    setDistrictOpen(false);
    setSequence(n => n + 1);
    setDestination(armyDestination(focus));
  }, () => { setDistrictOpen(false); setMapOpen(false); setDestination(ARMY_HOME); setTargetCode(''); setContact(null); setProfileOpen(false); });
  const openFacility = (id: string) => {
    setSequence(n => n + 1);
    setDestination(id === 'inventory' || id === 'mines' || id === 'generals' ? { ...ARMY_HOME, section: id } : id === 'reports' ? { ...ARMY_HOME, tab: 'reports' } : id === 'activity' ? { ...ARMY_HOME, tab: 'activity' } : id === 'gate' ? { ...ARMY_HOME, tab: 'map' } : id === 'barracks' ? { ...ARMY_HOME, section: 'training' } : id === 'hospital' ? { ...ARMY_HOME, section: 'medical' } : id === 'research' || id === 'walls' ? { ...ARMY_HOME, section: 'development' } : id === 'supplies' ? { ...ARMY_HOME, section: 'treasury' } : ARMY_HOME);
    setDistrictOpen(false);
  };
  const openList = () => { setDestination(ARMY_HOME); setSequence(n => n + 1); setDistrictOpen(false); };
  // One army (owner decision, Dec 2026): the Army tab IS the World army.
  // There is no home/"offline" army screen any more, and no guests.
  return <>
    {districtOpen ? <OnlineArmyDistrict onEnter={openFacility} onList={openList} />
      : <WorldCommand embedded initialTab={destination.tab} initialWarSection={destination.section} initialPlayerCode={targetCode} routeSeq={sequence}
          onClose={() => {}} onContact={setContact} onOpenProfile={() => setProfileOpen(true)}
          onOpenHub={exitSection} />}
    {mapOpen&&<WorldModal initialTab="map" onClose={()=>setMapOpen(false)}
      onContact={code=>{setMapOpen(false);setContact(code);}} onOpenProfile={()=>setProfileOpen(true)}/>}
    {profileOpen && <ProfileModal visible onClose={() => setProfileOpen(false)} onOpenWorld={() => { setProfileOpen(false);setMapOpen(false);setDistrictOpen(false); setDestination({ ...ARMY_HOME, tab: 'map' }); setSequence(n => n + 1); }} />}
    {contact !== null && <CommsModal visible initialQuery={contact} initialContactCode={contact} onClose={() => setContact(null)}
      onOpenWorld={code => { setContact(null);setDistrictOpen(false); setTargetCode(code); setDestination({ ...ARMY_HOME, tab: 'map' }); setSequence(n => n + 1); }} />}
  </>;
}
