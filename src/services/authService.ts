import { db, auth } from '../firebase/config';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { UserProfile, UserRole } from '../types';

export interface StaffCredentials {
  id: string;
  name: string;
  email: string;
  username: string;
  role: UserRole;
  phone: string;
  passwordHash: string; // Plain/SHA for local demo verification
  titleUz: string;
}

export const PRESET_STAFF: StaffCredentials[] = [
  {
    id: 'staff_manager_01',
    name: 'Azizbek (Menejer)',
    email: 'manager@osiyocatering.uz',
    username: 'manager',
    role: 'manager',
    phone: '+998 90 480-03-39',
    passwordHash: 'manager2026',
    titleUz: 'Bosh Menejer (Savdo, Filiallar va Kassa)',
  },
  {
    id: 'staff_chef_01',
    name: 'Usta Rustam (Bosh Oshpaz)',
    email: 'oshpaz@osiyocatering.uz',
    username: 'oshpaz',
    role: 'head_chef',
    phone: '+998 94 980-88-06',
    passwordHash: 'oshpaz2026',
    titleUz: 'Bosh Oshpaz (Oshxona, Idishlar va Pishirish)',
  },
];

const STORAGE_KEY = 'catering_auth_staff_session';

class AuthService {
  private currentUser: UserProfile | null = null;
  private listeners: ((user: UserProfile | null) => void)[] = [];

  constructor() {
    this.loadSession();
  }

  private loadSession() {
    const def = PRESET_STAFF[0];
    const fallbackProfile: UserProfile = {
      id: def.id,
      name: def.name,
      email: def.email,
      role: def.role,
      phone: def.phone,
    };

    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        this.currentUser = JSON.parse(stored);
      } else {
        this.currentUser = fallbackProfile;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.currentUser));
      }
    } catch {
      this.currentUser = fallbackProfile;
    }
  }

  public getCurrentUser(): UserProfile {
    if (!this.currentUser) {
      this.loadSession();
    }
    return this.currentUser!;
  }

  public getCurrentRole(): UserRole {
    return this.currentUser?.role || 'manager';
  }

  public onAuthChange(callback: (user: UserProfile | null) => void): () => void {
    this.listeners.push(callback);
    callback(this.currentUser);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }

  private notify() {
    for (const listener of this.listeners) {
      listener(this.currentUser);
    }
  }

  /**
   * Login with Email or Username + Password
   */
  public async loginWithCredentials(
    identifier: string,
    password: string
  ): Promise<{ success: boolean; error?: string; user?: UserProfile }> {
    const cleanId = identifier.trim().toLowerCase();
    const cleanPass = password.trim();

    const matched = PRESET_STAFF.find(
      (s) =>
        s.email.toLowerCase() === cleanId ||
        s.username.toLowerCase() === cleanId
    );

    if (!matched) {
      return {
        success: false,
        error: "Bunday foydalanuvchi topilmadi. 'manager' yoki 'oshpaz' deb kiriting.",
      };
    }

    if (matched.passwordHash !== cleanPass) {
      return {
        success: false,
        error: "Parol noto‘g‘ri kiritildi! Iltimos, qayta tekshiring.",
      };
    }

    const profile: UserProfile = {
      id: matched.id,
      name: matched.name,
      email: matched.email,
      role: matched.role,
      phone: matched.phone,
    };

    this.currentUser = profile;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));

    // Background sync to Firestore staff_users collection
    setDoc(
      doc(db, 'staff_users', profile.id),
      {
        id: profile.id,
        name: profile.name,
        email: profile.email,
        role: profile.role,
        phone: profile.phone,
        last_login_at: new Date().toISOString(),
      },
      { merge: true }
    ).catch((e) => console.warn('Firestore staff_users sync warning:', e));

    this.notify();
    return { success: true, user: profile };
  }

  /**
   * One-click login as specific role
   */
  public async loginAsRole(role: 'manager' | 'head_chef'): Promise<UserProfile> {
    const staff = PRESET_STAFF.find((s) => s.role === role) || PRESET_STAFF[0];
    const profile: UserProfile = {
      id: staff.id,
      name: staff.name,
      email: staff.email,
      role: staff.role,
      phone: staff.phone,
    };

    this.currentUser = profile;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));

    // Background sync to Firestore staff_users collection
    setDoc(
      doc(db, 'staff_users', profile.id),
      {
        id: profile.id,
        name: profile.name,
        email: profile.email,
        role: profile.role,
        phone: profile.phone,
        last_login_at: new Date().toISOString(),
      },
      { merge: true }
    ).catch((e) => console.warn('Firestore staff_users sync warning:', e));

    this.notify();
    return profile;
  }

  /**
   * Logout
   */
  public logout() {
    this.currentUser = null;
    localStorage.removeItem(STORAGE_KEY);
    this.notify();
  }
}

export const authService = new AuthService();
