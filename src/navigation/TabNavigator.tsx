import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import DashboardScreen from '../screens/DashboardScreen';
import EmpireScreen    from '../screens/EmpireScreen';
import PortfolioScreen from '../screens/PortfolioScreen';
import HQScreen        from '../screens/HQScreen';
import CrimeScreen     from '../screens/CrimeScreen';
import ArmyScreen      from '../screens/ArmyScreen';
import LegalScreen     from '../screens/LegalScreen';
import UIKitScreen     from '../screens/UIKitScreen';
import { TabBar3D, TAB_BAR_TOTAL_H } from './TabBar3D';
import { Screen3D } from '../components/ui3d';

const Tab = createBottomTabNavigator();

/**
 * Scenes render transparent on top of a single shared Screen3D canvas, so the
 * background gradient and vignette don't re-mount (and re-animate) on every tab
 * change. Screens therefore must NOT wrap themselves in another Screen3D.
 */
export default function TabNavigator() {
  return (
    <Screen3D edges={[]} contentStyle={{ flex: 1 }}>
      <Tab.Navigator
        tabBar={props => <TabBar3D {...props} />}
        screenOptions={{
          headerShown: false,
          // No cross-fade on tab change — it delays the new screen appearing.
          animation: 'none',
          sceneStyle: {
            backgroundColor: 'rgba(0,0,0,0)',
            paddingBottom: TAB_BAR_TOTAL_H + 6,
          },
        }}
      >
        <Tab.Screen name="Dashboard" component={DashboardScreen} />
        <Tab.Screen name="Empire"    component={EmpireScreen}    />
        <Tab.Screen name="Portfolio" component={PortfolioScreen} />
        <Tab.Screen name="HQ"        component={HQScreen}        />
        <Tab.Screen name="Crime"     component={CrimeScreen}     />
        <Tab.Screen name="Army"      component={ArmyScreen}      />
        <Tab.Screen name="Legal"     component={LegalScreen}     />
        {/* Dev-only gallery for the ui3d skin. Stripped from release builds. */}
        {__DEV__ && <Tab.Screen name="UIKit" component={UIKitScreen} />}
      </Tab.Navigator>
    </Screen3D>
  );
}
