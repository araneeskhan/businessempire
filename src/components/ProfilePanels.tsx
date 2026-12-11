import React, { memo, useEffect } from 'react';
import { View, StyleSheet, Share } from 'react-native';
import { RefreshCw, Share2 } from 'lucide-react-native';
import { useGameStore } from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import { loadPlayerProfile, usePlayerProfileStore } from '../store/playerProfileStore';
import { useSyncStore } from '../hooks/useCloudSync';
import { usePlayerName } from '../hooks/usePlayerProfile';
import { empireName } from '../utils/playerName';
import { EVENT_KINDS, EVENT_TYPES } from '../data/empireEvents';
import { useScreenNow } from '../context/ClockContext';
import { fmt, fmtIPS } from '../theme/tokens';
import { OperatingMetrics } from './OperatingMetrics';
import { Panel, Well, Btn3D, Icon3D, Bar3D, Value, ValueSm, Caption, Label } from './ui3d';
import { useToast } from './ui';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";
import {t,useLanguage} from '../i18n';
import { toNumberSafe } from '../lib/num';



export const ProfileFinancialOverview = memo(function ProfileFinancialOverview() {
  useLanguage();
  const netWorth = useGameStore(s => s.netWorth());
  const ips = useGameStore(s => toNumberSafe(s.incomePerSecond()));
  const streak = useGameStore(s => s.dailyStreak);
  const pending = useGameStore(s => Object.values(s.pendingPropertyPurchases).reduce((sum, job) => sum + job.quantity, 0));
  return <View style={styles.overview}>
    <View style={styles.heading}><Icon3D name="money" size={17} material="gold" flat /><Value localize size={15}>Financial Overview</Value></View>
    <View style={styles.grid}>
      <Stat value={fmt(netWorth)} label="Net worth" />
      <Stat value={fmtIPS(ips)} label="Net income / sec" />
      <Stat value={t(streak===1?'{{v1}} day':'{{v1}} days',{v1:streak})} label="Daily streak" />
      <EmpireAge />
    </View>
    <OperatingMetrics />
    {pending > 0 && <Caption localize size={11} ink="soft"><GameLocalizedMessage2 message={"{{v1}} {{v2}} awaiting handover. Not yet earning."} values={{v1: (pending), v2: (pending === 1 ? 'property unit' : 'property units')}} translateValues={["v2"]} /></Caption>}
  </View>;
});

function Stat({ value, label }: { value: string; label: string }) {
  return <View style={[styles.stat,styles.statContent]}>
    <Value localize size={18} numberOfLines={1} adjustsFontSizeToFit>{value}</Value><Label localize size={10} numberOfLines={2}>{label}</Label>
  </View>;
}
function EmpireAge() {
  useLanguage();
  const started = useGameStore(s => s.gameStartTime);
  const now = useScreenNow(60_000);
  if (!Number.isFinite(started) || started <= 0) return <Stat value="--" label="Empire age" />;
  const minutes = Math.max(0, Math.floor((Math.max(started, now) - started) / 60_000));
  const value = minutes >= 1440 ? t('{{v1}}d {{v2}}h',{v1:Math.floor(minutes/1440),v2:Math.floor(minutes/60)%24})
    : minutes >= 60 ? t('{{v1}}h {{v2}}m',{v1:Math.floor(minutes/60),v2:minutes%60}) : t('{{v1}} min',{v1:minutes});
  return <Stat value={value} label="Empire age" />;
}

export const ProfileIncomeHour = memo(function ProfileIncomeHour() {
  const income = useGameStore(s => toNumberSafe(s.incomePerSecond()));
  return <Stat value={fmt(income * 3600)} label="Net income / hr" />;
});

export const EventCareerPanel = memo(function EventCareerPanel({ onOpen }: { onOpen: () => void }) {
  const career = useGameStore(s => s.eventCareer);
  const recent = useGameStore(s => s.eventReports[0]);
  if (career.resolved === 0) return null;
  return <View style={styles.overview}>
    <View style={styles.heading}><Icon3D name="contract" material="teal" size={18} flat /><Value localize size={15}>Decision Record</Value></View>
    <View style={styles.between}><Caption localize size={12}>Empire decisions resolved</Caption><ValueSm size={14} ink="good">{career.resolved}</ValueSm></View>
    <View style={styles.grid}>
      {EVENT_KINDS.map(kind => {
        const meta = EVENT_TYPES[kind]; const count = career.byType[kind]; const earned = count >= 5;
        return <Well key={kind} style={styles.badge} contentStyle={styles.badgeContent}>
          <View style={styles.heading}><Icon3D name={meta.glyph} material={meta.material} size={20} flat />
            <View style={styles.flex}><ValueSm localize size={12} ink={earned ? 'money' : 'primary'}>{meta.badge}</ValueSm>
              <Caption localize size={10}>{earned ? <GameLocalizedMessage message={"{{v1}} decisions · earned"} values={{v1: (count)}} /> : <GameLocalizedMessage translateValues={["v2"]} message={"{{v1}}/5 {{v2}} decisions"} values={{v1: (count), v2: (meta.label.toLowerCase())}} />}</Caption></View></View>
          <Bar3D value={Math.min(1, count / 5)} material={earned ? 'gold' : meta.material} height={8} />
        </Well>;
      })}
    </View>
    {recent && <Caption localize size={11}><GameLocalizedMessage2 message={"Latest: {{v1}} · {{v2}}"} values={{v1: (recent.title), v2: (recent.choice)}} /></Caption>}
    <Btn3D label="Open Events" material="teal" size="sm" fullWidth onPress={onOpen} />
  </View>;
});

