// app/index.tsx
import { router } from "expo-router";
import { Cloud } from "lucide-react-native";
import { Text, TouchableOpacity, View } from "react-native";

export default function IndexScreen() {
  return (
    <View className="items-center justify-center flex-1 px-6 bg-slate-900">
      <View className="items-center justify-center w-24 h-24 mb-8 rounded-3xl bg-blue-500/20">
        <Cloud size={48} color="#3b82f6" />
      </View>

      <Text className="mb-2 text-4xl font-bold text-center text-white">
        CommOS Drive
      </Text>
      <Text className="mb-12 text-base text-center text-slate-400">
        Your unlimited, local-first virtual file system.
      </Text>

      <TouchableOpacity
        onPress={() => router.replace("/(tabs)/files")}
        className="w-full py-4 bg-blue-500 rounded-2xl"
      >
        <Text className="text-lg font-bold text-center text-white">
          Enter Vault
        </Text>
      </TouchableOpacity>
    </View>
  );
}
