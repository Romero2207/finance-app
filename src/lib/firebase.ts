import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'

export type FirebaseConfig = {
  apiKey: string
  authDomain: string
  projectId: string
  storageBucket: string
  messagingSenderId: string
  appId: string
}

const STORAGE_KEY = 'svodka-firebase-config'

let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null

export function loadFirebaseConfig(): FirebaseConfig | null {
  const fromEnv = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
    appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
  }
  if (fromEnv.apiKey && fromEnv.projectId && fromEnv.appId && fromEnv.authDomain) {
    return fromEnv as FirebaseConfig
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as FirebaseConfig
  } catch {
    return null
  }
}

export function saveFirebaseConfig(cfg: FirebaseConfig) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg))
  app = null
  auth = null
  db = null
}

export function clearFirebaseConfig() {
  localStorage.removeItem(STORAGE_KEY)
  app = null
  auth = null
  db = null
}

export function getFirebase() {
  const cfg = loadFirebaseConfig()
  if (!cfg?.apiKey) return { app: null, auth: null, db: null, configured: false as const }
  if (!app) {
    app = initializeApp(cfg)
    auth = getAuth(app)
    db = getFirestore(app)
  }
  return { app, auth: auth!, db: db!, configured: true as const }
}
