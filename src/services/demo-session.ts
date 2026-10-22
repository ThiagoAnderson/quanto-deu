import AsyncStorage from "@react-native-async-storage/async-storage";

const DEMO_SESSION_KEY = "quanto-deu:demo-session:v1";

export async function getDemoSession() {
  return (await AsyncStorage.getItem(DEMO_SESSION_KEY)) === "1";
}

export async function setDemoSession(enabled: boolean) {
  if (enabled) await AsyncStorage.setItem(DEMO_SESSION_KEY, "1");
  else await AsyncStorage.removeItem(DEMO_SESSION_KEY);
}