export const ProfileConnectionPanel = memo(function ProfileConnectionPanel() {
  const user = useAuthStore(s => s.user);
  const playerName = usePlayerName();
  const empire = useGameStore(s => s.empireNamee);
  const profile = usePlayerProfileStore(s => s.profile?.userId === user?.id ? s.profile : null);
  const status = usePlayerProfileStore(s => s.status);
  const toast = useToast();
  const code = profile?.playerCode ?? '';
  const error = status === 'error';
  const joined = new Date(profile?.joinedAt ?? user?.created_at ?? '');
  const joinedLabel = Number.isFinite(joined.getTime())
    ? joined.toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' }) : '--';
  const emailConfirmed = profile?.emailConfirmed ?? !!user?.email_confirmed_at;
  const userId = user?.id;
  useEffect(() => {
    if (userId) void loadPlayerProfile(userId);
  }, [userId]);
  return <Panel title="Player Account" titleIcon={<Icon3D name="user" material="paper" size={18} flat />}
    headerTone="blue" padding={14} bodyStyle={styles.accountBody}>
    <View style={styles.between}>
      <Label localize size={10}>ACCOUNT STATUS</Label>
      <ValueSm localize size={12} ink={user ? 'good' : 'muted'}>{user ? 'Signed in' : 'Local guest'}</ValueSm>
    </View>
    {user ? <>
      <View style={styles.grid}>
        <AccountField label="Public player name" value={playerName} />
        <AccountField label="Empire name" value={empireName(empire)} />
        <AccountField label="Player ID" value={code || (error ? 'Unavailable' : 'Loading...')} />
        <AccountField label="Joined" value={joinedLabel} />
      </View>
      <View style={styles.accountField}>
        <Label localize size={10}>LOGIN EMAIL / PRIVATE</Label>
        <ValueSm size={14} selectable>{user.email || 'Provider-managed account'}</ValueSm>
        {!!user.email && <Caption localize size={11} ink={emailConfirmed ? 'good' : 'warn'}>
          {emailConfirmed ? 'Email confirmed' : 'Email confirmation pending'}
        </Caption>}
      </View>
      <ProfileCloudStatus userId={user.id} />
      {error && <Btn3D label="Retry Account Details" icon={<RefreshCw size={14} color="#FFFFFF" />} material="blue" size="sm"
        onPress={() => { void loadPlayerProfile(user.id, true); }} />}
      {!!code && <Btn3D label="Share Player ID" icon={<Share2 size={14} color="#FFFFFF" />} material="blue" size="sm"
        onPress={async () => {
          try { await Share.share({ message: `Find me in Business Empire: ${code}` }); }
          catch {
            if (useAuthStore.getState().user?.id === user.id) {
              toast.show({ variant: 'warning', title: 'Sharing unavailable', subtitle: 'Your player ID is still available above' });
            }
          }
        }} />}
    </> : <>
      <AccountField label="Empire name" value={empireName(empire)} />
      <Caption localize size={12}>Local progress is saved on this device. No public player ID is assigned.</Caption>
    </>}
  </Panel>;
});

function AccountField({ label, value }: { label: string; value: string }) {
  return <View style={styles.accountGridField}>
    <Label localize size={10}>{label}</Label>
    <ValueSm size={14} numberOfLines={2} selectable>{value}</ValueSm>
  </View>;
}

const ProfileCloudStatus = memo(function ProfileCloudStatus({ userId }: { userId: string }) {
  const status = useSyncStore(s => s.status);
  const conflict = useSyncStore(s => s.conflict?.userId === userId);
  const lastSaved = useSyncStore(s => s.lastSaved);
  const ownerId = useGameStore(s => s.saveOwnerId);
  const savedDate = ownerId === userId && lastSaved && Number.isFinite(lastSaved.getTime()) ? lastSaved : null;
  const label = conflict ? 'Choose a progress copy' : status === 'saving' ? 'Saving...'
    : status === 'loading' ? 'Syncing...' : status === 'error' ? 'Backup pending'
    : savedDate ? 'Backup available' : 'Ready to back up';
  return <Well contentStyle={styles.cloudStatus}>
    <View style={styles.heading}>
      <Icon3D name="shield" material={conflict || status === 'error' ? 'orange' : 'green'} size={22} flat />
      <View style={styles.flex}>
        <Label localize size={10}>CLOUD BACKUP</Label>
        <ValueSm localize size={13} ink={conflict || status === 'error' ? 'warn' : 'primary'} accessibilityLiveRegion="polite">{label}</ValueSm>
      </View>
    </View>
    {!!savedDate && <Caption localize size={11}><GameLocalizedMessage2 message={"Last backup: {{v1}}"} values={{v1: (savedDate.toLocaleString('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}} /></Caption>}
    {(conflict || status === 'error') && <Caption localize size={11}>Your device progress is kept.</Caption>}
  </Well>;
});

const styles = StyleSheet.create({
  overview: { gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexGrow: 1, flexBasis: '46%', minWidth: 130 },
  statContent: { minHeight: 76, padding: 12, gap: 8, justifyContent: 'center' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  badge: { flexGrow: 1, flexBasis: '46%', minWidth: 140 },
  badgeContent: { padding: 10, gap: 10, minHeight: 84 },
  flex: { flex: 1, minWidth: 0 },
  accountBody: { gap: 14 },
  accountField: { gap: 5 },
  accountGridField: { flexGrow: 1, flexBasis: '46%', minWidth: 128, gap: 5 },
  cloudStatus: { padding: 12, gap: 8 },
});
