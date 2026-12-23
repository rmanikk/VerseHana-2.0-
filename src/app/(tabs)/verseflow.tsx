import Feed from "@/components/flows/Feed";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Colors, Radius } from "@/constants/theme";

const colors = Colors.dark;
const INTRO_KEY = "verseflow_intro_seen";

export default function VerseFlowScreen() {
  const [introSeen, setIntroSeen] = useState<boolean | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(INTRO_KEY)
      .then((value) => setIntroSeen(value === "true"))
      .catch(() => setIntroSeen(false));
  }, []);

  const finishIntroduction = async () => {
    try {
      await AsyncStorage.setItem(INTRO_KEY, "true");
    } catch {
      // Continue to VerseFlow even if local storage fails.
    }

    setIntroSeen(true);
  };

  if (introSeen === null) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loading}>
          <Ionicons name="musical-notes" size={28} color={colors.primary} />
          <Text style={styles.loadingText}>Loading VerseFlow...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!introSeen) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
        <View style={styles.introContainer}>
          <LinearGradient
            colors={["#164E50", "#0B292D", "#07191B"]}
            style={styles.introArtwork}
          >
            <View style={[styles.orbit, styles.orbitOne]} />
            <View style={[styles.orbit, styles.orbitTwo]} />
            <View style={styles.musicIcon}>
              <Ionicons name="musical-notes" size={54} color={colors.primary} />
            </View>

            <Text style={styles.artworkLabel}>VERSEHANA PRESENTS</Text>
            <Text style={styles.artworkTitle}>VerseFlow</Text>
          </LinearGradient>

          <View style={styles.introContent}>
            <Text style={styles.introTitle}>
              Discover music. Feel every verse.
            </Text>

            <Text style={styles.introDescription}>
              Explore music moments selected and visually created with AI,
              featuring synchronized lyrics and trending music discoveries.
            </Text>

            <View style={styles.featureRow}>
              <Ionicons
                name="sparkles-outline"
                size={21}
                color={colors.primary}
              />
              <Text style={styles.featureText}>
                AI-curated music experiences
              </Text>
            </View>

            <View style={styles.featureRow}>
              <Ionicons
                name="musical-note-outline"
                size={21}
                color={colors.primary}
              />
              <Text style={styles.featureText}>
                Discover Global, Nepali and Hindi music
              </Text>
            </View>

            <View style={styles.featureRow}>
              <Ionicons
                name="chatbubble-ellipses-outline"
                size={21}
                color={colors.primary}
              />
              <Text style={styles.featureText}>
                Request your favourite music moments
              </Text>
            </View>

            <Text style={styles.disclaimer}>
              Music and visual content are AI-curated or AI-generated where
              applicable. Publication depends on content availability,
              permissions and required review.
            </Text>

            <Pressable
              style={styles.exploreButton}
              onPress={finishIntroduction}
            >
              <Text style={styles.exploreButtonText}>Explore VerseFlow</Text>
              <Ionicons name="arrow-forward" size={19} color="#07191B" />
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return <Feed />;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },

  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },

  loadingText: {
    color: colors.textSecondary,
    fontSize: 13,
  },

  introContainer: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 16,
    justifyContent: "center",
  },

  introArtwork: {
    height: 225,
    borderRadius: Radius.xl,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 28,
  },

  orbit: {
    position: "absolute",
    borderWidth: 1,
    borderColor: "rgba(53,201,188,0.18)",
    borderRadius: 999,
  },

  orbitOne: {
    width: 230,
    height: 230,
  },

  orbitTwo: {
    width: 175,
    height: 175,
  },

  musicIcon: {
    marginBottom: 12,
  },

  artworkLabel: {
    color: "#A3B8B8",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 3,
  },

  artworkTitle: {
    color: "#F2FAF9",
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -1,
    marginTop: 5,
  },

  introContent: {
    gap: 15,
  },

  introTitle: {
    color: colors.text,
    fontSize: 25,
    lineHeight: 32,
    fontWeight: "800",
    letterSpacing: -0.7,
  },

  introDescription: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 22,
  },

  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  featureText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
  },

  disclaimer: {
    color: colors.textMuted,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 3,
  },

  exploreButton: {
    height: 52,
    backgroundColor: colors.primary,
    borderRadius: Radius.lg,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 10,
    marginTop: 5,
  },

  exploreButtonText: {
    color: "#07191B",
    fontSize: 14,
    fontWeight: "800",
  },
});
