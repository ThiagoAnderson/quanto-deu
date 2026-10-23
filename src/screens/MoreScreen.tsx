import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";
import { useSession } from "../hooks/useSession";
import { Alert } from "../lib/alert";

export function MoreScreen() {
  const router = useRouter();
  const { displayName, endSession } = useSession();
  const [busy, setBusy] = useState(false);

  const logout = async () => {
    if (busy) return;

    setBusy(true);

    try {
      router.replace("/login");
      await endSession();
    } catch {
      Alert.alert("Não foi possível sair", "Tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView
      style={styles.safe}
      edges={["top", "left", "right"]}
    >
      <View style={styles.content}>
        <Text style={styles.title}>Mais</Text>

        <View style={styles.profile}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {displayName.trim().charAt(0).toUpperCase() || "V"}
            </Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{displayName}</Text>
            <Text style={styles.muted}>Quanto Deu?</Text>
          </View>
        </View>

        <Menu
          icon="history"
          label="Histórico"
          onPress={() => router.push("/historico")}
        />

        <Menu
          icon="chart-box-outline"
          label="Estatísticas"
          onPress={() => router.push("/estatisticas")}
        />

        <Menu
          icon="tag-outline"
          label="Meus produtos"
          onPress={() => router.push("/(tabs)/produtos")}
        />

        <View style={styles.divider} />

        <Menu
          icon="logout"
          label={busy ? "Saindo..." : "Sair da conta"}
          danger
          onPress={() => void logout()}
        />

        <Text style={styles.footer}>
          Quanto Deu? • Controle, compare e economize.
        </Text>
      </View>
    </SafeAreaView>
  );
}

function Menu({
  icon,
  label,
  onPress,
  danger,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={styles.menu}
      accessibilityRole="button"
    >
      <View style={[styles.menuIcon, danger && styles.menuIconDanger]}>
        <MaterialCommunityIcons
          name={icon}
          size={18}
          color={danger ? colors.error : colors.green}
        />
      </View>

      <Text
        style={[
          styles.menuText,
          danger && { color: colors.error },
        ]}
      >
        {label}
      </Text>

      <MaterialCommunityIcons
        name="chevron-right"
        size={19}
        color={colors.muted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },

  content: {
    paddingHorizontal: 18,
    paddingTop: 12,
  },

  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900",
    marginBottom: 18,
  },

  profile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 15,
    borderRadius: 17,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 18,
  },

  avatar: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: colors.greenDark,
    alignItems: "center",
    justifyContent: "center",
  },

  avatarText: {
    color: colors.green,
    fontSize: 20,
    fontWeight: "900",
  },

  name: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
  },

  muted: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 3,
  },

  menu: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },

  menuIcon: {
    width: 35,
    height: 35,
    borderRadius: 11,
    backgroundColor: colors.greenDark,
    alignItems: "center",
    justifyContent: "center",
  },

  menuIconDanger: {
    backgroundColor: "#321B1A",
  },

  menuText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },

  divider: {
    height: 14,
  },

  footer: {
    color: colors.muted,
    fontSize: 10,
    lineHeight: 15,
    textAlign: "center",
    marginTop: 30,
    paddingHorizontal: 20,
  },
});