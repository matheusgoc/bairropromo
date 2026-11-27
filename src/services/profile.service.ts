import { toIsoDate } from '@/helpers';
import ProfileModel from '@/models/profile.model';
import AuthService from '@/services/auth.service';
import HttpService from '@/services/http.service';
import type { AuthSession } from '@/stores/auth.store';

export interface SigninPayload {
  email: string;
  password: string;
}

export interface ResetPayload {
  email: string;
}

export interface ApplyPayload {
  plan: 'monthly' | 'yearly';
}

export interface ProfileFormPayload {
  name: string;
  email: string;
  phone?: string;
  whatsapp?: boolean;
  dob?: string; // DDMMYYYY
  gender?: ProfileModel['gender'] | '';
}

export interface AuthResponse {
  session: AuthSession;
  profile: ProfileModel;
}

// POST /profile body
export interface SignupDto {
  name: string;
  email: string;
  phone?: string;
  isWhatsapp?: boolean;
  dob?: string; // YYYY-MM-DD
  gender?: NonNullable<ProfileModel['gender']>;
}

// maps the sign-up form to the API's `POST /profile` body
export function toSignupDto(form: ProfileFormPayload): SignupDto {
  return {
    name: form.name.trim(),
    email: form.email.trim(),
    phone: form.phone?.trim(),
    isWhatsapp: !!form.whatsapp,
    dob: form.dob ? toIsoDate(form.dob) : undefined,
    gender: form.gender,
  };
}

const mockProfile: ProfileModel = {
  id: '1',
  name: 'João da Silva',
  email: 'joao.silva@example.com',
  phone: '31 99999-9999',
  dob: '1990-05-15',
  gender: 'M',
  role: 'customer',
  subscriptionStatus: 'not_applied',
};

const ProfileService = {
  signin: async (_data: SigninPayload): Promise<AuthResponse> => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return {
      session: {
        accessToken: 'mock-access-token',
        idToken: 'mock-id-token',
        refreshToken: 'mock-refresh-token',
        expiresAt: Date.now() + 60 * 60 * 1000,
      },
      profile: mockProfile,
    };
  },

  get: async (): Promise<ProfileModel> => {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    return mockProfile;
  },

  update: async (_data: Partial<ProfileModel>) => {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    return mockProfile;
  },

  resetPassword: async (_data: ResetPayload): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
  },

  /**
   * Creates the API profile for the signed-in Cognito user
   *
   * The API takes the user's Cognito id (`sub`) from the token
   */
  signup: (form: ProfileFormPayload) =>
    HttpService.post<ProfileModel>('/profile', toSignupDto(form)),

  apply: async (_data: ApplyPayload): Promise<ProfileModel> => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    return { ...mockProfile, subscriptionStatus: 'success' };
  },

  signout: async (): Promise<void> => {
    await AuthService.signOut();
  },
};

export default ProfileService;
