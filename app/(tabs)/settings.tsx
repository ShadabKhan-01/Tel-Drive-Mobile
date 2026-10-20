import { Directory, File, Paths } from "expo-file-system";
import { router, useFocusEffect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import {
  CheckCircle,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  Info,
  LogOut,
  Radio,
  RefreshCw,
  Server,
  Sparkles,
  Trash2,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Modal,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getVaultStats } from "../../db/operations";
import {
  DEFAULT_TELEGRAM_API_BASE,
  DetectedChat,
  detectBotChannels,
  normalizeChatId,
  verifyTelegramCredentials,
} from "../../lib/telegram";

export default function SettingsScreen() {
  const [botToken, setBotToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [customApiBase, setCustomApiBase] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);

  // Modals
  const [infoTopic, setInfoTopic] = useState<"token" | "channel" | null>(null);
  const [detectedChannels, setDetectedChannels] = useState<DetectedChat[]>([]);
  const [isChannelPickerVisible, setChannelPickerVisible] = useState(false);

  const [connectionStatus, setConnectionStatus] = useState<{
    botUsername: string;
    chatTitle: string;
  } | null>(null);

  // Storage Stats
  const [vaultStats, setVaultStats] = useState({
    totalFiles: 0,
    totalFolders: 0,
    totalSizeBytes: 0,
  });
  const [cacheSize, setCacheSize] = useState(0);

  useEffect(() => {
    loadSettings();
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadStats();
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

  const calculateCacheSize = (): number => {
    try {
      const items = Paths.cache.list();
      let total = 0;
      for (const item of items) {
        if (item instanceof File && item.exists) {
          total += item.info().size || 0;
        }
      }
      return total;
    } catch {
      return 0;
    }
  };

  const loadStats = async () => {
    try {
      const stats = await getVaultStats();
      setVaultStats(stats);
      setCacheSize(calculateCacheSize());
    } catch (e) {
      console.warn("Failed to load stats:", e);
    }
  };

  const loadSettings = async () => {
    const storedToken = await SecureStore.getItemAsync("telegram_bot_token");
    const storedChatId = await SecureStore.getItemAsync("telegram_chat_id");
    const storedApiBase = await SecureStore.getItemAsync("telegram_api_base");

    if (storedToken) setBotToken(storedToken);
    if (storedChatId) setChatId(storedChatId);
    if (storedApiBase) setCustomApiBase(storedApiBase);

    if (storedToken && storedChatId) {
      verifyTelegramCredentials(storedToken, storedChatId, storedApiBase || undefined)
        .then(setConnectionStatus)
        .catch(() => setConnectionStatus(null));
    }
  };

  const handleAutoDetect = async () => {
    if (!botToken.trim()) {
      Alert.alert(
        "Bot Token Required",
        "Please enter your Bot Token first so we can check your bot's channels.",
      );
      return;
    }

    setIsDetecting(true);
    try {
      const detected = await detectBotChannels(
        botToken.trim(),
        customApiBase.trim() || undefined,
      );

      if (detected.length === 1) {
        const ch = detected[0];
        setChatId(ch.id);
        Alert.alert(
          "✅ Channel Detected!",
          `Found "${ch.title}" (${ch.id}). The Channel ID has been filled in automatically!`,
        );
      } else {
        setDetectedChannels(detected);
        setChannelPickerVisible(true);
      }
    } catch (error: any) {
      Alert.alert("Auto-Detect Channels", error.message || "Failed to detect channels.");
    } finally {
      setIsDetecting(false);
    }
  };

  const handleSelectDetectedChannel = (ch: DetectedChat) => {
    setChatId(ch.id);
    setChannelPickerVisible(false);
    Alert.alert(
      "Selected Channel",
      `Set channel to "${ch.title}" (${ch.id}). Remember to tap 'Verify & Save Credentials'.`,
    );
  };

  const handleChatIdChange = (text: string) => {
    setChatId(normalizeChatId(text));
  };

  const handleSave = async () => {
    const cleanedChatId = normalizeChatId(chatId);
    if (!botToken.trim() || !cleanedChatId.trim()) {
      Alert.alert(
        "Setup Incomplete",
        "Please enter both your Bot Token and Channel ID / @username.",
      );
      return;
    }

    setIsSaving(true);
    try {
      const result = await verifyTelegramCredentials(
        botToken.trim(),
        cleanedChatId.trim(),
        customApiBase.trim() || undefined,
      );

      await SecureStore.setItemAsync("telegram_bot_token", botToken.trim());
      await SecureStore.setItemAsync("telegram_chat_id", cleanedChatId.trim());

      if (customApiBase.trim().length > 0) {
        await SecureStore.setItemAsync(
          "telegram_api_base",
          customApiBase.trim().replace(/\/$/, ""),
        );
      } else {
        await SecureStore.deleteItemAsync("telegram_api_base");
      }

      setConnectionStatus(result);

      Alert.alert(
        "✅ Credentials Verified!",
        `Connected to @${result.botUsername} in "${result.chatTitle}".`,
        [
          {
            text: "Open Vault",
            onPress: () => router.replace("/(tabs)/files"),
          },
          { text: "Stay Here", style: "cancel" },
        ],
      );
    } catch (error: any) {
      Alert.alert(
        "Verification Failed",
        error.message ||
          "Could not connect to Telegram. Please check your token and channel permissions.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearCache = () => {
    Alert.alert(
      "Clear Download Cache",
      "This will remove temporary preview files stored on this phone. Your cloud files in Telegram will NOT be deleted.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: () => {
            try {
              const items = Paths.cache.list();
              for (const item of items) {
                if (item instanceof File && item.exists) {
                  try {
                    item.delete();
                  } catch (_) {}
                }
              }
              setCacheSize(0);
              Alert.alert("Cache Cleared", "Temporary storage has been freed.");
            } catch {
              Alert.alert("Error", "Failed to clear some cache files.");
            }
          },
        },
      ],
    );
  };

  const handleDisconnect = async () => {
    Alert.alert(
      "Disconnect Vault",
      "Are you sure? You will need to re-enter your API keys to access your files.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Disconnect",
          style: "destructive",
          onPress: async () => {
            await SecureStore.deleteItemAsync("telegram_bot_token");
            await SecureStore.deleteItemAsync("telegram_chat_id");
            await SecureStore.deleteItemAsync("telegram_api_base");
            setBotToken("");
            setChatId("");
            setCustomApiBase("");
            setConnectionStatus(null);
            router.replace("/");
          },
        },
      ],
    );
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 px-4 bg-slate-900"
    >
      <ScrollView showsVerticalScrollIndicator={false} className="flex-1 pb-10">
        <Text className="mb-6 text-3xl font-bold text-white mt-2">Settings</Text>

        {/* --- TELEGRAM CREDENTIALS CARD --- */}
        <View className="p-5 border rounded-2xl bg-white/5 border-white/10 mb-6">
          <View className="flex-row items-center justify-between mb-4">
            <Text className="text-xs font-bold tracking-wider text-slate-400 uppercase">
              Telegram Connection
            </Text>
            {connectionStatus && (
              <View className="flex-row items-center bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
                <CheckCircle size={14} color="#10b981" />
                <Text className="ml-1 text-xs text-emerald-400 font-semibold">
                  Verified
                </Text>
              </View>
            )}
          </View>

          {connectionStatus && (
            <View className="mb-4 p-3 rounded-xl bg-slate-800/80 border border-white/5">
              <Text className="text-xs text-slate-400">
                Bot:{" "}
                <Text className="text-white font-semibold">
                  @{connectionStatus.botUsername}
                </Text>
              </Text>
              <Text className="text-xs text-slate-400 mt-1">
                Channel:{" "}
                <Text className="text-white font-semibold">
                  {connectionStatus.chatTitle}
                </Text>
              </Text>
            </View>
          )}

          {/* BOT TOKEN INPUT */}
          <View className="flex-row items-center justify-between mb-1 ml-1">
            <Text className="text-xs text-slate-400">Bot Token</Text>
            <TouchableOpacity
              onPress={() => setInfoTopic("token")}
              className="flex-row items-center py-0.5 px-1.5 rounded-md bg-white/5"
            >
              <Info size={12} color="#60a5fa" />
              <Text className="text-[11px] text-blue-400 font-medium ml-1">What is this?</Text>
            </TouchableOpacity>
          </View>
          <View className="flex-row items-center border rounded-xl bg-slate-900/50 border-white/10 mb-4 px-3">
            <TextInput
              placeholder="e.g. 123456:ABC-DEF..."
              className="flex-1 py-3.5 text-white"
              placeholderTextColor="#64748b"
              value={botToken}
              onChangeText={setBotToken}
              secureTextEntry={!showToken}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              onPress={() => setShowToken(!showToken)}
              className="p-2"
            >
              {showToken ? (
                <EyeOff size={18} color="#94a3b8" />
              ) : (
                <Eye size={18} color="#94a3b8" />
              )}
            </TouchableOpacity>
          </View>

          {/* CHANNEL ID INPUT */}
          <View className="flex-row items-center justify-between mb-1 ml-1">
            <Text className="text-xs text-slate-400">Channel ID or @Username</Text>
            <TouchableOpacity
              onPress={() => setInfoTopic("channel")}
              className="flex-row items-center py-0.5 px-1.5 rounded-md bg-white/5"
            >
              <Info size={12} color="#60a5fa" />
              <Text className="text-[11px] text-blue-400 font-medium ml-1">How to find?</Text>
            </TouchableOpacity>
          </View>
          <TextInput
            placeholder="e.g. -1001234567890 or @my_drive"
            className="p-3.5 mb-2 border text-white rounded-xl bg-slate-900/50 border-white/10"
            placeholderTextColor="#64748b"
            value={chatId}
            onChangeText={handleChatIdChange}
            autoCapitalize="none"
            autoCorrect={false}
          />

          {/* AUTO DETECT BUTTON */}
          <TouchableOpacity
            onPress={handleAutoDetect}
            disabled={isDetecting}
            className="flex-row items-center justify-center py-2.5 px-3 mb-4 rounded-xl bg-blue-500/10 border border-blue-500/30"
          >
            {isDetecting ? (
              <ActivityIndicator size="small" color="#60a5fa" className="mr-2" />
            ) : (
              <Sparkles size={16} color="#60a5fa" className="mr-2" />
            )}
            <Text className="text-blue-400 font-semibold text-xs">
              {isDetecting ? "Detecting Channels..." : "✨ Auto-Detect Channel from Telegram"}
            </Text>
          </TouchableOpacity>

          {/* CUSTOM API BASE URL */}
          <View className="flex-row items-center mb-1 ml-1">
            <Server size={13} color="#94a3b8" className="mr-1" />
            <Text className="text-xs text-slate-400">
              Custom API Base URL (Optional)
            </Text>
          </View>
          <TextInput
            placeholder={`Default: ${DEFAULT_TELEGRAM_API_BASE}`}
            className="p-3.5 mb-5 border text-white rounded-xl bg-slate-900/50 border-white/10 text-xs"
            placeholderTextColor="#64748b"
            value={customApiBase}
            onChangeText={setCustomApiBase}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <TouchableOpacity
            onPress={handleSave}
            className="py-4 bg-blue-500 rounded-xl items-center flex-row justify-center"
            disabled={isSaving}
          >
            {isSaving ? (
              <>
                <ActivityIndicator color="#ffffff" className="mr-2" />
                <Text className="text-base font-bold text-white">
                  Verifying Connection...
                </Text>
              </>
            ) : (
              <Text className="text-base font-bold text-white">
                Verify & Save Credentials
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* --- VAULT & STORAGE STATS CARD --- */}
        <View className="p-5 border rounded-2xl bg-white/5 border-white/10 mb-6">
          <View className="flex-row items-center justify-between mb-4">
            <View className="flex-row items-center">
              <Database size={16} color="#60a5fa" className="mr-2" />
              <Text className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                Vault Storage & Cache
              </Text>
            </View>
            <TouchableOpacity onPress={loadStats}>
              <RefreshCw size={16} color="#64748b" />
            </TouchableOpacity>
          </View>

          <View className="flex-row justify-between py-2 border-b border-white/5">
            <Text className="text-slate-400 text-sm">Indexed Files</Text>
            <Text className="text-white font-semibold text-sm">
              {vaultStats.totalFiles}
            </Text>
          </View>

          <View className="flex-row justify-between py-2 border-b border-white/5">
            <Text className="text-slate-400 text-sm">Indexed Folders</Text>
            <Text className="text-white font-semibold text-sm">
              {vaultStats.totalFolders}
            </Text>
          </View>

          <View className="flex-row justify-between py-2 border-b border-white/5">
            <Text className="text-slate-400 text-sm">Cloud Size</Text>
            <Text className="text-white font-semibold text-sm">
              {formatBytes(vaultStats.totalSizeBytes)}
            </Text>
          </View>

          <View className="flex-row justify-between py-2 border-b border-white/5 mb-4">
            <Text className="text-slate-400 text-sm">Phone Cache</Text>
            <Text className="text-blue-400 font-semibold text-sm">
              {formatBytes(cacheSize)}
            </Text>
          </View>

          <TouchableOpacity
            onPress={handleClearCache}
            className="flex-row justify-center items-center py-3 border rounded-xl border-white/10 bg-white/5"
          >
            <HardDrive size={18} color="#94a3b8" className="mr-2" />
            <Text className="text-sm font-semibold text-slate-300">
              Clear Download Cache
            </Text>
          </TouchableOpacity>
        </View>

        {/* --- DANGER ZONE --- */}
        <TouchableOpacity
          onPress={handleDisconnect}
          className="flex-row justify-center items-center py-4 border rounded-xl border-red-500/30 bg-red-500/10 mb-8"
        >
          <LogOut size={20} color="#ef4444" className="mr-2" />
          <Text className="text-base font-bold text-red-500">
            Disconnect Vault
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* --- MODAL: INFO / HELP DIALOG --- */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={!!infoTopic}
        onRequestClose={() => setInfoTopic(null)}
      >
        <View className="flex-1 bg-black/70 justify-center items-center px-5">
          <View className="w-full bg-slate-900 border border-white/10 rounded-3xl p-6 max-h-[85%]">
            <View className="flex-row items-center justify-between pb-3 mb-3 border-b border-white/10">
              <Text className="text-lg font-bold text-white">
                {infoTopic === "token" ? "🤖 Bot Token Guide" : "📢 Channel ID & Link Guide"}
              </Text>
              <TouchableOpacity
                onPress={() => setInfoTopic(null)}
                className="p-1 rounded-full bg-white/10"
              >
                <X size={20} color="#ffffff" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {infoTopic === "token" ? (
                <>
                  <Text className="text-blue-400 font-bold text-sm mb-1 uppercase tracking-wider">
                    What is it?
                  </Text>
                  <Text className="text-slate-300 text-sm leading-relaxed mb-4">
                    A Bot Token is an encrypted key generated by Telegram that allows Tel Drive to communicate directly with your Telegram account without third-party servers.
                  </Text>

                  <Text className="text-blue-400 font-bold text-sm mb-1 uppercase tracking-wider">
                    Why is it required?
                  </Text>
                  <Text className="text-slate-300 text-sm leading-relaxed mb-4">
                    Tel Drive is 100% private. We don't operate a centralized database or cloud. Your bot acts as your personal storage engine.
                  </Text>

                  <Text className="text-blue-400 font-bold text-sm mb-2 uppercase tracking-wider">
                    How to get your Bot Token:
                  </Text>
                  <View className="bg-white/5 p-4 rounded-2xl border border-white/5 mb-2">
                    <Text className="text-white text-sm mb-2">
                      <Text className="font-bold text-blue-400">1.</Text> Open Telegram and search for{" "}
                      <Text className="font-semibold text-emerald-400">@BotFather</Text> (official verified bot).
                    </Text>
                    <Text className="text-white text-sm mb-2">
                      <Text className="font-bold text-blue-400">2.</Text> Tap Start and send the message{" "}
                      <Text className="font-mono text-amber-300">/newbot</Text>.
                    </Text>
                    <Text className="text-white text-sm mb-2">
                      <Text className="font-bold text-blue-400">3.</Text> Give your bot a display name and a username ending in 'bot' (e.g. <Text className="font-mono text-slate-300">MyTelDriveBot</Text>).
                    </Text>
                    <Text className="text-white text-sm">
                      <Text className="font-bold text-blue-400">4.</Text> BotFather will send you an HTTP API token (e.g. <Text className="font-mono text-slate-300">123456789:ABCdef...</Text>). Copy and paste it here!
                    </Text>
                  </View>
                </>
              ) : (
                <>
                  <Text className="text-blue-400 font-bold text-sm mb-1 uppercase tracking-wider">
                    What is it?
                  </Text>
                  <Text className="text-slate-300 text-sm leading-relaxed mb-4">
                    The identifier of your private or public Telegram channel where your files, documents, and media will be stored.
                  </Text>

                  <Text className="text-blue-400 font-bold text-sm mb-1 uppercase tracking-wider">
                    Why is it required?
                  </Text>
                  <Text className="text-slate-300 text-sm leading-relaxed mb-4">
                    Your bot needs to know which specific channel to upload files to.
                  </Text>

                  <Text className="text-blue-400 font-bold text-sm mb-2 uppercase tracking-wider">
                    How to get it easily:
                  </Text>

                  {/* Method 1: Auto Detect */}
                  <View className="bg-blue-500/10 p-4 rounded-2xl border border-blue-500/20 mb-3">
                    <View className="flex-row items-center mb-1">
                      <Sparkles size={16} color="#60a5fa" className="mr-1.5" />
                      <Text className="text-blue-400 font-bold text-sm">
                        Method 1: ✨ 1-Click Auto-Detect (Recommended)
                      </Text>
                    </View>
                    <Text className="text-slate-300 text-xs leading-relaxed mb-2">
                      1. In Telegram, create a New Channel (Private).
                    </Text>
                    <Text className="text-slate-300 text-xs leading-relaxed mb-2">
                      2. Go to Channel Settings &gt; Administrators &gt; Add your bot as Administrator.
                    </Text>
                    <Text className="text-slate-300 text-xs leading-relaxed mb-2">
                      3. Send any text message (e.g. "hi") in that channel.
                    </Text>
                    <Text className="text-slate-300 text-xs leading-relaxed">
                      4. In Tel Drive, enter your Bot Token and tap the <Text className="font-bold text-blue-400">'✨ Auto-Detect Channel'</Text> button!
                    </Text>
                  </View>

                  {/* Method 2: Public @username or link */}
                  <View className="bg-white/5 p-4 rounded-2xl border border-white/5 mb-3">
                    <Text className="text-white font-bold text-sm mb-1">
                      Method 2: Public @username or Link
                    </Text>
                    <Text className="text-slate-300 text-xs leading-relaxed">
                      If your channel is public, you can simply type your channel's username (e.g. <Text className="font-mono text-emerald-400">@my_drive</Text>) or paste the public link (<Text className="font-mono text-emerald-400">t.me/my_drive</Text>).
                    </Text>
                  </View>

                  {/* Method 3: UserInfoBot */}
                  <View className="bg-white/5 p-4 rounded-2xl border border-white/5 mb-2">
                    <Text className="text-white font-bold text-sm mb-1">
                      Method 3: Forward Message to @userinfobot
                    </Text>
                    <Text className="text-slate-300 text-xs leading-relaxed">
                      Forward any post from your private channel to <Text className="font-semibold text-emerald-400">@userinfobot</Text> on Telegram. It will reply with the numeric ID (starts with <Text className="font-mono text-amber-300">-100...</Text>).
                    </Text>
                  </View>
                </>
              )}
            </ScrollView>

            <TouchableOpacity
              onPress={() => setInfoTopic(null)}
              className="mt-4 py-3 bg-blue-500 rounded-xl items-center"
            >
              <Text className="text-white font-semibold text-sm">Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* --- MODAL: DETECTED CHANNELS PICKER --- */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={isChannelPickerVisible}
        onRequestClose={() => setChannelPickerVisible(false)}
      >
        <TouchableOpacity
          className="flex-1 bg-black/60 justify-end"
          activeOpacity={1}
          onPress={() => setChannelPickerVisible(false)}
        >
          <View
            className="p-6 pb-12 bg-slate-900 border-t border-white/10 rounded-t-3xl max-h-[70%]"
            onStartShouldSetResponder={() => true}
          >
            <View className="flex-row items-center justify-between mb-4">
              <View>
                <Text className="text-lg font-bold text-white">Select Your Channel</Text>
                <Text className="text-xs text-slate-400 mt-0.5">
                  Found {detectedChannels.length} channels connected to this bot
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setChannelPickerVisible(false)}
                className="p-1 rounded-full bg-white/10"
              >
                <X size={20} color="#ffffff" />
              </TouchableOpacity>
            </View>

            <FlatList
              data={detectedChannels}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  onPress={() => handleSelectDetectedChannel(item)}
                  className="flex-row items-center p-4 mb-2.5 rounded-2xl bg-white/5 border border-white/10"
                >
                  <View className="p-3 mr-3 rounded-xl bg-blue-500/20">
                    <Radio size={20} color="#60a5fa" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-base font-semibold text-white">
                      {item.title}
                    </Text>
                    <Text className="text-xs text-slate-400 mt-0.5 font-mono">
                      {item.id} {item.username ? `(@${item.username})` : ""}
                    </Text>
                  </View>
                  <CheckCircle2 size={20} color="#64748b" />
                </TouchableOpacity>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}
