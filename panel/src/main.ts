import { createApp } from "vue";
import { connect } from "office-ext-sdk";
import { defineParts, OfficeCursors, OfficePeople } from "office-ext-sdk/parts";
import { OfficeText } from "office-ext-sdk/parts/text";
import App from "./App.vue";
import "./board.css";

defineParts(OfficeCursors, OfficePeople, OfficeText);
void connect().then((app) => createApp(App, { app }).mount("#app"));
