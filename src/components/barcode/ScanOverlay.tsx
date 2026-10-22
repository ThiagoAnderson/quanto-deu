import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/colors";

/**
 * Camada visual sobre o preview da câmera: moldura de enquadramento +
 * linha de varredura animada. Não tem nenhuma lógica de detecção — isso
 * fica inteiramente em `BarcodeScanner.tsx` (câmera real via expo-camera).
 */
export function ScanOverlay({ hint }: { hint?: string }) {
  const translateY = useRef(new Animated.Value(0)).current;
  const frameSize = 240;
  const frameHeight = 150;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(translateY, { toValue: frameHeight - 4, duration: 1600, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 1600, easing: Easing.linear, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [translateY]);

  return (
    <View style={styles.wrap} pointerEvents="none">
      <View style={styles.dim} />
      <View style={styles.frameRow}>
        <View style={styles.dim} />
        <View style={[styles.frame, { width: frameSize, height: frameHeight }]}>
          <View style={[styles.corner, styles.cornerTL]} />
          <View style={[styles.corner, styles.cornerTR]} />
          <View style={[styles.corner, styles.cornerBL]} />
          <View style={[styles.corner, styles.cornerBR]} />
          <Animated.View style={[styles.scanLine, { width: frameSize - 8, transform: [{ translateY }] }]} />
        </View>
        <View style={styles.dim} />
      </View>
      <View style={styles.dim}>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { ...StyleSheet.absoluteFillObject, justifyContent: "center" },
  dim: { flex: 1, backgroundColor: "rgba(6,23,17,0.55)" },
  frameRow: { flexDirection: "row" },
  frame: { backgroundColor: "transparent" },
  corner: { position: "absolute", width: 26, height: 26, borderColor: colors.green, borderWidth: 3 },
  cornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 8 },
  cornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 8 },
  cornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 8 },
  cornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 8 },
  scanLine: { position: "absolute", left: 4, height: 2, backgroundColor: colors.green, shadowColor: colors.green, shadowOpacity: 0.9, shadowRadius: 6 },
  hint: { color: "#fff", fontSize: 12, textAlign: "center", marginTop: 14, fontWeight: "600" },
});
