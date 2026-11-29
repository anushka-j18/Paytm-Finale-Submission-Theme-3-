import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import Dashboard from "./Dashboard.tsx";
import MerchantApp from "./merchant/MerchantApp.tsx";
import CustomerApp from "./customer/CustomerApp.tsx";
import ChatApp from "./chat/ChatApp.tsx";
import "./index.css";

const p = window.location.pathname;
const Page = p.startsWith("/dashboard") ? Dashboard : p.startsWith("/merchant") ? MerchantApp : p.startsWith("/customer") ? CustomerApp : p.startsWith("/classic") ? App : ChatApp;

createRoot(document.getElementById("root")!).render(
  <StrictMode><Page /></StrictMode>,
);
