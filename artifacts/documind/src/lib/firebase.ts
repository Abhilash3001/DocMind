import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCSYKRysGoONXWscj7FKykiQ-bq1A8v8ok",
  authDomain: "raag-d6c8c.firebaseapp.com",
  projectId: "raag-d6c8c",
  storageBucket: "raag-d6c8c.firebasestorage.app",
  messagingSenderId: "836984230735",
  appId: "1:836984230735:web:37ec595591e207a9dd2b3a",
  measurementId: "G-MP9S725R1X"
};

export const app = initializeApp(firebaseConfig);
export const analytics = typeof window !== "undefined" ? getAnalytics(app) : null;
export const db = getFirestore(app);
