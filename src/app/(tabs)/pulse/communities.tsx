import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { Colors, Radius, Spacing, Typography } from "@/constants/theme";
import {
  createPulseCommunity,
  getPulseCommunities,
  joinPulseCommunity,
  type PulseCommunity,
} from "../../../services/pulse-service";

const theme = Colors.dark;

export default function CommunitiesScreen() {
  const [communities, setCommunities] = useState<PulseCommunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "public" | "private" | "joined">("all");

  const loadCommunities = useCallback(async () => {
    try {
      const result = await getPulseCommunities();
      setCommunities(result);
    } catch (error) {
      Alert.alert(
        "Couldn't load communities",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadCommunities();
    }, [loadCommunities])
  );

  const handleCreate = async () => {
    if (!name.trim()) {
      Alert.alert("Community name required", "Enter a name first.");
      return;
    }

    if (creating) return;
    setCreating(true);

    try {
      const community = await createPulseCommunity({
        name: name.trim(),
        description: description.trim(),
        visibility,
      });

      setName("");
      setDescription("");
      setVisibility("public");
      setShowCreate(false);
      await loadCommunities();

      router.push({ pathname: "/(tabs)/pulse/community/[communityId]", params: { communityId: community.id } } as unknown as Href);
    } catch (error) {
      Alert.alert(
        "Couldn't create community",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (community: PulseCommunity) => {
    if (joiningId) return;
    setJoiningId(community.id);

    try {
      const result = await joinPulseCommunity(community.id);
      await loadCommunities();

      Alert.alert(
        result.status === "pending" ? "Request sent" : "Joined community",
        result.status === "pending"
          ? "Your request is waiting for approval."
          : `You joined ${community.name}.`
      );
    } catch (error) {
      Alert.alert(
        "Couldn't join",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setJoiningId(null);
    }
  };

  const membershipLabel = (community: PulseCommunity) => {
    if (community.membership_status === "active") return "Joined";
    if (community.membership_status === "pending") return "Request pending";
    return community.visibility === "private" ? "Request to join" : "Join";
  };

  const filteredCommunities = communities.filter((community) => {
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      community.name.toLowerCase().includes(query) ||
      (community.description || "").toLowerCase().includes(query) ||
      community.owner_username.toLowerCase().includes(query);

    const matchesFilter =
      filter === "all" ||
      (filter === "public" && community.visibility === "public") ||
      (filter === "private" && community.visibility === "private") ||
      (filter === "joined" && community.membership_status === "active");

    return matchesSearch && matchesFilter;
  });

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Communities</Text>
        <TouchableOpacity
          onPress={() => setShowCreate((value) => !value)}
          style={styles.iconButton}
        >
          <Ionicons
            name={showCreate ? "close" : "add"}
            size={24}
            color={theme.primary}
          />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {showCreate && (
          <View style={styles.createCard}>
            <Text style={styles.sectionTitle}>Create a community</Text>

            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Community name"
              placeholderTextColor={theme.textMuted}
              maxLength={60}
              style={styles.input}
            />

            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="What is this community about?"
              placeholderTextColor={theme.textMuted}
              maxLength={500}
              multiline
              style={[styles.input, styles.descriptionInput]}
            />

            <Text style={styles.fieldLabel}>VISIBILITY</Text>
            <View style={styles.visibilityRow}>
              {(["public", "private"] as const).map((item) => (
                <TouchableOpacity
                  key={item}
                  onPress={() => setVisibility(item)}
                  style={[
                    styles.visibilityOption,
                    visibility === item && styles.visibilitySelected,
                  ]}
                >
                  <Ionicons
                    name={item === "public" ? "globe-outline" : "lock-closed-outline"}
                    size={17}
                    color={visibility === item ? theme.primary : theme.textMuted}
                  />
                  <Text
                    style={[
                      styles.visibilityText,
                      visibility === item && styles.selectedText,
                    ]}
                  >
                    {item === "public" ? "Public" : "Private"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={styles.primaryButton}
              disabled={creating}
              onPress={handleCreate}
            >
              {creating ? (
                <ActivityIndicator color={theme.background} />
              ) : (
                <Text style={styles.primaryButtonText}>Create community</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.discoveryIntro}>
          <Text style={styles.discoveryTitle}>Find your people.</Text>
          <Text style={styles.subtitle}>
            Discover communities built around the music you love.
          </Text>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search" size={19} color={theme.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search communities..."
            placeholderTextColor={theme.textMuted}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {!!search && (
            <TouchableOpacity onPress={() => setSearch("")}>
              <Ionicons name="close-circle" size={19} color={theme.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {([
            ["all", "All"],
            ["public", "Public"],
            ["private", "Private"],
            ["joined", "Joined"],
          ] as const).map(([value, label]) => (
            <TouchableOpacity
              key={value}
              onPress={() => setFilter(value)}
              style={[
                styles.filterChip,
                filter === value && styles.filterChipActive,
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  filter === value && styles.filterChipTextActive,
                ]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {!loading && (
          <Text style={styles.resultsLabel}>
            {filteredCommunities.length} {filteredCommunities.length === 1 ? "COMMUNITY" : "COMMUNITIES"}
          </Text>
        )}

        {loading ? (
          <ActivityIndicator color={theme.primary} style={styles.loader} />
        ) : filteredCommunities.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons
              name={search || filter !== "all" ? "search-outline" : "people-outline"}
              size={38}
              color={theme.primary}
            />
            <Text style={styles.sectionTitle}>
              {search || filter !== "all" ? "No matches found" : "No communities yet"}
            </Text>
            <Text style={styles.muted}>
              {search || filter !== "all"
                ? "Try another search or choose a different filter."
                : "Create the first community and bring people together."}
            </Text>
            {(search || filter !== "all") && (
              <TouchableOpacity
                onPress={() => {
                  setSearch("");
                  setFilter("all");
                }}
                style={styles.clearFiltersButton}
              >
                <Text style={styles.clearFiltersText}>Clear filters</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          filteredCommunities.map((community) => {
            const active = community.membership_status === "active";
            const pending = community.membership_status === "pending";

            return (
              <View
                key={community.id}
                style={styles.communityCard}
              >
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() =>
                    router.push({ pathname: "/(tabs)/pulse/community/[communityId]", params: { communityId: community.id } } as unknown as Href)
                  }
                >
                <View style={styles.cardTop}>
                  <View style={styles.communityIcon}>
                    <Ionicons name="people" size={22} color={theme.primary} />
                  </View>
                  <View style={styles.communityInfo}>
                    <Text style={styles.communityName}>{community.name}</Text>
                    <Text style={styles.owner}>
                      by {community.owner_username}
                    </Text>
                  </View>
                  <Ionicons
                    name={community.visibility === "private" ? "lock-closed" : "globe-outline"}
                    size={17}
                    color={theme.textMuted}
                  />
                </View>

                {!!community.description && (
                  <Text style={styles.description} numberOfLines={3}>
                    {community.description}
                  </Text>
                )}

                <View style={styles.openCommunityHint}>
                  <Text style={styles.openCommunityText}>View community</Text>
                  <Ionicons name="arrow-forward" size={14} color={theme.primary} />
                </View>
                </TouchableOpacity>

                <View style={styles.cardBottom}>
                  <Text style={styles.memberCount}>
                    {community.member_count} members
                  </Text>

                  {active ? (
                    <Text style={styles.statusText}>Joined</Text>
                  ) : pending ? (
                    <Text style={styles.pendingText}>Request pending</Text>
                  ) : (
                    <TouchableOpacity
                      style={styles.joinButton}
                      disabled={joiningId !== null}
                      onPress={() => handleJoin(community)}
                    >
                      <Text style={styles.joinButtonText}>
                        {joiningId === community.id
                          ? "Please wait..."
                          : membershipLabel(community)}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.three,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.backgroundElement,
  },
  headerTitle: {
    color: theme.text,
    fontSize: Typography.size.lg,
    fontWeight: "800",
  },
  content: { padding: Spacing.three, paddingBottom: 50 },

  discoveryIntro: {
    marginBottom: Spacing.two,
  },
  discoveryTitle: {
    color: theme.text,
    fontSize: 25,
    fontWeight: "900",
    marginBottom: 5,
  },
  subtitle: {
    color: theme.textMuted,
    fontSize: Typography.size.sm,
    marginBottom: Spacing.three,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minHeight: 48,
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    marginTop: Spacing.two,
  },
  searchInput: {
    flex: 1,
    color: theme.text,
    fontSize: Typography.size.sm,
    paddingVertical: Spacing.two,
  },
  filterRow: {
    gap: Spacing.two,
    paddingVertical: Spacing.three,
  },
  filterChip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.backgroundElement,
  },
  filterChipActive: {
    borderColor: theme.primary,
    backgroundColor: theme.backgroundSelected,
  },
  filterChipText: {
    color: theme.textSecondary,
    fontSize: Typography.size.xs,
    fontWeight: "700",
  },
  filterChipTextActive: {
    color: theme.primary,
  },
  resultsLabel: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    marginBottom: Spacing.two,
  },
  clearFiltersButton: {
    marginTop: Spacing.three,
    padding: Spacing.two,
  },
  clearFiltersText: {
    color: theme.primary,
    fontWeight: "800",
  },
  createCard: {
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.lg,
    padding: Spacing.three,
    marginBottom: Spacing.four,
  },
  sectionTitle: {
    color: theme.text,
    fontSize: Typography.size.md,
    fontWeight: "800",
    marginBottom: Spacing.two,
  },
  input: {
    color: theme.text,
    backgroundColor: theme.background,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.three,
    marginTop: Spacing.two,
  },
  descriptionInput: { minHeight: 85, textAlignVertical: "top" },
  fieldLabel: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    fontWeight: "800",
    marginTop: Spacing.three,
  },
  visibilityRow: { flexDirection: "row", gap: Spacing.two, marginTop: Spacing.two },
  visibilityOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: theme.border,
  },
  visibilitySelected: { borderColor: theme.primary, backgroundColor: theme.backgroundSelected },
  visibilityText: { color: theme.textMuted, fontWeight: "700" },
  selectedText: { color: theme.primary },
  primaryButton: {
    backgroundColor: theme.primary,
    padding: Spacing.three,
    borderRadius: Radius.md,
    alignItems: "center",
    marginTop: Spacing.three,
  },
  primaryButtonText: { color: theme.background, fontWeight: "800" },
  loader: { marginTop: 45 },
  empty: { alignItems: "center", padding: 35, gap: 10 },
  muted: { color: theme.textMuted, textAlign: "center" },
  communityCard: {
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.lg,
    padding: Spacing.three,
    marginBottom: Spacing.three,
  },
  cardTop: { flexDirection: "row", alignItems: "center" },
  communityIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: theme.backgroundSelected,
    alignItems: "center",
    justifyContent: "center",
  },
  communityInfo: { flex: 1, marginLeft: Spacing.two },
  communityName: { color: theme.text, fontSize: Typography.size.md, fontWeight: "800" },
  owner: { color: theme.textMuted, fontSize: Typography.size.xs, marginTop: 3 },
  description: { color: theme.textSecondary, marginTop: Spacing.three, lineHeight: 21 },
  openCommunityHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: Spacing.two,
  },
  openCommunityText: {
    color: theme.primary,
    fontSize: Typography.size.xs,
    fontWeight: "700",
  },
  cardBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.three,
  },
  memberCount: { color: theme.textMuted, fontSize: Typography.size.xs },
  statusText: { color: theme.primary, fontWeight: "800" },
  pendingText: { color: theme.textMuted, fontWeight: "700" },
  joinButton: {
    backgroundColor: theme.backgroundSelected,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  joinButtonText: { color: theme.primary, fontWeight: "800" },
});
