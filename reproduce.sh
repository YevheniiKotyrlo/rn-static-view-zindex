#!/usr/bin/env bash

# Exit 1 while a View with position 'static' and zIndex 1 stays under its later sibling on Android, 0 once it stacks over it, 2 when another step fails.
set -u

package=com.reproducerapp
static_label="static"
relative_label="relative"
# The run's scratch folder, which the exit trap removes.
work=""

fail_step() {
    echo "step failed: $1"
    exit 2
}

# The path as the platform's own programs take it: Git Bash's /c/... becomes C:/... for node on Windows.
native_path() {
    if command -v cygpath > /dev/null; then
        cygpath -m "$1"
    else
        printf '%s\n' "$1"
    fi
}

# Sets the named variable to a device property, without the carriage return adb's shell ends it with.
read_device_property() {
    local value
    value="$(adb shell getprop "$2")" || fail_step "adb shell getprop $2: ${value}"
    printf -v "$1" '%s' "${value//$'\r'/}"
}

dump_window() {
    adb shell uiautomator dump /sdcard/reproducer-window.xml > /dev/null 2>&1
    adb exec-out cat /sdcard/reproducer-window.xml > "$1" 2> /dev/null
    adb shell rm -f /sdcard/reproducer-window.xml
}

# Prints "left,top,right,bottom" of the node whose content-desc is the label, from a `uiautomator dump`.
bounds_of() {
    local hierarchy=$1 label=$2 bounds
    bounds="$(sed -nE "s/.*content-desc=\"${label}\"[^>]*bounds=\"\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]\".*/\1,\2,\3,\4/p" \
        "${hierarchy}")"
    [[ -n "${bounds}" ]] || return 1
    echo "${bounds}"
}

main() {
    local here app
    here="$(cd "$(dirname "$0")" && pwd)"
    app="${here}/ReproducerApp"
    work="$(mktemp -d)"
    trap 'if [[ -n "${work}" ]]; then rm -rf "${work}"; fi' EXIT

    local system node_version java_version
    system="$(uname -sm)"
    node_version="$(node --version 2>&1)" || fail_step "node --version: ${node_version}"
    java_version="$(java -version 2>&1)" || fail_step "java -version: ${java_version}"
    echo "${system}, node ${node_version}, ${java_version%%$'\n'*}"

    local device_state
    device_state="$(adb get-state 2>&1)"
    [[ "${device_state}" == "device" ]] || fail_step "adb get-state: ${device_state}"
    local model release sdk abi
    read_device_property model ro.product.model
    read_device_property release ro.build.version.release
    read_device_property sdk ro.build.version.sdk
    read_device_property abi ro.product.cpu.abi
    echo "device: ${model}, Android ${release} (API ${sdk}), ${abi}"

    local install_output react_native_version
    install_output="$(cd "${app}" && yarn install --frozen-lockfile --non-interactive 2>&1)" ||
        { printf '%s\n' "${install_output}" | tail -n 20; fail_step "yarn install"; }
    react_native_version="$(cd "${app}" && node -p 'require("react-native/package.json").version' 2>&1)" ||
        fail_step "reading react-native's version: ${react_native_version}"
    echo "react-native ${react_native_version}"

    echo "== ./gradlew :app:assembleRelease -PreactNativeArchitectures=${abi}"
    local build_output
    build_output="$(cd "${app}/android" && ./gradlew --no-daemon --console=plain :app:assembleRelease \
        "-PreactNativeArchitectures=${abi}" 2>&1)" ||
        { printf '%s\n' "${build_output}" | tail -n 40; fail_step "the release build"; }

    local apk install_result
    apk="$(native_path "${app}/android/app/build/outputs/apk/release/app-release.apk")"
    install_result="$(adb install -r "${apk}" 2>&1)" || fail_step "adb install: ${install_result}"

    adb shell am force-stop "${package}"
    adb shell am start -W -n "${package}/.MainActivity" > /dev/null || fail_step "starting ${package}"
    local hierarchy="${work}/window.xml" attempt found=0
    for ((attempt = 1; attempt <= 30; attempt += 1)); do
        dump_window "${hierarchy}"
        if grep -qF "content-desc=\"${relative_label}\"" "${hierarchy}"; then
            found=1
            break
        fi
        sleep 1
    done
    [[ "${found}" -eq 1 ]] || fail_step "the app showed no \"${relative_label}\" view"
    sleep 2
    dump_window "${hierarchy}"
    local static_box relative_box
    static_box="$(bounds_of "${hierarchy}" "${static_label}")" || fail_step "no bounds for \"${static_label}\""
    relative_box="$(bounds_of "${hierarchy}" "${relative_label}")" || fail_step "no bounds for \"${relative_label}\""

    local shot="${here}/screenshot.png"
    adb exec-out screencap -p > "${shot}" 2> /dev/null && [[ -s "${shot}" ]] || fail_step "adb exec-out screencap -p"
    echo "screenshot: screenshot.png"

    local check_script shot_file
    check_script="$(native_path "${here}/check-stacking.mjs")"
    shot_file="$(native_path "${shot}")"
    node "${check_script}" "${shot_file}" "${static_box}" "${relative_box}"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
    main "$@"
fi
