import { View, Text, StyleSheet } from 'react-native';
import { semantic, surface } from '../../theme/tokens';

interface Props {
  count: number;
}

export function TabBadge({ count }: Props) {
  if (count <= 0) return null;
  return (
    <View style={st.badge}>
      <Text style={st.text}>{count > 9 ? '9+' : count}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: -5,
    right: -7,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: semantic.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: surface.bg0,
    zIndex: 10,
  },
  text: {
    fontSize: 8,
    fontWeight: '900',
    color: '#FFFFFF',
    lineHeight: 10,
  },
});
