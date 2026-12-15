import DefaultTheme from "vitepress/theme";
import "./custom.css";
import DownloadPage from "../components/DownloadPage.vue";
import Layout from "./Layout.vue";

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    // 注册全局组件
    app.component("DownloadPage", DownloadPage);
  },
};
