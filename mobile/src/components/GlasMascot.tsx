import { useEffect, useRef } from "react";
import { Animated, Platform, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme";

type Props = {
  state?: "idle" | "scanning" | "ready" | "alert112";
  size?: number;
};

/**
 * The ГЛАС beacon. It is deliberately flat: one radio glyph, no glow.
 * The pulse only runs while a photo is actually being analysed.
 */
export function GlasMascot({ state = "idle", size = 44 }: Props) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (state !== "scanning") {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== "web" }),
        Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: Platform.OS !== "web" }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, state]);

  const accent =
    state === "alert112" ? colors.red : state === "ready" ? colors.accentStrong : colors.accent;
  const opacity = state === "scanning"
    ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] })
    : 1;

  return (
    <Animated.View
      accessibilityLabel={state === "alert112" ? "Маскот: обади се на 112" : "ГЛАС: граждански сигнал"}
      style={[styles.wrap, { opacity }]}
    >
      <Ionicons accessible={false} name="radio" size={size} color={accent} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
});
