import { Link, Stack } from "expo-router";
import { Text, TouchableOpacity, View } from "react-native";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Oops!" }} />
      <View className="items-center justify-center flex-1 p-5 bg-slate-50">
        <Text className="text-2xl font-bold text-slate-900">
          This screen doesn't exist.
        </Text>

        <Link href="/" asChild>
          <TouchableOpacity className="py-4 mt-4">
            <Text className="text-base font-medium text-blue-500">
              Go to home screen!
            </Text>
          </TouchableOpacity>
        </Link>
      </View>
    </>
  );
}
