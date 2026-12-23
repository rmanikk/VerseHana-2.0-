import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Colors } from "@/constants/theme";
import {
  categories,
  Category,
  credits,
  Flow,
  flows,
  message,
} from "@/services/flows";
import Video from "./Video";
import Sheets from "./Sheets";

const c = Colors.dark;
const visibility = { itemVisiblePercentThreshold: 51 };
export default function Feed() {
  const { flow } = useLocalSearchParams<{ flow?: string }>();
  const [category, select] = useState<Category>("GLOBAL");
  return (
    <Discovery
      key={flow || "feed"}
      flow={flow}
      category={category}
      select={select}
    />
  );
}
function Discovery({
  flow,
  category,
  select,
}: {
  flow?: string;
  category: Category;
  select: (c: Category) => void;
}) {
  const [focused, focus] = useState(false);
  const [foreground, setForeground] = useState(
    AppState.currentState === "active",
  );
  useFocusEffect(
    useCallback(() => {
      focus(true);
      return () => focus(false);
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) =>
      setForeground(s === "active"),
    );
    return () => sub.remove();
  }, []);
  const [linked, setLinked] = useState<Flow>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!flow) return;
    const controller = new AbortController();
    flows
      .one(flow, controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (!categories.includes(data.category))
          throw Error("This Flow is unavailable.");
        select(data.category);
        setLinked(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(message(e));
      });
    return () => controller.abort();
  }, [flow, attempt, select]);
  const pending = flow && linked?.id !== flow;
  return (
    <SafeAreaView style={s.screen}>
      <View style={s.screen}>
        {pending ? (
          <View style={s.center}>
            {error ? (
              <Retry
                error={error}
                retry={() => {
                  setError("");
                  retry((n) => n + 1);
                }}
              />
            ) : (
              <ActivityIndicator />
            )}
          </View>
        ) : (
          <Timeline
            key={flow || category}
            category={category}
            initial={flow ? linked : undefined}
            active={focused && foreground}
          />
        )}
        <View style={s.tabs}>
          {categories.map((cat) => (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: cat === category }}
              key={cat}
              style={[s.tab, category === cat && s.selected]}
              onPress={() => {
                if (flow) router.setParams({ flow: "" });
                select(cat);
              }}
            >
              <Text
                style={[
                  s.small,
                  { color: category === cat ? c.primary : c.text },
                ]}
              >
                {cat}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

function Retry({ error, retry }: { error: string; retry: () => void }) {
  return (
    <View style={s.center}>
      <Text style={s.text}>{error}</Text>
      <Pressable onPress={retry}>
        <Text style={s.button}>Retry</Text>
      </Pressable>
      {error.includes("sign in") && (
        <Pressable onPress={() => router.push("/login")}>
          <Text style={s.button}>Sign in</Text>
        </Pressable>
      )}
    </View>
  );
}

function Timeline({
  category,
  initial,
  active,
}: {
  category: Category;
  initial?: Flow;
  active: boolean;
}) {
  const [items, setItems] = useState<Flow[]>(initial ? [initial] : []);
  const [height, setHeight] = useState(0);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const page = useRef(1);
  const pending = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    if (pending.current || !page.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setError("");
    try {
      const { data, pagination } = await flows.list(
        category,
        page.current,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setItems((prev) => {
        const known = new Set(prev.map((item) => item.id));
        return [
          ...prev,
          ...data.filter(
            (item) => item.category === category && !known.has(item.id),
          ),
        ];
      });
      page.current =
        pagination.page < pagination.totalPages ? pagination.page + 1 : 0;
    } catch (e) {
      if (!controller.signal.aborted) setError(message(e));
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null;
        setLoading(false);
      }
    }
  }, [category]);
  useEffect(() => {
    const timer = setTimeout(load, 150);
    return () => {
      clearTimeout(timer);
      pending.current?.abort();
      pending.current = null;
    };
  }, [load]);
  useEffect(() => {
    if (!loading && !error && index >= items.length - 2 && page.current)
      void load();
  }, [index, items.length, loading, error, load]);
  const changed = useCallback(
    ({
      viewableItems,
    }: {
      viewableItems: readonly { index?: number | null }[];
    }) => {
      setIndex(viewableItems[0]?.index ?? -1);
    },
    [],
  );
  const patch = useCallback(
    (id: string, fields: Partial<Flow>) =>
      setItems((old) =>
        old.map((item) => (item.id === id ? { ...item, ...fields } : item)),
      ),
    [],
  );
  return (
    <View
      style={s.screen}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
    >
      {items.length === 0 ? (
        <View style={s.center}>
          {loading ? (
            <ActivityIndicator color={c.primary} />
          ) : (
            <Retry
              error={error || "No published Flows in " + category + " yet."}
              retry={() => {
                page.current = 1;
                void load();
              }}
            />
          )}
        </View>
      ) : (
        height > 0 && (
          <FlatList
            key={height}
            data={items}
            keyExtractor={(item) => item.id}
            pagingEnabled
            showsVerticalScrollIndicator={false}
            initialNumToRender={2}
            windowSize={3}
            maxToRenderPerBatch={2}
            initialScrollIndex={Math.max(index, 0)}
            getItemLayout={(_, i) => ({
              index: i,
              length: height,
              offset: i * height,
            })}
            viewabilityConfig={visibility}
            onViewableItemsChanged={changed}
            renderItem={({ item, index: i }) => (
              <View style={{ height, backgroundColor: "black" }}>
                <Card
                  flow={item}
                  visible={index === i}
                  active={active}
                  height={height}
                  patch={patch}
                />
              </View>
            )}
          />
        )
      )}
      {items.length > 0 &&
        index === items.length - 1 &&
        (loading || !!error) && (
          <View style={s.banner}>
            {loading ? (
              <ActivityIndicator />
            ) : (
              <Retry error={error} retry={load} />
            )}
          </View>
        )}
    </View>
  );
}

type Patch = (id: string, fields: Partial<Flow>) => void;
function Card({
  flow,
  active,
  height,
  patch,
  visible,
}: {
  visible: boolean;
  flow: Flow;
  active: boolean;
  height: number;
  patch: Patch;
}) {
  const { title, artist } = credits(flow);
  const [sheet, open] = useState<"comments" | "request" | null>(null);
  const busy = useRef(false);
  async function like() {
    if (busy.current) return;
    busy.current = true;
    patch(flow.id, {
      liked: !flow.liked,
      likes: flow.likes + (flow.liked ? -1 : 1),
    });
    try {
      patch(flow.id, (await flows.like(flow.id, !flow.liked)).data);
    } catch (e) {
      patch(flow.id, { liked: flow.liked, likes: flow.likes });
      Alert.alert("Like failed", message(e));
    } finally {
      busy.current = false;
    }
  }
  async function share() {
    try {
      await Share.share({
        message:
          [title, artist].filter(Boolean).join(" — ") +
          "\nmobile:///verseflow?flow=" +
          encodeURIComponent(flow.id),
      });
    } catch (e) {
      Alert.alert("Unable to share", message(e));
    }
  }
  const compact = height < 480;
  return (
    <>
      {visible && <Video flow={flow} active={active && !sheet} />}
      <LinearGradient
        pointerEvents="none"
        colors={["transparent", "#000d"]}
        style={s.fade}
      />
      <View pointerEvents="none" style={s.info}>
        <Text style={[s.small, { color: c.primary }]}>{flow.category}</Text>
        <Text style={s.title} numberOfLines={2}>
          {title}
        </Text>
        {!!artist && (
          <Text style={s.text} numberOfLines={1}>
            {artist}
          </Text>
        )}
        {!!flow.description && !compact && (
          <Text numberOfLines={2} style={s.description}>
            {flow.description}
          </Text>
        )}
      </View>
      <View style={[s.rail, { height: Math.min(370, height - 65) }]}>
        <Action
          compact={compact}
          icon={flow.liked ? "heart" : "heart-outline"}
          label={flow.liked ? "Unlike" : "Like"}
          onPress={like}
          count={flow.likes}
          tint={flow.liked ? "#ff5577" : "white"}
        />
        <Action
          compact={compact}
          icon="chatbubble-ellipses-outline"
          label="Comments"
          onPress={() => open("comments")}
          count={flow.comments}
        />
        <Action
          compact={compact}
          icon="share-social-outline"
          label="Share"
          onPress={share}
        />
        <Action
          compact={compact}
          icon="mic-outline"
          label="Karaoke"
          onPress={() =>
            Alert.alert(
              "Karaoke unavailable",
              "Karaoke isn’t available for " + title + " in this version.",
            )
          }
        />
        <Action
          compact={compact}
          icon="musical-notes-outline"
          label="Request Flow"
          onPress={() => open("request")}
        />
      </View>
      {sheet && (
        <Sheets
          flow={flow}
          mode={sheet}
          close={() => open(null)}
          count={(comments) => patch(flow.id, { comments })}
        />
      )}
    </>
  );
}
function Action({
  icon,
  label,
  onPress,
  count,
  tint = "white",
  compact,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
  count?: number;
  tint?: string;
  compact: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={s.action}
    >
      <Ionicons name={icon} color={tint} size={compact ? 20 : 27} />
      <Text numberOfLines={1} adjustsFontSizeToFit style={s.small}>
        {count ?? label}
      </Text>
    </Pressable>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
  },
  tabs: {
    position: "absolute",
    top: 0,
    alignSelf: "center",
    flexDirection: "row",
    gap: 8,
    paddingVertical: 10,
  },
  tab: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: "#102B2Ddd",
    borderRadius: 30,
    borderWidth: 1,
    borderColor: "transparent",
  },
  selected: { borderColor: c.primary, backgroundColor: c.backgroundSelected },
  small: { color: "white", fontSize: 11, fontWeight: "700" },
  text: { color: c.text, fontSize: 15, fontWeight: "600" },
  title: { fontSize: 23, fontWeight: "800", color: "white" },
  description: { color: "#eee", fontSize: 13, lineHeight: 19 },
  button: { padding: 12, color: c.primary, fontWeight: "700" },
  fade: { position: "absolute", bottom: 0, height: "32%", width: "100%" },
  info: { position: "absolute", bottom: 22, left: 18, right: 94, gap: 5 },
  rail: {
    position: "absolute",
    bottom: 12,
    right: 6,
    width: 82,
    justifyContent: "space-around",
  },
  action: {
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    flex: 1,
    backgroundColor: "#0005",
    borderRadius: 20,
    marginVertical: 2,
  },
  banner: {
    position: "absolute",
    top: 62,
    alignSelf: "center",
    backgroundColor: c.backgroundElement,
    borderRadius: 16,
    padding: 6,
  },
});
