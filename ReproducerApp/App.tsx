import { StatusBar, StyleSheet, Text, View } from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
      <StackedRows />
    </SafeAreaProvider>
  );
}

// CSS stacks a flex item whose z-index is not auto by that z-index even where its position is static.
function StackedRows() {
  const safeAreaInsets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, { paddingTop: safeAreaInsets.top + 16 }]}>
      <View accessible accessibilityLabel="static" style={styles.row}>
        <View style={[styles.red, { position: 'static', zIndex: 1 }]} />
        <View style={styles.blue} />
      </View>
      <Text style={styles.caption}>position: 'static', zIndex: 1</Text>
      <View accessible accessibilityLabel="relative" style={styles.row}>
        <View style={[styles.red, { position: 'relative', zIndex: 1 }]} />
        <View style={styles.blue} />
      </View>
      <Text style={styles.caption}>position: 'relative', zIndex: 1</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  row: {
    flexDirection: 'row',
    width: 150,
    height: 100,
    marginTop: 24,
  },
  red: {
    width: 100,
    height: 100,
    marginRight: -50,
    backgroundColor: '#ff0000',
  },
  blue: {
    width: 100,
    height: 100,
    backgroundColor: '#0000ff',
  },
  caption: {
    marginTop: 8,
    fontSize: 12,
    color: '#57606a',
  },
});

export default App;
