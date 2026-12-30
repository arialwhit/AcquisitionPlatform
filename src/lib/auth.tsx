import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from './firebase'

export type UserRole = 'admin' | 'staff' | 'viewer'

export interface ProfileState {
  uid: string
  displayName: string
  role: UserRole
  theme: 'light' | 'dark'
}

interface AuthContextValue {
  user: User | null
  profile: ProfileState | null
  role: UserRole
  isAdmin: boolean
  authReady: boolean
  signInGoogle: () => Promise<void>
  signInEmail: (email: string, password: string) => Promise<void>
  signUpEmail: (name: string, email: string, password: string) => Promise<void>
  resendVerification: () => Promise<void>
  refreshUser: () => Promise<void>
  signOut: () => Promise<void>
  getIdToken: () => Promise<string>
}

const AuthContext = createContext<AuthContextValue | null>(null)
const BOOTSTRAP_ADMIN_EMAIL = 'onajitepeter3@gmail.com'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<ProfileState | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [authReady, setAuthReady] = useState(false)

  async function ensureProfile(currentUser: User) {
    if (!currentUser.emailVerified) {
      setProfile({
        uid: currentUser.uid,
        displayName: (currentUser.displayName || currentUser.email?.split('@')[0] || 'User').slice(0, 120),
        role: 'viewer',
        theme: 'light',
      })
      setIsAdmin(false)
      return
    }
    const isBootstrap = currentUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL
    const userRef = doc(db, 'users', currentUser.uid)
    let resolvedRole: UserRole = isBootstrap ? 'admin' : 'viewer'
    let displayName = (currentUser.displayName || currentUser.email?.split('@')[0] || 'Workspace User').slice(0, 120)
    let theme: 'light' | 'dark' = 'light'

    try {
      const snap = await getDoc(userRef)
      if (snap.exists()) {
        const data = snap.data() as Partial<ProfileState>
        resolvedRole = data.role === 'admin' || data.role === 'staff' || data.role === 'viewer' ? data.role : resolvedRole
        displayName = typeof data.displayName === 'string' && data.displayName.trim() ? data.displayName : displayName
        theme = data.theme === 'dark' ? 'dark' : 'light'
      } else {
        await setDoc(userRef, {
          uid: currentUser.uid,
          displayName,
          role: isBootstrap ? 'admin' : 'viewer',
          theme: 'light',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      }

      const privRef = doc(db, 'users', currentUser.uid, 'private', 'info')
      const privSnap = await getDoc(privRef)
      if (!privSnap.exists() && currentUser.email) {
        await setDoc(privRef, {
          email: currentUser.email.slice(0, 200),
          updatedAt: serverTimestamp(),
        })
      }

      const adminRef = doc(db, 'admins', currentUser.uid)
      const adminSnap = await getDoc(adminRef)
      if (isBootstrap && !adminSnap.exists()) {
        await setDoc(adminRef, {
          grantedBy: currentUser.uid,
          createdAt: serverTimestamp(),
        })
        setIsAdmin(true)
        resolvedRole = 'admin'
      } else {
        setIsAdmin(isBootstrap || adminSnap.exists())
      }

      setProfile({ uid: currentUser.uid, displayName, role: resolvedRole, theme })
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${currentUser.uid}`)
    }
  }

  useEffect(() => {
    void testFirestoreConnection()
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser)
      if (nextUser) {
        try {
          await ensureProfile(nextUser)
        } catch {
          // Error logged by handleFirestoreError; keep user signed in so banner/error shows clearly.
        }
      } else {
        setProfile(null)
        setIsAdmin(false)
      }
      setAuthReady(true)
    })
    return unsub
  }, [])

  async function signInGoogle() {
    await signInWithPopup(auth, googleProvider)
  }

  async function signInEmail(email: string, password: string) {
    await signInWithEmailAndPassword(auth, email.trim(), password)
  }

  async function signUpEmail(name: string, email: string, password: string) {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password)
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim().slice(0, 120) })
    }
    await sendEmailVerification(cred.user)
  }

  async function resendVerification() {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser)
    }
  }

  async function refreshUser() {
    if (!auth.currentUser) return
    await auth.currentUser.reload()
    await auth.currentUser.getIdToken(true)
    setUser(auth.currentUser)
    await ensureProfile(auth.currentUser)
  }

  async function signOut() {
    await firebaseSignOut(auth)
  }

  async function getIdToken(): Promise<string> {
    if (!auth.currentUser) throw new Error('Not signed in.')
    return auth.currentUser.getIdToken()
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role: profile?.role ?? 'viewer',
        isAdmin,
        authReady,
        signInGoogle,
        signInEmail,
        signUpEmail,
        resendVerification,
        refreshUser,
        signOut,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
