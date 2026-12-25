import { createApp } from "vue";
import { connect } from "office-app-sdk";
import App from "./App.vue";
import "./board.css";

void connect().then((app) => createApp(App, { app }).mount("#app"));
