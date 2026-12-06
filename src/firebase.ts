import { initializeApp } from 'firebase/app';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

export const ADMIN_EMAIL = 'elamanastore57@gmail.com';
export const FIRESTORE_DATABASE_ID = 'ai-studio-69fc1ea4-03ba-4116-8792-0058ca0c022c';

const firebaseConfig = {
  apiKey: 'AIzaSyAcoWVjP8hq621UECFNyltqSrRp40E_yq0',
  authDomain: 'alamana-2f459.firebaseapp.com',
  projectId: 'alamana-2f459',
  storageBucket: 'alamana-2f459.firebasestorage.app',
  messagingSenderId: '642216701002',
  appId: '1:642216701002:web:952e01fd59770c0dc74ab3',
  measurementId: 'G-Z2FNGT0X4X',
};

export const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
        experimentalAutoDetectLongPolling: true,
      },
      FIRESTORE_DATABASE_ID
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          localCache: memoryLocalCache(),
          experimentalAutoDetectLongPolling: true,
        },
        FIRESTORE_DATABASE_ID
      );
    } catch {
      return getFirestore(app, FIRESTORE_DATABASE_ID);
    }
  }
}

export const db: Firestore = createFirestoreInstance();

interface AuthSnapshot {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
  isAnonymous?: boolean | null;
  tenantId?: string | null;
  providerData?: { providerId?: string | null; email?: string | null }[];
}

let currentAuthSnapshot: AuthSnapshot | null = null;

export function setCurrentAuthSnapshot(user: AuthSnapshot | null): void {
  currentAuthSnapshot = user;
}

// Defer Analytics loading until browser is idle so it never slows First Contentful Paint
if (typeof window !== 'undefined') {
  const initAnalyticsDeferred = () => {
    void import('firebase/analytics')
      .then(async ({ getAnalytics, isSupported }) => {
        if (await isSupported()) {
          getAnalytics(app);
        }
      })
      .catch(() => {
        // Ignore analytics blocks (e.g. privacy extensions)
      });
  };

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(initAnalyticsDeferred, { timeout: 2500 });
  } else {
    setTimeout(initAnalyticsDeferred, 1500);
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentAuthSnapshot?.uid,
      email: currentAuthSnapshot?.email,
      emailVerified: currentAuthSnapshot?.emailVerified,
      isAnonymous: currentAuthSnapshot?.isAnonymous,
      tenantId: currentAuthSnapshot?.tenantId,
      providerInfo:
        currentAuthSnapshot?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
