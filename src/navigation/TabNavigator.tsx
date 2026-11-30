import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import DashboardScreen from '../screens/DashboardScreen';
import EmpireScreen    from '../screens/EmpireScreen';
import PortfolioScreen from '../screens/PortfolioScreen';
import HQScreen        from '../screens/HQScreen';
import CrimeScreen     from '../screens/CrimeScreen';
import ArmyScreen      from '../screens/ArmyScreen';
import LegalScreen     from '../screens/LegalScreen';
import AllianceScreen  from '../screens/AllianceScreen';
import { MonetizedTabBar } from './MonetizedTabBar';
import { Screen3D } from '../components/ui3d';
import { guardScreen } from '../components/ErrorBoundary';
import { withHQGate } from '../components/HQGate';
import {useReducedMotion} from '../hooks/useReducedMotion';
import {duration} from '../theme/motion';

const Tab = createBottomTabNavigator();
function DashboardTransition(props:any){
  return <DashboardScreen {...props}/>;
}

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
  Dashboard: guardScreen('Dashboard', DashboardTransition),
  Empire:    guardScreen('Empire',    EmpireScreen),
  Portfolio: guardScreen('Portfolio', PortfolioScreen),
  HQ:        guardScreen('HQ',        HQScreen),
  // HQ-gated tabs: every route in (tab bar, town, notifications, orders) hits the gate.
  Crime:     guardScreen('Crime',     withHQGate('crime', CrimeScreen)),
  Army:      guardScreen('Army',      withHQGate('army', ArmyScreen)),
  Legal:     guardScreen('Legal',     withHQGate('legal', LegalScreen)),
  Alliance:  guardScreen('Alliance',  AllianceScreen),
};

/**
 * Scenes render transparent on top of a single shared Screen3D canvas, so the
 * background gradient and vignette don't re-mount (and re-animate) on every tab
 * change. Screens therefore must NOT wrap themselves in another Screen3D.
 */
export default function TabNavigator() {
  const reduced=useReducedMotion();
  return (
    <Screen3D edges={[]} contentStyle={{ flex: 1 }}>
      <Tab.Navigator
        backBehavior="initialRoute"
        detachInactiveScreens={true}
        tabBar={props => <MonetizedTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          animation: reduced?'none':'fade',
          transitionSpec:{animation:'timing',config:{duration:duration.fast}},
          freezeOnBlur: true,
          sceneStyle: {
            backgroundColor: 'rgba(0,0,0,0)',
            // The tab-bar wrapper reserves navigation and banner space in flow.
            paddingBottom: 0,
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
        <Tab.Screen name="Alliance"  component={S.Alliance}  />
      </Tab.Navigator>
    </Screen3D>
  );
}
