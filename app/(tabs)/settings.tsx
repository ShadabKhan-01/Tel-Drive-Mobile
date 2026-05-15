import { router, useFocusEffect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { LogOut } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SettingsScreen() {
  const [botToken, setBotToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    loadCredentials();
  }, []);

  const loadCredentials = async () => {
    const storedToken = await SecureStore.getItemAsync("telegram_bot_token");
    const storedChatId = await SecureStore.getItemAsync("telegram_chat_id");
    if (storedToken) setBotToken(storedToken);
    if (storedChatId) setChatId(storedChatId);
  };

  const handleSave = async () => {
    // 1. Validation: Ensure both fields are filled
    if (!botToken.trim() || !chatId.trim()) {
      Alert.alert(
        "Setup Incomplete",
        "Please enter both your Bot Token and Channel ID to secure the vault.",
      );
      return;
    }

    setIsSaving(true);
    try {
      // 2. Encrypt and save keys
      await SecureStore.setItemAsync("telegram_bot_token", botToken.trim());
      await SecureStore.setItemAsync("telegram_chat_id", chatId.trim());

      // 3. Success Alert with Redirect Callback
      Alert.alert(
        "Credentials Secured",
        "Your vault is now connected to Telegram.",
        [
          {
            text: "Open Vault",
            onPress: () => router.replace("/(tabs)/files"), // Redirect happens here
          },
        ],
      );
    } catch (error) {
      Alert.alert(
        "Security Error",
        "Failed to encrypt credentials. Please check device permissions.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  // NEW FUNCTION: Wipes the keys and boots you out
  const handleDisconnect = async () => {
    Alert.alert(
      "Disconnect Vault",
      "Are you sure? You will need to re-enter your API keys to see your files.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Disconnect",
          style: "destructive",
          onPress: async () => {
            await SecureStore.deleteItemAsync("telegram_bot_token");
            await SecureStore.deleteItemAsync("telegram_chat_id");
            setBotToken("");
            setChatId("");
            router.replace("/"); // Send back to welcome screen
          },
        },
      ],
    );
  };

  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        router.navigate("/(tabs)/files");
        return true;
      };
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        onBackPress,
      );
      return () => subscription.remove();
    }, []),
  );

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 px-4 bg-slate-900"
    >
      <Text className="mb-6 text-3xl font-bold text-white mt-2">Settings</Text>

      <View className="p-5 border rounded-2xl bg-white/5 border-white/10 mb-6">
        <Text className="mb-3 text-xs font-bold tracking-wider text-slate-400 uppercase">
          Telegram Connection
        </Text>

        <TextInput
          placeholder="Bot Token (e.g. 123456:ABC-DEF)"
          className="p-4 mb-3 border text-white rounded-xl bg-slate-900/50 border-white/10"
          placeholderTextColor="#64748b"
          value={botToken}
          onChangeText={setBotToken}
          secureTextEntry={true}
        />
        <TextInput
          placeholder="Private Channel ID (e.g. -100...)"
          className="p-4 mb-5 border text-white rounded-xl bg-slate-900/50 border-white/10"
          placeholderTextColor="#64748b"
          value={chatId}
          onChangeText={setChatId}
        />

        <TouchableOpacity
          onPress={handleSave}
          className="py-4 bg-blue-500 rounded-xl items-center"
          disabled={isSaving}
        >
          {isSaving ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text className="text-base font-bold text-white">
              Save Credentials
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* NEW DISCONNECT BUTTON */}
      <TouchableOpacity
        onPress={handleDisconnect}
        className="flex-row justify-center items-center py-4 border rounded-xl border-red-500/30 bg-red-500/10"
      >
        <LogOut size={20} color="#ef4444" className="mr-2" />
        <Text className="text-base font-bold text-red-500">
          Disconnect Vault
        </Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}
