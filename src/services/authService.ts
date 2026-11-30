import { 
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  sendPasswordResetEmail, 
  updateProfile, 
  signOut, 
  User 
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, googleProvider, db } from '../lib/firebase';
import { ReaderProfile } from '../types';

/**
 * Validates email format with a standard RFC compliant regular expression
 */
export function isValidEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email.trim());
}

/**
 * Maps Firebase Auth error codes to user-friendly messages in French
 */
export function mapAuthError(err: unknown): string {
  if (!err || typeof err !== 'object') {
    return 'Une erreur inattendue est survenue. Veuillez réessayer.';
  }

  const code = (err as { code?: string }).code || '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'Cette adresse e-mail est déjà associée à un compte OZI. Essayez de vous connecter ou utilisez une autre adresse.';
    case 'auth/invalid-email':
      return 'Format d\'adresse e-mail invalide. Exemple : lecteur@domaine.com';
    case 'auth/weak-password':
      return 'Le mot de passe doit comporter au moins 6 caractères.';
    case 'auth/wrong-password':
      return 'Mot de passe incorrect.';
    case 'auth/user-not-found':
      return 'Aucun compte OZI ne correspond à cette adresse e-mail.';
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return 'Identifiants invalides ou compte non encore créé avec mot de passe sur ce projet Firebase. Utilisez « Continuer avec Google » ou créez votre compte via « Créer un compte ».';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return `Ce domaine${host ? ` (${host})` : ''} n'est pas encore autorisé pour la connexion Google dans Firebase Console (Authentication > Settings > Authorized domains).`;
    }
    case 'auth/popup-closed-by-user':
      return 'La fenêtre de connexion Google a été fermée avant la validation.';
    case 'auth/popup-blocked':
      return 'Le navigateur a bloqué la fenêtre de connexion Google. Veuillez autoriser les fenêtres pop-up pour OZI.';
    case 'auth/network-request-failed':
      return 'Connexion réseau impossible. Veuillez vérifier votre connexion Internet.';
    case 'auth/too-many-requests':
      return 'Trop de tentatives infructueuses. Veuillez patienter quelques instants avant de réessayer.';
    case 'auth/user-disabled':
      return 'Ce compte a été suspendu par l\'équipe de modération.';
    case 'auth/operation-not-allowed':
      return 'La connexion par e-mail et mot de passe n\'est pas encore activée dans la console Firebase (Authentication > Sign-in method > Adresse e-mail/Mot de passe > Activer).';
    default: {
      const message = (err as { message?: string }).message;
      return message || 'Une erreur est survenue lors de l\'authentification.';
    }
  }
}

// Tracks pseudonym/photo chosen during an active email signup so onAuthStateChanged
// cannot overwrite /users/{uid} with default email-derived values before signup finishes.
const pendingSignupProfiles = new Map<string, { displayName: string; photoURL: string }>();

/**
 * Fetches existing reader profile from Firestore /users/{uid} or creates it on first login
 */
export async function fetchOrCreateReaderProfile(
  user: User,
  fallbackDisplayName?: string,
  initialPhotoURL?: string
): Promise<ReaderProfile> {
  const userRef = doc(db, 'users', user.uid);
  const now = new Date().toISOString();
  const pendingSignup = user.email ? pendingSignupProfiles.get(user.email.toLowerCase()) : undefined;
  const preferredDisplayName = fallbackDisplayName?.trim() || pendingSignup?.displayName || '';
  const preferredPhotoURL = initialPhotoURL?.trim() || pendingSignup?.photoURL || '';
  const cleanDisplayName = preferredDisplayName || user.displayName || user.email?.split('@')[0] || 'Lecteur OZI';
  const cleanEmail = user.email || '';
  const cleanPhotoURL = preferredPhotoURL || user.photoURL || '';

  try {
    const userSnap = await getDoc(userRef);

    if (userSnap.exists()) {
      const data = userSnap.data();
      const resolvedDisplayName = preferredDisplayName || data.displayName || cleanDisplayName;
      const resolvedPhotoURL = preferredPhotoURL || data.photoURL || cleanPhotoURL;
      const profile: ReaderProfile = {
        uid: user.uid,
        displayName: resolvedDisplayName,
        email: data.email || cleanEmail,
        photoURL: resolvedPhotoURL,
        role: 'reader',
        createdAt: data.createdAt || now,
        updatedAt: now,
        bio: data.bio || ''
      };

      const updatePayload: Record<string, string> = { updatedAt: now };
      if (preferredDisplayName && data.displayName !== preferredDisplayName) {
        updatePayload.displayName = preferredDisplayName;
      }
      if (preferredPhotoURL && data.photoURL !== preferredPhotoURL) {
        updatePayload.photoURL = preferredPhotoURL;
      }

      try {
        await updateDoc(userRef, updatePayload);
      } catch (updErr) {
        console.warn('Reader profile timestamp update notice:', updErr);
      }

      return profile;
    }
  } catch (readErr) {
    console.warn('Reader profile fetch notice:', readErr);
  }

  // Create new profile document for first-time reader
  const newProfile: ReaderProfile = {
    uid: user.uid,
    displayName: cleanDisplayName,
    email: cleanEmail,
    photoURL: cleanPhotoURL,
    role: 'reader',
    createdAt: now,
    updatedAt: now,
    bio: ''
  };

  try {
    await setDoc(userRef, newProfile);
  } catch (writeErr) {
    console.warn('Reader profile setDoc notice:', writeErr);
  }

  return newProfile;
}

