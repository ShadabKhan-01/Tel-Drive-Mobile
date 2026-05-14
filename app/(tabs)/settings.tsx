import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SettingsScreen() {
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 px-4 bg-slate-900"
    >
      <Text className="mb-6 text-3xl font-bold text-white">Settings</Text>

      <View className="p-5 border rounded-2xl bg-white/5 border-white/10">
        <Text className="mb-3 text-xs font-bold tracking-wider text-slate-400 uppercase">
          Telegram Connection
        </Text>

        <TextInput
          placeholder="Bot Token (e.g. 123456:ABC-DEF)"
          className="p-4 mb-3 border text-white rounded-xl bg-slate-900/50 border-white/10"
          placeholderTextColor="#64748b"
        />
        <TextInput
          placeholder="Private Channel ID (e.g. -100...)"
          className="p-4 mb-5 border text-white rounded-xl bg-slate-900/50 border-white/10"
          placeholderTextColor="#64748b"
        />

        <TouchableOpacity className="py-4 bg-blue-500 rounded-xl">
          <Text className="text-base font-bold text-center text-white">
            Save Credentials
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
