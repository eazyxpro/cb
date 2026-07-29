import { getApp, getApps, initializeApp } from "firebase/app";
import { getMessaging, getToken, isSupported } from "firebase/messaging";

type PublicEnv = Record<string, string | undefined>;
const env = import.meta.env as PublicEnv;

function firstConfigured(...values: Array<string | undefined>) {
  return values.find((value) => value?.trim())?.trim() ?? "";
}

const firebaseConfig = {
  apiKey: firstConfigured(env.VITE_FIREBASE_API_KEY, env.VITE_FIREBASE_WEB_API_KEY),
  authDomain: firstConfigured(env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: firstConfigured(env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: firstConfigured(env.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: firstConfigured(env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: firstConfigured(env.VITE_FIREBASE_APP_ID),
};

const vapidKey = firstConfigured(
  env.VITE_FIREBASE_VAPID_KEY,
  env.VITE_FIREBASE_WEB_PUSH_VAPID_KEY,
  env.VITE_VAPID_KEY,
);

function hasValidVapidKey(value: string) {
  return /^[A-Za-z0-9_-]{80,}$/.test(value);
}

export function isFirebasePushConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.messagingSenderId &&
    firebaseConfig.appId &&
    hasValidVapidKey(vapidKey),
  );
}

export async function requestFirebasePushToken() {
  if (!isFirebasePushConfigured())
    throw new Error("Browser notifications are not configured for this environment.");
  if (!("Notification" in window) || !("serviceWorker" in navigator))
    throw new Error("This browser does not support notifications.");
  if (!(await isSupported()))
    throw new Error("Firebase Messaging is not supported by this browser.");

  const permission =
    Notification.permission === "default"
      ? await Notification.requestPermission()
      : Notification.permission;
  if (permission !== "granted") throw new Error("Notification permission was not granted.");

  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  await navigator.serviceWorker.ready;
  const worker = registration.active ?? registration.waiting ?? registration.installing;
  worker?.postMessage({ type: "rfg-firebase-config", config: firebaseConfig });

  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  const token = await getToken(getMessaging(app), {
    vapidKey,
    serviceWorkerRegistration: registration,
  });
  if (!token) throw new Error("Firebase did not return a browser notification token.");
  return token;
}
