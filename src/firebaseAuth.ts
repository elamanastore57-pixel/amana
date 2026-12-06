import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { app, setCurrentAuthSnapshot } from './firebase';

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

onAuthStateChanged(auth, (user) => {
  setCurrentAuthSnapshot(user);
});

export { onAuthStateChanged, signInWithPopup, signOut, type User };
