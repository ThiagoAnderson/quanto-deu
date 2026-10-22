import { Tabs, useRouter, Redirect } from "expo-router";
import { Pressable, Platform, StyleSheet, View, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { colors } from "../../src/theme/colors";
import { useSession } from "../../src/hooks/useSession";

function PlusTabButton() {
  const router = useRouter();

  return (
    <Pressable
      onPress={() => router.push("/novo-produto")}
      style={({ pressed }) => [
        styles.plusButton,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel="Adicionar produto"
    >
      <View style={styles.plusCircle}>
        <MaterialCommunityIcons
          name="plus"
          size={29}
          color={colors.background}
        />
      </View>
    </Pressable>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { hasAccess, loading } = useSession();

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.neon} />
      </View>
    );
  }

  if (!hasAccess) {
    return <Redirect href="/login" />;
  }

  const bottomPadding =
    Platform.OS === "web" ? 10 : Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.neon,
        tabBarInactiveTintColor: "#5A6B62",
        tabBarStyle: {
          height: 61 + bottomPadding,
          paddingTop: 5,
          paddingBottom: bottomPadding,
          backgroundColor: "#0F2A1E",
          borderTopColor: "#1E3D2F",
          borderTopWidth: 1,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "600",
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Início",
          tabBarIcon: ({ color }) => (
            <MaterialCommunityIcons
              name="home-variant"
              size={21}
              color={color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="produtos"
        options={{
          title: "Produtos",
          tabBarIcon: ({ color }) => (
            <MaterialCommunityIcons
              name="tag-outline"
              size={21}
              color={color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="add"
        options={{
          title: "",
          tabBarLabel: "",
          tabBarButton: () => <PlusTabButton />,
        }}
      />

      <Tabs.Screen
        name="comparar"
        options={{
          title: "Comparar",
          tabBarIcon: ({ color }) => (
            <MaterialCommunityIcons
              name="chart-bar"
              size={21}
              color={color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="mais"
        options={{
          title: "Mais",
          tabBarIcon: ({ color }) => (
            <MaterialCommunityIcons
              name="menu"
              size={22}
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },

  plusButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  plusCircle: {
    width: 55,
    height: 55,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.neon,
    borderWidth: 4,
    borderColor: "#0F2A1E",
    marginTop: -22,
    shadowColor: colors.neon,
    shadowOpacity: 0.32,
    shadowRadius: 9,
    shadowOffset: {
      width: 0,
      height: 3,
    },
    elevation: 8,
  },

  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
});