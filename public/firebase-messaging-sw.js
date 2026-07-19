importScripts("https://www.gstatic.com/firebasejs/11.8.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.8.1/firebase-messaging-compat.js");

let messaging = null;

self.addEventListener("message", (event) => {
  if (event.data?.type !== "rfg-firebase-config" || !event.data.config || messaging) return;
  firebase.initializeApp(event.data.config);
  messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const notification = payload.notification ?? {};
    self.registration.showNotification(notification.title ?? "RFG AI Chart Scanner", {
      body: notification.body ?? "You have a new update.",
      icon: "/favicon.ico",
      data: payload.data ?? {},
    });
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data?.url ?? "/"));
});