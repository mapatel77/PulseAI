import { Colors } from "@/constants/colors";
import { BrowserPreview } from "@/types";
import * as WebBrowser from "expo-web-browser";
import type { CSSProperties } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type ChatBrowserPreviewProps = {
  browserPreview: BrowserPreview;
  onClose?: () => void;
};

function getDisplayHost(url?: string | null): string {
  if (!url) return "Live browser";
  const match = url.match(/^https?:\/\/([^/]+)/i);
  return match ? match[1].replace(/^www\./i, "") : url;
}

export function ChatBrowserPreview({
  browserPreview,
  onClose,
}: ChatBrowserPreviewProps) {
  return (
    <View style={styles.browserPreview}>
      {/* Card Header */}
      <View style={styles.header}>
        <View style={styles.liveBadge}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>LIVE</Text>
        </View>

        <Text numberOfLines={1} style={styles.hostText}>
          {getDisplayHost(browserPreview.targetUrl)}
        </Text>

        {onClose ? (
          <TouchableOpacity
            activeOpacity={0.7}
            accessibilityLabel="Close browser preview"
            style={styles.closeButton}
            onPress={onClose}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Live Interactive View */}
      <iframe
        src={browserPreview.previewUrl}
        title="Live browser preview"
        allow="clipboard-read; clipboard-write; fullscreen; autoplay"
        style={iframeStyles}
      />

      {/* Open Externally */}
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.openBrowserButton}
        onPress={() => {
          void WebBrowser.openBrowserAsync(browserPreview.previewUrl);
        }}>
        <Text style={styles.openBrowserButtonText}>Open Browser</Text>
      </TouchableOpacity>
    </View>
  );
}

const iframeStyles: CSSProperties = {
  width: "100%",
  height: 240,
  border: "none",
  backgroundColor: Colors.white,
  display: "block",
};

const styles = StyleSheet.create({
  browserPreview: {
    marginTop: 4,
    marginBottom: 12,
    backgroundColor: Colors.browserPreviewBg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 16,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.browserPreviewHeaderBg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: Colors.successLight,
    marginRight: 8,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.success,
    marginRight: 5,
  },
  liveText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
    color: Colors.success,
  },
  hostText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: Colors.iconDark,
  },
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surfaceMuted,
  },
  closeButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: Colors.iconDark,
  },
  openBrowserButton: {
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 12,
    marginBottom: 12,
    marginTop: 10,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.iconDark,
  },
  openBrowserButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: Colors.white,
  },
});
