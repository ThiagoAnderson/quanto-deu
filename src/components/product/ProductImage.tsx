import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { colors } from "../../theme/colors";

const CATEGORY_ICON: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = {
  Alimentos: "food-apple-outline",
  Limpeza: "spray-bottle",
  Higiene: "shower-head",
  Bebidas: "cup-outline",
};

export function ProductImage({
  uri,
  category,
  size = 44,
}: {
  uri?: string | null;
  category?: string | null;
  size?: number;
}) {
  const iconName = (category && CATEGORY_ICON[category]) || "basket-outline";
  const radius = size * 0.28;

  if (uri) {
    return <Image source={{ uri }} style={[styles.image, { width: size, height: size, borderRadius: radius }]} contentFit="cover" transition={120} />;
  }
  return (
    <View style={[styles.placeholder, { width: size, height: size, borderRadius: radius }]}>
      <MaterialCommunityIcons name={iconName} size={size * 0.5} color={colors.muted} />
    </View>
  );
}

const styles = StyleSheet.create({
  image: { backgroundColor: colors.surface2 },
  placeholder: { backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
});