/**
 * Signs in with Google Popup
 */
export async function signInReaderWithGoogle(): Promise<{ success: boolean; profile?: ReaderProfile; error?: string }> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const profile = await fetchOrCreateReaderProfile(result.user);
    return { success: true, profile };
  } catch (err) {
    return { success: false, error: mapAuthError(err) };
  }
}

/**
 * Signs in with Email and Password
 */
export async function signInReaderWithEmail(email: string, pass: string): Promise<{ success: boolean; profile?: ReaderProfile; error?: string }> {
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    return { success: false, error: 'Veuillez renseigner votre adresse e-mail.' };
  }
  if (!isValidEmail(cleanEmail)) {
    return { success: false, error: 'Format d\'adresse e-mail invalide. Exemple : lecteur@domaine.com' };
  }
  if (!pass) {
    return { success: false, error: 'Veuillez renseigner votre mot de passe.' };
  }

  try {
    const result = await signInWithEmailAndPassword(auth, cleanEmail, pass);
    const profile = await fetchOrCreateReaderProfile(result.user);
    return { success: true, profile };
  } catch (err) {
    return { success: false, error: mapAuthError(err) };
  }
}

/**
 * Registers a new reader with Email and Password + Pseudonym + Optional Profile Photo
 */
export async function signUpReaderWithEmail(
  displayName: string,
  email: string,
  pass: string,
  photoURL?: string
): Promise<{ success: boolean; profile?: ReaderProfile; error?: string }> {
  const cleanName = displayName.trim();
  const cleanEmail = email.trim();
  const cleanPhoto = photoURL ? photoURL.trim() : '';

  if (!cleanName) {
    return { success: false, error: 'Veuillez renseigner un pseudonyme de lecteur.' };
  }
  if (!cleanEmail) {
    return { success: false, error: 'Veuillez renseigner votre adresse e-mail.' };
  }
  if (!isValidEmail(cleanEmail)) {
    return { success: false, error: 'Format d\'adresse e-mail invalide. Exemple : lecteur@domaine.com' };
  }
  if (!pass || pass.length < 6) {
    return { success: false, error: 'Le mot de passe doit comporter au moins 6 caractères.' };
  }

  const emailKey = cleanEmail.toLowerCase();
  pendingSignupProfiles.set(emailKey, { displayName: cleanName, photoURL: cleanPhoto });

  try {
    const result = await createUserWithEmailAndPassword(auth, cleanEmail, pass);

    // Update Firebase Auth profile (Auth photoURL only accepts short HTTPS URLs)
    try {
      const authProfileUpdate: { displayName: string; photoURL?: string } = { displayName: cleanName };
      if (cleanPhoto.startsWith('http') && cleanPhoto.length <= 1800) {
        authProfileUpdate.photoURL = cleanPhoto;
      }
      await updateProfile(result.user, authProfileUpdate);
    } catch {}

    // Create Firestore document under users/{uid} with full customized photoURL
    const profile = await fetchOrCreateReaderProfile(result.user, cleanName, cleanPhoto);
    return { success: true, profile };
  } catch (err) {
    return { success: false, error: mapAuthError(err) };
  } finally {
    pendingSignupProfiles.delete(emailKey);
  }
}

/**
 * Sends a password reset email
 */
export async function sendReaderPasswordReset(email: string): Promise<{ success: boolean; error?: string }> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
    return { success: true };
  } catch (err) {
    return { success: false, error: mapAuthError(err) };
  }
}

/**
 * Signs out the current reader
 */
export async function signOutReader(): Promise<void> {
  await signOut(auth);
}

/**
 * Updates editable fields of reader profile in Firestore
 */
export async function updateReaderProfileInDb(
  uid: string,
  updates: { displayName?: string; bio?: string; photoURL?: string }
): Promise<{ success: boolean; error?: string }> {
  try {
    const userRef = doc(db, 'users', uid);
    const now = new Date().toISOString();
    const payload: Record<string, any> = { updatedAt: now };

    if (updates.displayName !== undefined) {
      payload.displayName = updates.displayName.trim();
      if (auth.currentUser) {
        try {
          await updateProfile(auth.currentUser, { displayName: updates.displayName.trim() });
        } catch {}
      }
    }

    if (updates.bio !== undefined) {
      payload.bio = updates.bio.trim();
    }

    if (updates.photoURL !== undefined) {
      const cleanPhoto = updates.photoURL.trim();
      payload.photoURL = cleanPhoto;
      if (auth.currentUser && cleanPhoto.startsWith('http') && cleanPhoto.length <= 1800) {
        try {
          await updateProfile(auth.currentUser, { photoURL: cleanPhoto });
        } catch {}
      }
    }

    try {
      await updateDoc(userRef, payload);
    } catch {
      await setDoc(userRef, { uid, ...payload }, { merge: true });
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: 'Impossible de mettre à jour le profil.' };
  }
}
