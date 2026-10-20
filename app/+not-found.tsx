import { Link, Stack } from "expo-router";
import { Text, TouchableOpacity, View } from "react-native";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Oops!", headerShown: false }} />
      <View className="items-center justify-center flex-1 p-5 bg-slate-900">
        <Text className="text-2xl font-bold text-white mb-2">
          This screen doesn't exist.
        </Text>
        <Text className="text-sm text-slate-400 text-center mb-6">
          The link you followed may be broken or the screen was removed.
        </Text>

        <Link href="/" asChild>
          <TouchableOpacity className="py-3 px-6 bg-blue-500 rounded-xl">
            <Text className="text-base font-semibold text-white">
              Return to Vault
            </Text>
          </TouchableOpacity>
        </Link>
      </View>
    </>
  );
}
