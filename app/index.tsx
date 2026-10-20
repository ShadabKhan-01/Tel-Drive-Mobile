import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { Bot, Cloud, KeySquare, ShieldCheck } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";

// Step content for the carousel
const ONBOARDING_STEPS = [
  {
    icon: <Cloud size={48} color="#3b82f6" />,
    title: "Welcome to Tel Drive",
    description:
      "Your unlimited, local-first virtual file system.\n\nBy continuing, you agree to our terms of service. Your data is stored locally on your device and securely routed through your private Telegram channel.",
  },
  {
    icon: <Bot size={48} color="#10b981" />,
    title: "Step 1: Create a Bot",
    description:
      "1. Open Telegram & search for @BotFather.\n2. Send the command /newbot\n3. Give it a name and username.\n4. Copy the HTTP API Token he gives you.",
  },
  {
    icon: <ShieldCheck size={48} color="#8b5cf6" />,
    title: "Step 2: Private Channel",
    description:
      "1. Create a new Private Channel in Telegram.\n2. Name it 'Tel Drive' (or anything you like).\n3. Go to Channel Settings and add the Bot you just created as an Administrator.",
  },
  {
    icon: <KeySquare size={48} color="#f59e0b" />,
    title: "Step 3: Connect Channel",
    description:
      "Send any message (e.g. 'setup') in your channel.\n\nIn Settings, you can simply tap '✨ Auto-Detect Channel' and the app will detect it automatically! You can also paste your public @username or -100... ID.",
  },
];

export default function IndexScreen() {
  const [isChecking, setIsChecking] = useState(true);
  const [currentStep, setCurrentStep] = useState(0);

  // Instantly check for keys when the app launches
  useEffect(() => {
    const checkKeys = async () => {
      const token = await SecureStore.getItemAsync("telegram_bot_token");
      const chat = await SecureStore.getItemAsync("telegram_chat_id");

      if (token && chat) {
        // Bypass the welcome screen entirely!
        router.replace("/(tabs)/files");
      } else {
        // Show the onboarding carousel
        setIsChecking(false);
      }
    };
    checkKeys();
  }, []);

  const handleNext = () => {
    if (currentStep < ONBOARDING_STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      // Setup finished, send them to settings to paste the keys
      router.replace("/(tabs)/settings");
    }
  };

  if (isChecking) {
    return (
      <View className="items-center justify-center flex-1 bg-slate-900">
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  const stepData = ONBOARDING_STEPS[currentStep];

  return (
    <View className="items-center justify-between flex-1 px-6 py-12 bg-slate-900">
      {/* Top Spacer */}
      <View className="mt-12" />

      {/* Main Content Area */}
      <View className="items-center w-full">
        <View className="items-center justify-center w-24 h-24 mb-8 border rounded-3xl bg-white/5 border-white/10">
          {stepData.icon}
        </View>

        <Text className="mb-4 text-3xl font-bold text-center text-white">
          {stepData.title}
        </Text>
        <Text className="text-base leading-relaxed text-center text-slate-400">
          {stepData.description}
        </Text>
      </View>

      {/* Bottom Controls Area */}
      <View className="w-full pb-8">
        {/* Pagination Dots */}
        <View className="flex-row justify-center mb-8 gap-2">
          {ONBOARDING_STEPS.map((_, index) => (
            <View
              key={index}
              className={`h-2 rounded-full ${index === currentStep ? "w-6 bg-blue-500" : "w-2 bg-slate-700"}`}
            />
          ))}
        </View>

        <TouchableOpacity
          onPress={handleNext}
          className="w-full py-4 bg-blue-500 rounded-2xl"
        >
          <Text className="text-lg font-bold text-center text-white">
            {currentStep === 0
              ? "Agree & Continue"
              : currentStep === ONBOARDING_STEPS.length - 1
                ? "Go to Settings"
                : "Next"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
