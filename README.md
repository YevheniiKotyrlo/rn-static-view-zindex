# A `position: 'static'` View's `zIndex` stacks nothing

React Native 0.90.0-nightly-20261127-7a2d1d257, from the [React Native reproducer template](https://github.com/react-native-community/reproducer-react-native). `App.tsx` renders two rows, each a red 100x100 View with `zIndex: 1` and `marginRight: -50` followed by a blue 100x100 View, so the two overlap by 50 points:

1. the red View with `position: 'static'`;
2. the red View with `position: 'relative'`.

CSS stacks a flex item whose `z-index` is not `auto` by that `z-index` whatever its `position` (https://drafts.csswg.org/css-flexbox-1/#painting), so both rows show red over blue where the two overlap.

## Steps

By hand, on an Android device:

1. Build and install the release APK: `cd ReproducerApp && yarn install && cd android && ./gradlew assembleRelease && adb install -r app/build/outputs/apk/release/app-release.apk`.
2. Open the app. The `relative` row shows red over blue where the two overlap; the `static` row shows blue over red.

Scripted: `./reproduce.sh`, with one Android device attached (`ANDROID_SERIAL` picks one of several) and node, yarn and a JDK installed, builds and installs the app, takes a screenshot, and reads each row's colour at 25, 75 and 125 points from its left edge, half way down. It exits 1 while the `static` row shows blue where the two overlap and the `relative` row red, 0 once the `static` row shows red there too, and 2 when a step fails. The screenshot lands in `screenshot.png`.
