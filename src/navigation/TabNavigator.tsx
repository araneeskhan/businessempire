import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DashboardScreen from '../screens/DashboardScreen';
import EmpireScreen    from '../screens/EmpireScreen';
import PortfolioScreen from '../screens/PortfolioScreen';
import HQScreen        from '../screens/HQScreen';
import CrimeScreen     from '../screens/CrimeScreen';
import ArmyScreen      from '../screens/ArmyScreen';
import LegalScreen     from '../screens/LegalScreen';
import { TabBar3D, TAB_BAR_TOTAL_H, TAB_BAR_MIN_BOTTOM_PADDING } from './TabBar3D';
import { Screen3D } from '../components/ui3d';
import { guardScreen } from '../components/ErrorBoundary';

const Tab = createBottomTabNavigator();

/**
 * Every tab is wrapped in its own error boundary, built HERE at module scope so
 * each guarded component keeps a stable identity — constructing them inside
 * render would remount the screen on every parent render.
 *
 * Per-tab rather than only at the root because the blast radius is the whole
 * point: a crash in Crime should cost Crime. The navigator and the tab bar stay
 * mounted, so the player switches tab and keeps playing instead of losing the
 * whole session to one bad screen.
 */
const S = {
  Dashboard: guardScreen('Dashboard', DashboardScreen),
  Empire:    guardScreen('Empire',    EmpireScreen),
  Portfolio: guardScreen('Portfolio', PortfolioScreen),
  HQ:        guardScreen('HQ',        HQScreen),
  Crime:     guardScreen('Crime',     CrimeScreen),
  Army:      guardScreen('Army',      ArmyScreen),
  Legal:     guardScreen('Legal',     LegalScreen),
};

/**
 * Scenes render transparent on top of a single shared Screen3D canvas, so the
 * background gradient and vignette don't re-mount (and re-animate) on every tab
 * change. Screens therefore must NOT wrap themselves in another Screen3D.
 */
export default function TabNavigator() {
  const insets = useSafeAreaInsets();
  const bottomClearance = TAB_BAR_TOTAL_H + Math.max(insets.bottom, TAB_BAR_MIN_BOTTOM_PADDING) + 6;

  return (
    <Screen3D edges={[]} contentStyle={{ flex: 1 }}>
      <Tab.Navigator
        detachInactiveScreens={true}
        tabBar={props => <TabBar3D {...props} />}
        screenOptions={{
          headerShown: false,
          // No cross-fade on tab change — it delays the new screen appearing.
          animation: 'none',
          freezeOnBlur: true,
          sceneStyle: {
            backgroundColor: 'rgba(0,0,0,0)',
            // The floating bar includes its safe-area padding, not just its face.
            paddingBottom: bottomClearance,
          },
        }}
      >
        <Tab.Screen name="Dashboard" component={S.Dashboard} />
        <Tab.Screen name="Empire"    component={S.Empire}    />
        <Tab.Screen name="Portfolio" component={S.Portfolio} />
        <Tab.Screen name="HQ"        component={S.HQ}        />
        <Tab.Screen name="Crime"     component={S.Crime}     />
        <Tab.Screen name="Army"      component={S.Army}      />
        <Tab.Screen name="Legal"     component={S.Legal}     />
      </Tab.Navigator>
    </Screen3D>
  );
}
