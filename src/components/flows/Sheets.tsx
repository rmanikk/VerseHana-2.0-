import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors } from "@/constants/theme";
import { Comment, credits, Flow, flows, message } from "@/services/flows";

const c = Colors.dark;
type Props = {
  flow: Flow;
  mode: "comments" | "request";
  close: () => void;
  count: (n: number) => void;
};
export default function Sheets({ flow, mode, close, count }: Props) {
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const dismiss = () => {
    if (!lock.current) close();
  };
  async function save(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    try {
      await task();
    } catch (e) {
      Alert.alert("Could not save", message(e));
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  return (
    <Modal transparent animationType="slide" onRequestClose={dismiss}>
      <KeyboardAvoidingView
        style={s.overlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Pressable
          style={s.flex}
          accessibilityLabel="Dismiss"
          onPress={dismiss}
        />
        <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          <View style={s.handle} />
          <View style={s.row}>
            <Text style={[s.heading, s.flex]}>
              {mode === "comments"
                ? flow.comments + " comments"
                : "Request a Flow"}
            </Text>
            {saving ? (
              <ActivityIndicator />
            ) : (
              <Pressable
                onPress={dismiss}
                hitSlop={10}
                accessibilityLabel="Close"
              >
                <Ionicons name="close" color="white" size={24} />
              </Pressable>
            )}
          </View>
          {mode === "comments" ? (
            <Comments id={flow.id} count={count} save={save} saving={saving} />
          ) : (
            <Request flow={flow} close={close} save={save} saving={saving} />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

type Mutation = {
  save: (task: () => Promise<void>) => Promise<void>;
  saving: boolean;
};
function Comments({
  id,
  count,
  save,
  saving,
}: Mutation & { id: string; count: Props["count"] }) {
  const [items, setItems] = useState<Comment[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [version, reload] = useState(0);
  const [more, setMore] = useState(false);
  const list = useRef<FlatList<Comment>>(null);
  const update = useRef(count);
  useEffect(() => {
    update.current = count;
  }, [count]);
  useEffect(() => {
    const controller = new AbortController();
    flows
      .comments(id, page, controller.signal)
      .then(({ data, pagination }) => {
        if (controller.signal.aborted) return;
        update.current(pagination.total);
        setItems((old) =>
          page === 1
            ? data
            : [...old, ...data.filter((x) => !old.some((y) => x.id === y.id))],
        );
        setMore(page < pagination.totalPages);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(message(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, page, version]);
  function load(next: number) {
    setLoading(true);
    setError("");
    setPage(next);
    reload((n) => n + 1);
  }
  function refresh() {
    list.current?.scrollToOffset({ offset: 0 });
    load(1);
  }
  function send() {
    if (!text.trim()) return;
    void save(async () => {
      await flows.post(id, text.trim());
      setText("");
      refresh();
    });
  }
  return (
    <>
      <FlatList
        ref={list}
        data={items}
        style={s.flex}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          !loading && !error ? (
            <Text style={s.muted}>Start the conversation.</Text>
          ) : undefined
        }
        ListFooterComponent={
          loading ? (
            <ActivityIndicator color={c.primary} />
          ) : error ? (
            <Pressable onPress={() => load(page)}>
              <Text style={s.button}>{error} · Retry</Text>
            </Pressable>
          ) : more ? (
            <Pressable onPress={() => load(page + 1)}>
              <Text style={s.button}>More comments</Text>
            </Pressable>
          ) : undefined
        }
        renderItem={({ item }) => (
          <View style={s.comment}>
            <View style={s.row}>
              <Text style={[s.name, s.flex]}>{item.displayName}</Text>
              <Text style={s.muted}>
                {new Date(item.createdAt).toLocaleString()}
              </Text>
              {item.mine && (
                <Pressable
                  disabled={saving}
                  accessibilityLabel="Delete comment"
                  hitSlop={8}
                  onPress={() =>
                    Alert.alert("Delete your comment?", undefined, [
                      { text: "Cancel" },
                      {
                        text: "Delete",
                        style: "destructive",
                        onPress: () =>
                          void save(async () => {
                            await flows.remove(id, item.id);
                            refresh();
                          }),
                      },
                    ])
                  }
                >
                  <Ionicons
                    name="trash-outline"
                    color={c.textSecondary}
                    size={17}
                  />
                </Pressable>
              )}
            </View>
            <Text style={s.body}>{item.body}</Text>
          </View>
        )}
      />
      <View style={s.row}>
        <TextInput
          style={[s.input, s.flex, { maxHeight: 112 }]}
          editable={!saving}
          placeholder="Add a comment…"
          placeholderTextColor={c.textSecondary}
          value={text}
          onChangeText={setText}
          multiline
          maxLength={2000}
        />
        <Pressable
          accessibilityLabel="Send comment"
          disabled={saving || !text.trim()}
          onPress={send}
        >
          <Ionicons
            name="send"
            color={text.trim() ? c.primary : c.textMuted}
            size={24}
          />
        </Pressable>
      </View>
    </>
  );
}

function Request({
  flow,
  close,
  save,
  saving,
}: Mutation & Pick<Props, "flow" | "close">) {
  const song = credits(flow);
  const [title, setTitle] = useState(song.title.slice(0, 160));
  const [artist, setArtist] = useState(song.artist.slice(0, 120));
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  function submit() {
    if (
      !title.trim() ||
      !/^https?:\/\/(?:www\.|music\.|m\.)?(?:youtube\.com|youtu\.be)\/\S+/i.test(
        url.trim(),
      )
    ) {
      Alert.alert("Enter a title and a valid YouTube link.");
      return;
    }
    void save(async () => {
      await flows.submit({
        title,
        artist,
        category: flow.category,
        youtubeUrl: url.trim(),
        message: note,
      });
      close();
      Alert.alert("Flow request submitted");
    });
  }
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: 10 }}
    >
      <Text style={s.muted}>
        This Flow is already published. Request another music moment in{" "}
        {flow.category}.
      </Text>
      {(
        [
          ["Song title", title, setTitle, 160],
          ["Artist", artist, setArtist, 120],
          ["YouTube link", url, setUrl, 2048],
          ["Message (optional)", note, setNote, 500],
        ] as const
      ).map(([label, value, change, max]) => (
        <TextInput
          key={label}
          accessibilityLabel={label}
          editable={!saving}
          placeholder={label}
          placeholderTextColor={c.textSecondary}
          value={value}
          onChangeText={change}
          maxLength={max}
          style={s.input}
          autoCapitalize="none"
        />
      ))}
      <Pressable disabled={saving} onPress={submit}>
        <Text style={s.button}>Submit request</Text>
      </Pressable>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "#0007" },
  flex: { flex: 1 },
  sheet: {
    height: "76%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    backgroundColor: c.background,
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 16,
  },
  handle: {
    height: 4,
    width: 42,
    borderRadius: 4,
    backgroundColor: c.textMuted,
    alignSelf: "center",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  heading: { color: c.text, fontWeight: "800", fontSize: 18 },
  name: { color: c.primary, fontWeight: "700" },
  muted: { color: c.textSecondary, fontSize: 12, lineHeight: 18 },
  comment: {
    gap: 6,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
  },
  body: { color: c.text, fontSize: 15, lineHeight: 21 },
  input: {
    backgroundColor: c.backgroundElement,
    borderRadius: 16,
    padding: 13,
    color: c.text,
    fontSize: 15,
  },
  button: {
    padding: 14,
    color: c.primary,
    fontWeight: "700",
    textAlign: "center",
  },
});
