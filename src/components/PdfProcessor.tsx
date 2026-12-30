import { forwardRef, useImperativeHandle, useRef, type ComponentType, type Ref } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

// react-native-webview's published prop types collapse to `never` with this
// React Native version, so describe the few props used here.
interface WebViewHandle {
  injectJavaScript(script: string): void;
}
const WV = WebView as unknown as ComponentType<{
  ref?: Ref<WebViewHandle>;
  originWhitelist: string[];
  source: { html: string; baseUrl: string };
  javaScriptEnabled: boolean;
  onMessage: (e: { nativeEvent: { data: string } }) => void;
}>;
import { PDF_PROCESSOR_HTML, type ProcessorMessage } from "../lib/pdfProcessorHtml";

export interface PdfProcessorHandle {
  run(b64: string): void;
  go(): void;
  cancel(): void;
}

/** Hidden WebView that runs pdf.js. One PDF at a time. */
export const PdfProcessor = forwardRef<PdfProcessorHandle, { onMessage: (m: ProcessorMessage) => void }>(function PdfProcessor({ onMessage }, ref) {
  const web = useRef<WebViewHandle>(null);
  useImperativeHandle(ref, () => ({
    run(b64) {
      web.current?.injectJavaScript(`window.__run(${JSON.stringify(b64)}); true;`);
    },
    go() {
      web.current?.injectJavaScript("window.__go && window.__go(); true;");
    },
    cancel() {
      web.current?.injectJavaScript("window.__cancel && window.__cancel(); true;");
    },
  }));
  return (
    <View style={styles.hidden} pointerEvents="none">
      <WV
        ref={web}
        originWhitelist={["*"]}
        source={{ html: PDF_PROCESSOR_HTML, baseUrl: "https://reader.local/" }}
        javaScriptEnabled
        onMessage={(e) => {
          try {
            onMessage(JSON.parse(e.nativeEvent.data) as ProcessorMessage);
          } catch {
            // ignore malformed messages
          }
        }}
      />
    </View>
  );
});

const styles = StyleSheet.create({ hidden: { position: "absolute", width: 2, height: 2, opacity: 0, left: -10, top: -10 } });
